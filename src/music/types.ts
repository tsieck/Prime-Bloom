import { Mode, ScaleName, SpiralPoint } from "../types";

export type MusicSection = "emergence" | "motif" | "development" | "sweep" | "coda";
export type VoiceRole = "bass" | "pad" | "melody" | "spark";
export type FormSection = "A" | "A-prime" | "B" | "return";

export interface PrimeShapeDescriptor {
  signature: number;
  primeCount: number;
  density: number;
  angularCentroid: number;
  radialCentroid: number;
  radialSpan: number;
  entropy: number;
  asymmetry: number;
  clusterCount: number;
  contour: number[];
  gapPattern: number[];
  dominantBins: number[];
  representativePrimes: number[];
}

export interface CompositionContext {
  mode: Mode;
  scaleName: ScaleName;
  progress: number;
  visualIntensity: number;
}

export interface ComposedNote {
  beat: number;
  durationBeats: number;
  midi: number;
  velocity: number;
  pan: number;
  brightness: number;
  role: VoiceRole;
  formSection: FormSection;
  sourcePrime?: number;
}

export interface ComposedPhrase {
  id: number;
  lengthBeats: number;
  rootMidi: number;
  section: MusicSection;
  shapeSignature: number;
  motifDegrees: number[];
  rhythmPattern: number;
  notes: ComposedNote[];
}

export interface PerformanceEvent {
  phraseId: number;
  formSection: FormSection;
  role: VoiceRole;
  sourcePrime?: number;
}

export type PerformanceListener = (event: PerformanceEvent) => void;

export interface PrimeRegionSubmission {
  points: SpiralPoint[];
  context: CompositionContext;
}
