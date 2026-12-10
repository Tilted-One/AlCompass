export type VenueCategory = 'bars' | 'stores'

export interface Coordinates {
  lat: number
  lon: number
}

export interface RawVenue {
  id: string
  name: string
  category: VenueCategory
  lat: number
  lon: number
  openingHours?: string
  kind: string
}

export interface EvaluatedVenue extends RawVenue {
  distanceMeters: number
  bearingDegrees: number
  statusText: string
}

export interface CachedVenueData {
  origin: Coordinates
  fetchedAt: number
  venues: RawVenue[]
}
