import type { Coordinates } from '../types/venue'

const EARTH_RADIUS_METERS = 6371000

const CARDINALS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI
}

export function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360
}

export function shortestAngleDelta(current: number, target: number): number {
  return ((((target - current) % 360) + 540) % 360) - 180
}

export function calculateDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat)
  const dLon = toRadians(b.lon - a.lon)
  const lat1 = toRadians(a.lat)
  const lat2 = toRadians(b.lat)

  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return EARTH_RADIUS_METERS * c
}

export function calculateBearingDegrees(from: Coordinates, to: Coordinates): number {
  const lat1 = toRadians(from.lat)
  const lat2 = toRadians(to.lat)
  const dLon = toRadians(to.lon - from.lon)

  const y = Math.sin(dLon) * Math.cos(lat2)
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon)

  return normalizeDegrees(toDegrees(Math.atan2(y, x)))
}

export function getCardinalDirection(degrees: number): string {
  const normalized = normalizeDegrees(degrees)
  const index = Math.round(normalized / 22.5) % 16
  return CARDINALS[index]
}

export function formatMetricDistance(meters: number): {
  value: string
  unit: string
  compact: string
} {
  if (meters < 1000) {
    const rounded = Math.round(meters)
    return {
      value: String(rounded),
      unit: 'm',
      compact: `${rounded}m`,
    }
  }
  const km = (meters / 1000).toFixed(1)
  return {
    value: km,
    unit: 'km',
    compact: `${km}km`,
  }
}

export function formatWalkEstimate(meters: number): {
  minutes: number
  tagline: string
} {
  const minutes = Math.max(1, Math.round(meters / 80))

  if (meters < 150) {
    return { minutes, tagline: 'Stumbling distance!' }
  }
  if (meters <= 600) {
    return { minutes, tagline: 'Easy stroll' }
  }
  if (meters <= 1200) {
    return { minutes, tagline: 'Earn your drink!' }
  }
  return { minutes, tagline: 'Might want a ride' }
}

export function buildGoogleMapsUrl(name: string, lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}+${lat},${lng}`
}
