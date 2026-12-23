/**
 * Physically-Modeled Mechanical Keyboard Sound Synthesizer
 *
 * Uses Web Audio API with:
 *  - Pre-generated pink & white noise buffers (realistic mechanical click transients)
 *  - Bandpass / lowpass resonant body filtering (no harsh bare square/sawtooth waves)
 *  - DynamicsCompressorNode limiter (zero clipping during rapid typing)
 *  - Subtle pitch & gain micro-variation + distinct key weights (Space, Enter, Backspace)
 *  - Separate subtle key-release (upstroke) sound
 *  - Voice limiting (max 6 concurrent key voices)
 *
 * 100% original synthesized audio — zero external copyrighted audio files.
 */

export type SoundProfile = 'tactile' | 'thock' | 'clicky';
export type KeyWeight = 'normal' | 'space' | 'enter' | 'backspace';

const MAX_CONCURRENT_VOICES = 6;

export class AudioGenerator {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private activeVoices = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.08;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(this.ctx, 0.08);
      this.pinkNoiseBuffer = this.createPinkNoiseBuffer(this.ctx, 0.12);
    }
    return this.ctx;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private weightParams(weight: KeyWeight): { pitchMult: number; gainMult: number; decayMult: number } {
    switch (weight) {
      case 'space':
        return { pitchMult: 0.72, gainMult: 1.05, decayMult: 1.35 };
      case 'enter':
        return { pitchMult: 0.82, gainMult: 1.12, decayMult: 1.25 };
      case 'backspace':
        return { pitchMult: 0.9, gainMult: 0.85, decayMult: 0.9 };
      default:
        return { pitchMult: 1.0, gainMult: 1.0, decayMult: 1.0 };
    }
  }

  private jitter(range: number): number {
    return 1 + (Math.random() * 2 - 1) * range;
  }

  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.unlocked = ctx.state === 'running';
    } catch (err) {
      console.warn('AudioContext unlock failed:', err);
    }
  }

  private trackVoice(durationSec: number): boolean {
    if (this.activeVoices >= MAX_CONCURRENT_VOICES) return false;
    this.activeVoices++;
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil(durationSec * 1000) + 15);
    return true;
  }

  private playFilteredBurst(
    ctx: AudioContext,
    buffer: AudioBuffer,
    freq: number,
    q: number,
    gainPeak: number,
    attackSec: number,
    decaySec: number,
    startTime: number,
    filterType: BiquadFilterType = 'bandpass'
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + attackSec + decaySec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor!);

    const end = startTime + attackSec + decaySec + 0.01;
    src.start(startTime);
    src.stop(end);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  private playBodyResonance(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    gainPeak: number,
    decaySec: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35, endFreq), startTime + decaySec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), startTime + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

    osc.connect(gain);
    gain.connect(this.compressor!);

    osc.start(startTime);
    osc.stop(startTime + decaySec + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  /**
   * Balanced tactile mechanical key press (Cherry MX Brown inspired)
   */
  playTactile(volume: number = 0.5, weight: KeyWeight = 'normal'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.pinkNoiseBuffer || !this.whiteNoiseBuffer) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!this.trackVoice(0.06)) return;

    const now = ctx.currentTime;
    const wp = this.weightParams(weight);
    const pj = this.jitter(0.06);
    const gj = this.jitter(0.09);
    const v = volume * wp.gainMult * gj;

    // 1. Soft tactile stem bump (pink noise body)
    this.playFilteredBurst(
      ctx,
      this.pinkNoiseBuffer,
      980 * wp.pitchMult * pj,
      1.6,
      v * 0.65,
      0.0015,
      0.022 * wp.decayMult,
      now
    );

    // 2. Subtle crisp top transient
    this.playFilteredBurst(
      ctx,
      this.whiteNoiseBuffer,
      2100 * wp.pitchMult * pj,
      2.2,
      v * 0.16,
      0.001,
      0.009,
      now
    );

    // 3. Warm housing resonance
    this.playBodyResonance(
      ctx,
      210 * wp.pitchMult * pj,
      105 * wp.pitchMult,
      v * 0.24,
      0.028 * wp.decayMult,
      now
    );
  }

  /**
   * Deep soft lubed mechanical press (Topre / Thock inspired)
   */
  playThock(volume: number = 0.5, weight: KeyWeight = 'normal'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!this.trackVoice(0.08)) return;

    const now = ctx.currentTime;
    const wp = this.weightParams(weight);
    const pj = this.jitter(0.05);
    const gj = this.jitter(0.08);
    const v = volume * wp.gainMult * gj;

    // 1. Warm low-mid keycap bottom-out (filtered pink noise)
    this.playFilteredBurst(
      ctx,
      this.pinkNoiseBuffer,
      460 * wp.pitchMult * pj,
      1.3,
      v * 0.85,
      0.002,
      0.036 * wp.decayMult,
      now,
      'bandpass'
    );

    // 2. Gentle deep body thump
    this.playBodyResonance(
      ctx,
      138 * wp.pitchMult * pj,
      62 * wp.pitchMult,
      v * 0.36,
      0.045 * wp.decayMult,
      now
    );
  }

  /**
   * Crisp classic typewriter-inspired mechanical snap (filtered noise, zero harsh square/saw)
   */
  playClicky(volume: number = 0.5, weight: KeyWeight = 'normal'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.whiteNoiseBuffer || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!this.trackVoice(0.055)) return;

    const now = ctx.currentTime;
    const wp = this.weightParams(weight);
    const pj = this.jitter(0.07);
    const gj = this.jitter(0.08);
    const v = volume * wp.gainMult * gj;

    // 1. Crisp mechanical leaf click (short bandpass white noise)
    this.playFilteredBurst(
      ctx,
      this.whiteNoiseBuffer,
      2650 * wp.pitchMult * pj,
      3.0,
      v * 0.34,
      0.0008,
      0.008,
      now
    );

    // 2. Soft mid-range housing follow-through
    this.playFilteredBurst(
      ctx,
      this.pinkNoiseBuffer,
      780 * wp.pitchMult * pj,
      1.4,
      v * 0.48,
      0.002,
      0.022 * wp.decayMult,
      now + 0.003
    );

    // 3. Brief damped keycap body
    this.playBodyResonance(
      ctx,
      260 * wp.pitchMult * pj,
      130 * wp.pitchMult,
      v * 0.16,
      0.02 * wp.decayMult,
      now + 0.002
    );
  }

  /**
   * Subtle upstroke sound on key release (gives tactile realism)
   */
  playRelease(profile: SoundProfile, volume: number = 0.5, weight: KeyWeight = 'normal'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') return;
    if (!this.trackVoice(0.03)) return;

    const now = ctx.currentTime;
    const wp = this.weightParams(weight);
    const pj = this.jitter(0.08);
    const baseFreq = profile === 'thock' ? 680 : profile === 'clicky' ? 1750 : 1250;

    this.playFilteredBurst(
      ctx,
      this.pinkNoiseBuffer,
      baseFreq * wp.pitchMult * pj,
      2.0,
      volume * 0.22 * wp.gainMult,
      0.001,
      0.014,
      now
    );
  }

  /**
   * Soft muted low wooden knock on error (clear feedback, never grating)
   */
  playError(volume: number = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.pinkNoiseBuffer) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!this.trackVoice(0.11)) return;

    const now = ctx.currentTime;
    const v = volume * 0.35;

    this.playBodyResonance(ctx, 175, 118, v * 0.65, 0.065, now);
    this.playFilteredBurst(ctx, this.pinkNoiseBuffer, 320, 2.2, v * 0.4, 0.002, 0.04, now);
  }

  /**
   * Gentle completion / star unlock chime
   */
  playStar(starNum: number, volume: number = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!this.trackVoice(0.18)) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const baseFreq = notes[Math.min(Math.max(0, starNum - 1), notes.length - 1)] || 659.25;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume * 0.2, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.compressor!);

    osc.start(now);
    osc.stop(now + 0.17);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
}
