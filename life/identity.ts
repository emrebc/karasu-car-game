export function hash(seed: number) {
  let k = Math.imul(seed ^ (seed >>> 16), 0x7feb352d)
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b)
  return (k ^ (k >>> 16)) >>> 0
}

// Keep two people travelling together visually distinct.
export function companion(seed: number, salt: number) {
  let partner = (seed ^ salt) >>> 0
  while ((hash(partner) & 7) === (hash(seed) & 7)) partner = (partner + 1) >>> 0
  return partner
}
