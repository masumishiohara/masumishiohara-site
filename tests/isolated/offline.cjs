// Preload only in the disposable local build. Never query Sanity or the public site.
if (process.env.VISUAL_LAB !== 'isolated-test' || process.env.VERCEL) throw Error('Lab only')
const original = global.fetch
global.fetch = async (input, options) => {
  const url = new URL(input.url || input)
  if (url.hostname === '2jvxj72p.api.sanity.io' && url.pathname.includes('/data/query/production')) {
    console.log('Isolated build fixture: empty works')
    return Response.json({result: [], ms: 0})
  }
  if (['localhost', '127.0.0.1'].includes(url.hostname)) return original(input, options)
  throw Error('Offline build')
}
