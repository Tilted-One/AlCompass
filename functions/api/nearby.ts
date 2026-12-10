import { handleNearbyQuery, type CacheAdapter } from '../../worker/nearby.ts'

interface PagesContext {
  request: Request
  waitUntil: (promise: Promise<unknown>) => void
}

function getEdgeCache(): CacheAdapter | undefined {
  if (typeof caches !== 'undefined' && 'default' in caches) {
    return (caches as unknown as { default: CacheAdapter }).default
  }
  return undefined
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url)
  const result = await handleNearbyQuery({
    url,
    cache: getEdgeCache(),
    waitUntil: (promise: Promise<unknown>) => context.waitUntil(promise),
  })

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': result.status === 200 ? 'public, max-age=900' : 'no-store',
      'X-Cache-Status': result.cacheHeader,
      'X-Upstream-Source': result.sourceHeader,
    },
  })
}
