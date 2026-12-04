import { BEATS_PER_BAR, secondsPerBeat } from "../music/transport";
import {
  ComposedNote,
  ComposedPhrase,
  PerformanceListener,
  VoiceRole,
} from "../music/types";

const SCHEDULER_LOOKAHEAD = 0.7;

interface DroneVoice {
  oscillator: OscillatorNode;
  interval: number;
}

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function roleEnvelope(role: VoiceRole) {
  switch (role) {
    case "bass":
      return { attack: 0.14, gain: 0.032, overtone: 0.08, delaySend: 0.08 };
    case "pad":
      return { attack: 0.46, gain: 0.021, overtone: 0.1, delaySend: 0.18 };
    case "spark":
      return { attack: 0.018, gain: 0.014, overtone: 0.28, delaySend: 0.36 };
    case "melody":
    default:
      return { attack: 0.045, gain: 0.022, overtone: 0.18, delaySend: 0.24 };
  }
}

export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private delay: DelayNode | null = null;
  private feedback: GainNode | null = null;
  private wet: GainNode | null = null;
  private schedulerId: number | null = null;
  private nextPhraseTime = 0;
  private transportEpoch = 0;
  private pendingPhrase: ComposedPhrase | null = null;
  private lastPhrase: ComposedPhrase | null = null;
  private activeVoiceGains = new Set<GainNode>();
  private performanceTimers = new Set<number>();
  private performanceListener: PerformanceListener | null = null;
  private droneVoices: DroneVoice[] = [];
  private droneGain: GainNode | null = null;
  private droneRootMidi = 50;
  private tempoControl = 0.8;
  private muted = false;
  private playing = true;

  async initialize(): Promise<void> {
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.context = new AudioContextClass();

      this.master = this.context.createGain();
      this.master.gain.value = 0.58;

      this.compressor = this.context.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.02;
      this.compressor.release.value = 0.45;

      this.master.connect(this.compressor);
      this.compressor.connect(this.context.destination);

      this.delay = this.context.createDelay(8);
      this.delay.delayTime.value = 0.78;

      this.feedback = this.context.createGain();
      this.feedback.gain.value = 0.31;

      this.wet = this.context.createGain();
      this.wet.gain.value = 0.22;

      this.delay.connect(this.feedback);
      this.feedback.connect(this.delay);
      this.delay.connect(this.wet);
      this.wet.connect(this.master);

      this.transportEpoch = this.context.currentTime + 0.18;
      this.nextPhraseTime = this.transportEpoch;
    }

    if (this.context.state === "suspended") {
      await this.context.resume();
    }

    this.startScheduler();
  }

  setPerformanceListener(listener: PerformanceListener | null): void {
    this.performanceListener = listener;
  }

  setTempo(tempoControl: number): void {
    this.tempoControl = tempoControl;
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    if (!this.context) return;

    const now = this.context.currentTime;
    if (!playing) {
      this.clearPerformanceTimers();
      this.fadeActiveVoices(now);
      return;
    }

    this.nextPhraseTime = this.alignToNextBar(now + 0.12);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.master || !this.context) return;

    const now = this.context.currentTime;
    if (muted) {
      this.clearPerformanceTimers();
      this.fadeActiveVoices(now);
    } else {
      this.nextPhraseTime = this.alignToNextBar(now + 0.12);
    }

    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(muted ? 0.0001 : 0.58, now, 0.08);
  }

  enqueuePhrase(phrase: ComposedPhrase): void {
    this.pendingPhrase = phrase;
    if (!this.context || this.muted || !this.playing) return;

    if (!this.lastPhrase && this.nextPhraseTime < this.context.currentTime + 0.05) {
      this.nextPhraseTime = this.alignToNextBar(this.context.currentTime + 0.12);
    }
  }

  resetComposition(): void {
    this.pendingPhrase = null;
    this.lastPhrase = null;
    this.clearPerformanceTimers();
    if (!this.context) return;

    const now = this.context.currentTime;
    this.transportEpoch = now + 0.16;
    this.nextPhraseTime = this.transportEpoch;
    this.fadeActiveVoices(now);
  }

  startDrone(): void {
    if (!this.context || !this.master || this.droneGain) return;

    const now = this.context.currentTime;
    this.droneGain = this.context.createGain();
    this.droneGain.gain.setValueAtTime(0.0001, now);
    this.droneGain.gain.exponentialRampToValueAtTime(0.018, now + 3.2);

    const filter = this.context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 380;
    filter.Q.value = 0.25;

    this.droneVoices = [-12, -5, 0].map((interval, index) => {
      const oscillator = this.context!.createOscillator();
      oscillator.type = index === 1 ? "triangle" : "sine";
      oscillator.frequency.value = midiToFrequency(this.droneRootMidi + interval);
      oscillator.detune.value = index === 2 ? 2.2 : -1.2;
      oscillator.connect(this.droneGain!);
      oscillator.start(now);
      return { oscillator, interval };
    });

    this.droneGain.connect(filter);
    filter.connect(this.master);
  }

  stopDrone(): void {
    if (!this.context || !this.droneGain) return;

    const now = this.context.currentTime;
    this.droneGain.gain.cancelScheduledValues(now);
    this.droneGain.gain.setTargetAtTime(0.0001, now, 0.7);
    this.droneVoices.forEach(({ oscillator }) => oscillator.stop(now + 1.8));
    this.droneVoices = [];
    this.droneGain = null;
  }

  dispose(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.clearPerformanceTimers();
    this.performanceListener = null;
    this.stopDrone();
    void this.context?.close();
    this.context = null;
  }

  private startScheduler(): void {
    if (!this.context || this.schedulerId !== null) return;
    this.schedulerId = window.setInterval(() => this.schedulePhrases(), 90);
  }

  private schedulePhrases(): void {
    if (!this.context || !this.master || this.muted || !this.playing) return;

    const phrase = this.pendingPhrase ?? this.lastPhrase;
    if (!phrase) return;

    const now = this.context.currentTime;
    if (this.nextPhraseTime < now + 0.05) {
      this.nextPhraseTime = this.alignToNextBar(now + 0.12);
    }

    if (this.nextPhraseTime >= now + SCHEDULER_LOOKAHEAD) return;

    const beatSeconds = secondsPerBeat(this.tempoControl);
    this.schedulePhrase(phrase, this.nextPhraseTime, beatSeconds);
    this.lastPhrase = phrase;
    if (this.pendingPhrase === phrase) this.pendingPhrase = null;
    this.nextPhraseTime += phrase.lengthBeats * beatSeconds;
  }

  private schedulePhrase(phrase: ComposedPhrase, startTime: number, beatSeconds: number): void {
    this.retuneDrone(phrase.rootMidi, startTime);
    phrase.notes.forEach((note) => {
      const noteStart = startTime + note.beat * beatSeconds;
      this.scheduleNote(note, noteStart, beatSeconds);
      this.schedulePerformanceEvent(phrase, note, noteStart);
    });
  }

  private scheduleNote(note: ComposedNote, startTime: number, beatSeconds: number): void {
    if (!this.context || !this.master) return;

    const ctx = this.context;
    const envelope = roleEnvelope(note.role);
    const duration = Math.max(0.3, note.durationBeats * beatSeconds);
    const attack = Math.min(envelope.attack, duration * 0.35);
    const carrier = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const voiceGain = ctx.createGain();
    const overtoneGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const pan = ctx.createStereoPanner();
    const delaySend = ctx.createGain();
    const peakGain = envelope.gain * note.velocity;

    carrier.type = note.role === "pad" ? "triangle" : "sine";
    carrier.frequency.value = midiToFrequency(note.midi);

    overtone.type = note.role === "spark" ? "sine" : "triangle";
    overtone.frequency.value = midiToFrequency(note.midi) * (note.role === "spark" ? 3.01 : 2.005);
    overtone.detune.value = ((note.midi % 7) - 3) * 0.7;

    filter.type = "lowpass";
    filter.frequency.value = note.brightness;
    filter.Q.value = note.role === "spark" ? 0.8 : 0.38;

    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), startTime + attack);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    overtoneGain.gain.value = envelope.overtone;
    pan.pan.value = note.pan;
    delaySend.gain.value = envelope.delaySend;

    carrier.connect(voiceGain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(voiceGain);
    voiceGain.connect(filter);
    filter.connect(pan);
    pan.connect(this.master);

    if (this.delay) {
      pan.connect(delaySend);
      delaySend.connect(this.delay);
    }

    this.activeVoiceGains.add(voiceGain);
    carrier.onended = () => this.activeVoiceGains.delete(voiceGain);
    carrier.start(startTime);
    overtone.start(startTime);
    carrier.stop(startTime + duration + 0.08);
    overtone.stop(startTime + duration + 0.08);
  }

  private schedulePerformanceEvent(
    phrase: ComposedPhrase,
    note: ComposedNote,
    startTime: number,
  ): void {
    if (!this.context || !this.performanceListener) return;

    const delayMs = Math.max(0, (startTime - this.context.currentTime) * 1000);
    const timerId = window.setTimeout(() => {
      this.performanceTimers.delete(timerId);
      if (this.muted || !this.playing) return;
      this.performanceListener?.({
        phraseId: phrase.id,
        formSection: note.formSection,
        role: note.role,
        sourcePrime: note.sourcePrime,
      });
    }, delayMs);

    this.performanceTimers.add(timerId);
  }

  private alignToNextBar(afterTime: number): number {
    const barSeconds = BEATS_PER_BAR * secondsPerBeat(this.tempoControl);
    if (this.transportEpoch <= 0 || afterTime <= this.transportEpoch) return this.transportEpoch;

    const barsSinceEpoch = Math.ceil((afterTime - this.transportEpoch) / barSeconds);
    return this.transportEpoch + barsSinceEpoch * barSeconds;
  }

  private fadeActiveVoices(now: number): void {
    this.activeVoiceGains.forEach((gain) => {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
    });
  }

  private clearPerformanceTimers(): void {
    this.performanceTimers.forEach((timerId) => window.clearTimeout(timerId));
    this.performanceTimers.clear();
  }

  private retuneDrone(rootMidi: number, atTime: number): void {
    this.droneRootMidi = rootMidi;
    this.droneVoices.forEach(({ oscillator, interval }) => {
      oscillator.frequency.cancelScheduledValues(atTime);
      oscillator.frequency.setTargetAtTime(midiToFrequency(rootMidi + interval), atTime, 1.8);
    });
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
