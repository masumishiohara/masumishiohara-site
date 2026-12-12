// Run with an isolated NODE_PATH. All SDK transport is replaced before loading it.
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
assert.equal(process.env.VISUAL_LAB, 'isolated-test')
assert.notEqual(process.env.NODE_ENV, 'production')
assert(!Object.keys(process.env).some(k => /^(VERCEL|BLOB)_|^VERCEL$/.test(k)))
const auth = { storeId: 'store_mockonly', oidcToken: 'not-a-real-credential' }
const path = 'obj-' + randomBytes(24).toString('hex')
const bytes = randomBytes(128)
const calls = []
require("node:net").Socket.prototype.connect = () => { throw Error("Network forbidden") }
global.fetch = async (input, init) => {
  const url = new URL(input)
  const h = new Headers(init.headers)
  const method = init.method
  calls.push(method)
  assert.equal(h.get('authorization'), 'Bearer ' + auth.oidcToken)
  if (method === 'GET') {
    assert.equal(url.hostname, 'mockonly.private.blob.vercel-storage.com')
    assert.equal(url.pathname, '/' + path)
    assert.equal(url.searchParams.get('cache'), '0')
    return new Response(bytes, {headers: {etag: 'fixture'}})
  }
  assert.equal(h.get('x-vercel-blob-store-id'), 'mockonly')
  if (method === 'PUT') {
    assert.equal(h.get('x-vercel-blob-access'), 'private')
    assert.equal(h.get('x-allow-overwrite'), '0')
    assert.equal(h.get('x-add-random-suffix'), '0')
    assert.equal(url.searchParams.get('pathname'), path)
    assert.deepEqual(Buffer.from(init.body), bytes)
    return Response.json({pathname: path, etag: 'fixture', url: 'https://mock.invalid/' + path})
  }
  assert.equal(method, 'POST')
  assert.equal(url.pathname, '/api/blob/delete')
  assert.equal(h.get('x-if-match'), 'fixture')
  assert.deepEqual(JSON.parse(init.body), {urls: [path]})
  return Response.json({})
}
require("node:module").createRequire(require.resolve("@vercel/blob"))("undici").fetch = global.fetch
process.env.VERCEL_BLOB_RETRIES = "0"
const { put, get, del } = require('@vercel/blob')
async function check() {
  await assert.rejects(get(path, {access: 'private', oidcToken: auth.oidcToken}), /storeId/)
  assert.equal(calls.length, 0)
  const saved = await put(path, bytes, {...auth, access: 'private', addRandomSuffix: false,
    allowOverwrite: false, contentType: 'application/octet-stream'})
  assert.equal(saved.pathname, path)
  const result = await get(path, {...auth, access: 'private', useCache: false})
  assert.deepEqual(Buffer.from(await new Response(result.stream).arrayBuffer()), bytes)
  await del(path, {...auth, ifMatch: result.blob.etag})
  assert.deepEqual(calls, ['PUT', 'GET', 'POST'])
  console.log('SDK private put/get/conditional delete OK (mock fetch)')
}
check().catch(error => { console.error(error); process.exitCode = 1 })
