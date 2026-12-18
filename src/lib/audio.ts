// Procedural Web Audio API romantic music-box + warm ambient piano/pad synthesizer (zero external files)

const PROGRESSION = [
  // Tender romantic ballad chords: Fmaj7 -> G6 -> Em7 -> Am9 -> Dm9 -> G13 -> Cmaj9 -> Cmaj7
  { bass: 174.61, pad: [261.63, 329.63, 349.23, 440.0], arp: [523.25, 659.25, 587.33, 523.25] },
  { bass: 196.0, pad: [246.94, 293.66, 329.63, 392.0], arp: [587.33, 659.25, 783.99, 659.25] },
  { bass: 164.81, pad: [246.94, 293.66, 329.63, 392.0], arp: [493.88, 587.33, 659.25, 587.33] },
  { bass: 220.0, pad: [261.63, 329.63, 392.0, 493.88], arp: [523.25, 659.25, 783.99, 659.25] },
  { bass: 146.83, pad: [220.0, 261.63, 329.63, 349.23], arp: [523.25, 587.33, 659.25, 523.25] },
  { bass: 196.0, pad: [246.94, 293.66, 349.23, 440.0], arp: [587.33, 659.25, 587.33, 493.88] },
  { bass: 130.81, pad: [246.94, 293.66, 329.63, 392.0], arp: [523.25, 659.25, 783.99, 987.77] },
  { bass: 130.81, pad: [246.94, 293.66, 329.63, 392.0], arp: [783.99, 659.25, 587.33, 523.25] },
];

class RomanticAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private musicActive = false;
  private chordIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.82, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.82, now, 0.08);
    }
    if (!muted && this.musicActive && this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playPadTone(freq: number, startOffset: number, duration: number, peak: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime + startOffset;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.1);
  }

  private playNote(
    freq: number,
    startOffset: number,
    duration: number,
    gainPeak = 0.06,
    type: OscillatorType = 'sine',
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, now);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.14, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    harm.start(now);
    osc.stop(now + duration + 0.05);
    harm.stop(now + duration + 0.05);
  }

  private scheduleChordBar(): void {
    if (!this.musicActive) return;
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;

    const chord = PROGRESSION[this.chordIndex % PROGRESSION.length];
    this.chordIndex = (this.chordIndex + 1) % PROGRESSION.length;

    // Soft warm bass & dreamy string-like pad
    this.playPadTone(chord.bass, 0, 3.9, 0.034);
    chord.pad.forEach((f) => this.playPadTone(f, 0.04, 3.8, 0.015));

    // Gentle piano/music-box melody arpeggio across the bar (3.4s)
    chord.arp.forEach((f, idx) => {
      this.playNote(f, 0.28 + idx * 0.78, 2.2, 0.036, 'sine');
    });
  }

  public startAmbientMusic(): void {
    if (this.musicActive) {
      this.ensureContext();
      return;
    }
    this.musicActive = true;
    this.ensureContext();
    this.scheduleChordBar();
    this.musicTimer = window.setInterval(() => {
      this.scheduleChordBar();
    }, 3400);
  }

  public stopAmbientMusic(): void {
    this.musicActive = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playEnter(): void {
    this.startAmbientMusic();
    const notes = [261.63, 329.63, 392.0, 493.88, 587.33];
    notes.forEach((f, idx) => this.playNote(f, idx * 0.14, 1.9, 0.05));
  }

  public playMemoryChime(index: number): void {
    const phrases = [
      [523.25, 659.25, 783.99],
      [440.0, 523.25, 659.25],
      [392.0, 493.88, 659.25],
      [493.88, 587.33, 783.99],
    ];
    const phrase = phrases[Math.abs(index) % phrases.length];
    phrase.forEach((f, i) => this.playNote(f, i * 0.18, 1.6, 0.04));
  }

  public playGoalReached(): void {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((f, i) => this.playNote(f, i * 0.11, 2.0, 0.055));
  }

  public playProposal(): void {
    const chord = [349.23, 440.0, 523.25, 659.25, 783.99];
    chord.forEach((f, i) => this.playNote(f, i * 0.22, 2.8, 0.055));
  }

  public playYesCelebration(): void {
    const sparkle = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    sparkle.forEach((f, i) => this.playNote(f, i * 0.11, 2.2, 0.065));
    [261.63, 329.63, 392.0].forEach((f) => this.playNote(f, 0.1, 3.2, 0.045));
  }

  public playNoBoop(): void {
    this.playNote(320, 0, 0.18, 0.035, 'triangle');
    this.playNote(270, 0.06, 0.2, 0.025, 'triangle');
  }
}

export const galleryAudio = new RomanticAudioEngine();
