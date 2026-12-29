// Compress all of a display frame's 120 Hz contact points into a single
// transient and a tangential scrape. Do not use Drive.impact: it decays
// over many frames for gamepad feedback, even when contact has ended.
export class ContactSounds {
  velocity = 0
  slide = 0
  side = 0
  forward = 0
  scrapeSide = 0
  scrapeForward = 0
  car = false
  collect(speed: number, transverse: number, side: number, forward: number, car: boolean) {
    if (speed > this.velocity) {
      this.velocity = speed
      this.side = side
      this.forward = forward
      this.car = car
    }
    if (speed >= 0 && transverse > this.slide) {
      this.slide = transverse
      this.scrapeSide = side
      this.scrapeForward = forward
    }
  }
  clear() {
    this.velocity = this.slide = 0
    this.side = this.scrapeSide = this.forward = this.scrapeForward = 0
    this.car = false
  }
}
