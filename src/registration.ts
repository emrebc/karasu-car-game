export const defaultPlate = '54 FB 054'
export const plateLimit = 8

// Keep a final separator while typing so the next group can be entered.
export function plateInput(raw: string) {
  const text = raw
    .normalize('NFD')
    .replace(/ı/g, 'I')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .toUpperCase()
    .trimStart()
    .replace(/\s+/g, ' ')
  let result = '',
    count = 0,
    spaces = 0
  for (const ch of text) {
    if (count === plateLimit) break
    if (ch === ' ') {
      if (++spaces > 2) continue
    } else count++
    result += ch
  }
  return result
}

export function plateText(raw: unknown) {
  return (typeof raw === 'string' && plateInput(raw).trim()) || defaultPlate
}

// At 2 px/mm the screws are at 116 and 1004. Reserve 20 px either side.
// Each die fits a 120-unit cell including its stroke. Compress horizontally only.
export function plateLayout(text: string) {
  const count = text.replaceAll(' ', '').length
  const gaps = text.length - count
  const step = Math.min(116, (848 - gaps * 46) / count)
  let x = 560 - (step * count + gaps * 46) / 2
  const letters = []
  for (const ch of text) {
    if (ch === ' ') x += 46
    else {
      letters.push({ ch, center: x + step / 2 })
      x += step
    }
  }
  return { letters, scale: step / 136 }
}
