import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CLIENT_CACHE_TTL_MS,
  REFETCH_DISTANCE_METERS,
  fetchNearbyPlaces,
  formatErrorMessage,
} from '../services/nearby'
import type {
  ApiNearbyCategory,
  Coordinates,
  DataSourceLabel,
  EvaluatedVenue,
  NearbyApiVenue,
  VenueCategory,
} from '../types/venue'
import { calculateBearingDegrees, calculateDistanceMeters } from '../utils/geo'

export interface UseVenuesResult {
  venues: EvaluatedVenue[]
  source: DataSourceLabel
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
    Record<VenueCategory, { source: DataSourceLabel; venues: NearbyApiVenue[] }>
  >({
    bars: { source: 'None', venues: [] },
    stores: { source: 'None', venues: [] },
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshNonce, setRefreshNonce] = useState(0)

  const lastFetchedCoordsRef = useRef<
    Record<VenueCategory, { lat: number; lng: number } | null>
  >({
    bars: null,
    stores: null,
  })
  const lastFetchedAtRef = useRef<Record<VenueCategory, number>>({
    bars: 0,
    stores: 0,
  })
  const inFlightRef = useRef<{
    category: VenueCategory
    controller: AbortController
  } | null>(null)
  const forceFetchRef = useRef(false)

  const refresh = useCallback(() => {
    forceFetchRef.current = true
    setRefreshNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    return () => {
      inFlightRef.current?.controller.abort()
      inFlightRef.current = null
    }
  }, [])

  const lat = coords?.lat ?? null
  const lon = coords?.lon ?? null

  useEffect(() => {
    if (lat === null || lon === null) return

    const lastOrigin = lastFetchedCoordsRef.current[category]
    const now = Date.now()
    const isManualRefresh = forceFetchRef.current
    const expired = now - lastFetchedAtRef.current[category] > CLIENT_CACHE_TTL_MS
    const movedTooFar =
      lastOrigin === null ||
      calculateDistanceMeters(
        { lat: lastOrigin.lat, lon: lastOrigin.lng },
        { lat, lon },
      ) > REFETCH_DISTANCE_METERS

    if (!isManualRefresh && !expired && !movedTooFar) {
      return
    }

    if (
      inFlightRef.current &&
      inFlightRef.current.category === category &&
      !isManualRefresh
    ) {
      return
    }

    inFlightRef.current?.controller.abort()
    forceFetchRef.current = false

    const controller = new AbortController()
    inFlightRef.current = { category, controller }
    lastFetchedCoordsRef.current[category] = { lat, lng: lon }
    lastFetchedAtRef.current[category] = now

    setIsLoading(true)
    setError(null)

    fetchNearbyPlaces({ lat, lon }, toApiCategory(category), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        if (inFlightRef.current?.controller === controller) {
          inFlightRef.current = null
        }
        setPlacesByCategory((prev) => ({
          ...prev,
          [category]: {
            source: result.source,
            venues: result.venues,
          },
        }))
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        if (inFlightRef.current?.controller === controller) {
          inFlightRef.current = null
        }
        lastFetchedCoordsRef.current[category] = null
        lastFetchedAtRef.current[category] = 0
        setError(formatErrorMessage(err))
        setIsLoading(false)
      })
  }, [lat, lon, category, refreshNonce])

  const venues = useMemo(() => {
    if (lat === null || lon === null) return []

    const userCoords: Coordinates = { lat, lon }
    const list = placesByCategory[category].venues
    const evaluated: EvaluatedVenue[] = []

    for (const place of list) {
      const targetCoords: Coordinates = { lat: place.lat, lon: place.lng }
      evaluated.push({
        ...place,
        category,
        distanceMeters: calculateDistanceMeters(userCoords, targetCoords),
        bearingDegrees: calculateBearingDegrees(userCoords, targetCoords),
      })
    }

    evaluated.sort((a, b) => a.distanceMeters - b.distanceMeters)
    return evaluated
  }, [lat, lon, category, placesByCategory])

  return {
    venues,
    source: placesByCategory[category].source,
    isLoading,
    error,
    refresh,
  }
}
