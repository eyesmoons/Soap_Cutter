class AsmrSoapAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastRibbonAt = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      // 1.5s granular crisp noise buffer for realistic dry handmade soap texture
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buffer.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        // High-pass emphasis + tiny dry micro-pops simulating soap grain
        const microCrack = Math.random() < 0.015 ? (Math.random() * 2 - 1) * 1.45 : 0;
        const val = (white - prev * 0.45) * 0.65 + microCrack * 0.35;
        ch[i] = Math.max(-1, Math.min(1, val));
        prev = white;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  /**
   * Crisp curling ribbon shave sound: responds dynamically to drag velocity & soap crispness
   */
  playRibbonShave(speed: number, crispness: number = 1.0) {
    const nowMs = performance.now();
    // Rate-limit slightly so rapid pointermove blends smoothly without clipping
    if (nowMs - this.lastRibbonAt < 46) return;
    this.lastRibbonAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const clampedSpeed = Math.max(0.25, Math.min(2.2, speed));
    const dur = 0.085 + Math.random() * 0.045;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const offset = Math.random() * 1.1;

    // Band 1: Crisp papery high-mid soap scraping edge
    const highBand = ctx.createBiquadFilter();
    highBand.type = 'bandpass';
    highBand.frequency.setValueAtTime(
      (2350 + clampedSpeed * 650 + Math.random() * 300) * crispness,
      now
    );
    highBand.Q.value = 2.1;

    // Band 2: Warm low-mid waxy blade friction
    const bodyBand = ctx.createBiquadFilter();
    bodyBand.type = 'bandpass';
    bodyBand.frequency.setValueAtTime((820 + clampedSpeed * 180) * crispness, now);
    bodyBand.Q.value = 1.4;

    const gain = ctx.createGain();
    const peak = Math.min(0.24, 0.1 + clampedSpeed * 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(highBand);
    src.connect(bodyBand);
    highBand.connect(gain);
    bodyBand.connect(gain);
    gain.connect(ctx.destination);

    src.start(now, offset, dur + 0.02);
  }

  /**
   * Snappy ASMR soap cubes popping off in a mini cascade ("ka-ta-ka-ta!")
   */
  playCubeCrunch(crispness: number = 1.0, burstCount: number = 3) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const count = Math.max(1, Math.min(4, burstCount));
    for (let i = 0; i < count; i++) {
      const delay = i * (0.026 + Math.random() * 0.016);
      const t = ctx.currentTime + delay;

      // 1) Dry brittle snap noise transient
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((2600 + i * 240 + Math.random() * 450) * crispness, t);
      bp.Q.value = 3.2;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, t);
      nGain.gain.exponentialRampToValueAtTime(0.18, t + 0.005);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(t, Math.random() * 1.1, 0.055);

      // 2) Delicate woody soap-cube clack resonance
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const baseFreq = (560 + i * 75 + Math.random() * 110) * crispness;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, t + 0.036);

      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(0.0001, t);
      oGain.gain.exponentialRampToValueAtTime(0.065, t + 0.004);
      oGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

      osc.connect(oGain);
      oGain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  /**
   * Soft tactile paper tap for switching soap bars or buttons
   */
  playSwitchSoft() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Gentle calming harp/kalimba chord when finishing a full soap bar
   */
  playBarComplete() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 987.77];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.065, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }
}

export const asmrAudio = new AsmrSoapAudioEngine();

/**
 * Mirrors WeChat Mini Program `wx.vibrateShort({ type: 'light' })`
 */
export function triggerHaptic(kind: 'light' | 'cube' | 'complete', enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    if (kind === 'light') {
      navigator.vibrate(10);
    } else if (kind === 'cube') {
      navigator.vibrate([10, 18, 12]);
    } else {
      navigator.vibrate([14, 30, 18]);
    }
  } catch {
    // ignore unsupported device errors
  }
}
