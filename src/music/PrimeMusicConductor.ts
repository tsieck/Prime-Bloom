import { AudioEngine } from "../audio/AudioEngine";
import { CompositionEngine } from "./CompositionEngine";
import { analyzePrimeShape } from "./ShapeAnalyzer";
import {
  ComposedPhrase,
  PerformanceListener,
  PrimeRegionSubmission,
} from "./types";

export class PrimeMusicConductor {
  private readonly audioEngine: AudioEngine;
  private readonly compositionEngine: CompositionEngine;

  constructor(audioEngine: AudioEngine, seed: number) {
    this.audioEngine = audioEngine;
    this.compositionEngine = new CompositionEngine(seed);
  }

  reset(seed: number): void {
    this.compositionEngine.reset(seed);
    this.audioEngine.resetComposition();
  }

  setPerformanceListener(listener: PerformanceListener | null): void {
    this.audioEngine.setPerformanceListener(listener);
  }

  setTempo(tempo: number): void {
    this.audioEngine.setTempo(tempo);
  }

  setPlaying(playing: boolean): void {
    this.audioEngine.setPlaying(playing);
  }

  submitRegion({ points, context }: PrimeRegionSubmission): ComposedPhrase | null {
    const shape = analyzePrimeShape(points);
    if (shape.primeCount < 3) return null;

    const phrase = this.compositionEngine.compose(shape, context);
    this.audioEngine.enqueuePhrase(phrase);
    return phrase;
  }
}
