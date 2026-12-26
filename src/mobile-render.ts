// Allocate GPU resources once per session, independent of viewport resizing.
// iPadOS with a trackpad may report both a fine pointer and a Mac user agent.
export const mobileRender =
  typeof window !== 'undefined' &&
  !/Windows NT/.test(navigator.userAgent) &&
  (matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Macintosh/.test(navigator.userAgent)))

// Called once a second. Require sustained pressure before resizing all render
// targets. Recover much more slowly so a borderline device stays stable.
export class MobileResolution {
  private slow = 0
  private steady = 0

  sample(ratio: number, frameMs: number) {
    this.slow = frameMs > 25 ? this.slow + 1 : 0
    this.steady = frameMs < 17.5 ? this.steady + 1 : 0
    if (this.slow >= 2) {
      this.slow = 0
      return Math.max(0.7, ratio - 0.15)
    }
    if (this.steady >= 15) {
      this.steady = 0
      return Math.min(1, ratio + 0.15)
    }
    return ratio
  }
}
