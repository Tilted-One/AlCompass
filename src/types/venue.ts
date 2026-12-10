export type VenueCategory = 'bars' | 'stores'

export type ApiNearbyCategory = 'bar' | 'store'

export interface Coordinates {
  lat: number
  lon: number
}

export interface NearbyApiVenue {
  id: string
  name: string
  lat: number
  lng: number
  rating: number | null
  statusText: string
}

export interface EvaluatedVenue extends NearbyApiVenue {
  category: VenueCategory
  distanceMeters: number
  bearingDegrees: number
}
