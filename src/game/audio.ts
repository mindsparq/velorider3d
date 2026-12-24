import type { EngineProfile, UserSettings } from '../core/types';
import type { VoiceActor } from './banter';

// Original procedural synthwave loop: 108 BPM, A-minor progression (Am–F–C–G).
const MUSIC_STEP_SEC = 60 / 108 / 4; // 16th note
const MUSIC_CHORDS: readonly (readonly number[])[] = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [48, 52, 55], // C
  [55, 59, 62]  // G
];
const MUSIC_BASS = [45, 41, 36, 43] as const;
// 4-bar lead melody on the 16th grid (MIDI notes, 0 = rest)
const MUSIC_LEAD: readonly number[] = [
  76, 0, 0, 72, 0, 0, 74, 0, 76, 0, 79, 0, 0, 76, 74, 72,
  72, 0, 0, 69, 0, 0, 72, 0, 74, 0, 72, 0, 0, 69, 67, 69,
  67, 0, 0, 64, 0, 0, 67, 0, 72, 0, 74, 0, 0, 76, 74, 72,
  74, 0, 0, 71, 0, 0, 74, 0, 76, 0, 79, 0, 0, 76, 74, 71
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Procedural Web Audio API motorcycle exhaust, wind, Doppler pass, horn, scrape, crash synth
 * and an original synthwave background music sequencer. Zero downloaded MP3 assets.
 */
export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private profile: EngineProfile = 'single';
  private unlocked = false;
  private lastCoinMs = 0;
  private lastHurtMs = 0;
  private lastPingMs = 0;
  private lastAutoBlasterMs = 0;
  private latestSettings: UserSettings | null = null;
  private musicGain: GainNode | null = null;
  private musicDelay: DelayNode | null = null;
  private musicTimer: number | null = null;
  private musicNextTime = 0;
  private musicStepIdx = 0;
  private musicRunning = false;
  // Voiced banter (bundled MP3 clips decoded into Web Audio buffers)
  private voiceGain: GainNode | null = null;
  private voiceBuffers = new Map<string, AudioBuffer>();
  private voiceLoading = new Set<string>();
  private voiceManifest: Record<string, number> = {};
  private voiceManifestStarted = false;
  private lastPreloadKey = '';
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceNodes: AudioNode[] = [];
  private musicDuckUntil = 0;
  private lastEngineVol = 0.7;
  private lastVoiceLog = '';
  private voiceCurve: Float32Array<ArrayBuffer> | null = null;
  // Diagnostics (also useful for QA harnesses)
  public voicePlayCount = 0;
  public lastVoiceClip = '';

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      const comp = this.ctx.createDynamicsCompressor();
      this.masterGain = this.ctx.createGain();
      this.engineGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.engineGain.gain.value = 0.0;
      this.sfxGain.gain.value = 0.85;
      this.masterGain.gain.value = 0.8;

      // Background music bus with a soft feedback echo for lead & arpeggio
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicDelay = this.ctx.createDelay(1.0);
      this.musicDelay.delayTime.value = 0.3;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.3;
      const delayWet = this.ctx.createGain();
      delayWet.gain.value = 0.3;
      this.musicDelay.connect(delayFeedback);
      delayFeedback.connect(this.musicDelay);
      this.musicDelay.connect(delayWet);
      delayWet.connect(this.musicGain);
      this.musicGain.connect(comp);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 0.85;
      this.engineGain.connect(comp);
      this.sfxGain.connect(comp);
      this.voiceGain.connect(comp);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Build shared 2s white/pink-ish noise buffer
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.85 * b0 + 0.15 * white;
        data[i] = b0 * 2.2;
      }

      // Engine synth chain
      this.osc1 = this.ctx.createOscillator();
      this.osc2 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc2.type = 'triangle';
      const shaper = this.ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        curve[i] = Math.tanh(x * 2.6);
      }
      shaper.curve = curve;
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'bandpass';
      this.engFilter.Q.value = 1.6;
      this.engFilter.frequency.value = 320;

      this.osc1.connect(shaper);
      this.osc2.connect(shaper);
      shaper.connect(this.engFilter);
      this.engFilter.connect(this.engineGain);
      this.osc1.start();
      this.osc2.start();

      // Continuous wind rush loop
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.Q.value = 0.9;
      this.windFilter.frequency.value = 400;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxGain);
      windSrc.start();

      // Gentle rain ambience loop
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainHp = this.ctx.createBiquadFilter();
      rainHp.type = 'highpass';
      rainHp.frequency.value = 1600;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainHp);
      rainHp.connect(this.rainGain);
      this.rainGain.connect(this.sfxGain);
      rainSrc.start();

      // Nitro boost jet layer (band-passed noise, silent until boosted)
      const nitroSrc = this.ctx.createBufferSource();
      nitroSrc.buffer = this.noiseBuffer;
      nitroSrc.loop = true;
      this.nitroFilter = this.ctx.createBiquadFilter();
      this.nitroFilter.type = 'bandpass';
      this.nitroFilter.Q.value = 0.7;
      this.nitroFilter.frequency.value = 900;
      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;
      nitroSrc.connect(this.nitroFilter);
      this.nitroFilter.connect(this.nitroGain);
      this.nitroGain.connect(this.sfxGain);
      nitroSrc.start();

      this.unlocked = true;
      if (this.latestSettings) this.applySettings(this.latestSettings);
      this.startMusic();
      this.loadVoiceManifest();
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicRunning = false;
    this.stopVoice();
    try {
      void this.ctx?.close();
    } catch {
      // Ignore close errors
    }
    this.ctx = null;
    this.unlocked = false;
  }

  public setProfile(profile: EngineProfile): void {
    this.profile = profile;
  }

  public applySettings(settings: UserSettings): void {
    this.latestSettings = settings;
    if (!this.ctx || !this.masterGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(settings.muted ? 0 : settings.masterVolume, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.04);
    const vOn = settings.voiceEnabled !== false;
    const vVol = Number.isFinite(settings.voiceVolume) ? settings.voiceVolume : 0.9;
    this.voiceGain?.gain.setTargetAtTime(vOn ? Math.min(1.25, vVol * 1.1) : 0, now, 0.04);
    this.refreshMusicGain(now);
    const preloadKey = `${settings.voiceLang ?? 'en'}:${settings.riderVoice}`;
    if (preloadKey !== this.lastPreloadKey && Object.keys(this.voiceManifest).length > 0) {
      this.preloadActiveVoicePack(settings.voiceLang ?? 'en', settings.riderVoice);
    }
  }

  /** Music bus gain, smoothly ducked while a voice line is speaking. */
  private refreshMusicGain(now: number): void {
    if (!this.musicGain || !this.latestSettings) return;
    const ducked = now < this.musicDuckUntil ? 0.42 : 1;
    const target = this.latestSettings.musicVolume * 0.62 * ducked;
    this.musicGain.gain.setTargetAtTime(target, now, 0.07);
  }

  private duckMusicFor(durSec: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicDuckUntil = Math.max(this.musicDuckUntil, now + durSec + 0.25);
    this.refreshMusicGain(now);
    window.setTimeout(() => {
      if (this.ctx) this.refreshMusicGain(this.ctx.currentTime);
    }, (durSec + 0.35) * 1000);
  }

  // ---------------------------------------------------------------------------
  // Procedural background music (original composition, zero assets)
  // ---------------------------------------------------------------------------

  private startMusic(): void {
    if (this.musicRunning || !this.ctx || !this.musicGain) return;
    this.musicRunning = true;
    this.musicStepIdx = 0;
    this.musicNextTime = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 25);
    this.scheduleMusic();
  }

  private scheduleMusic(): void {
    if (!this.ctx || !this.musicRunning) return;
    const now = this.ctx.currentTime;
    if (this.musicNextTime < now - 0.4) this.musicNextTime = now + 0.06;
    while (this.musicNextTime < now + 0.14) {
      this.scheduleMusicStep(this.musicStepIdx, this.musicNextTime);
      this.musicStepIdx = (this.musicStepIdx + 1) % 64;
      this.musicNextTime += MUSIC_STEP_SEC;
    }
  }

  private musicVoice(
    t: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    filterFreq: number,
    sendDelay = false,
    attack = 0.012,
    detune = 0
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune !== 0) osc.detune.setValueAtTime(detune, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(filterFreq, t);
    lp.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    if (sendDelay && this.musicDelay) g.connect(this.musicDelay);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private musicNoise(t: number, dur: number, freq: number, q: number, vol: number, filterType: BiquadFilterType): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private scheduleMusicStep(step: number, t: number): void {
    if (!this.ctx) return;
    const bar = step >> 4;
    const s16 = step & 15;
    const chord = MUSIC_CHORDS[bar];
    const root = MUSIC_BASS[bar];

    // Warm pad chord at the start of each bar
    if (s16 === 0) {
      const barLen = MUSIC_STEP_SEC * 16;
      for (const note of chord) {
        const hz = midiToHz(note);
        this.musicVoice(t, hz, barLen * 0.96, 'triangle', 0.034, 900, false, 0.32, -5);
        this.musicVoice(t, hz, barLen * 0.96, 'sawtooth', 0.016, 700, false, 0.38, 6);
      }
    }

    // Driving bass line on 8th notes with octave accents
    if (s16 % 2 === 0) {
      const bassMidi = root + (s16 === 6 || s16 === 14 ? 12 : 0);
      this.musicVoice(t, midiToHz(bassMidi), 0.24, 'sawtooth', 0.095, 420, false, 0.006);
      this.musicVoice(t, midiToHz(bassMidi - 12), 0.24, 'triangle', 0.055, 300, false, 0.008);
    }

    // Shimmering arpeggio on 16ths
    const arpIdx = (s16 * 2 + (s16 >> 2)) % 3;
    const arpMidi = chord[arpIdx] + 12 + (s16 % 8 === 7 ? 12 : 0);
    this.musicVoice(t, midiToHz(arpMidi), 0.16, 'triangle', 0.028, 2400, true, 0.008);

    // Lead melody
    const lead = MUSIC_LEAD[step];
    if (lead > 0) {
      const hz = midiToHz(lead);
      this.musicVoice(t, hz, 0.34, 'triangle', 0.072, 2600, true, 0.014);
      this.musicVoice(t, hz * 2, 0.26, 'sine', 0.02, 4200, true, 0.01);
    }

    // Drums: kick, snare, hi-hat
    if (s16 === 0 || s16 === 8) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.15);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.17);
      osc.connect(g);
      g.connect(this.musicGain!);
      osc.start(t);
      osc.stop(t + 0.19);
    }
    if (s16 === 4 || s16 === 12) {
      this.musicNoise(t, 0.13, 1900, 0.8, 0.11, 'bandpass');
    }
    if (s16 % 2 === 0) {
      this.musicNoise(t, 0.032, 7200, 0.9, s16 % 4 === 2 ? 0.05 : 0.03, 'highpass');
    }
  }

  public updateRide(active: boolean, rpmNorm: number, throttle: number, speedMs: number, isRaining: boolean, engineVol: number, nitro = 0): void {
    if (!this.ctx || !this.osc1 || !this.osc2 || !this.engFilter || !this.engineGain || !this.windGain || !this.windFilter || !this.rainGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      this.rainGain.gain.setTargetAtTime(0, now, 0.18);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const baseHz: Record<EngineProfile, number> = { single: 28, ptwin: 42, vtwin: 32, inline4: 66 };
    const ratio2: Record<EngineProfile, number> = { single: 0.5, ptwin: 1.005, vtwin: 1.33, inline4: 2.0 };
    const f = baseHz[this.profile] * (1 + rpmNorm * 3.8) * (1 + nitro * 0.22);
    this.osc1.frequency.setTargetAtTime(f, now, 0.03);
    this.osc2.frequency.setTargetAtTime(f * ratio2[this.profile], now, 0.03);
    this.engFilter.frequency.setTargetAtTime(280 + rpmNorm * 1450 + throttle * 520 + nitro * 900, now, 0.04);
    this.lastEngineVol = engineVol;
    const engDuck = now < this.musicDuckUntil ? 0.68 : 1;
    this.engineGain.gain.setTargetAtTime(this.lastEngineVol * engDuck * (0.09 + throttle * 0.12 + nitro * 0.05), now, 0.05);

    const wNorm = Math.min(1, (speedMs * speedMs) / (75 * 75));
    this.windFilter.frequency.setTargetAtTime(260 + wNorm * 1150, now, 0.06);
    this.windGain.gain.setTargetAtTime(wNorm * 0.18, now, 0.06);

    this.rainGain.gain.setTargetAtTime(isRaining ? 0.065 : 0, now, 0.18);

    if (this.nitroGain && this.nitroFilter) {
      this.nitroGain.gain.setTargetAtTime(nitro * 0.22, now, 0.06);
      this.nitroFilter.frequency.setTargetAtTime(700 + nitro * 1900 + wNorm * 400, now, 0.08);
    }
  }

  /** Spatialised Doppler pass-by: side pan + speed-delta shifted filter sweep. */
  public playWhoosh(side: -1 | 1, highSpeed: boolean, combo: number, doppler = 1): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    const dop = Math.max(0.7, Math.min(1.6, doppler));
    f.frequency.setValueAtTime((highSpeed ? 1400 : 950) * dop, now);
    f.frequency.exponentialRampToValueAtTime(240 * dop, now + 0.28 / dop);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(highSpeed ? 0.34 : 0.22, now + 0.04 / dop);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28 / dop);

    const pan = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = side * -0.75;
      src.connect(f); f.connect(g); g.connect(pan); pan.connect(this.sfxGain);
    } else {
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
    }
    src.start(now);
    src.stop(now + 0.3);

    // Subtle rising combo chime
    const chime = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chime.type = 'triangle';
    const note = 440 + Math.min(10, combo) * 58;
    chime.frequency.setValueAtTime(note, now);
    chime.frequency.setValueAtTime(note * 1.25, now + 0.05);
    cg.gain.setValueAtTime(0.09, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    chime.connect(cg);
    cg.connect(this.sfxGain);
    chime.start(now);
    chime.stop(now + 0.19);
  }

  public playHorn(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (const freq of [410, 515]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.02);
      g.gain.setValueAtTime(0.16, now + 0.28);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      o.connect(lp); lp.connect(g); g.connect(this.sfxGain);
      o.start(now);
      o.stop(now + 0.37);
    }
  }

  public playScrape(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(hp); hp.connect(g); g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.3);
  }

  public playCrash(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.35);
    tg.gain.setValueAtTime(0.55, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    thud.connect(tg); tg.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.45);

    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.45, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    crunch.connect(lp); lp.connect(cg); cg.connect(this.sfxGain);
    crunch.start(now);
    crunch.stop(now + 0.62);
  }

  public playShiftPop(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  // ---------------------------------------------------------------------------
  // Road Riot Evolution SFX — all original procedural synthesis (no samples)
  // ---------------------------------------------------------------------------

  private tone(freqStart: number, freqEnd: number, dur: number, type: OscillatorType, vol: number, pan = 0, delay = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g);
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.sfxGain);
    } else {
      g.connect(this.sfxGain);
    }
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  private noiseHit(dur: number, freq: number, q: number, vol: number, pan = 0, filterType: BiquadFilterType = 'bandpass', delay = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.9 + Math.random() * 0.25;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(f);
    f.connect(g);
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.sfxGain);
    } else {
      g.connect(this.sfxGain);
    }
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** Descending plasma zap of the bike's energy blaster. */
  public playBlaster(): void {
    this.tone(1750, 260, 0.16, 'sawtooth', 0.13);
    this.tone(880, 140, 0.2, 'square', 0.06, 0, 0.01);
    this.noiseHit(0.07, 3400, 1.8, 0.1, 0);
  }

  public playDryFire(): void {
    this.tone(180, 120, 0.05, 'square', 0.05);
  }

  /** Lighter auto-fire zap so rapid shots never fatigue the ear. */
  public playAutoBlaster(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastAutoBlasterMs < 0.085) return;
    this.lastAutoBlasterMs = now;
    this.tone(1520, 430, 0.09, 'sawtooth', 0.05);
    this.noiseHit(0.045, 3600, 2.0, 0.04);
  }

  /** Traffic vehicle destroyed by the energy blaster. */
  public playVehicleExplode(pan = 0): void {
    this.tone(125, 30, 0.42, 'sine', 0.34, pan);
    this.tone(520, 85, 0.32, 'sawtooth', 0.1, pan);
    this.noiseHit(0.5, 1100, 0.6, 0.3, pan, 'lowpass');
    this.noiseHit(0.22, 3600, 1.6, 0.13, pan, 'bandpass', 0.05);
  }

  public playDroneHit(): void {
    this.tone(620, 980, 0.09, 'triangle', 0.12);
    this.noiseHit(0.09, 2600, 2.2, 0.14);
  }

  /** Drone pops: thump + metallic scatter + falling whine. */
  public playDroneExplode(pan = 0): void {
    this.tone(150, 34, 0.34, 'sine', 0.36, pan);
    this.tone(1100, 220, 0.42, 'sawtooth', 0.08, pan);
    this.noiseHit(0.42, 1500, 0.7, 0.3, pan, 'lowpass');
    this.noiseHit(0.2, 4200, 2.0, 0.16, pan, 'bandpass', 0.04);
  }

  /** Spatial drone proximity ping (panned, pitch rises with closeness). */
  public playDronePing(pan: number, distM: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPingMs < 0.32 && distM > 30) return;
    this.lastPingMs = now;
    const prox = Math.max(0, Math.min(1, 1 - distM / 70));
    this.tone(520 + prox * 640, 480 + prox * 560, 0.07, 'sine', 0.035 + prox * 0.06, pan);
  }

  /** Drone counter-zap: descending electric snap panned to threat side. */
  public playDroneZap(pan = 0): void {
    this.tone(1480, 320, 0.14, 'sawtooth', 0.09, pan);
    this.tone(760, 180, 0.18, 'square', 0.045, pan, 0.01);
    this.noiseHit(0.1, 2800, 2.4, 0.1, pan);
  }

  /** Coin pickup: bright ascending two-note blip, pitch climbs with streak. */
  public playCoin(streak: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoinMs < 0.035) return; // coalesce clustered coin lines
    this.lastCoinMs = now;
    const step = Math.min(12, Math.max(0, streak)) * 28;
    this.tone(880 + step, 990 + step, 0.06, 'triangle', 0.1);
    this.tone(1320 + step, 1760 + step, 0.1, 'sine', 0.09, 0, 0.045);
  }

  public playPowerup(kind: 'nitro' | 'shield' | 'repair'): void {
    const base = kind === 'nitro' ? 440 : kind === 'shield' ? 392 : 523;
    this.tone(base, base * 1.5, 0.12, 'triangle', 0.12);
    this.tone(base * 1.5, base * 2.0, 0.16, 'sine', 0.11, 0, 0.09);
    this.noiseHit(0.12, 3800, 1.5, 0.05, 0, 'bandpass', 0.02);
  }

  public playHurt(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHurtMs < 0.09) return;
    this.lastHurtMs = now;
    this.tone(190, 62, 0.2, 'sawtooth', 0.22);
    this.noiseHit(0.18, 900, 0.7, 0.24, 0, 'lowpass');
  }

  public playJump(): void {
    this.tone(260, 720, 0.22, 'triangle', 0.12);
    this.noiseHit(0.3, 1500, 0.6, 0.14, 0, 'bandpass');
  }

  public playLand(): void {
    this.tone(110, 42, 0.2, 'sine', 0.3);
    this.noiseHit(0.16, 600, 0.8, 0.2, 0, 'lowpass');
  }

  /** Marked crosswalk approach warning — gentle electronic bell, panned to the zone side. */
  public playPedestrianAlert(pan = 0): void {
    this.tone(1040, 1040, 0.09, 'sine', 0.09, pan);
    this.tone(780, 780, 0.12, 'sine', 0.08, pan, 0.11);
  }

  public playNearMiss(): void {
    this.tone(1320, 1760, 0.08, 'sine', 0.08);
    this.noiseHit(0.22, 1900, 1.2, 0.12, 0, 'bandpass');
  }

  public playShieldBreak(): void {
    this.tone(900, 180, 0.28, 'square', 0.09);
    this.noiseHit(0.28, 3000, 1.0, 0.14, 0, 'highpass');
  }

  /** Bright ascending celebratory arpeggio on Rider Level-Up. */
  public playLevelUpFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((hz, i) => {
      this.tone(hz, hz * 1.01, 0.26, 'triangle', 0.14, 0, i * 0.065);
      this.tone(hz * 2, hz * 2, 0.22, 'sine', 0.05, 0, i * 0.065);
    });
    this.noiseHit(0.22, 4200, 1.4, 0.06, 0, 'highpass', 0.26);
  }

  /** Energetic chord + sweep for Mega Power-Ups & Checkpoint Power Core grabs. */
  public playMegaPowerup(): void {
    this.tone(330, 880, 0.34, 'sawtooth', 0.09);
    this.tone(440, 660, 0.22, 'triangle', 0.13, -0.25, 0.05);
    this.tone(660, 990, 0.26, 'triangle', 0.13, 0.25, 0.12);
    this.tone(880, 1320, 0.36, 'sine', 0.14, 0, 0.2);
    this.noiseHit(0.28, 3200, 1.2, 0.08, 0, 'bandpass', 0.08);
  }

  // ---------------------------------------------------------------------------
  // Voiced banter playback (bundled neural MP3 clips + custom drop-in overrides)
  // ---------------------------------------------------------------------------

  private voicePreset(actor: VoiceActor): {
    pitch: number; gain: number; pan: number; lp: number; hp: number; drive: number; echo: number;
  } {
    // Organic micro-pitch jitter keeps repeated human lines feeling fresh.
    const jitter = 0.988 + Math.random() * 0.024;
    switch (actor) {
      case 'rider_m': return { pitch: jitter, gain: 1.06, pan: 0, lp: 0, hp: 90, drive: 0, echo: 0 };
      case 'crew': return { pitch: 1.0, gain: 0.94, pan: 0.18, lp: 3400, hp: 360, drive: 2, echo: 0.04 };
      case 'enemy_m': return { pitch: 0.96 * jitter, gain: 1.02, pan: -0.25, lp: 3800, hp: 220, drive: 4, echo: 0.1 };
      case 'enemy_f': return { pitch: 1.02 * jitter, gain: 1.0, pan: 0.25, lp: 4200, hp: 260, drive: 4, echo: 0.1 };
      case 'rider_f':
      default: return { pitch: jitter, gain: 1.05, pan: 0, lp: 0, hp: 110, drive: 0, echo: 0 };
    }
  }

  private preloadActiveVoicePack(voiceLang: string, riderVoice: string): void {
    const lang = voiceLang === 'ne' || voiceLang === 'hi' ? voiceLang : 'en';
    const suffix = riderVoice === 'male' ? '_m' : '_f';
    const key = `${lang}:${riderVoice}`;
    this.lastPreloadKey = key;
    const ids = Object.keys(this.voiceManifest).filter(id => {
      if (id.startsWith(`${lang}/`) && id.endsWith(suffix)) return true;
      if (id.startsWith('en/c_') || id.startsWith('en/e_')) return true;
      return false;
    }).filter(id => !this.voiceBuffers.has(id));
    let cursor = 0;
    const worker = (): void => {
      if (cursor >= ids.length) return;
      const id = ids[cursor++];
      void this.loadVoiceBuffer(id).then(() => worker());
    };
    for (let i = 0; i < 4; i++) worker();
  }

  private loadVoiceManifest(): void {
    if (this.voiceManifestStarted) return;
    this.voiceManifestStarted = true;
    try {
      const url = new URL('./audio/voice/manifest.json', window.location.href).toString();
      fetch(url)
        .then(r => (r.ok ? r.json() : {}))
        .then((m: Record<string, number>) => {
          if (!m || typeof m !== 'object') return;
          this.voiceManifest = m;
          const lang = this.latestSettings?.voiceLang ?? 'en';
          const gender = this.latestSettings?.riderVoice ?? 'female';
          this.preloadActiveVoicePack(lang, gender);
        })
        .catch(() => {
          // Voice clips are optional; visuals/captions still work without audio.
        });
    } catch {
      // Ignore URL/fetch errors on restricted environments.
    }
  }

  private async loadVoiceBuffer(clipId: string): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(clipId);
    if (cached) return cached;
    if (!this.ctx || this.voiceLoading.has(clipId)) return null;
    this.voiceLoading.add(clipId);
    try {
      const url = new URL(`./audio/voice/${clipId}.mp3`, window.location.href).toString();
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arr = await resp.arrayBuffer();
      const ctx = this.ctx;
      const buf = await new Promise<AudioBuffer>((resolve, reject) => {
        ctx.decodeAudioData(arr, resolve, reject);
      });
      this.voiceBuffers.set(clipId, buf);
      return buf;
    } catch (err) {
      console.warn(`[voice] failed to load ${clipId}`, err);
      return null;
    } finally {
      this.voiceLoading.delete(clipId);
    }
  }

  private getVoiceCurve(): Float32Array<ArrayBuffer> {
    if (this.voiceCurve) return this.voiceCurve;
    const c = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      c[i] = Math.tanh(x * 2.4);
    }
    this.voiceCurve = c;
    return c;
  }

  /** Estimated playback duration (seconds) for a clip in a given actor voice. */
  public getVoiceDuration(clipId: string, actor: VoiceActor): number {
    const preset = this.voicePreset(actor);
    const buf = this.voiceBuffers.get(clipId);
    const raw = buf?.duration ?? this.voiceManifest[clipId] ?? 1.9;
    return Math.max(0.25, raw / preset.pitch);
  }

  /**
   * Play a banter clip. Returns the playback duration in seconds so the
   * caption/director can chain the next line; audio itself is best-effort
   * (gracefully falls back to captions + estimated timing if decode is late).
   */
  public playVoice(clipId: string, actor: VoiceActor): number {
    const preset = this.voicePreset(actor);
    const fallbackDur = this.getVoiceDuration(clipId, actor);
    if (this.latestSettings && this.latestSettings.voiceEnabled === false) {
      return fallbackDur;
    }
    this.lastVoiceClip = clipId;
    this.voicePlayCount++;
    if (!this.ctx || !this.voiceGain || !this.unlocked) {
      if (this.unlocked) void this.loadVoiceBuffer(clipId);
      return fallbackDur;
    }
    const buf = this.voiceBuffers.get(clipId);
    if (!buf) {
      void this.loadVoiceBuffer(clipId);
      this.duckMusicFor(fallbackDur);
      if (this.lastVoiceLog !== clipId) {
        this.lastVoiceLog = clipId;
        console.info(`[voice] play ${clipId} (${actor}) ${fallbackDur.toFixed(2)}s [loading]`);
      }
      return fallbackDur;
    }

    this.stopVoice();
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = preset.pitch;

    const nodes: AudioNode[] = [];
    let last: AudioNode = src;
    if (preset.hp > 0) {
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = preset.hp;
      hp.Q.value = 0.7;
      last.connect(hp);
      last = hp;
      nodes.push(hp);
    }
    if (preset.lp > 0) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = preset.lp;
      lp.Q.value = 0.8;
      last.connect(lp);
      last = lp;
      nodes.push(lp);
    }
    if (preset.drive > 0) {
      const ws = this.ctx.createWaveShaper();
      ws.curve = this.getVoiceCurve();
      ws.oversample = '2x';
      last.connect(ws);
      last = ws;
      nodes.push(ws);
    }
    const g = this.ctx.createGain();
    g.gain.value = preset.gain;
    last.connect(g);
    last = g;
    nodes.push(g);

    let tail: AudioNode = last;
    if (preset.echo > 0) {
      const delay = this.ctx.createDelay(0.4);
      delay.delayTime.value = 0.085;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.22;
      const wet = this.ctx.createGain();
      wet.gain.value = preset.echo;
      last.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wet);
      wet.connect(this.voiceGain);
      tail = last;
      nodes.push(delay, fb, wet);
    }
    if (preset.pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = preset.pan;
      tail.connect(panner);
      panner.connect(this.voiceGain);
      nodes.push(panner);
    } else {
      tail.connect(this.voiceGain);
    }

    const dur = Math.max(0.25, buf.duration / preset.pitch);
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
        this.activeVoiceNodes = [];
      }
      try { src.disconnect(); } catch { /* ignore */ }
    };
    src.start(now);
    this.activeVoiceSource = src;
    this.activeVoiceNodes = nodes;
    this.duckMusicFor(dur);
    if (this.lastVoiceLog !== clipId) {
      this.lastVoiceLog = clipId;
      console.info(`[voice] play ${clipId} (${actor}) ${dur.toFixed(2)}s`);
    }
    return dur;
  }

  /** Immediately stop any active banter line (pause, garage, restart). */
  public stopVoice(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.onended = null;
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // Already stopped/ended
      }
    }
    for (const n of this.activeVoiceNodes) {
      try { n.disconnect(); } catch { /* ignore */ }
    }
    this.activeVoiceSource = null;
    this.activeVoiceNodes = [];
    if (this.ctx) {
      this.musicDuckUntil = Math.min(this.musicDuckUntil, this.ctx.currentTime);
      this.refreshMusicGain(this.ctx.currentTime);
    }
  }

  /** Snapshot for debugging / QA verification. */
  public getVoiceDiagnostics(): { unlocked: boolean; loaded: number; known: number; playing: boolean; playCount: number; lastClip: string } {
    return {
      unlocked: this.unlocked,
      loaded: this.voiceBuffers.size,
      known: Object.keys(this.voiceManifest).length,
      playing: this.activeVoiceSource !== null,
      playCount: this.voicePlayCount,
      lastClip: this.lastVoiceClip
    };
  }
}
