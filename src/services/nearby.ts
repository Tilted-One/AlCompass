import type { ApiNearbyCategory, Coordinates, NearbyApiVenue } from '../types/venue'

export const REFETCH_DISTANCE_METERS = 150
export const CLIENT_CACHE_TTL_MS = 15 * 60 * 1000

export function extractSafeString(val: unknown): string {
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>
    if (typeof obj.text === 'string') return obj.text.trim()
    if (typeof obj.name === 'string') return obj.name.trim()
    if (typeof obj.message === 'string') return obj.message.trim()
  }
  return ''
}

export function formatErrorMessage(err: unknown, fallback = 'Unable to load nearby places.'): string {
  if (err instanceof Error) {
    return extractSafeString(err.message) || fallback
  }
  return extractSafeString(err) || fallback
}

function sanitizeVenue(raw: unknown, category: ApiNearbyCategory): NearbyApiVenue | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>

  const lat = typeof item.lat === 'number' && Number.isFinite(item.lat) ? item.lat : null
  const lng = typeof item.lng === 'number' && Number.isFinite(item.lng) ? item.lng : null
  if (lat === null || lng === null) return null

  const fallbackName = category === 'bar' ? 'Local Bar' : 'Liquor & Wine Store'
  const name = extractSafeString(item.name) || fallbackName
  const id = extractSafeString(item.id) || `${lat.toFixed(5)},${lng.toFixed(5)}`
  const statusText = extractSafeString(item.statusText) || 'Hours not listed'
  const rating =
    typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : null

  return {
    id,
    name,
    lat,
    lng,
    rating,
    statusText,
  }
}

export async function fetchNearbyPlaces(
  coords: Coordinates,
  category: ApiNearbyCategory,
  signal?: AbortSignal,
): Promise<NearbyApiVenue[]> {
  const params = new URLSearchParams({
    lat: String(coords.lat),
    lng: String(coords.lon),
    category,
  })

  const response = await fetch(`/api/nearby?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })

  const payload = (await response.json()) as unknown

  if (!response.ok) {
    const rawErr =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>).error
        : null
    const message = extractSafeString(rawErr) || `Nearby request failed (${response.status})`
    throw new Error(message)
  }

  if (!Array.isArray(payload)) return []

  const venues: NearbyApiVenue[] = []
  for (const item of payload) {
    const clean = sanitizeVenue(item, category)
    if (clean) venues.push(clean)
  }
  return venues
}
