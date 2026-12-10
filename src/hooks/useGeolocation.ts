import { useCallback, useEffect, useRef, useState } from 'react'
import type { Coordinates } from '../types/venue'

export interface GeolocationState {
  coords: Coordinates | null
  accuracy: number | null
  error: string | null
  isLocating: boolean
  needsUserAction: boolean
  start: () => void
  retry: () => void
}

const FAST_FIX_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 8000,
  maximumAge: 60000,
}

const HIGH_ACCURACY_WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 5000,
}

const FALLBACK_WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 10000,
  maximumAge: 30000,
}

function mapGeolocationError(code: number): string {
  if (code === 1) {
    return 'Location access denied. Allow location access in your browser settings.'
  }
  if (code === 2) {
    return 'Location unavailable. Make sure device GPS/Location services are enabled.'
  }
  return 'Location request timed out. Move near a window or outdoors and try again.'
}

const hasGeolocationSupport = typeof navigator !== 'undefined' && 'geolocation' in navigator

export function useGeolocation(): GeolocationState {
  const [coords, setCoords] = useState<Coordinates | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(() =>
    hasGeolocationSupport ? null : 'Geolocation is not supported by this browser.',
  )
  const [isLocating, setIsLocating] = useState(false)
  const [needsUserAction, setNeedsUserAction] = useState(() => hasGeolocationSupport)

  const watchIdRef = useRef<number | null>(null)
  const guardTimerRef = useRef<number | null>(null)
  const lastCoordsRef = useRef<Coordinates | null>(null)
  const hasActiveFixRef = useRef(false)
  const hasHighAccuracyRef = useRef(false)
  const runIdRef = useRef(0)

  const clearActiveWatch = useCallback(() => {
    if (watchIdRef.current !== null && hasGeolocationSupport) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
    if (guardTimerRef.current !== null) {
      window.clearTimeout(guardTimerRef.current)
      guardTimerRef.current = null
    }
  }, [])

  const startFlow = useCallback(() => {
    if (!hasGeolocationSupport) {
      setError('Geolocation is not supported by this browser.')
      setIsLocating(false)
      setNeedsUserAction(false)
      return
    }

    clearActiveWatch()
    runIdRef.current += 1
    const currentRunId = runIdRef.current

    hasHighAccuracyRef.current = false
    setNeedsUserAction(false)
    setError(null)
    setIsLocating(!hasActiveFixRef.current)

    let stage1Finished = false
    let stage2Failed = false

    const applyFix = (position: GeolocationPosition, isHighAccuracy: boolean) => {
      if (runIdRef.current !== currentRunId) return
      if (!isHighAccuracy && hasHighAccuracyRef.current) return
      if (isHighAccuracy) {
        hasHighAccuracyRef.current = true
      }
      hasActiveFixRef.current = true
      if (guardTimerRef.current !== null) {
        window.clearTimeout(guardTimerRef.current)
        guardTimerRef.current = null
      }
      const nextLat = position.coords.latitude
      const nextLon = position.coords.longitude
      const prev = lastCoordsRef.current
      if (!prev || prev.lat !== nextLat || prev.lon !== nextLon) {
        const nextCoords = { lat: nextLat, lon: nextLon }
        lastCoordsRef.current = nextCoords
        setCoords(nextCoords)
      }
      setAccuracy(position.coords.accuracy)
      setError(null)
      setIsLocating(false)
    }

    const startFallbackWatch = () => {
      if (runIdRef.current !== currentRunId) return
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          applyFix(position, false)
        },
        (geoError) => {
          if (runIdRef.current !== currentRunId) return
          if (geoError.code === 1) {
            clearActiveWatch()
            setError(mapGeolocationError(1))
            setIsLocating(false)
            return
          }
          if (!hasActiveFixRef.current) {
            setError(mapGeolocationError(geoError.code))
            setIsLocating(false)
          }
        },
        FALLBACK_WATCH_OPTIONS,
      )
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        stage1Finished = true
        applyFix(position, false)
      },
      (geoError) => {
        if (runIdRef.current !== currentRunId) return
        stage1Finished = true
        if (geoError.code === 1) {
          clearActiveWatch()
          setError(mapGeolocationError(1))
          setIsLocating(false)
          return
        }
        if (!hasActiveFixRef.current && stage2Failed) {
          setError(mapGeolocationError(geoError.code))
          setIsLocating(false)
        }
      },
      FAST_FIX_OPTIONS,
    )

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        applyFix(position, true)
      },
      (geoError) => {
        if (runIdRef.current !== currentRunId) return
        if (geoError.code === 1) {
          clearActiveWatch()
          setError(mapGeolocationError(1))
          setIsLocating(false)
          return
        }

        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current)
          watchIdRef.current = null
        }

        if (hasActiveFixRef.current) {
          startFallbackWatch()
          return
        }

        stage2Failed = true
        if (stage1Finished) {
          setError(mapGeolocationError(geoError.code))
          setIsLocating(false)
        }
      },
      HIGH_ACCURACY_WATCH_OPTIONS,
    )

    guardTimerRef.current = window.setTimeout(() => {
      if (runIdRef.current !== currentRunId) return
      if (!hasActiveFixRef.current) {
        clearActiveWatch()
        setError(mapGeolocationError(3))
        setIsLocating(false)
      }
    }, 16000)
  }, [clearActiveWatch])

  useEffect(() => {
    if (!hasGeolocationSupport) return

    let cancelled = false

    const checkPermission = async () => {
      if (!('permissions' in navigator) || typeof navigator.permissions.query !== 'function') {
        return
      }
      try {
        const status = await navigator.permissions.query({ name: 'geolocation' })
        if (cancelled) return
        if (status.state === 'granted' || status.state === 'denied') {
          startFlow()
        }
      } catch {
        return
      }
    }

    void checkPermission()

    return () => {
      cancelled = true
      clearActiveWatch()
    }
  }, [startFlow, clearActiveWatch])

  return {
    coords,
    accuracy,
    error,
    isLocating,
    needsUserAction,
    start: startFlow,
    retry: startFlow,
  }
}
