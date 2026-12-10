export type VenueCategory = 'bars' | 'stores'

export type ApiNearbyCategory = 'bar' | 'store'

export type DataSourceLabel = 'Google Maps' | 'OpenStreetMap' | 'None'

export interface Coordinates {
  lat: number
  lon: number
}

export interface NearbyApiVenue {
  id: string
  name: string
  lat: number
  lng: number
  rating: string
  statusText: string
}

export interface NearbyApiResult {
  source: DataSourceLabel
  count: number
  venues: NearbyApiVenue[]
}

export interface EvaluatedVenue extends NearbyApiVenue {
  category: VenueCategory
  distanceMeters: number
  bearingDegrees: number
}
