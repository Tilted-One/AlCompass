import type { CachedVenueData, Coordinates, RawVenue, VenueCategory } from '../types/venue'

export const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter'
export const SEARCH_RADIUS_METERS = 2500
export const REFETCH_DISTANCE_METERS = 150
const CACHE_STORAGE_KEY = 'alcompass_venues_v1'

interface OverpassElement {
  type: 'node' | 'way'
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

const BAR_TAGS = new Set(['bar', 'pub', 'biergarten'])
const STORE_TAGS = new Set(['alcohol', 'wine', 'beverages'])

function classifyVenue(tags: Record<string, string>): {
  category: VenueCategory
  kind: string
} | null {
  const amenity = tags.amenity
  if (amenity && BAR_TAGS.has(amenity)) {
    return { category: 'bars', kind: amenity }
  }
  const shop = tags.shop
  if (shop && STORE_TAGS.has(shop)) {
    return { category: 'stores', kind: shop }
  }
  return null
}

function fallbackVenueName(category: VenueCategory, kind: string): string {
  if (category === 'bars') {
    if (kind === 'pub') return 'Local Pub'
    if (kind === 'biergarten') return 'Local Biergarten'
    return 'Local Bar'
  }
  if (kind === 'wine') return 'Wine Shop'
  if (kind === 'beverages') return 'Beverage Store'
  return 'Bottle Shop'
}

export function buildOverpassQuery(coords: Coordinates): string {
  const { lat, lon } = coords
  return `[out:json][timeout:25];
(
  node["amenity"~"^(bar|pub|biergarten)$"](around:${SEARCH_RADIUS_METERS},${lat},${lon});
  way["amenity"~"^(bar|pub|biergarten)$"](around:${SEARCH_RADIUS_METERS},${lat},${lon});
  node["shop"~"^(alcohol|wine|beverages)$"](around:${SEARCH_RADIUS_METERS},${lat},${lon});
  way["shop"~"^(alcohol|wine|beverages)$"](around:${SEARCH_RADIUS_METERS},${lat},${lon});
);
out center;`
}

export async function fetchNearbyVenues(
  coords: Coordinates,
  signal?: AbortSignal,
): Promise<RawVenue[]> {
  const query = buildOverpassQuery(coords)
  const body = new URLSearchParams({ data: query })

  const response = await fetch(OVERPASS_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: body.toString(),
    signal,
  })

  if (!response.ok) {
    throw new Error(`Overpass request failed (${response.status})`)
  }

  const payload = (await response.json()) as OverpassResponse
  const elements = payload.elements ?? []
  const seen = new Set<string>()
  const venues: RawVenue[] = []

  for (const el of elements) {
    const tags = el.tags
    if (!tags) continue

    const classification = classifyVenue(tags)
    if (!classification) continue

    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    if (typeof lat !== 'number' || typeof lon !== 'number') continue

    const uid = `${el.type}:${el.id}`
    if (seen.has(uid)) continue
    seen.add(uid)

    const name =
      tags.name?.trim() ||
      tags['name:en']?.trim() ||
      tags.brand?.trim() ||
      fallbackVenueName(classification.category, classification.kind)

    venues.push({
      id: uid,
      name,
      category: classification.category,
      lat,
      lon,
      openingHours: tags.opening_hours,
      kind: classification.kind,
    })
  }

  return venues
}

export function loadCachedVenues(): CachedVenueData | null {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedVenueData
    if (
      !parsed ||
      typeof parsed.origin?.lat !== 'number' ||
      typeof parsed.origin?.lon !== 'number' ||
      !Array.isArray(parsed.venues)
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function saveCachedVenues(data: CachedVenueData): void {
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(data))
  } catch {
    return
  }
}
