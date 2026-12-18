import type { CastleZone, MusicMood } from './types';

const TRACK_EXTERIOR = `${import.meta.env.BASE_URL}assets/aistudio/The_Last_Prayer_Of_Iron_96147c48.mp3`;
const TRACK_COMBAT = `${import.meta.env.BASE_URL}assets/aistudio/The_Weight_of_Stone_39ddc2d9.mp3`;

// D Phrygian / Harmonic Minor frequencies for procedural Gothic Synthwave & Calm Interludes
const SCALE_CALM = [146.83, 155.56, 174.61, 220.0, 233.08, 293.66, 329.63, 349.23, 440.0];
const BASS_CASTLE = [73.42, 73.42, 87.31, 82.41, 65.41, 65.41, 58.27, 65.41];
const ARP_CASTLE = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66];

export class SuperDjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private synthGain: GainNode | null = null;

  private exteriorAudio: HTMLAudioElement | null = null;
  private combatAudio: HTMLAudioElement | null = null;

  private currentMood: MusicMood = 'title';
  private desiredMood: MusicMood = 'title';
  private interludeTimer = 0;
  private combatCooldown = 0;
  private muted = false;
  private musicVolume = 0.55;
  private sfxVolume = 0.72;
  private unlocked = false;

  private exteriorVol = 0;
  private combatVol = 0;
  private synthVol = 0;

  private stepIndex = 0;
  private schedulerId: number | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  public getMood(): MusicMood {
    return this.currentMood;
  }

  public getTrackLabel(): string {
    if (this.muted) return 'Áudio Silenciado';
    switch (this.currentMood) {
      case 'boss':
        return 'DJ · Chefe: The Weight of Stone (Overdrive)';
      case 'combat':
        return 'DJ · Combate: The Weight of Stone';
      case 'exterior':
      case 'title':
        return 'DJ · Castelo Exterior: The Last Prayer of Iron';
      case 'castle':
        return 'DJ · Nave Gótica: Síntese Silícica ao Vivo';
      case 'calm':
      default:
        return 'DJ · Interlúdio Silícico Generativo';
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 1, this.ctx.currentTime, 0.08);
    }
    this.applyDeckVolumes();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setVolumes(music: number, sfx: number): void {
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
    this.applyDeckVolumes();
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    this.unlocked = true;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.synthGain = this.ctx.createGain();
      this.synthGain.gain.value = 0.001;
      this.synthGain.connect(this.masterGain);

      // Continuous subtle dark drone bed for seamless procedural transitions
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.14;
      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 260;

      this.droneOsc1 = this.ctx.createOscillator();
      this.droneOsc1.type = 'sawtooth';
      this.droneOsc1.frequency.value = 73.42; // D2
      this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc2.type = 'triangle';
      this.droneOsc2.frequency.value = 110.0; // A2

      this.droneOsc1.connect(droneFilter);
      this.droneOsc2.connect(droneFilter);
      droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.synthGain);
      this.droneOsc1.start();
      this.droneOsc2.start();

      // HTML5 Audio decks for user-uploaded MP3 tracks
      this.exteriorAudio = new Audio(TRACK_EXTERIOR);
      this.exteriorAudio.preload = 'auto';
      this.exteriorAudio.volume = 0;
      this.exteriorAudio.addEventListener('ended', () => {
        // When track ends, Super DJ seamlessly enters a generative calm interlude for 16s before re-cueing!
        this.interludeTimer = 16;
        this.currentMood = 'calm';
      });

      this.combatAudio = new Audio(TRACK_COMBAT);
      this.combatAudio.preload = 'auto';
      this.combatAudio.volume = 0;
      this.combatAudio.addEventListener('ended', () => {
        if (this.desiredMood === 'combat' || this.desiredMood === 'boss') {
          this.combatAudio!.currentTime = 0;
          void this.combatAudio!.play().catch(() => {});
        } else {
          this.interludeTimer = 12;
          this.currentMood = 'calm';
        }
      });

      this.startProceduralScheduler();
    } catch {
      // Headless or audio-restricted browser fallback
    }
  }

  private startProceduralScheduler(): void {
    if (this.schedulerId !== null) return;
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.synthGain || this.muted || this.ctx.state !== 'running') return;
      if (this.synthVol < 0.02) return;

      const now = this.ctx.currentTime;
      const isCastleSynth = this.currentMood === 'castle';

      if (isCastleSynth) {
        // Gothic Synthwave pulse for Castle Interior / Library / Throne Nave
        const bassFreq = BASS_CASTLE[Math.floor(this.stepIndex / 4) % BASS_CASTLE.length];
        const arpFreq = ARP_CASTLE[this.stepIndex % ARP_CASTLE.length];

        if (this.stepIndex % 2 === 0) {
          this.triggerSynthVoice(bassFreq, 'sawtooth', 0.28, 0.16, 480, now);
        }
        this.triggerSynthVoice(arpFreq, 'triangle', 0.22, 0.08, 1800, now);

        if (this.stepIndex % 8 === 0) {
          // Ethereal gothic choir pad swell
          this.triggerSynthVoice(arpFreq * 0.5, 'sine', 1.4, 0.09, 900, now);
          this.triggerSynthVoice(arpFreq * 0.75, 'sine', 1.4, 0.07, 900, now);
        }
      } else {
        // Calm Generative Interlude ("encher linguiça" seamlessly when calm or between tracks)
        if (this.stepIndex % 5 === 0) {
          const note = SCALE_CALM[(this.stepIndex * 3) % SCALE_CALM.length];
          this.triggerSynthVoice(note, 'sine', 1.6, 0.09, 1200, now);
          if (this.stepIndex % 10 === 0) {
            this.triggerSynthVoice(note * 1.5, 'triangle', 1.1, 0.045, 1600, now);
          }
        }
      }
      this.stepIndex = (this.stepIndex + 1) % 128;
    }, 240);
  }

  private triggerSynthVoice(
    freq: number,
    type: OscillatorType,
    dur: number,
    amp: number,
    cutoff: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.synthGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), startTime + dur);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(amp, startTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.synthGain);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.05);
  }

  public updateContext(
    dt: number,
    params: {
      inTitle: boolean;
      inDialogue: boolean;
      zone: CastleZone;
      inCombat: boolean;
      inBossFight: boolean;
      isPaused: boolean;
    },
  ): void {
    if (!this.unlocked) return;

    if (params.inCombat || params.inBossFight) {
      this.combatCooldown = 5.5;
      this.interludeTimer = 0;
    } else if (this.combatCooldown > 0) {
      this.combatCooldown = Math.max(0, this.combatCooldown - dt);
    }

    if (params.inTitle) {
      this.desiredMood = 'title';
    } else if (params.inBossFight) {
      this.desiredMood = 'boss';
    } else if (params.inCombat || this.combatCooldown > 0) {
      this.desiredMood = 'combat';
    } else if (params.inDialogue || params.zone === 'secret' || this.interludeTimer > 0) {
      if (this.interludeTimer > 0) {
        this.interludeTimer = Math.max(0, this.interludeTimer - dt);
      }
      this.desiredMood = 'calm';
    } else if (params.zone === 'exterior' || params.zone === 'bridge') {
      this.desiredMood = 'exterior';
    } else {
      // Castle interior: courtyard, library, throne (out of combat)
      this.desiredMood = 'castle';
    }

    this.currentMood = this.desiredMood;

    // Smooth Super-DJ crossfade targets
    const pauseScale = params.isPaused ? 0.35 : 1.0;
    const targetExt =
      this.currentMood === 'title' || this.currentMood === 'exterior' ? 1 * pauseScale : 0;
    const targetCombat =
      this.currentMood === 'combat' || this.currentMood === 'boss' ? 1 * pauseScale : 0;
    const targetSynth =
      this.currentMood === 'castle' || this.currentMood === 'calm'
        ? 1 * pauseScale
        : 0.08 * pauseScale; // tiny ambient bed always alive

    const fadeRate = 1 - Math.exp(-1.8 * dt);
    this.exteriorVol += (targetExt - this.exteriorVol) * fadeRate;
    this.combatVol += (targetCombat - this.combatVol) * fadeRate;
    this.synthVol += (targetSynth - this.synthVol) * fadeRate;

    this.applyDeckVolumes();
  }

  private applyDeckVolumes(): void {
    const muteMult = this.muted ? 0 : this.musicVolume;

    if (this.exteriorAudio) {
      const v = Math.max(0, Math.min(1, this.exteriorVol * muteMult));
      this.exteriorAudio.volume = v;
      if (v > 0.02 && this.exteriorAudio.paused && !this.muted && this.interludeTimer <= 0) {
        void this.exteriorAudio.play().catch(() => {});
      } else if ((v <= 0.01 || this.muted) && !this.exteriorAudio.paused) {
        this.exteriorAudio.pause();
      }
    }

    if (this.combatAudio) {
      const boost = this.currentMood === 'boss' ? 1.1 : 1.0;
      const v = Math.max(0, Math.min(1, this.combatVol * muteMult * boost));
      this.combatAudio.volume = v;
      if (v > 0.02 && this.combatAudio.paused && !this.muted) {
        void this.combatAudio.play().catch(() => {});
      } else if ((v <= 0.01 || this.muted) && !this.combatAudio.paused) {
        this.combatAudio.pause();
      }
    }

    if (this.synthGain && this.ctx) {
      const sv = Math.max(0.0001, this.synthVol * muteMult * 0.85);
      this.synthGain.gain.setTargetAtTime(sv, this.ctx.currentTime, 0.12);
    }
  }

  // Weight-scaled procedural Web Audio SFX
  public playSfx(
    kind:
      | 'slash'
      | 'heavy'
      | 'hit'
      | 'parry'
      | 'hurt'
      | 'dodge'
      | 'jump'
      | 'step'
      | 'magic_swarm'
      | 'magic_rupture'
      | 'magic_shield'
      | 'magic_warp'
      | 'heal'
      | 'levelup'
      | 'chest'
      | 'telegraph',
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    switch (kind) {
      case 'slash':
        this.playNoiseBurst(0.11, 2400 * jitter, 600, 0.22, now);
        this.playTone(340 * jitter, 140, 'triangle', 0.1, 0.14, now);
        break;
      case 'heavy':
        this.playNoiseBurst(0.22, 1600 * jitter, 220, 0.34, now);
        this.playTone(170 * jitter, 58, 'sawtooth', 0.24, 0.25, now);
        break;
      case 'hit':
        this.playTone(155 * jitter, 46, 'sawtooth', 0.13, 0.28, now);
        this.playNoiseBurst(0.08, 1200, 300, 0.24, now);
        break;
      case 'parry':
        this.playTone(980 * jitter, 1480, 'triangle', 0.22, 0.32, now);
        this.playTone(1480 * jitter, 2120, 'sine', 0.28, 0.25, now);
        break;
      case 'hurt':
        this.playTone(125, 42, 'sawtooth', 0.22, 0.32, now);
        this.playNoiseBurst(0.15, 700, 140, 0.25, now);
        break;
      case 'dodge':
        this.playNoiseBurst(0.14, 1900, 500, 0.18, now);
        break;
      case 'jump':
        this.playTone(180 * jitter, 310, 'sine', 0.11, 0.14, now);
        break;
      case 'step':
        this.playNoiseBurst(0.035, 420 * jitter, 160, 0.07, now);
        break;
      case 'magic_swarm':
        this.playTone(520, 880, 'sawtooth', 0.26, 0.16, now);
        this.playTone(780, 420, 'square', 0.28, 0.1, now + 0.04);
        break;
      case 'magic_rupture':
        this.playTone(220, 40, 'sawtooth', 0.42, 0.34, now);
        this.playNoiseBurst(0.32, 1400, 120, 0.28, now);
        break;
      case 'magic_shield':
        this.playTone(320, 640, 'sine', 0.32, 0.2, now);
        this.playTone(480, 960, 'triangle', 0.32, 0.15, now + 0.03);
        break;
      case 'magic_warp':
        this.playTone(900, 220, 'sine', 0.2, 0.22, now);
        this.playNoiseBurst(0.16, 3200, 800, 0.2, now);
        break;
      case 'heal':
        this.playTone(440, 554.37, 'sine', 0.22, 0.18, now);
        this.playTone(554.37, 659.25, 'sine', 0.28, 0.16, now + 0.08);
        break;
      case 'levelup':
      case 'chest':
        [293.66, 369.99, 440, 587.33].forEach((f, i) => {
          this.playTone(f, f * 1.01, 'triangle', 0.42, 0.2, now + i * 0.07);
        });
        break;
      case 'telegraph':
        this.playTone(260, 620, 'sawtooth', 0.3, 0.16, now);
        break;
    }
  }

  private playTone(
    f0: number,
    f1: number,
    type: OscillatorType,
    dur: number,
    amp: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startTime + dur);
    gain.gain.setValueAtTime(amp, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playNoiseBurst(
    dur: number,
    fStart: number,
    fEnd: number,
    amp: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(fStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), startTime + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  public dispose(): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.exteriorAudio?.pause();
    this.combatAudio?.pause();
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
