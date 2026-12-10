import { useCallback, useEffect, useState } from 'react'
import { normalizeDegrees } from '../utils/geo'

interface WebkitDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export interface CompassHeadingState {
  heading: number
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

function extractHeading(event: WebkitDeviceOrientationEvent): number | null {
  if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading)) {
    return normalizeDegrees(event.webkitCompassHeading)
  }
  if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
    return normalizeDegrees(360 - event.alpha + getScreenOrientationAngle())
  }
  return null
}

function needsIOSPermission(): boolean {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    return false
  }
  const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission
  return typeof ctor.requestPermission === 'function'
}

export function useCompassHeading(): CompassHeadingState {
  const [sensorHeading, setSensorHeading] = useState<number | null>(null)
  const [requiresPermission, setRequiresPermission] = useState<boolean>(() => needsIOSPermission())
  const [permissionDenied, setPermissionDenied] = useState(false)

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

    let usingAbsolute = false

    const handleAbsolute = (event: Event) => {
      const heading = extractHeading(event as WebkitDeviceOrientationEvent)
      if (heading === null) return
      usingAbsolute = true
      setSensorHeading(heading)
    }

    const handleStandard = (event: Event) => {
      if (usingAbsolute) return
      const heading = extractHeading(event as WebkitDeviceOrientationEvent)
      if (heading === null) return
      setSensorHeading(heading)
    }

    window.addEventListener('deviceorientationabsolute', handleAbsolute, true)
    window.addEventListener('deviceorientation', handleStandard, true)

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleAbsolute, true)
      window.removeEventListener('deviceorientation', handleStandard, true)
    }
  }, [requiresPermission])

  return {
    heading: sensorHeading ?? 0,
    hasSensor: sensorHeading !== null,
    requiresPermission,
    permissionDenied,
    requestPermission,
  }
}
