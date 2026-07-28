import { describe, expect, it } from "vitest";
import {
  BASE_BPM,
  FORM_BEATS,
  formDurationMs,
  secondsPerBeat,
  tempoMultiplier,
} from "./transport";

describe("musical transport", () => {
  it("maps the default pace to the base tempo", () => {
    expect(tempoMultiplier(0.8)).toBe(1);
    expect(secondsPerBeat(0.8)).toBeCloseTo(60 / BASE_BPM);
    expect(formDurationMs(0.8)).toBeCloseTo(FORM_BEATS * (60 / BASE_BPM) * 1000);
  });

  it("keeps extreme visual pace settings within a calm musical range", () => {
    expect(tempoMultiplier(0)).toBe(0.8);
    expect(tempoMultiplier(5)).toBe(1.6);
  });
});
