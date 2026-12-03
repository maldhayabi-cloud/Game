class SoundEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    delay = 0,
    gainVal = 0.16,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCorrect(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(523.25, 0.14, 'triangle', 0, 0.18);
    this.playTone(659.25, 0.16, 'triangle', 0.08, 0.18);
    this.playTone(783.99, 0.24, 'sine', 0.16, 0.16);
  }

  playSkip(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(392, 0.12, 'sawtooth', 0, 0.08);
    this.playTone(293.66, 0.18, 'sawtooth', 0.09, 0.08);
  }

  playRoundEnd(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(261.63, 0.28, 'sawtooth', 0, 0.12);
    this.playTone(220, 0.45, 'sawtooth', 0.22, 0.12);
  }

  playVictory(enabled: boolean): void {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.35, 'triangle', idx * 0.1, 0.16);
    });
  }

  playWarningTick(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(880, 0.05, 'sine', 0, 0.06);
  }
}

export const soundEngine = new SoundEngine();
