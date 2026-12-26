export class Signals {
  mode: 'off' | 'left' | 'right' | 'hazard' = 'off'
  headlights = false
  phase = 0
  private heading = 0
  private turned = false
  private centered = 0
  toggle(action: 'left' | 'right' | 'hazard' | 'headlights', yaw: number) {
    if (action === 'headlights') {
      this.headlights = !this.headlights
      return
    }
    const previous = this.mode
    this.cancel()
    this.mode = previous === action ? 'off' : action
    this.heading = yaw
  }
  cancel() {
    this.mode = 'off'
    this.phase = 0
    this.turned = false
    this.centered = 0
  }
  step(dt: number, yaw: number, steering: number) {
    if (this.mode === 'off') return
    this.phase = (this.phase + dt) % 0.8
    if (this.mode === 'hazard') return
    const delta = yaw - this.heading
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta)) * (this.mode === 'left' ? 1 : -1)
    if (turn > 0.32) this.turned = true
    if (!this.turned) return
    this.centered = Math.abs(steering) < 0.035 ? this.centered + dt : 0
    if (this.centered > 0.16) this.cancel()
  }
  get leftLamp() {
    return this.phase < 0.4 && (this.mode === 'left' || this.mode === 'hazard')
  }
  get rightLamp() {
    return this.phase < 0.4 && (this.mode === 'right' || this.mode === 'hazard')
  }
}
