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
  // https://www.filizfidanoglu.net/sayfa/hakkimizda
  [1308588666, { finish: 'office', shell: 0xcfb7a3, trim: 0x4f4842, fascia: 0xab3136 }],
  // https://www.enuygun.com/otel/detay/koc-hotel-429745/
  [942466046, { finish: 'hotel', shell: 0xe3ceb4, trim: 0x755b4c, fascia: 0x4e3a2e }],
  // https://www.karasuhaberleri.com/ulu-camiine-makyaj
  [279611645, { finish: 'mosque', shell: 0xe9eadc, trim: 0x849171 }],
])
