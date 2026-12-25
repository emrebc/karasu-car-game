import type { Controls, Drive } from './drive'

const actions = [
  [3, 'KeyC'],
  [1, 'KeyR'],
  [9, 'Escape'],
] as const
let previousButtons = 0
let lastIndex = -1
let lastImpact = 0

// Poll even when the menu is open so Start can also resume driving.
export function readPad(state: Drive): Controls | null {
  const pads = navigator.getGamepads?.()
  const pad = pads && Array.from(pads).find((p) => p?.connected && p.mapping === 'standard')
  if (!pad) {
    lastIndex = -1
    return null
  }
  if (pad.index !== lastIndex) {
    previousButtons = 0
    lastImpact = 0
    lastIndex = pad.index
  }

  // A paired tap keeps the same bindings as the keyboard and never leaves a
  // held key behind if the controller is disconnected or changes mid-frame.
  let buttons = 0
  for (const [index, code] of actions) {
    if (!pad.buttons[index]?.pressed) continue
    buttons |= 1 << index
    if (!(previousButtons & (1 << index))) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }))
      window.dispatchEvent(new KeyboardEvent('keyup', { code }))
    }
  }
  previousButtons = buttons

  // A short collision pulse on gamepads with dual-rumble support.
  if (state.impact > 4 && lastImpact <= 4 && pad.vibrationActuator?.playEffect) {
    const strength = Math.min(1, state.impact / 20)
    void pad.vibrationActuator
      .playEffect('dual-rumble', {
        duration: 140,
        strongMagnitude: strength,
        weakMagnitude: strength * 0.45,
      })
      .catch(() => {})
  }
  lastImpact = state.impact

  const x = pad.axes[0] || 0
  const travel = Math.min(1, Math.max(0, (Math.abs(x) - 0.12) / 0.88))
  const pedal = (i: number) => Math.max(0, ((pad.buttons[i]?.value || 0) - 0.04) / 0.96)
  return {
    throttle: pedal(7),
    brake: pedal(6),
    handbrake: !!pad.buttons[0]?.pressed,
    steer: Math.sign(x) * travel * (0.55 + 0.45 * travel),
  }
}
