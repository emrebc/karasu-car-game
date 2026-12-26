// Only visual observations. No name or address is inferred from an image.
// Oblique views establish the street sequence, not individual unit boundaries.
// Building ids below refer to the matched snapshot of public/world/yali.json.
export type FacadeProfile = {
  finish: 'siding' | 'ribbed' | 'plaster' | 'hotel' | 'office' | 'mosque'
  shell: number
  trim: number
  enclosed?: boolean
  fascia?: number
  rollups?: boolean
}

// Doğu Karadeniz Cd, eastbound. boracasli, 10 Nov 2020, Mapillary.
// https://www.mapillary.com/app/?pKey=311060433763507
// https://www.mapillary.com/app/?pKey=2311355438995365
const peachRow: FacadeProfile = {
  finish: 'siding',
  shell: 0xefd6c4,
  trim: 0xb39a87,
  enclosed: true,
  fascia: 0x514440,
  rollups: true,
}
// Across the cross street, stacked enclosed bays and white vertical mouldings.
// https://www.mapillary.com/app/?pKey=177368820948695
// https://www.mapillary.com/app/?pKey=1014719932396626
const corner: FacadeProfile = {
  finish: 'ribbed',
  shell: 0xf2eee6,
  trim: 0xa29992,
  enclosed: true,
  fascia: 0x324969,
}

export const facades = new Map<number, FacadeProfile>([
  // Facing west. boracasli, 4 June 2020; brown and green rendered rows.
  // https://www.mapillary.com/app/?pKey=215582166772228
  // https://www.mapillary.com/app/?pKey=296577055340578
  // Low white seafront structure beyond the terracotta gable.
  // https://www.mapillary.com/app/?pKey=929955491137537
  [-31889, { finish: 'plaster', shell: 0xefece6, trim: 0x886149 }],
  [-21020, { finish: 'ribbed', shell: 0xe4c7a8, trim: 0xb99076, enclosed: true }],
  [-5630, { finish: 'plaster', shell: 0xb4c494, trim: 0x859775, enclosed: true }],
  [992697887, { finish: 'ribbed', shell: 0xe0d2b6, trim: 0xb39b7e, enclosed: true }],
  [-12716, peachRow],
  [-33078, peachRow],
  [-39954, corner],
  [-16815, corner],
  // https://www.mapillary.com/app/?pKey=3856098444513171
  [-69998, { finish: 'plaster', shell: 0xe3c2a7, trim: 0xa87865, fascia: 0x724438 }],
  // Opening photograph, 2021. Upper storeys and shop dimensions remain estimates.
  // https://www.gastronomidergisi.com/haber/little-caesars-sakarya-daki-3-uncu-subesini-karasu-da-acti
  [991193771, { finish: 'plaster', shell: 0xe3ddcf, trim: 0x635449, fascia: 0x29282e, enclosed: true }],
  // https://www.filizfidanoglu.net/sayfa/hakkimizda
  [1308588666, { finish: 'office', shell: 0xcfb7a3, trim: 0x4f4842, fascia: 0xab3136 }],
  // https://www.enuygun.com/otel/detay/koc-hotel-429745/
  [942466046, { finish: 'hotel', shell: 0xe3ceb4, trim: 0x755b4c, fascia: 0x4e3a2e }],
  // https://www.karasuhaberleri.com/ulu-camiine-makyaj
  [279611645, { finish: 'mosque', shell: 0xe9eadc, trim: 0x849171 }],
])

// Illustrative combinations for unrecorded residential finishes. A stable
// choice per property keeps the same palette through every LOD transition.
const finishes = [
  [0xe8d5ba, 0x865741, 0xf5eee1, 'shutters'],
  [0xf1ede6, 0x534944, 0x343a3b, 'screen'],
  [0xd5ded5, 0x49675d, 0xf1f1ec, 'canopy'],
  [0xe7b9a2, 0x9b5846, 0xf6ecde, 'terrace'],
  [0xd9dfdf, 0x3c5b70, 0xe9ece8, 'shutters'],
  [0xefe0bd, 0x826744, 0x4e483f, 'loggia'],
  [0xe5e2db, 0x716256, 0x424545, 'canopy'],
  [0xe4cec0, 0x795c4a, 0xebe1cc, 'screen'],
  [0xe2e4de, 0x555956, 0x343c40, 'loggia'],
  [0xd7cbbc, 0x6c5351, 0xf6efe4, 'terrace'],
  [0xf0dfcf, 0x995746, 0x62392c, 'canopy'],
  [0xebe9de, 0x526552, 0xf1f0e5, 'terrace'],
] as const

export function estimatedFinish(seed: number) {
  const [shell, trim, frame, style] = finishes[seed % finishes.length]
  return { shell, trim, frame, style }
}
