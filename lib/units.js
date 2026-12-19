// Lengths are kept in centimetres and weights in kilograms, so records compare whatever unit they were typed in.
// Each phone shows them in its own choice (Settings > Units): imperial (ft and in, lb) or metric (m, kg).
const IN = 2.54, LB = 0.45359237;
const tidy = (x, d) => String(+x.toFixed(d));

export function showLen(cm, u) {
  if (!(cm > 0)) return '';
  if (u === 'metric') return tidy(cm / 100, 2) + ' m';
  let i = Math.round(cm / IN * 4) / 4;
  const f = Math.floor(i / 12); i = +(i - f * 12).toFixed(2);
  return f ? f + ' ft' + (i ? ' ' + i + ' in' : '') : i + ' in';
}
export const showWt = (kg, u) => kg > 0 ? (u === 'metric' ? tidy(kg, 2) + ' kg' : tidy(kg / LB, 1) + ' lb') : '';

// Form boxes to stored values. Blank or zero gives null.
export function lenFrom(u, ft, inch, m) {
  const v = u === 'metric' ? (+m || 0) * 100 : ((+ft || 0) * 12 + (+inch || 0)) * IN;
  return v > 0 ? +v.toFixed(1) : null;
}
export function wtFrom(u, w) { const v = (+w || 0) * (u === 'metric' ? 1 : LB); return v > 0 ? +v.toFixed(3) : null; }

// Stored values back into form boxes, in the chosen unit.
export function lenTo(cm, u) {
  if (!(cm > 0)) return {};
  if (u === 'metric') return { m: tidy(cm / 100, 2) };
  const i = cm / IN, f = Math.floor(i / 12);
  return { ft: f || '', in: tidy(i - f * 12, 2) };
}
export const wtTo = (kg, u) => kg > 0 ? tidy(u === 'metric' ? kg : kg / LB, 2) : '';
