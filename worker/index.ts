import { handleNearbyQuery, type CacheAdapter } from './nearby.ts'

interface WorkerExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void
}

function getEdgeCache(): CacheAdapter | undefined {
  if (typeof caches !== 'undefined' && 'default' in caches) {
    return (caches as unknown as { default: CacheAdapter }).default
  }
  return undefined
}

export default {
  async fetch(
    request: Request,
    _env: Record<string, unknown>,
    ctx: WorkerExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      })
    }

    if (url.pathname !== '/api/nearby') {
      return new Response(
        JSON.stringify({ source: 'None', count: 0, venues: [], error: 'Not found' }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    if (request.method !== 'GET') {
      return new Response(
        JSON.stringify({ source: 'None', count: 0, venues: [], error: 'Method not allowed' }),
        {
          status: 405,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }

    const result = await handleNearbyQuery({
      url,
      cache: getEdgeCache(),
      waitUntil: (promise: Promise<unknown>) => ctx.waitUntil(promise),
    })

    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': result.status === 200 ? 'public, max-age=900' : 'no-store',
        'X-Cache-Status': result.cacheHeader,
      },
    })
  },
}
