import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { normalizeDegrees } from '../utils/geo'

interface WebkitDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export interface CompassHeadingState {
  rawHeadingRef: MutableRefObject<number | null>
  hasSensor: boolean
  requiresPermission: boolean
  permissionDenied: boolean
  requestPermission: () => Promise<void>
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle
  }
  return 0
}

function needsIOSPermission(): boolean {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    return false
  }
  const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission
  return typeof ctor.requestPermission === 'function'
}

export function useCompassHeading(): CompassHeadingState {
  const rawHeadingRef = useRef<number | null>(null)
  const hasSensorRef = useRef(false)
  const [hasSensor, setHasSensor] = useState(false)
  const [requiresPermission, setRequiresPermission] = useState<boolean>(() => needsIOSPermission())
  const [permissionDenied, setPermissionDenied] = useState(false)

  const markSensorActive = useCallback((heading: number) => {
    rawHeadingRef.current = heading
    if (!hasSensorRef.current) {
      hasSensorRef.current = true
      setHasSensor(true)
    }
  }, [])

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return
    }
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission
    if (typeof ctor.requestPermission !== 'function') {
      setRequiresPermission(false)
      return
    }
    try {
      const result = await ctor.requestPermission()
      if (result === 'granted') {
        setRequiresPermission(false)
        setPermissionDenied(false)
      } else {
        setRequiresPermission(false)
        setPermissionDenied(true)
      }
    } catch {
      setRequiresPermission(false)
      setPermissionDenied(true)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || requiresPermission) return

    const isIOS = needsIOSPermission()
    let absoluteActive = false
    let fallbackAttached = false

    const handleAbsolute = (event: Event) => {
      const e = event as DeviceOrientationEvent
      if (e.absolute !== true || typeof e.alpha !== 'number' || Number.isNaN(e.alpha)) {
        return
      }
      absoluteActive = true
      const screenAngle = getScreenOrientationAngle()
      const heading = normalizeDegrees(360 - e.alpha + screenAngle)
      markSensorActive(heading)
    }

    const handleFallback = (event: Event) => {
      if (absoluteActive) return
      const e = event as WebkitDeviceOrientationEvent
      if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
        markSensorActive(normalizeDegrees(e.webkitCompassHeading))
        return
      }
      if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
        const screenAngle = getScreenOrientationAngle()
        const heading = normalizeDegrees(360 - e.alpha + screenAngle)
        markSensorActive(heading)
      }
    }

    if (isIOS) {
      fallbackAttached = true
      window.addEventListener('deviceorientation', handleFallback, true)
      return () => {
        window.removeEventListener('deviceorientation', handleFallback, true)
      }
    }

    window.addEventListener('deviceorientationabsolute', handleAbsolute, true)

    const fallbackTimer = window.setTimeout(() => {
      if (!absoluteActive && !fallbackAttached) {
        fallbackAttached = true
        window.addEventListener('deviceorientation', handleFallback, true)
      }
    }, 1000)

    return () => {
      window.clearTimeout(fallbackTimer)
      window.removeEventListener('deviceorientationabsolute', handleAbsolute, true)
      if (fallbackAttached) {
        window.removeEventListener('deviceorientation', handleFallback, true)
      }
    }
  }, [requiresPermission, markSensorActive])

  return {
    rawHeadingRef,
    hasSensor,
    requiresPermission,
    permissionDenied,
    requestPermission,
  }
}
