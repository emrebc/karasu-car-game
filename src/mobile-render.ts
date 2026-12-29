// Allocate GPU resources once per session, independent of viewport resizing.
// iPadOS with a trackpad may report both a fine pointer and a Mac user agent.
export const mobileRender =
  typeof window !== 'undefined' &&
  !/Windows NT/.test(navigator.userAgent) &&
  (matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Macintosh/.test(navigator.userAgent)))

// Frame rate is deliberately not an input. Reserve the selected pixel budget
// until the viewport or the user's preset changes, including on touch devices.
export function renderDensity(width: number, height: number, dpr: number, quality: number, mobile: boolean) {
  const megapixels = quality === 2 ? 1 : quality === 1 ? 4 : mobile ? 1.05 : 2.3
  return Math.min(
    Math.max(dpr, quality === 1 ? 1.25 : 1),
    Math.sqrt((megapixels * 1e6) / Math.max(width, 1) / Math.max(height, 1)),
  )
}
