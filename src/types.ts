export interface Visit {
  id: string
  lat: number
  lng: number
  country: string
  city: string
  date: string // YYYY-MM-DD, local
  note: string
  trip?: string // places sharing a trip are joined by a route line
  photos: string[] // ids of encrypted photo blobs
  updated?: number // ms since epoch of the last edit; the newer copy wins when importing a backup
}
