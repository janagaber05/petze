import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20'

export type R2Config = {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  privateBucket: string
  publicBaseUrl: string
  localMock: boolean
}

function supabaseUrlIsLocal() {
  const url = Deno.env.get('SUPABASE_URL') || ''
  return /localhost|127\.0\.0\.1|kong/i.test(url)
}

/** Host-reachable URL for local mock PUT/GET (not the in-Docker kong hostname). */
export function publicFunctionsBase() {
  const override = Deno.env.get('R2_LOCAL_PUBLIC_URL') || Deno.env.get('SUPABASE_PUBLIC_URL')
  if (override) return override.replace(/\/$/, '')
  const internal = Deno.env.get('SUPABASE_URL') || 'http://127.0.0.1:54321'
  if (internal.includes('kong')) return 'http://127.0.0.1:54321'
  return internal.replace(/\/$/, '')
}

export function loadR2Config(): R2Config {
  const isLocal = supabaseUrlIsLocal()
  const accountId = Deno.env.get('R2_ACCOUNT_ID') || ''
  const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID') || ''
  const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY') || ''
  const bucket = Deno.env.get('R2_BUCKET') || ''
  const privateBucket = Deno.env.get('R2_PRIVATE_BUCKET') || ''
  const forceMock =
    Deno.env.get('R2_LOCAL_MOCK') === 'true' || Deno.env.get('R2_LOCAL_MOCK') === '1'
  const hasSecrets = Boolean(accountId && accessKeyId && secretAccessKey && bucket && privateBucket)

  // localMock only allowed on local supabase URLs
  const localMock = isLocal && (forceMock || !accountId)

  if (!localMock && !hasSecrets) {
    throw new Error(
      'R2 secrets required (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PRIVATE_BUCKET)',
    )
  }

  return {
    accountId: accountId || 'local',
    accessKeyId: accessKeyId || 'local',
    secretAccessKey: secretAccessKey || 'local',
    bucket: bucket || 'petze-public',
    privateBucket: privateBucket || 'petze-private',
    publicBaseUrl: (Deno.env.get('R2_PUBLIC_BASE_URL') || '').replace(/\/$/, ''),
    localMock,
  }
}

/** True only when SUPABASE_URL looks like local (localhost / 127.0.0.1 / kong). */
export function isLocalRuntime() {
  return supabaseUrlIsLocal()
}

function client(cfg: R2Config) {
  return new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    service: 's3',
    region: 'auto',
  })
}

function objectUrl(cfg: R2Config, bucket: string, key: string) {
  return `https://${cfg.accountId}.r2.cloudflarestorage.com/${bucket}/${key}`
}

export async function presignPut(
  cfg: R2Config,
  bucket: string,
  key: string,
  contentType: string,
  contentLength: number,
  expiresSec = 300,
) {
  const size = Math.max(0, Math.floor(Number(contentLength) || 0))
  if (cfg.localMock) {
    const base = publicFunctionsBase()
    const token = await mockToken('put', bucket, key, contentType, size)
    const anon = Deno.env.get('SUPABASE_ANON_KEY') || ''
    const apikey = anon ? `&apikey=${encodeURIComponent(anon)}` : ''
    // Kong requires apikey on /functions/v1; include it so browser PUTs work without extra headers.
    return `${base}/functions/v1/media-local-put?bucket=${encodeURIComponent(bucket)}&key=${encodeURIComponent(key)}&ct=${encodeURIComponent(contentType)}&cl=${size}&token=${encodeURIComponent(token)}${apikey}`
  }
  const url = new URL(objectUrl(cfg, bucket, key))
  url.searchParams.set('X-Amz-Expires', String(expiresSec))
  const signed = await client(cfg).sign(
    new Request(url, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(size),
      },
    }),
    { aws: { signQuery: true, allHeaders: true } },
  )
  return signed.url.toString()
}

export async function presignGet(
  cfg: R2Config,
  bucket: string,
  key: string,
  expiresSec = 120,
) {
  if (cfg.localMock) {
    const base = publicFunctionsBase()
    const token = await mockToken('get', bucket, key, '', 0)
    const anon = Deno.env.get('SUPABASE_ANON_KEY') || ''
    const apikey = anon ? `&apikey=${encodeURIComponent(anon)}` : ''
    return `${base}/functions/v1/media-local-put?bucket=${encodeURIComponent(bucket)}&key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}&op=get${apikey}`
  }
  const url = new URL(objectUrl(cfg, bucket, key))
  url.searchParams.set('X-Amz-Expires', String(expiresSec))
  const signed = await client(cfg).sign(
    new Request(url, { method: 'GET' }),
    { aws: { signQuery: true } },
  )
  return signed.url.toString()
}

export function publicUrlFor(cfg: R2Config, key: string) {
  if (cfg.localMock) {
    const base = publicFunctionsBase()
    return `${base}/functions/v1/media-local-put?op=public&key=${encodeURIComponent(key)}`
  }
  if (cfg.publicBaseUrl) return `${cfg.publicBaseUrl}/${key}`
  return objectUrl(cfg, cfg.bucket, key)
}

const MOCK_DIR = '/tmp/petze-r2-mock'

async function mockHmac(payload: string) {
  const secret = Deno.env.get('R2_SECRET_ACCESS_KEY') || 'local-mock-secret'
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
}

async function mockToken(
  op: string,
  bucket: string,
  key: string,
  contentType: string,
  contentLength: number,
) {
  const exp = Math.floor(Date.now() / 1000) + 300
  const payload = `${op}|${bucket}|${key}|${contentType}|${contentLength}|${exp}`
  const sig = await mockHmac(payload)
  return `${exp}.${sig}`
}

export async function verifyMockToken(
  op: string,
  bucket: string,
  key: string,
  contentType: string,
  contentLength: number,
  token: string,
) {
  const [expStr, sig] = String(token || '').split('.')
  const exp = Number(expStr)
  if (!exp || !sig || exp < Math.floor(Date.now() / 1000)) return false
  const payload = `${op}|${bucket}|${key}|${contentType}|${contentLength}|${exp}`
  const expected = await mockHmac(payload)
  return sig === expected
}

export function mockPath(bucket: string, key: string) {
  return `${MOCK_DIR}/${bucket}/${key}`
}

export async function mockWrite(bucket: string, key: string, body: Uint8Array) {
  const path = mockPath(bucket, key)
  await Deno.mkdir(path.replace(/\/[^/]+$/, ''), { recursive: true })
  await Deno.writeFile(path, body)
}

export async function mockRead(bucket: string, key: string) {
  return await Deno.readFile(mockPath(bucket, key))
}
