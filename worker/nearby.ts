export type NearbyCategory = 'bar' | 'store'
export type NearbySource = 'Google Maps' | 'OpenStreetMap' | 'None'

export interface NearbyPlace {
  id: string
  name: string
  lat: number
  lng: number
  rating: string
  statusText: string
}

export interface NearbyResponsePayload {
  source: NearbySource
  count: number
  venues: NearbyPlace[]
  error?: string
}

export interface CacheAdapter {
  match: (request: Request) => Promise<Response | undefined>
  put: (request: Request, response: Response) => Promise<void>
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: {
    lat: number
    lon: number
  }
  tags?: Record<string, string>
}

interface OverpassResponse {
  elements?: OverpassElement[]
}

const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const OVERPASS_MIRRORS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
] as const

const OVERPASS_USER_AGENT = 'AlCompass/1.0 (mobile-pwa-compass)'

const OVERPASS_RADIUS_METERS = 4000
const OVERPASS_TIMEOUT_MS = 6000
const GOOGLE_TIMEOUT_MS = 6000
const CACHE_TTL_MS = 15 * 60 * 1000
const CACHE_TTL_SECONDS = 900

const memoryCache = new Map<
  string,
  { expiresAt: number; source: NearbySource; venues: NearbyPlace[] }
>()

function extractSafeString(val: unknown): string {
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (val && typeof val === 'object') {
    if (Array.isArray(val)) {
      for (const item of val) {
        const s = extractSafeString(item)
        if (s) return s
      }
      return ''
    }
    const obj = val as Record<string, unknown>
    if (typeof obj.text === 'string') return obj.text.trim()
    if (typeof obj.name === 'string') return obj.name.trim()
    if (typeof obj.message === 'string') return obj.message.trim()
  }
  return ''
}

function roundCoord(value: number): number {
  return Number(value.toFixed(3))
}

function normalizeWhitespace(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ').trim()
}

function isClosedStatus(statusText: string): boolean {
  return /\bclosed\b/i.test(statusText)
}

function fallbackVenueName(category: NearbyCategory): string {
  return category === 'bar' ? 'Local Bar' : 'Liquor & Wine Store'
}

function extractPlaceListFromMapsJson(root: unknown): unknown[] {
  if (!Array.isArray(root)) return []
  const candidates = [root[64], (root[0] as unknown[] | undefined)?.[1]]
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 0) {
      const hasPlaces = list.some((entry) => Array.isArray(entry) && Array.isArray(entry[1]))
      if (hasPlaces) return list
    }
  }
  return []
}

function parseGooglePlaces(
  rawJsonText: string,
  category: NearbyCategory,
): { parsedCount: number; openPlaces: NearbyPlace[] } {
  const stripped = rawJsonText.replace(/^\)\]\}'\s*/, '')
  const parsed = JSON.parse(stripped) as unknown
  const entries = extractPlaceListFromMapsJson(parsed)

  const openPlaces: NearbyPlace[] = []
  const seen = new Set<string>()
  let parsedCount = 0

  for (const entry of entries) {
    if (!Array.isArray(entry)) continue
    const place = entry[1]
    if (!Array.isArray(place)) continue

    const coords = Array.isArray(place[9]) ? place[9] : null
    const lat = coords && typeof coords[2] === 'number' && Number.isFinite(coords[2]) ? coords[2] : null
    const lng = coords && typeof coords[3] === 'number' && Number.isFinite(coords[3]) ? coords[3] : null
    if (lat === null || lng === null) continue

    const extractedName = normalizeWhitespace(extractSafeString(place[11]))
    if (!extractedName && !place[78] && !place[10]) continue

    parsedCount += 1

    const h203Candidate = (place[203] as unknown[] | undefined)?.[1]
    const h203Slot = Array.isArray(h203Candidate) ? h203Candidate[4] : undefined
    const h34Slot = Array.isArray(place[34]) ? place[34][4] : undefined

    const rawStatus =
      extractSafeString(Array.isArray(h203Slot) ? h203Slot[0] : h203Slot) ||
      extractSafeString(Array.isArray(h34Slot) ? h34Slot[0] : h34Slot)

    const statusText = rawStatus ? normalizeWhitespace(rawStatus) : 'Hours not listed'
    if (isClosedStatus(statusText)) continue

    const id =
      extractSafeString(place[78]) ||
      extractSafeString(place[10]) ||
      `${lat.toFixed(5)},${lng.toFixed(5)}`

    if (seen.has(id)) continue
    seen.add(id)

    const ratingRaw = Array.isArray(place[4]) ? place[4][7] : null
    const rating =
      typeof ratingRaw === 'number' && Number.isFinite(ratingRaw) ? ratingRaw.toFixed(1) : ''

    openPlaces.push({
      id,
      name: extractedName || fallbackVenueName(category),
      lat,
      lng,
      rating,
      statusText,
    })
  }

  return { parsedCount, openPlaces }
}

