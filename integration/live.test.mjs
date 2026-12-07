// Live integration tests against a running deployment, with Node's built-in test runner.
//
// The same file runs against the BoxFab SDK and against the unmodified E2B SDK, so behaviour can
// be compared (README "Using the E2B SDKs"). Run it from a directory where the package under test
// is installed:
//
//   SDK=boxfab BOXFAB_API_KEY=... [BOXFAB_DOMAIN=...] node --test live.test.mjs
//   SDK=e2b    E2B_API_KEY=...    E2B_DOMAIN=...      node --test live.test.mjs
//
// Credentials come only from the environment of the SDK under test. Every sandbox a test creates
// is killed afterwards, also when the test fails. Concurrency is capped at LIVE_MAX_CONCURRENT.
// Mirrors python-sdk's integration/test_live.py.

import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { afterEach, test } from 'node:test'

const SDK_NAME = process.env.SDK || 'boxfab'
const sdk = await import(SDK_NAME)
const { Sandbox } = sdk
const ENV_PREFIX = SDK_NAME === 'e2b' ? 'E2B' : 'BOXFAB'
const API_KEY = process.env[`${ENV_PREFIX}_API_KEY`]
const TEMPLATE = process.env.LIVE_TEMPLATE || 'base'
const SANDBOX_TIMEOUT_MS = 180_000 // how long a test sandbox may live if cleanup is ever skipped
const MAX_CONCURRENT = Number(process.env.LIVE_MAX_CONCURRENT || '4')
const RUN_TAG = `live-${randomUUID().slice(0, 8)}`
const TEST_OPTS = { skip: API_KEY ? false : `${ENV_PREFIX}_API_KEY not set`, timeout: 180_000 }

// Sandboxes created by the running test; killed when that test ends, whatever its outcome, so
// at most one test's sandboxes are alive at a time (keeps sandbox concurrency bounded).
let created = []
afterEach(async () => {
  const boxes = created
  created = []
  await Promise.all(boxes.map((sbx) => sbx.kill().catch(() => {})))
})

async function create(opts = {}) {
  const sbx = await Sandbox.create(TEMPLATE, {
    timeoutMs: SANDBOX_TIMEOUT_MS,
    metadata: { run: RUN_TAG },
    ...opts,
  })
  created.push(sbx)
  return sbx
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

test('lifecycle', TEST_OPTS, async () => {
  const sbx = await create()
  const res = await sbx.commands.run(`echo ${SDK_NAME}-ok`)
  assert.equal(res.stdout.trim(), `${SDK_NAME}-ok`)
  assert.equal(res.exitCode, 0)
  assert.equal(await sbx.isRunning(), true)
  await sbx.kill()
  await assert.rejects(Sandbox.connect(sbx.sandboxId), sdk.NotFoundError)
})

test('stdout, stderr and exit code', TEST_OPTS, async () => {
  const sbx = await create()
  await assert.rejects(sbx.commands.run('echo out; echo err 1>&2; exit 3'), (err) => {
    assert.ok(err instanceof sdk.CommandExitError)
    assert.equal(err.exitCode, 3)
    assert.equal(err.stdout.trim(), 'out')
    assert.equal(err.stderr.trim(), 'err')
    return true
  })
})

test('command timeout', TEST_OPTS, async () => {
  const sbx = await create()
  const t0 = Date.now()
  await assert.rejects(sbx.commands.run('sleep 30', { timeoutMs: 2_000 }), sdk.TimeoutError)
  assert.ok(Date.now() - t0 < 15_000)
})

test('background command and port', TEST_OPTS, async () => {
  const sbx = await create()
  await sbx.commands.run('python3 -m http.server 8080', { background: true })
  const url = `https://${sbx.getHost(8080)}/`
  for (let i = 0; i < 20; i++) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(10_000) })).status === 200) return
    } catch {
      // not up yet
    }
    await sleep(500)
  }
  assert.fail(`port 8080 not reachable at ${url}`)
})

