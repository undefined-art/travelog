export interface Visit {
  id: string
  lat: number
  lng: number
  country: string
  city: string
  date: string
  note: string
  trip?: string
  photos: string[] // photo record ids
  updated?: number // last edit, ms; newer wins on import
}