async function fetchFromGoogleMapsPublic(
  lat: number,
  lng: number,
  category: NearbyCategory,
): Promise<{ parsedCount: number; openPlaces: NearbyPlace[] } | null> {
  const query = category === 'bar' ? 'bars and pubs' : 'liquor store wine shop'
  const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},15z?hl=en`

  const headers = {
    'User-Agent': DESKTOP_USER_AGENT,
    'Accept-Language': 'en-US,en;q=0.9',
  }

  const pageResponse = await fetch(searchUrl, {
    headers,
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  })

  if (!pageResponse.ok) return null
  const html = await pageResponse.text()

  const preloadMatch = html.match(/\/search\?tbm=map[^"']+/)
  if (preloadMatch) {
    const mapUrl = `https://www.google.com${preloadMatch[0].replace(/&amp;/g, '&')}`
    const dataResponse = await fetch(mapUrl, {
      headers,
      signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
    })
    if (dataResponse.ok) {
      const text = await dataResponse.text()
      const parsed = parseGooglePlaces(text, category)
      if (parsed.parsedCount > 0) return parsed
    }
  }

  const stateMatch = html.match(/window\.APP_INITIALIZATION_STATE=(\[[\s\S]*?\]);window\.APP_FLAGS/)
  if (stateMatch) {
    const state = JSON.parse(stateMatch[1]) as unknown[]
    const embedded = (state[3] as unknown[] | undefined)?.[2]
    if (typeof embedded === 'string') {
      const parsed = parseGooglePlaces(embedded, category)
      if (parsed.parsedCount > 0) return parsed
    }
  }

  return null
}

function buildOverpassQuery(lat: number, lng: number, category: NearbyCategory): string {
  const filter =
    category === 'bar'
      ? `nwr["amenity"~"^(bar|pub|biergarten)$"](around:${OVERPASS_RADIUS_METERS},${lat},${lng});`
      : `nwr["shop"~"^(alcohol|wine|beverages)$"](around:${OVERPASS_RADIUS_METERS},${lat},${lng});`

  return `[out:json][timeout:10];
(
  ${filter}
);
out center;`
}

function fallbackOverpassName(category: NearbyCategory, tags: Record<string, unknown>): string {
  if (category === 'bar') {
    if (tags.amenity === 'pub') return 'Local Pub'
    if (tags.amenity === 'biergarten') return 'Local Biergarten'
    return 'Local Bar'
  }
  if (tags.shop === 'wine') return 'Wine Shop'
  if (tags.shop === 'beverages') return 'Beverage Store'
  return 'Liquor & Wine Store'
}

async function fetchFromOverpassMirrors(
  lat: number,
  lng: number,
  category: NearbyCategory,
): Promise<NearbyPlace[]> {
  const query = buildOverpassQuery(lat, lng, category)
  const body = new URLSearchParams({ data: query }).toString()

  let lastError: Error | null = null

  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': OVERPASS_USER_AGENT,
        },
        body,
        signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
      })

      if (!response.ok) {
        lastError = new Error(`Overpass mirror returned ${response.status}`)
        continue
      }

      const text = await response.text()
      let payload: OverpassResponse & { error?: unknown; remark?: unknown }
      try {
        payload = JSON.parse(text) as OverpassResponse & { error?: unknown; remark?: unknown }
      } catch {
        lastError = new Error(text.slice(0, 120) || 'Invalid Overpass response')
        continue
      }

      if (payload.error || payload.remark || !Array.isArray(payload.elements)) {
        const msg = extractSafeString(payload.error) || extractSafeString(payload.remark)
        lastError = new Error(msg || 'Overpass mirror returned no elements')
        continue
      }

      const elements = payload.elements
      const places: NearbyPlace[] = []
      const seen = new Set<string>()

      for (const el of elements) {
        const tags = el.tags
        if (!tags || typeof tags !== 'object') continue

        const elLat = el.lat ?? el.center?.lat
        const elLng = el.lon ?? el.center?.lon
        if (
          typeof elLat !== 'number' ||
          typeof elLng !== 'number' ||
          !Number.isFinite(elLat) ||
          !Number.isFinite(elLng)
        ) {
          continue
        }

        const id = `${String(el.type)}:${String(el.id)}`
        if (seen.has(id)) continue
        seen.add(id)

        const name =
          extractSafeString(tags.name) ||
          extractSafeString(tags['name:en']) ||
          extractSafeString(tags.brand) ||
          fallbackOverpassName(category, tags)

        const hours = extractSafeString(tags.opening_hours)
        const statusText = hours
          ? hours === '24/7'
            ? 'Open 24 hours'
            : `Hours: ${hours}`
          : 'Hours not listed'

        places.push({
          id,
          name,
          lat: elLat,
          lng: elLng,
          rating: '',
          statusText,
        })
      }

      return places
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err))
    }
  }

  throw lastError ?? new Error('All Overpass mirrors failed')
}

