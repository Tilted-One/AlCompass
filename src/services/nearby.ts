import type { ApiNearbyCategory, Coordinates, NearbyApiVenue } from '../types/venue'

export const REFETCH_DISTANCE_METERS = 150
export const CLIENT_CACHE_TTL_MS = 15 * 60 * 1000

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

  const payload = (await response.json()) as NearbyApiVenue[] | { error?: string }

  if (!response.ok) {
    const message =
      !Array.isArray(payload) && payload.error
        ? payload.error
        : `Nearby request failed (${response.status})`
    throw new Error(message)
  }

  return Array.isArray(payload) ? payload : []
}
