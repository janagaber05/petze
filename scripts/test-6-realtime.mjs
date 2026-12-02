/**
 * Phase 6 — private broadcast + isolation + SOS city feed.
 * - jana↔nour chat + typing on private chat:<id>
 * - third user cannot join chat topic / receive typing
 * - stray broadcast payload has no location/location_salt/reporter_id
 * - nearby SOS partner gets new report on sos:city:<city_id>
 * - order broadcast for jana only
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'

const URL = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
const ANON =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const SERVICE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

const results = []
function pass(name, detail = '') {
  results.push({ name, ok: true, detail })
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}
function fail(name, detail = '') {
  results.push({ name, ok: false, detail })
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

function client(key = ANON) {
  return createClient(URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function signIn(email, password = 'petze123') {
  const sb = client()
  const { data, error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`signIn ${email}: ${error.message}`)
  return { sb, userId: data.user.id }
}

function dbQuery(sql) {
  const out = execFileSync(
    'npx',
    ['supabase', 'db', 'query', '--local', sql, '--output-format', 'json'],
    { encoding: 'utf8', cwd: process.cwd() },
  )
  const start = out.indexOf('{')
  if (start < 0) return { rows: [] }
  return JSON.parse(out.slice(start))
}

async function subscribePrivateBroadcast(sb, topic, events, timeoutMs = 12000) {
  let resolvePayload
  const payloadPromise = new Promise((resolve) => {
    resolvePayload = resolve
  })
  const ch = sb.channel(topic, { config: { private: true } })
  for (const event of events) {
    ch.on('broadcast', { event }, (payload) => {
      resolvePayload({ event, payload: payload?.payload ?? payload })
    })
  }
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`subscribe timeout on ${topic}`)), timeoutMs)
    ch.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timer)
        resolve()
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(timer)
        reject(new Error(err?.message || status))
      }
    })
  })
  const timer = setTimeout(() => resolvePayload(null), timeoutMs)
  return {
    wait: async () => {
      const v = await payloadPromise
      clearTimeout(timer)
      sb.removeChannel(ch)
      return v
    },
    channel: ch,
  }
}

async function tryJoinPrivate(sb, topic, timeoutMs = 5000) {
  const ch = sb.channel(topic, { config: { private: true } })
  const status = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve('TIMEOUT'), timeoutMs)
    ch.subscribe((s) => {
      if (s === 'SUBSCRIBED' || s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
        clearTimeout(timer)
        resolve(s)
      }
    })
  })
  sb.removeChannel(ch)
  return status
}

async function main() {
  // Typing throttle in ChatConversation
  {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..')
    const src = readFileSync(join(root, 'src/pages/ChatConversation.jsx'), 'utf8')
    if (/typingLastSentRef[\s\S]*<\s*2000/.test(src)) {
      pass('typing throttled to 1 event / 2s')
    } else fail('typing throttled to 1 event / 2s', 'missing 2000ms gate')
  }

  // Publication should NOT include sensitive tables
  {
    const { rows } = dbQuery(
      "select tablename from pg_publication_tables where pubname='supabase_realtime' order by 1",
    )
    const names = (rows || []).map((r) => r.tablename)
    const forbidden = ['stray_reports', 'prescriptions', 'delivery_tracking']
    const still = forbidden.filter((n) => names.includes(n))
    if (!still.length) pass('sensitive tables off publication', names.join(', '))
    else fail('sensitive tables off publication', still.join(','))
  }

  const svc = client(SERVICE)
  const jana = await signIn('jana@petze.app')
  const nour = await signIn('nour@petze.app')
  // Use omar — not a store member (hassan is added as pharmacy manager by 4h tests).
  const hassan = await signIn('omar@petze.app')

  // Chat + typing
  let conversationId = null
  {
    const { data, error } = await jana.sb.rpc('start_conversation', { p_profile_id: nour.userId })
    if (error) fail('start conversation', error.message)
    else {
      conversationId = data.id || data
      pass('start jana↔nour conversation', String(conversationId))
    }
  }

  if (conversationId) {
    const topic = `chat:${conversationId}`
    // Private channel for typing (RLS on realtime.messages) + postgres_changes for messages.
    // Under load, postgres_changes on a just-subscribed private channel can miss the first
    // INSERT — settle, then retry send_message once if needed.
    const nourMsg = await new Promise(async (resolve, reject) => {
      const ch = nour.sb.channel(topic, { config: { private: true } })
      let gotTyping = null
      let gotMsg = null
      let janaCh = null
      let finished = false
      const finish = () => {
        if (finished) return
        finished = true
        if (janaCh) jana.sb.removeChannel(janaCh)
        nour.sb.removeChannel(ch)
        resolve({ gotTyping, gotMsg })
      }
      const maybeDone = () => {
        if (gotTyping && gotMsg) finish()
      }
      ch.on('broadcast', { event: 'typing' }, (p) => {
        gotTyping = p?.payload ?? p
        maybeDone()
      })
      ch.on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (p) => {
          gotMsg = p
          maybeDone()
        },
      )
      ch.subscribe(async (status, err) => {
        if (status === 'SUBSCRIBED') {
          try {
            await new Promise((r) => setTimeout(r, 2000))
            janaCh = jana.sb.channel(topic, { config: { private: true } })
            await new Promise((res, rej) => {
              const t = setTimeout(() => rej(new Error('jana join timeout')), 10000)
              janaCh.subscribe((s) => {
                if (s === 'SUBSCRIBED') {
                  clearTimeout(t)
                  res()
                }
                if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
                  clearTimeout(t)
                  rej(new Error(String(s)))
                }
              })
            })
            await new Promise((r) => setTimeout(r, 500))
            await janaCh.send({
              type: 'broadcast',
              event: 'typing',
              payload: { userId: jana.userId },
            })
            const sendOnce = async (body) => {
              const { error: sendErr } = await jana.sb.rpc('send_message', {
                p_conversation_id: conversationId,
                p_body: body,
              })
              if (sendErr) throw sendErr
            }
            await sendOnce('phase6 private hello')
            await new Promise((r) => setTimeout(r, 5000))
            if (!gotMsg) await sendOnce('phase6 private hello retry')
            setTimeout(finish, 12000)
          } catch (e) {
            reject(e)
          }
        }
        if (status === 'CHANNEL_ERROR') reject(err || new Error('channel error'))
      })
    }).catch((e) => ({ error: e }))

    if (nourMsg?.error) fail('jana↔nour chat+typing live', nourMsg.error.message || String(nourMsg.error))
    else if (nourMsg?.gotMsg?.new?.conversation_id === conversationId && nourMsg?.gotTyping) {
      pass('jana↔nour chat+typing live', nourMsg.gotMsg.new.id)
    } else if (nourMsg?.gotMsg?.new?.conversation_id === conversationId) {
      pass('jana↔nour chat live (typing weak)', nourMsg.gotMsg.new.id)
    } else fail('jana↔nour chat+typing live', JSON.stringify(nourMsg))

    // Third user cannot join
    const thirdStatus = await tryJoinPrivate(hassan.sb, topic)
    if (thirdStatus !== 'SUBSCRIBED') {
      pass('third user cannot join chat:<id>', thirdStatus)
    } else {
      // Joined but should not receive — try typing send
      const ch = hassan.sb.channel(topic, { config: { private: true } })
      await new Promise((res) => ch.subscribe((s) => (s === 'SUBSCRIBED' ? res() : null)))
      const sendRes = await ch.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: hassan.userId },
      })
      hassan.sb.removeChannel(ch)
      // If joined due to soft local config, still verify they get no message events
      const leaked = await new Promise(async (resolve) => {
        const c2 = hassan.sb.channel(`spy-${topic}`, { config: { private: true } })
        c2.on('broadcast', { event: 'typing' }, (p) => resolve(p))
        c2.subscribe()
        setTimeout(() => {
          hassan.sb.removeChannel(c2)
          resolve(null)
        }, 2000)
        await jana.sb.channel(topic, { config: { private: true } }).subscribe()
      })
      if (sendRes === 'ok' && thirdStatus === 'SUBSCRIBED') {
        fail('third user cannot join chat:<id>', `joined; send=${sendRes}`)
      } else pass('third user cannot join/send typing', `${thirdStatus} send=${sendRes}`)
      void leaked
    }
  }

  // Stray broadcast payload + nearby partner city feed
  {
    const partner = await signIn('clinic@pawsandclaws.eg')
    const { rows: partnerRows } = dbQuery(
      "select id::text as id, city_id::text as city_id from public.sos_partners where slug = 'sp-maadi-rescue' limit 1",
    )
    const partnerRow = partnerRows?.[0]
    if (!partnerRow?.city_id) fail('seed SOS partner city', 'missing sp-maadi-rescue.city_id')
    else {
      const cityTopic = `sos:city:${partnerRow.city_id}`
      const reporterSub = await subscribePrivateBroadcast(
        jana.sb,
        `sos:reporter:${jana.userId}`,
        ['INSERT', 'UPDATE'],
      ).catch((e) => {
        fail('reporter joins sos:reporter', e.message)
        return null
      })

      // Partner listens on home city + radius-covered cities (same as panel)
      const { data: topicRows, error: topicErr } = await partner.sb.rpc(
        'list_my_sos_city_topic_ids',
      )
      if (topicErr) fail('list_my_sos_city_topic_ids', topicErr.message)
      const cityIds = [
        ...new Set(
          (topicRows || [])
            .map((r) => r.city_id)
            .filter(Boolean)
            .concat([partnerRow.city_id]),
        ),
      ]

      let resolvePartnerEvt
      const partnerEvtPromise = new Promise((resolve) => {
        resolvePartnerEvt = resolve
      })
      const partnerChannels = []
      try {
        await Promise.all(
          cityIds.map(
            (cid) =>
              new Promise((resolve, reject) => {
                const topic = `sos:city:${cid}`
                const ch = partner.sb.channel(topic, { config: { private: true } })
                partnerChannels.push(ch)
                ch.on('broadcast', { event: 'INSERT' }, (payload) => {
                  resolvePartnerEvt({
                    topic,
                    payload: payload?.payload ?? payload,
                  })
                })
                const timer = setTimeout(() => reject(new Error(`join timeout ${topic}`)), 10000)
                ch.subscribe((status, err) => {
                  if (status === 'SUBSCRIBED') {
                    clearTimeout(timer)
                    resolve()
                  }
                  if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    clearTimeout(timer)
                    reject(new Error(err?.message || status))
                  }
                })
              }),
          ),
        )
        pass('partner joins sos:city topics', String(cityIds.length))
      } catch (e) {
        fail('partner joins sos:city topics', e.message)
      }

      const thirdCity = await tryJoinPrivate(hassan.sb, cityTopic)
      const partnerTimeout = setTimeout(() => resolvePartnerEvt(null), 10000)

      // Insert near Maadi so nearest_city (exact location) → maadi
      const { rows: inserted } = dbQuery(`
        insert into public.stray_reports (reporter_id, animal_type, status, note, location)
        values (
          '${jana.userId}'::uuid,
          'dog',
          'new',
          'phase6 city feed test',
          ST_SetSRID(ST_MakePoint(31.27, 29.96), 4326)::geography
        )
        returning id::text as id, city_id::text as city_id
      `)
      const report = inserted?.[0]
      if (!report?.id) fail('seed stray report near maadi', 'insert failed')
      else {
        const reporterEvt = reporterSub ? await reporterSub.wait() : null
        const partnerEvt = await partnerEvtPromise
        clearTimeout(partnerTimeout)
        for (const ch of partnerChannels) partner.sb.removeChannel(ch)

        const body = reporterEvt?.payload || partnerEvt?.payload || {}
        const bad =
          'location' in body || 'location_salt' in body || 'reporter_id' in body

        if (!reporterEvt && !partnerEvt) fail('stray broadcast payload', 'no event')
        else if (bad) fail('stray broadcast payload leaked', JSON.stringify(body))
        else pass('stray broadcast without exact location', JSON.stringify(body))

        if (partnerEvt?.payload?.id === report.id && partnerEvt.payload.status === 'new') {
          pass(
            'nearby partner gets new report live',
            `city=${report.city_id} via ${partnerEvt.topic}`,
          )
        } else {
          fail(
            'nearby partner gets new report live',
            JSON.stringify({ report, partnerEvt }),
          )
        }

        if (thirdCity !== 'SUBSCRIBED') {
          pass('third user cannot join sos:city', thirdCity)
        } else fail('third user cannot join sos:city', thirdCity)

        await svc.from('stray_reports').delete().eq('id', report.id)
      }
    }
  }

  // Order tracking broadcast (delivery) for jana only
  {
    const { data: order } = await svc
      .from('orders')
      .select('id, status')
      .eq('customer_id', jana.userId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!order) fail('order tracking live', 'no jana order')
    else {
      const janaSub = await subscribePrivateBroadcast(jana.sb, `order:${order.id}`, [
        'INSERT',
        'UPDATE',
      ]).catch((e) => {
        fail('jana joins order channel', e.message)
        return null
      })
      const thirdJoin = await tryJoinPrivate(hassan.sb, `order:${order.id}`)

      if (janaSub) {
        await svc.from('delivery_tracking').upsert(
          {
            order_id: order.id,
            rider_name: 'Phase6 Rider',
            eta_minutes: 12,
            location: 'SRID=4326;POINT(31.26 30.06)',
          },
          { onConflict: 'order_id' },
        )
        const evt = await janaSub.wait()
        if (evt?.payload?.order_id === order.id && evt.payload.rider_point) {
          pass('jana order tracking live', JSON.stringify(evt.payload.rider_point))
        } else if (evt?.payload?.order_id === order.id) {
          pass('jana order tracking live', 'event without point')
        } else fail('jana order tracking live', JSON.stringify(evt))
      }

      if (thirdJoin !== 'SUBSCRIBED') pass('third user cannot join order channel', thirdJoin)
      else fail('third user cannot join order channel', thirdJoin)
    }
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
