import { ScaleName } from "../types";
import { FORM_BEATS } from "./transport";
import {
  ComposedNote,
  ComposedPhrase,
  CompositionContext,
  FormSection,
  MusicSection,
  PrimeShapeDescriptor,
} from "./types";

interface ScaleConfig {
  intervals: number[];
  tonicMidi: number;
  padProgression: number[][];
}

interface FormPart {
  name: FormSection;
  beat: number;
}

const FORM: FormPart[] = [
  { name: "A", beat: 0 },
  { name: "A-prime", beat: 8 },
  { name: "B", beat: 16 },
  { name: "return", beat: 24 },
];

const RHYTHM_PATTERNS = [
  [0, 1.5, 3, 4.5, 6, 6.75],
  [0, 2, 3.25, 4.25, 5.75, 6.6],
  [0, 1, 2.75, 4.75, 5.75, 6.8],
  [0, 1.25, 2.5, 4.5, 6.25, 7],
];

const SCALE_CONFIG: Record<ScaleName, ScaleConfig> = {
  Dorian: {
    intervals: [0, 2, 3, 5, 7, 9, 10],
    tonicMidi: 50,
    padProgression: [
      [0, 3, 7, 10, 14],
      [5, 9, 12, 14],
      [10, 14, 17, 21],
      [0, 3, 7, 10, 14],
    ],
  },
  "Minor Pentatonic": {
    intervals: [0, 3, 5, 7, 10],
    tonicMidi: 48,
    padProgression: [
      [0, 3, 7, 10, 15],
      [5, 10, 12, 15],
      [3, 7, 10, 15],
      [0, 3, 7, 10, 15],
    ],
  },
  "Major Pentatonic": {
    intervals: [0, 2, 4, 7, 9],
    tonicMidi: 48,
    padProgression: [
      [0, 4, 7, 9, 14],
      [7, 9, 14, 16],
      [2, 7, 9, 14],
      [0, 4, 7, 9, 14],
    ],
  },
};

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function seededUnit(value: number, seed: number): number {
  const hashed = Math.sin((value + seed * 0.000001) * 12.9898) * 43758.5453;
  return hashed - Math.floor(hashed);
}

function sectionFor(context: CompositionContext): MusicSection {
  if (context.mode === "Sweep") return "sweep";
  if (context.progress >= 0.995) return "coda";
  if (context.progress < 0.2) return "emergence";
  if (context.progress < 0.58) return "motif";
  return "development";
}

function nearestVoicing(candidate: number, previous: number | null, min: number, max: number): number {
  let voiced = candidate;

  if (previous !== null) {
    while (voiced - previous > 6) voiced -= 12;
    while (previous - voiced > 6) voiced += 12;
  }

  while (voiced < min) voiced += 12;
  while (voiced > max) voiced -= 12;
  return voiced;
}

function samplePattern(pattern: number[], count: number): number[] {
  if (count <= 1) return [pattern[0]];

  return Array.from({ length: count }, (_, index) => {
    const patternIndex = Math.round((index / (count - 1)) * (pattern.length - 1));
    return pattern[patternIndex];
  });
}

function invertChord(chord: number[], inversion: number): number[] {
  return chord.map((_, index) => {
    const sourceIndex = (index + inversion) % chord.length;
    return chord[sourceIndex] + (sourceIndex < inversion ? 12 : 0);
  });
}

export class CompositionEngine {
  private seed: number;
  private phraseIndex = 0;
  private motifDegrees: number[] = [];
  private rhythmPatternIndex: number | null = null;
  private previousMelodyMidi: number | null = null;

  constructor(seed: number) {
    this.seed = seed || 1;
  }

  reset(seed = this.seed): void {
    this.seed = seed || 1;
    this.phraseIndex = 0;
    this.motifDegrees = [];
    this.rhythmPatternIndex = null;
    this.previousMelodyMidi = null;
  }

