export const BASE_BPM = 54;
export const BEATS_PER_BAR = 4;
export const FORM_BARS = 8;
export const FORM_BEATS = BEATS_PER_BAR * FORM_BARS;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function tempoMultiplier(tempoControl: number): number {
  return clamp(0.72 + tempoControl * 0.35, 0.8, 1.6);
}

export function secondsPerBeat(tempoControl: number): number {
  return 60 / (BASE_BPM * tempoMultiplier(tempoControl));
}

export function formDurationMs(tempoControl: number): number {
  return FORM_BEATS * secondsPerBeat(tempoControl) * 1000;
}
