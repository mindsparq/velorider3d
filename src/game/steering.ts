// Pure steering math shared by touch-zone steering and device tilt steering.

export type SteerMode = 'touch' | 'buttons' | 'tilt';

export function clampSteer(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/**
 * Analog touch-zone steering: touching the left or right half of the game view
 * steers proportionally toward that side (full lock near the screen edge).
 * Dead zone near the centre prevents jitter when holding the middle.
 */
export function computeTouchSteer(clientX: number, viewportWidth: number, deadZone = 0.06): number {
  if (!Number.isFinite(clientX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) return 0;
  const nx = (clientX / viewportWidth) * 2 - 1; // -1 left edge .. +1 right edge
  const abs = Math.abs(nx);
  if (abs <= deadZone) return 0;
  const scaled = (abs - deadZone) / (1 - deadZone);
  return clampSteer(Math.sign(nx) * scaled);
}

/**
 * Gravity component along the screen's "right" axis from DeviceOrientation
 * beta/gamma (degrees) and the screen rotation angle (degrees).
 * Positive result means the right side of the screen is tilted down.
 */
export function computeScreenGravityX(betaDeg: number, gammaDeg: number, screenAngleDeg: number): number {
  const beta = (betaDeg * Math.PI) / 180;
  const gamma = (gammaDeg * Math.PI) / 180;
  const angle = (screenAngleDeg * Math.PI) / 180;
  // Gravity in device coordinates (x right, y top, z out of screen)
  const gx = Math.cos(beta) * Math.sin(gamma);
  const gy = -Math.sin(beta);
  // Screen-right axis in device coordinates is (cosθ, -sinθ) for screen angle θ.
  return gx * Math.cos(angle) - gy * Math.sin(angle);
}

export function normalizeScreenAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
}

/**
 * Convert calibrated screen gravity into a steering value.
 * Full lock is reached around a ~24 degree tilt at sensitivity 1.0.
 */
export function computeTiltSteer(
  gravityX: number,
  neutralGravityX: number,
  sensitivity: number,
  deadZone = 0.035
): number {
  const sens = Math.max(0.2, Math.min(3, Number.isFinite(sensitivity) ? sensitivity : 1));
  const delta = gravityX - neutralGravityX;
  const abs = Math.abs(delta);
  if (abs <= deadZone) return 0;
  const scaled = (abs - deadZone) * 2.4 * sens;
  return clampSteer(Math.sign(delta) * scaled);
}
