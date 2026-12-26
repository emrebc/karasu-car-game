import * as T from 'three'

// Half-width orthographic projections of the original rear lenses at 400 px/m.
// Red is the running light, green the brakes and blue the turn signal. A single
// mipmapped atlas keeps the guides legible as the vehicle changes LOD.
export function rearGuides(models: readonly { name: string }[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 512 * models.length
  const c = canvas.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.lineCap = c.lineJoin = 'round'
  c.globalCompositeOperation = 'lighter'
  function guide(path: string, size: number, brake: boolean | 'turn' = false, pitch = 0) {
    const strip = new Path2D(path)
    c.setLineDash(pitch ? [1, pitch - 1] : [])
    c.strokeStyle = brake === 'turn' ? '#0000ff' : brake ? '#00ff00' : '#ff0000'
    c.lineWidth = size
    c.stroke(strip)
    c.globalAlpha = 0.16
    c.lineWidth = size * 2.15
    c.stroke(strip)
    c.globalAlpha = 1
  }
  models.forEach(({ name }, i) => {
    c.setTransform(1, 0, 0, 1, 0, 512 * i)
    switch (name) {
      case 'Civic':
        guide('M210 232 Q298 236 303 298', 12, 'turn')
        guide('M171 226 Q241 221 278 254 Q299 272 300 304 Q271 322 215 337', 9)
        guide('M255 241 Q288 258 290 298 Q273 310 238 320', 7, true, 10)
        guide('M271 263 Q281 278 280 292 L261 304', 6, true, 10)
        break
      case 'Tucson':
        guide('M174 177 L276 162 Q312 156 326 179', 12, 'turn')
        guide('M151 176 L274 156 Q313 152 330 184', 7)
        guide('M161 184 L265 184 M286 184 L319 184', 5)
        guide('M192 177 L268 169 M286 169 L307 170 L317 178', 6, true, 9)
        guide('M0 24 H62', 6, true)
        break
      case 'Octavia':
        guide('M227 266 L289 280 V312', 12, 'turn')
        guide('M227 253 Q275 255 302 270 L306 327 H213', 8)
        guide('M225 264 L290 277 L292 314 H217', 5)
        guide('M223 279 L280 287 M219 302 H280', 8, true, 11)
        break
      case 'Astra':
        guide('M159 265 L298 237 Q297 268 283 283', 12, 'turn')
        guide('M142 267 Q222 245 302 234 Q302 278 281 292', 8)
        guide('M215 258 L287 246 M266 263 L284 260 L275 281', 7, true, 10)
        guide('M0 82 H57', 6, true, 8)
        break
    }
  })
  const t = new T.CanvasTexture(canvas)
  t.flipY = false
  t.anisotropy = 4
  return t
}