test('files', TEST_OPTS, async () => {
  const sbx = await create()
  await sbx.files.write('/home/user/a/hello.txt', 'hello')
  assert.equal(await sbx.files.read('/home/user/a/hello.txt'), 'hello')
  const blob = new Uint8Array(256 * 64).map((_, i) => i % 256)
  await sbx.files.write('/home/user/a/blob.bin', blob.buffer)
  assert.deepEqual(await sbx.files.read('/home/user/a/blob.bin', { format: 'bytes' }), blob)
  const names = (await sbx.files.list('/home/user/a')).map((e) => e.name).sort()
  assert.deepEqual(names, ['blob.bin', 'hello.txt'])
  assert.equal(await sbx.files.exists('/home/user/a/hello.txt'), true)
  await sbx.files.remove('/home/user/a/hello.txt')
  assert.equal(await sbx.files.exists('/home/user/a/hello.txt'), false)
  await assert.rejects(sbx.files.read('/home/user/a/missing'), sdk.NotFoundError)
  // upload/download through the URL path
  const form = new FormData()
  form.append('file', new Blob([new TextEncoder().encode('uploaded')]), 'up.txt')
  const up = await fetch(await sbx.uploadUrl('/home/user/up.txt'), { method: 'POST', body: form })
  assert.ok(up.status < 300)
  const down = await fetch(await sbx.downloadUrl('/home/user/up.txt'))
  assert.equal(await down.text(), 'uploaded')
})

test('connect and list', TEST_OPTS, async () => {
  const sbx = await create()
  const again = await Sandbox.connect(sbx.sandboxId)
  assert.equal((await again.commands.run('echo connected')).stdout.trim(), 'connected')
  const items = await Sandbox.list({ query: { metadata: { run: RUN_TAG } } }).nextItems()
  assert.ok(items.map((s) => s.sandboxId).includes(sbx.sandboxId))
})

test('pause and resume', TEST_OPTS, async () => {
  const sbx = await create()
  await sbx.files.write('/tmp/marker', 'before pause')
  await sbx.pause()
  const resumed = await Sandbox.connect(sbx.sandboxId, { timeoutMs: SANDBOX_TIMEOUT_MS })
  created.push(resumed)
  assert.equal(await resumed.files.read('/tmp/marker'), 'before pause')
})

test('set timeout and info', TEST_OPTS, async () => {
  const sbx = await create()
  await sbx.setTimeout(120_000)
  const info = await sbx.getInfo()
  assert.equal(info.sandboxId, sbx.sandboxId)
  assert.equal(info.metadata.run, RUN_TAG)
})

test('invalid API key is actionable and not echoed', TEST_OPTS, async () => {
  const bad = `${API_KEY.slice(0, 4)}${'0'.repeat(40)}`
  await assert.rejects(Sandbox.create(TEMPLATE, { apiKey: bad, timeoutMs: 60_000 }), (err) => {
    assert.ok(err instanceof sdk.AuthenticationError)
    assert.ok(!String(err).includes(bad))
    assert.ok(!String(err).includes(API_KEY))
    return true
  })
})

test('unknown sandbox id', TEST_OPTS, async () => {
  await assert.rejects(Sandbox.connect('doesnotexist0000000000'), sdk.NotFoundError)
})

test('unreachable domain fails fast', TEST_OPTS, async () => {
  const t0 = Date.now()
  await assert.rejects(
    Sandbox.create(TEMPLATE, {
      domain: 'unreachable.invalid',
      timeoutMs: 60_000,
      requestTimeoutMs: 5_000,
    }),
    (err) => {
      assert.ok(!String(err).includes(API_KEY))
      return true
    }
  )
  assert.ok(Date.now() - t0 < 60_000)
})

test('concurrent sandboxes', TEST_OPTS, async () => {
  const out = await Promise.all(
    Array.from({ length: MAX_CONCURRENT }, async (_, i) => {
      const sbx = await Sandbox.create(TEMPLATE, {
        timeoutMs: SANDBOX_TIMEOUT_MS,
        metadata: { run: RUN_TAG },
      })
      try {
        return (await sbx.commands.run(`echo n${i}`)).stdout.trim()
      } finally {
        await sbx.kill()
      }
    })
  )
  assert.deepEqual(
    out,
    Array.from({ length: MAX_CONCURRENT }, (_, i) => `n${i}`)
  )
})
