import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CLIENT_CACHE_TTL_MS,
  REFETCH_DISTANCE_METERS,
  fetchNearbyPlaces,
} from '../services/nearby'
import type {
  ApiNearbyCategory,
  Coordinates,
  EvaluatedVenue,
  NearbyApiVenue,
  VenueCategory,
} from '../types/venue'
import { calculateBearingDegrees, calculateDistanceMeters } from '../utils/geo'

interface CategoryCacheEntry {
  origin: Coordinates
  fetchedAt: number
  places: NearbyApiVenue[]
}

export interface UseVenuesResult {
  venues: EvaluatedVenue[]
  isLoading: boolean
  error: string | null
  refresh: () => void
}

function toApiCategory(category: VenueCategory): ApiNearbyCategory {
  return category === 'bars' ? 'bar' : 'store'
}

export function useVenues(
  coords: Coordinates | null,
  category: VenueCategory,
): UseVenuesResult {
  const [placesByCategory, setPlacesByCategory] = useState<
    Record<VenueCategory, NearbyApiVenue[]>
  >({
    bars: [],
    stores: [],
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshNonce, setRefreshNonce] = useState(0)

  const cacheRef = useRef<Record<VenueCategory, CategoryCacheEntry | null>>({
    bars: null,
    stores: null,
  })
  const forceFetchRef = useRef(false)

  const refresh = useCallback(() => {
    forceFetchRef.current = true
    setRefreshNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!coords) return

    const cached = cacheRef.current[category]
    const now = Date.now()
    const expired = !cached || now - cached.fetchedAt > CLIENT_CACHE_TTL_MS
    const movedTooFar =
      !cached || calculateDistanceMeters(cached.origin, coords) > REFETCH_DISTANCE_METERS

    if (!forceFetchRef.current && !expired && !movedTooFar) {
      return
    }

    forceFetchRef.current = false
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    fetchNearbyPlaces(coords, toApiCategory(category), controller.signal)
      .then((places) => {
        cacheRef.current[category] = {
          origin: coords,
          fetchedAt: Date.now(),
          places,
        }
        setPlacesByCategory((prev) => ({
          ...prev,
          [category]: places,
        }))
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        const message =
          err instanceof Error ? err.message : 'Unable to load nearby places.'
        setError(message)
        setIsLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [coords, category, refreshNonce])

  const venues = useMemo(() => {
    if (!coords) return []

    const list = placesByCategory[category]
    const evaluated: EvaluatedVenue[] = []

    for (const place of list) {
      const targetCoords: Coordinates = { lat: place.lat, lon: place.lng }
      evaluated.push({
        ...place,
        category,
        distanceMeters: calculateDistanceMeters(coords, targetCoords),
        bearingDegrees: calculateBearingDegrees(coords, targetCoords),
      })
    }

    evaluated.sort((a, b) => a.distanceMeters - b.distanceMeters)
    return evaluated
  }, [coords, category, placesByCategory])

  return {
    venues,
    isLoading,
    error,
    refresh,
  }
}