  compose(shape: PrimeShapeDescriptor, context: CompositionContext): ComposedPhrase {
    const config = SCALE_CONFIG[context.scaleName];
    const section = sectionFor(context);
    const motif = this.getOrCreateMotif(shape, config.intervals.length);

    if (this.rhythmPatternIndex === null) {
      this.rhythmPatternIndex = Math.floor(
        seededUnit(shape.signature + motif.length * 97, this.seed) * RHYTHM_PATTERNS.length,
      );
    }

    const notes: ComposedNote[] = [];
    this.addHarmony(notes, shape, context, config, section);
    this.addMelody(
      notes,
      shape,
      context,
      config,
      motif,
      RHYTHM_PATTERNS[this.rhythmPatternIndex],
      section,
    );
    this.addShapeAccents(notes, shape, context, config, motif, section);

    const phrase: ComposedPhrase = {
      id: this.phraseIndex,
      lengthBeats: FORM_BEATS,
      rootMidi: config.tonicMidi,
      section,
      shapeSignature: shape.signature,
      motifDegrees: [...motif],
      rhythmPattern: this.rhythmPatternIndex,
      notes: notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi),
    };

    this.phraseIndex += 1;
    return phrase;
  }

  private getOrCreateMotif(shape: PrimeShapeDescriptor, scaleLength: number): number[] {
    if (this.motifDegrees.length > 0) return this.motifDegrees.map((degree) => degree % scaleLength);

    const motifLength = Math.min(6, Math.max(4, 4 + Math.floor(shape.clusterCount / 2)));
    const motif = [0];

    for (let index = 1; index < motifLength; index += 1) {
      const bin = shape.dominantBins[(index - 1) % shape.dominantBins.length] ?? index;
      const gap = shape.gapPattern[(index - 1) % shape.gapPattern.length] ?? 0;
      const step = 1 + ((bin + Math.round(gap * 3)) % Math.min(3, scaleLength - 1));
      const direction = seededUnit(shape.signature + index * 41, this.seed) > 0.34 ? 1 : -1;
      const previous = motif[index - 1];
      let degree = (previous + direction * step + scaleLength) % scaleLength;

      if (degree === previous) degree = (degree + 1) % scaleLength;
      motif.push(degree);
    }

    this.motifDegrees = motif;
    return [...motif];
  }

  private addHarmony(
    notes: ComposedNote[],
    shape: PrimeShapeDescriptor,
    context: CompositionContext,
    config: ScaleConfig,
    section: MusicSection,
  ): void {
    const voiceCount = section === "emergence" || section === "coda" ? 3 : 4;
    const panCenter = Math.sin(shape.angularCentroid) * 0.16;

    FORM.forEach((part, partIndex) => {
      const chord = config.padProgression[partIndex];
      const inversion = Math.min(chord.length - 1, Math.floor(shape.asymmetry * chord.length));
      const voicedChord = invertChord(chord, inversion).slice(0, voiceCount);
      const topOctave = shape.radialSpan > 0.68 ? 12 : 0;

      notes.push({
        beat: part.beat,
        durationBeats: 7.6,
        midi: config.tonicMidi - 12,
        velocity: 0.48 + context.visualIntensity * 0.1,
        pan: panCenter,
        brightness: 480 + shape.entropy * 220,
        role: "bass",
        formSection: part.name,
        sourcePrime: shape.representativePrimes[partIndex % shape.representativePrimes.length],
      });

      voicedChord.forEach((offset, voiceIndex) => {
        notes.push({
          beat: part.beat + voiceIndex * 0.09,
          durationBeats: 7.35 + voiceIndex * 0.18,
          midi: config.tonicMidi + offset + (voiceIndex === voicedChord.length - 1 ? topOctave : 0),
          velocity: 0.27 + context.visualIntensity * 0.1 - voiceIndex * 0.018,
          pan: clamp(-0.52 + voiceIndex * (1.04 / Math.max(1, voicedChord.length - 1)), -0.72, 0.72),
          brightness: 720 + shape.entropy * 680 + voiceIndex * 80,
          role: "pad",
          formSection: part.name,
          sourcePrime:
            shape.representativePrimes[
              (partIndex * voiceCount + voiceIndex) % shape.representativePrimes.length
            ],
        });
      });
    });
  }

  private addMelody(
    notes: ComposedNote[],
    shape: PrimeShapeDescriptor,
    context: CompositionContext,
    config: ScaleConfig,
    motif: number[],
    rhythmPattern: number[],
    section: MusicSection,
  ): void {
    const register = shape.radialCentroid >= 0.58 ? 24 : 12;
    const panCenter = Math.sin(shape.angularCentroid) * 0.58;
    const baseRhythm = samplePattern(rhythmPattern, motif.length);
    const variationIndex = 1 + ((shape.signature + this.phraseIndex) % Math.max(1, motif.length - 2));
    const variationDirection = shape.angularCentroid >= 0 ? 1 : -1;
    const aPrime = motif.map((degree, index) =>
      index === variationIndex
        ? (degree + variationDirection + config.intervals.length) % config.intervals.length
        : degree,
    );
    const inverted = motif.map(
      (degree) =>
        (motif[0] - (degree - motif[0]) + config.intervals.length) % config.intervals.length,
    );
    const bSection = shape.entropy > 0.67 ? [...inverted].reverse() : inverted;
    const returning = motif.map((degree, index) => (index === motif.length - 1 ? 0 : degree));
    const formMotifs = [motif, aPrime, bSection, returning];

    FORM.forEach((part, partIndex) => {
      const degrees = formMotifs[partIndex];
      const rhythm =
        part.name === "B"
          ? samplePattern(RHYTHM_PATTERNS[(this.rhythmPatternIndex! + 1) % RHYTHM_PATTERNS.length], motif.length)
          : [...baseRhythm];
      const timingVariation =
        part.name === "A-prime" ? (shape.gapPattern[variationIndex] ?? 0) * 0.35 : 0;

      degrees.forEach((degree, motifIndex) => {
        const isResolution = part.name === "return" && motifIndex === degrees.length - 1;
        const beat =
          part.beat +
          rhythm[motifIndex] +
          (part.name === "A-prime" && motifIndex === variationIndex ? timingVariation : 0);
        const scaleOffset = config.intervals[degree % config.intervals.length];
        const candidateMidi = config.tonicMidi + register + scaleOffset;
        const midi = nearestVoicing(candidateMidi, this.previousMelodyMidi, 57, 84);
        this.previousMelodyMidi = midi;

        notes.push({
          beat,
          durationBeats: isResolution ? 3.4 : 1.15 + (shape.gapPattern[motifIndex] ?? 0) * 0.9,
          midi,
          velocity:
            0.34 +
            context.visualIntensity * 0.14 +
            (part.name === "B" ? 0.025 : 0) -
            (section === "emergence" ? 0.035 : 0),
          pan: clamp(panCenter + (motifIndex - (motif.length - 1) / 2) * 0.09, -0.82, 0.82),
          brightness: 1050 + shape.entropy * 1350 + motifIndex * 70,
          role: "melody",
          formSection: part.name,
          sourcePrime:
            shape.representativePrimes[(partIndex + motifIndex) % shape.representativePrimes.length],
        });
      });
    });
  }

  private addShapeAccents(
    notes: ComposedNote[],
    shape: PrimeShapeDescriptor,
    context: CompositionContext,
    config: ScaleConfig,
    motif: number[],
    section: MusicSection,
  ): void {
    if (section === "emergence" || section === "coda" || shape.clusterCount < 2) return;

    const accentCount = Math.min(3, shape.clusterCount - 1);
    for (let index = 0; index < accentCount; index += 1) {
      const gap = shape.gapPattern[index] ?? 0;
      const degree = motif[(index + 2) % motif.length] % config.intervals.length;
      notes.push({
        beat: 17.25 + index * 1.75 + gap * 0.35,
        durationBeats: 0.65 + gap * 0.45,
        midi: config.tonicMidi + 24 + config.intervals[degree],
        velocity: 0.19 + context.visualIntensity * 0.08,
        pan: clamp(Math.sin(shape.angularCentroid + index * 0.8) * 0.76, -0.86, 0.86),
        brightness: 1850 + shape.entropy * 1250,
        role: "spark",
        formSection: "B",
        sourcePrime: shape.representativePrimes[(index + 5) % shape.representativePrimes.length],
      });
    }
  }
}
