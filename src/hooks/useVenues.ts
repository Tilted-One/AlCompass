import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  REFETCH_DISTANCE_METERS,
  fetchNearbyVenues,
  loadCachedVenues,
  saveCachedVenues,
} from '../services/overpass'
import type { Coordinates, EvaluatedVenue, RawVenue } from '../types/venue'
import { calculateBearingDegrees, calculateDistanceMeters } from '../utils/geo'
import { evaluateOpeningStatus } from '../utils/hours'

export interface UseVenuesResult {
  bars: EvaluatedVenue[]
  stores: EvaluatedVenue[]
  isLoading: boolean
  error: string | null
  lastFetchedAt: number | null
  refresh: () => void
}

export function useVenues(coords: Coordinates | null): UseVenuesResult {
  const initialCache = useMemo(() => loadCachedVenues(), [])
  const [rawVenues, setRawVenues] = useState<RawVenue[]>(() => initialCache?.venues ?? [])
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(
    () => initialCache?.fetchedAt ?? null,
  )
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nowTick, setNowTick] = useState(() => Date.now())
  const [refreshNonce, setRefreshNonce] = useState(0)

  const fetchedOriginRef = useRef<Coordinates | null>(initialCache?.origin ?? null)
  const forceFetchRef = useRef(false)

  const refresh = useCallback(() => {
    forceFetchRef.current = true
    setRefreshNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowTick(Date.now())
    }, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!coords) return

    const lastOrigin = fetchedOriginRef.current
    const movedEnough =
      !lastOrigin || calculateDistanceMeters(lastOrigin, coords) > REFETCH_DISTANCE_METERS
    const shouldFetch = forceFetchRef.current || movedEnough

    if (!shouldFetch) return

    forceFetchRef.current = false
    const controller = new AbortController()
    setIsLoading(true)
    setError(null)

    fetchNearbyVenues(coords, controller.signal)
      .then((venues) => {
        const fetchedAt = Date.now()
        fetchedOriginRef.current = coords
        setRawVenues(venues)
        setLastFetchedAt(fetchedAt)
        setNowTick(fetchedAt)
        setIsLoading(false)
        saveCachedVenues({
          origin: coords,
          fetchedAt,
          venues,
        })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        const message =
          err instanceof Error ? err.message : 'Unable to reach OpenStreetMap Overpass API.'
        setError(message)
        setIsLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [coords, refreshNonce])

  const { bars, stores } = useMemo(() => {
    if (!coords) {
      return { bars: [], stores: [] }
    }

    const now = new Date(nowTick)
    const evaluatedBars: EvaluatedVenue[] = []
    const evaluatedStores: EvaluatedVenue[] = []

    for (const venue of rawVenues) {
      const opening = evaluateOpeningStatus(venue.openingHours, venue.lat, venue.lon, now)
      if (!opening.isOpen) continue

      const venueCoords: Coordinates = { lat: venue.lat, lon: venue.lon }
      const distanceMeters = calculateDistanceMeters(coords, venueCoords)
      const bearingDegrees = calculateBearingDegrees(coords, venueCoords)

      const item: EvaluatedVenue = {
        ...venue,
        distanceMeters,
        bearingDegrees,
        statusText: opening.statusText,
      }

      if (venue.category === 'bars') {
        evaluatedBars.push(item)
      } else {
        evaluatedStores.push(item)
      }
    }

    evaluatedBars.sort((a, b) => a.distanceMeters - b.distanceMeters)
    evaluatedStores.sort((a, b) => a.distanceMeters - b.distanceMeters)

    return {
      bars: evaluatedBars,
      stores: evaluatedStores,
    }
  }, [coords, rawVenues, nowTick])

  return {
    bars,
    stores,
    isLoading,
    error,
    lastFetchedAt,
    refresh,
  }
}
