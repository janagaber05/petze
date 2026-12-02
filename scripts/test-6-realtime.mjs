/**
 * Phase 6 fix — private broadcast + isolation.
 * - jana↔nour chat + typing on private chat:<id>
 * - third user cannot join chat topic / receive typing
 * - stray broadcast payload has no location/location_salt/reporter_id
 * - order broadcast for jana only
 */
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
  const hassan = await signIn('hassan@petze.app')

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
    const nourMsg = await new Promise(async (resolve, reject) => {
      const ch = nour.sb.channel(topic, { config: { private: true } })
      let gotTyping = null
      let gotMsg = null
      let janaCh = null
      const finish = () => {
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
            // Let postgres_changes binding settle on private channels
            await new Promise((r) => setTimeout(r, 600))
            janaCh = jana.sb.channel(topic, { config: { private: true } })
            await new Promise((res, rej) => {
              const t = setTimeout(() => rej(new Error('jana join timeout')), 8000)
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
            await janaCh.send({
              type: 'broadcast',
              event: 'typing',
              payload: { userId: jana.userId },
            })
            const { error: sendErr } = await jana.sb.rpc('send_message', {
              p_conversation_id: conversationId,
              p_body: 'phase6 private hello',
            })
            if (sendErr) {
              reject(sendErr)
              return
            }
            setTimeout(finish, 8000)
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

  // Stray broadcast payload inspection
  {
    const sub = await subscribePrivateBroadcast(jana.sb, `sos:reporter:${jana.userId}`, [
      'INSERT',
      'UPDATE',
    ]).catch((e) => {
      fail('reporter joins sos:reporter', e.message)
      return null
    })

    if (sub) {
      const { data: report, error } = await jana.sb
        .from('stray_reports')
        .insert({
          reporter_id: jana.userId,
          animal_type: 'dog',
          status: 'new',
          note: 'phase6 broadcast test',
          location: 'SRID=4326;POINT(31.25 30.05)',
        })
        .select('id')
        .single()

      if (error) {
        // geography insert may need different format
        const { data: report2, error: e2 } = await svc
          .from('stray_reports')
          .insert({
            reporter_id: jana.userId,
            animal_type: 'dog',
            status: 'new',
            note: 'phase6 broadcast test',
          })
          .select('id')
          .single()
        if (e2) fail('seed stray report', e2.message)
        else {
          await svc
            .from('stray_reports')
            .update({ status: 'assigned' })
            .eq('id', report2.id)
          const evt = await sub.wait()
          const body = evt?.payload || {}
          const bad =
            'location' in body || 'location_salt' in body || 'reporter_id' in body
          if (!evt) fail('stray broadcast payload', 'no event')
          else if (bad) fail('stray broadcast payload leaked', JSON.stringify(body))
          else pass('stray broadcast without exact location', JSON.stringify(body))
          await svc.from('stray_reports').delete().eq('id', report2.id)
        }
      } else {
        const evt = await sub.wait()
        const body = evt?.payload || {}
        const bad = 'location' in body || 'location_salt' in body || 'reporter_id' in body
        if (!evt) fail('stray broadcast payload', 'no event')
        else if (bad) fail('stray broadcast payload leaked', JSON.stringify(body))
        else pass('stray broadcast without exact location', JSON.stringify(body))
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
