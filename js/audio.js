/**
 * A tiny, fully procedural coastal soundscape.
 * No audio files; just filtered noise and two carefully shaped gull calls.
 */
export class AmbientAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.started = false;
    this._timers = [];
    this._gullTimer = null;
    this._nodes = [];
  }

  _createNoiseBuffer(context, seconds = 7) {
    const sampleRate = context.sampleRate;
    const length = sampleRate * seconds;
    const buffer = context.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.985 + white * 0.015;
        const swell = 0.72 + Math.sin((i / sampleRate) * 0.38 + channel * 1.4) * 0.16;
        data[i] = last * swell * 6.5;
      }
    }
    return buffer;
  }

  async enable() {
    if (typeof window === "undefined") return false;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    try {
      if (!this.context) {
        this.context = new AudioContextClass();
        this._buildGraph();
        this.started = true;
      }
      if (this.context.state === "suspended") await this.context.resume();
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.linearRampToValueAtTime(0.5, now + 1.6);
      this.enabled = true;
      this._scheduleGull(4.5 + Math.random() * 5);
      return true;
    } catch (error) {
      console.warn("Ambient audio unavailable", error);
      return false;
    }
  }

  disable() {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
    this.master.gain.linearRampToValueAtTime(0.0001, now + 0.8);
    this.enabled = false;
    if (this._gullTimer) {
      clearTimeout(this._gullTimer);
      this._gullTimer = null;
    }
  }

  _buildGraph() {
    const ctx = this.context;
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -22;
    compressor.knee.value = 28;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.02;
    compressor.release.value = 0.8;
    this.master = master;
    master.connect(compressor);
    compressor.connect(ctx.destination);
    this._nodes.push(master, compressor);

    const noise = this._createNoiseBuffer(ctx, 8);

    // Low, breathing sea.
    const seaSource = ctx.createBufferSource();
    seaSource.buffer = noise;
    seaSource.loop = true;
    const seaFilter = ctx.createBiquadFilter();
    seaFilter.type = "lowpass";
    seaFilter.frequency.value = 420;
    seaFilter.Q.value = 0.45;
    const seaGain = ctx.createGain();
    seaGain.gain.value = 0.075;
    const seaLfo = ctx.createOscillator();
    seaLfo.type = "sine";
    seaLfo.frequency.value = 0.085;
    const seaLfoGain = ctx.createGain();
    seaLfoGain.gain.value = 0.031;
    seaLfo.connect(seaLfoGain);
    seaLfoGain.connect(seaGain.gain);
    seaSource.connect(seaFilter);
    seaFilter.connect(seaGain);
    seaGain.connect(master);
    seaSource.start();
    seaLfo.start();
    this._nodes.push(seaSource, seaFilter, seaGain, seaLfo, seaLfoGain);

    // The lap and hiss at the shoreline.
    const washSource = ctx.createBufferSource();
    washSource.buffer = noise;
    washSource.loop = true;
    washSource.playbackRate.value = 0.87;
    const washFilter = ctx.createBiquadFilter();
    washFilter.type = "bandpass";
    washFilter.frequency.value = 980;
    washFilter.Q.value = 0.68;
    const washGain = ctx.createGain();
    washGain.gain.value = 0.038;
    const washLfo = ctx.createOscillator();
    washLfo.type = "sine";
    washLfo.frequency.value = 0.13;
    const washLfoGain = ctx.createGain();
    washLfoGain.gain.value = 0.024;
    washLfo.connect(washLfoGain);
    washLfoGain.connect(washGain.gain);
    washSource.connect(washFilter);
    washFilter.connect(washGain);
    washGain.connect(master);
    washSource.start();
    washLfo.start();
    this._nodes.push(washSource, washFilter, washGain, washLfo, washLfoGain);

    // Wind moving across the cliff.
    const windSource = ctx.createBufferSource();
    windSource.buffer = noise;
    windSource.loop = true;
    windSource.playbackRate.value = 1.64;
    const windHigh = ctx.createBiquadFilter();
    windHigh.type = "highpass";
    windHigh.frequency.value = 900;
    const windLow = ctx.createBiquadFilter();
    windLow.type = "lowpass";
    windLow.frequency.value = 2200;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.014;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.047;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.008;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windGain.gain);
    windSource.connect(windHigh);
    windHigh.connect(windLow);
    windLow.connect(windGain);
    windGain.connect(master);
    windSource.start();
    windLfo.start();
    this._nodes.push(windSource, windHigh, windLow, windGain, windLfo, windLfoGain);
  }

  _scheduleGull(delay) {
    if (this._gullTimer) clearTimeout(this._gullTimer);
    this._gullTimer = setTimeout(() => {
      if (this.enabled) {
        this._gullCall();
        this._scheduleGull(11 + Math.random() * 16);
      }
    }, delay * 1000);
  }

  _gullCall() {
    if (!this.enabled || !this.context) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const offset = (Math.random() - 0.5) * 1.2;
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.4 + (Math.random() - 0.5) * 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(pan);
    pan.connect(this.master);

    const shimmer = ctx.createBiquadFilter();
    shimmer.type = "bandpass";
    shimmer.frequency.value = 1500;
    shimmer.Q.value = 2.2;
    shimmer.connect(gain);

    const call = ctx.createOscillator();
    call.type = "sawtooth";
    call.frequency.setValueAtTime(880 + offset * 80, now);
    call.frequency.exponentialRampToValueAtTime(1640 + offset * 100, now + 0.16);
    call.frequency.exponentialRampToValueAtTime(1180 + offset * 80, now + 0.42);
    call.frequency.exponentialRampToValueAtTime(720, now + 0.66);

    const second = ctx.createOscillator();
    second.type = "triangle";
    second.frequency.setValueAtTime(1320, now + 0.3);
    second.frequency.exponentialRampToValueAtTime(980, now + 0.73);
    const secondGain = ctx.createGain();
    secondGain.gain.value = 0.2;
    second.connect(secondGain);
    secondGain.connect(shimmer);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.012, now + 0.32);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    call.connect(shimmer);
    call.start(now);
    call.stop(now + 0.75);
    second.start(now + 0.3);
    second.stop(now + 0.79);

    setTimeout(() => {
      try {
        pan.disconnect();
        shimmer.disconnect();
        gain.disconnect();
        secondGain.disconnect();
      } catch (_) {
        /* already disconnected */
      }
    }, 1200);
  }

  setNightAmount(value) {
    if (!this.master || !this.context) return;
    const now = this.context.currentTime;
    const target = this.enabled ? 0.5 - value * 0.13 : 0.0001;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + 2.5);
  }

  dispose() {
    this.disable();
    if (this._gullTimer) clearTimeout(this._gullTimer);
    if (this.context) {
      this.context.close().catch(() => {});
      this.context = null;
    }
    this._nodes = [];
    this.started = false;
  }
}