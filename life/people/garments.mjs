// Regions in each model's 256-unit UV square, measured on body_color.
// 0 keeps skin, shoes and hardware, 1 is the top, 2 is the lower garment.
export function fabric(id, x, y, r = 0, g = 0, b = 0) {
  const edge = Math.min(x, 256 - x)
  switch (id) {
    case 0:
      if (y >= 138 && edge < 85) return 2
      if (y < 219 && edge > 66 && g > r * 0.94 && g > b * 0.81 && r + g + b > 40) return 1
      return (edge >= 85 || (edge >= 71 && y > 65 && y < 138)) &&
        y < 221 &&
        (y < 110 || y > 137 || edge < 108)
        ? 1
        : 0
    case 1:
      if (y < 65 && edge < 80) return 2
      return (edge > 80 && y < 226) || (edge <= 80 && y > 115 && y < 156) ? 1 : 0
    case 2:
      if (y > 130 && edge < 81) return 2
      return (y > 71 && y < 130) || (edge >= 81 && y < 226) ? 1 : 0
    case 3:
      if (y < 108 && edge < 81) return 2
      return (edge >= 81 && y < 233) || (edge < 81 && y >= 108 && y < 217) ? 1 : 0
    case 4:
      if (y > 139 && edge < 82) return 2
      return edge >= 82 || (edge > 51 && y > 62 && y < 141) ? 1 : 0
    case 5:
      if (y < 117 && edge < 77 && y < 111 + Math.abs(edge - 36) * 0.167) return 2
      return y < 217 || (edge > 80 && y < 226) ? 1 : 0
    case 6:
      return y > 90 || edge > 84 ? 1 : 0
    case 7:
      if (y < 114 && edge < 81) return 2
      return (edge > 81 && y < 224) || (edge <= 81 && y >= 114 && y < 147) ? 1 : 0
    case 8:
      if (y > 149 && edge < 86) return 2
      return edge > 86 && y < 198 && !(edge > 109 && y > 74 && y < 124) ? 1 : 0
    case 9:
      if (y < 117 && edge < 81) return 2
      return (y > 117 && y < 208) || (edge > 81 && y < 217) ? 1 : 0
    case 10:
      if (y < 211 && edge > 84 && Math.abs(r - b) < 19 && r > 40) return 1
      if (y > 130 && edge < 81) return 2
      return edge > 86 && y < 209 && (y < 62 || y > 144 || (edge > 106 && edge < 111)) ? 1 : 0
    case 11:
      if (y < 216 && edge > 80 && b > r * 1.17 && b > g * 1.07) return 1
      if (y < 52 && edge < 81) return 2
      return edge > 83 && y < 211 && (y < 73 || y > 152 || edge > 109) ? 1 : 0
    case 12:
      if (y > 146 && edge < 85) return 2
      return edge >= 85 && y < 232 ? 1 : 0
    case 13:
      if (y > 112 && y < 224 && b > r * 1.2) return 1
      if (y < 114 && edge < 82) return 2
      return (edge > 82 && y < 216) || (edge <= 82 && y >= 115 && y < 215) ? 1 : 0
    case 14:
      return edge > 84 || y > 92 ? 1 : 0
    case 15:
      if (edge < 80 && y < 59) return 2
      if (edge > 81 && y < 228 && !(edge > 107 && y > 102 && y < 137)) return 1
      if (edge < 81 && y > 109 && y < 159 && r > 108) return 1
      return 0
  }
}
export async function neutral(sharp, input, id) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const base = [
    [140, 160],
    [193, 166],
    [82, 46],
    [75, 43],
    [155, 92],
    [115, 155],
    [97, 97],
    [71, 88],
    [124, 74],
    [58, 90],
    [155, 37],
    [54, 200],
    [103, 188],
    [61, 130],
    [83, 83],
    [118, 77],
  ]
  for (let i = 0; i < data.length; i += 4) {
    const part = fabric(
      id,
      (((i / 4) % info.width) * 256) / info.width,
      (Math.floor(i / 4 / info.width) * 256) / info.height,
      data[i],
      data[i + 1],
      data[i + 2],
    )
    if (!part) continue
    const value = 0.26 * data[i] + 0.63 * data[i + 1] + 0.11 * data[i + 2]
    const k = base[id][part - 1]
    const target = Math.min(250, 164 * (value / k) ** 0.81)
    for (let j = 0; j < 3; j++) data[i + j] = Math.round(data[i + j] * 0.11 + target * 0.89)
  }
  return sharp(data, { raw: info }).sharpen({ sigma: 0.81, m1: 0.22, m2: 0.57 }).png().toBuffer()
}