function buildCacheRequest(origin: string, key: string): Request {
  return new Request(`${origin}/__cache/nearby/v2/${encodeURIComponent(key)}`, {
    method: 'GET',
  })
}

export async function handleNearbyQuery(params: {
  url: URL
  cache?: CacheAdapter
  waitUntil?: (promise: Promise<unknown>) => void
}): Promise<{
  status: number
  body: NearbyResponsePayload
  cacheHeader: string
}> {
  const latRaw = params.url.searchParams.get('lat')
  const lngRaw = params.url.searchParams.get('lng')
  const categoryRaw = params.url.searchParams.get('category')

  const lat = latRaw !== null ? Number(latRaw) : Number.NaN
  const lng = lngRaw !== null ? Number(lngRaw) : Number.NaN

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return {
      status: 400,
      body: {
        source: 'None',
        count: 0,
        venues: [],
        error: 'Invalid lat parameter.',
      },
      cacheHeader: 'BYPASS',
    }
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return {
      status: 400,
      body: {
        source: 'None',
        count: 0,
        venues: [],
        error: 'Invalid lng parameter.',
      },
      cacheHeader: 'BYPASS',
    }
  }
  if (categoryRaw !== 'bar' && categoryRaw !== 'store') {
    return {
      status: 400,
      body: {
        source: 'None',
        count: 0,
        venues: [],
        error: 'Invalid category parameter. Expected bar or store.',
      },
      cacheHeader: 'BYPASS',
    }
  }

  const roundedLat = roundCoord(lat)
  const roundedLng = roundCoord(lng)
  const cacheKey = `${roundedLat.toFixed(3)}:${roundedLng.toFixed(3)}:${categoryRaw}`
  const now = Date.now()

  const memoryEntry = memoryCache.get(cacheKey)
  if (memoryEntry && memoryEntry.expiresAt > now) {
    return {
      status: 200,
      body: {
        source: memoryEntry.source,
        count: memoryEntry.venues.length,
        venues: memoryEntry.venues,
      },
      cacheHeader: 'HIT-MEMORY',
    }
  }

  const cacheRequest = buildCacheRequest(params.url.origin, cacheKey)
  if (params.cache) {
    const cachedResponse = await params.cache.match(cacheRequest)
    if (cachedResponse) {
      const cachedPayload = (await cachedResponse.json()) as NearbyResponsePayload
      memoryCache.set(cacheKey, {
        expiresAt: now + CACHE_TTL_MS,
        source: cachedPayload.source,
        venues: cachedPayload.venues,
      })
      return {
        status: 200,
        body: cachedPayload,
        cacheHeader: 'HIT-EDGE',
      }
    }
  }

  let venues: NearbyPlace[] | null = null
  let source: NearbySource = 'Google Maps'

  try {
    const googleResult = await fetchFromGoogleMapsPublic(roundedLat, roundedLng, categoryRaw)
    if (googleResult && googleResult.parsedCount > 0) {
      venues = googleResult.openPlaces
    }
  } catch {
    venues = null
  }

  if (venues === null) {
    try {
      venues = await fetchFromOverpassMirrors(roundedLat, roundedLng, categoryRaw)
      source = 'OpenStreetMap'
    } catch (err: unknown) {
      const errMessage =
        err instanceof Error
          ? err.message
          : extractSafeString(err) || 'Unable to fetch nearby venues.'
      return {
        status: 502,
        body: {
          source: 'None',
          count: 0,
          venues: [],
          error: errMessage,
        },
        cacheHeader: 'BYPASS',
      }
    }
  }

  const responsePayload: NearbyResponsePayload = {
    source,
    count: venues.length,
    venues,
  }

  memoryCache.set(cacheKey, {
    expiresAt: now + CACHE_TTL_MS,
    source,
    venues,
  })

  if (params.cache) {
    const cacheableResponse = new Response(JSON.stringify(responsePayload), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      },
    })
    const putPromise = params.cache.put(cacheRequest, cacheableResponse)
    if (params.waitUntil) {
      params.waitUntil(putPromise)
    } else {
      await putPromise
    }
  }

  return {
    status: 200,
    body: responsePayload,
    cacheHeader: 'MISS',
  }
}
