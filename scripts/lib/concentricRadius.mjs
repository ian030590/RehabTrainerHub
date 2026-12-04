export function ConcentricRadius({ outer, padding, border }) {
  return padding >= 2 * outer ? null : Math.max(outer - padding - border, outer / 2);
}
