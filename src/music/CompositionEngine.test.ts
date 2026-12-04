import { describe, expect, it } from "vitest";
import { generatePrimeSpiralPoints } from "../math/primeSpiral";
import { CompositionEngine } from "./CompositionEngine";
import { analyzePrimeShape } from "./ShapeAnalyzer";
import { FORM_BEATS } from "./transport";
import { ComposedPhrase, CompositionContext, FormSection } from "./types";

const shape = analyzePrimeShape(
  generatePrimeSpiralPoints(1600)
    .slice(200)
    .filter((point) => point.isPrime),
);

const context: CompositionContext = {
  mode: "Bloom",
  progress: 0.48,
  scaleName: "Dorian",
  visualIntensity: 0.7,
};

function melodyFor(phrase: ComposedPhrase, formSection: FormSection): number[] {
  return phrase.notes
    .filter((note) => note.role === "melody" && note.formSection === formSection)
    .map((note) => note.midi % 12);
}

describe("CompositionEngine", () => {
  it("replays the same score from the same seed and shape", () => {
    const first = new CompositionEngine(271828);
    const second = new CompositionEngine(271828);

    expect(first.compose(shape, context)).toEqual(second.compose(shape, context));
  });

  it("creates a complete eight-bar form with bounded voices", () => {
    const phrase = new CompositionEngine(314159).compose(shape, context);
    const roles = new Set(phrase.notes.map((note) => note.role));
    const formSections = new Set(phrase.notes.map((note) => note.formSection));

    expect(phrase.section).toBe("motif");
    expect(phrase.lengthBeats).toBe(FORM_BEATS);
    expect(roles).toContain("bass");
    expect(roles).toContain("pad");
    expect(roles).toContain("melody");
    expect(formSections).toEqual(new Set(["A", "A-prime", "B", "return"]));
    expect(phrase.notes.every((note) => note.beat >= 0 && note.beat < phrase.lengthBeats)).toBe(true);
    expect(phrase.notes.every((note) => note.midi >= 36 && note.midi <= 96)).toBe(true);
    expect(phrase.notes.every((note) => note.velocity > 0 && note.velocity < 1)).toBe(true);
  });

  it("makes A-prime recognizable and returns to the original motif", () => {
    const phrase = new CompositionEngine(161803).compose(shape, context);
    const a = melodyFor(phrase, "A");
    const aPrime = melodyFor(phrase, "A-prime");
    const returning = melodyFor(phrase, "return");
    const changedNotes = a.filter((pitch, index) => pitch !== aPrime[index]).length;

    expect(a.length).toBeGreaterThanOrEqual(4);
    expect(aPrime).toHaveLength(a.length);
    expect(changedNotes).toBe(1);
    expect(returning.slice(0, -1)).toEqual(a.slice(0, -1));
  });

  it("keeps its motif and rhythmic identity as new regions develop it", () => {
    const composer = new CompositionEngine(271828);
    const firstPhrase = composer.compose(shape, context);
    const laterShape = analyzePrimeShape(
      generatePrimeSpiralPoints(3400)
        .slice(1800)
        .filter((point) => point.isPrime),
    );
    const secondPhrase = composer.compose(laterShape, { ...context, progress: 0.72 });

    expect(secondPhrase.motifDegrees).toEqual(firstPhrase.motifDegrees);
    expect(secondPhrase.rhythmPattern).toBe(firstPhrase.rhythmPattern);
    expect(melodyFor(secondPhrase, "B")).not.toEqual(melodyFor(secondPhrase, "A"));
  });

  it("uses the seed to create distinct interpretations", () => {
    const first = new CompositionEngine(1001).compose(shape, context);
    const second = new CompositionEngine(2002).compose(shape, context);
    const scoreIdentity = (phrase: ComposedPhrase) => ({
      motif: phrase.motifDegrees,
      rhythm: phrase.rhythmPattern,
      melody: phrase.notes
        .filter((note) => note.role === "melody")
        .map(({ beat, midi }) => [beat, midi]),
    });

    expect(scoreIdentity(first)).not.toEqual(scoreIdentity(second));
  });

  it("holds a D pedal and resolves the completed field to its tonic", () => {
    const phrase = new CompositionEngine(42).compose(shape, { ...context, progress: 1 });
    const bass = phrase.notes.filter((note) => note.role === "bass");
    const returning = melodyFor(phrase, "return");

    expect(phrase.section).toBe("coda");
    expect(phrase.rootMidi).toBe(50);
    expect(new Set(bass.map((note) => note.midi))).toEqual(new Set([38]));
    expect(returning[returning.length - 1]).toBe(2);
  });
});
