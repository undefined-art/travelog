export interface Pal {
  dark: boolean
  bg: string; land: string; forest: string; grass: string; farm: string; ice: string; sand: string; wet: string
  park: string; urban: string; water: string; road: string; roadMajor: string; roadMotor: string; building: string
  label: string; halo: string; acc: string; routes: string
  fog: string; mist: string // fog veil colour (nearly opaque) and the speck colour of its grain
}

export const DARK: Pal = {
  dark: true, bg: '#0b0f14', land: '#1a1f27', forest: '#17261f', grass: '#1a2420', farm: '#1c2228', ice: '#262d36', sand: '#272620', wet: '#16252a',
  park: '#1a2a21', urban: '#20262f', water: '#0b0f14', road: '#2a313b', roadMajor: '#3b4553', roadMotor: '#6d5528', building: '#232a34',
  label: '#cbd3de', halo: '#0b0f14', acc: '#ffb454', routes: '#ffffff', fog: 'rgba(6,8,12,.94)', mist: '#cfd8e6',
}

// Light: warm paper instead of white, and a mid-tone warm fog (dark enough to really hide, not a bright film).
export const LIGHT: Pal = {
  dark: false, bg: '#c9d3d9', land: '#e1dccf', forest: '#cdd5b9', grass: '#d9dec5', farm: '#e6e0cc', ice: '#eef0ef', sand: '#eadfbd', wet: '#cbd7cb',
  park: '#d2dbbb', urban: '#d9d2c3', water: '#c9d3d9', road: '#f4f0e7', roadMajor: '#efe1c4', roadMotor: '#e2b36f', building: '#cfc8b9',
  label: '#3a352c', halo: '#ece7db', acc: '#d9822b', routes: '#4a3a22', fog: 'rgba(172,162,146,.94)', mist: '#f4ecdf',
}
