/**
 * Feature switches. Set one to false to remove that feature: its controls disappear and it is
 * not drawn. No other code needs to change.
 */
export const FEATURES = {
  /** A. Trail as a ribbon whose width is the craft's left–right axis (twists with attitude; purple back = belly up). */
  ribbonTrail: true,
  /** B. Hover the trail to see the state at that point; click to jump there (replay). */
  trailInspect: true,
  /** C. Colour the trail by phase, speed, throttle or vertical thrust. */
  trailColorBy: true,
  /** D. Small thrust arrows along the trail every 0.1 s (red when thrust points down). */
  thrustTicks: true,
  /** E. Stroboscopic attitude markers along the trail every 0.2 s. */
  strobeGhosts: true,
} as const;
