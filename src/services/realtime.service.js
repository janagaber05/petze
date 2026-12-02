/**
 * Phase 6 — Supabase Realtime helpers.
 * Mock mode: no-op. Private channels by default for broadcast topics.
 * On CHANNEL_ERROR / reconnect, invalidate TanStack Query keys.
 */
import { getSupabase } from '../lib/supabase.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'

/**
 * @typedef {{
 *   event?: 'INSERT'|'UPDATE'|'DELETE'|'*',
 *   schema?: string,
 *   table: string,
 *   filter?: string,
 * }} PostgresChange
 */

/**
 * @param {string} channelName unique per screen (e.g. `chat:${id}`)
 * @param {object} opts
 * @param {PostgresChange[]} [opts.changes]
 * @param {(payload: object) => void} [opts.onChange]
 * @param {string[]} [opts.invalidateKeys]
 * @param {string|string[]} [opts.broadcastEvent] event name(s) for broadcast
 * @param {(payload: object, meta?: { event: string }) => void} [opts.onBroadcast]
 * @param {boolean} [opts.privateChannel=false] set true for broadcast topics (chat/order/sos/rx)
 * @returns {() => void} unsubscribe
 */
export function subscribeChannel(channelName, opts = {}) {
  const handle = subscribeChannelWithHandle(channelName, opts)
  return handle.unsubscribe
}

/**
 * Broadcast on an already-subscribed channel (typing, etc.).
 * @param {import('@supabase/supabase-js').RealtimeChannel | null} channel
 * @param {string} event
 * @param {object} payload
 */
export async function broadcastOn(channel, event, payload) {
  if (!channel || !useLiveBackend()) return
  await channel.send({ type: 'broadcast', event, payload })
}

/**
 * Subscribe and return { unsubscribe, channel } so the screen can broadcast.
 */
export function subscribeChannelWithHandle(channelName, opts = {}) {
  if (!useLiveBackend()) {
    return { unsubscribe: () => {}, channel: null }
  }

  const {
    changes = [],
    onChange,
    invalidateKeys = [],
    broadcastEvent,
    onBroadcast,
    privateChannel = false,
  } = opts

  const supabase = getSupabase()
  let channel = supabase.channel(channelName, {
    config: { private: Boolean(privateChannel) },
  })

  for (const change of changes) {
    channel = channel.on(
      'postgres_changes',
      {
        event: change.event || '*',
        schema: change.schema || 'public',
        table: change.table,
        filter: change.filter,
      },
      (payload) => {
        onChange?.(payload)
        invalidate(invalidateKeys)
      },
    )
  }

  const events = broadcastEvent
    ? Array.isArray(broadcastEvent)
      ? broadcastEvent
      : [broadcastEvent]
    : []

  for (const eventName of events) {
    channel = channel.on('broadcast', { event: eventName }, (payload) => {
      const body = payload?.payload ?? payload
      onBroadcast?.(body, { event: eventName })
      invalidate(invalidateKeys)
    })
  }

  // Also listen for DB-triggered events named INSERT/UPDATE/DELETE
  if (onBroadcast && !events.length) {
    for (const eventName of ['INSERT', 'UPDATE', 'DELETE', '*']) {
      if (eventName === '*') continue
      channel = channel.on('broadcast', { event: eventName }, (payload) => {
        onBroadcast(payload?.payload ?? payload, { event: eventName })
        invalidate(invalidateKeys)
      })
    }
  }

  channel.subscribe((status) => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      invalidate(invalidateKeys)
    }
  })

  return {
    channel,
    unsubscribe: () => {
      try {
        supabase.removeChannel(channel)
      } catch {
        /* ignore */
      }
    },
  }
}

function invalidate(keys) {
  if (!keys?.length) return
  for (const key of keys) {
    const prefix = Array.isArray(key) ? key : [key]
    queryClient.invalidateQueries({ queryKey: prefix })
  }
}

/** Play a short cue for vendor new-order alerts (no asset required). */
export function playNewOrderCue() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35)
    osc.stop(ctx.currentTime + 0.4)
    setTimeout(() => ctx.close().catch(() => {}), 500)
  } catch {
    /* ignore */
  }
}
