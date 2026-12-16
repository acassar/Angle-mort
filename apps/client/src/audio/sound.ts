import { useSyncExternalStore } from "react";
import type { Cue } from "./cues";
import { DEFAULT_PREFS, SOUND_KEY, parsePrefs, sliderGain, type SoundPrefs } from "./prefs";
import { RadarMusic } from "./music";
import { envelope } from "./synth";

/**
 * Tout le son du jeu, synthétisé avec Web Audio : aucun fichier à charger ni droit à céder, et le
 * PWA reste léger hors ligne. Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur :
 * le contexte audio naît au premier toucher ou à la première touche du clavier.
 */
/** Gain de sortie : les voix sont réglées bas pour se superposer sans saturer, le compresseur tient les crêtes. */
const MASTER_LEVEL = 3.2;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private echo: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private music: RadarMusic | null = null;
  private prefs: SoundPrefs = DEFAULT_PREFS;
  private listeners = new Set<() => void>();
  private wantMusic = false;
  private tension = false;
  private hidden = false;

  constructor() {
    if (typeof localStorage !== "undefined") this.prefs = parsePrefs(localStorage.getItem(SOUND_KEY));
  }

  // --- Réglages, lus par React avec useSyncExternalStore -------------------------------------

  getPrefs = (): SoundPrefs => this.prefs;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  setPrefs(patch: Partial<SoundPrefs>): void {
    this.prefs = { ...this.prefs, ...patch };
    try {
      localStorage.setItem(SOUND_KEY, JSON.stringify(this.prefs));
    } catch {
      // Stockage plein ou interdit (navigation privée) : le réglage vaut pour la session.
    }
    // Le réglage vient d'un geste : si le son était coupé au démarrage, c'est le moment de créer le contexte.
    if (!this.ctx && typeof window !== "undefined") this.unlock();
    else this.apply();
    for (const fn of this.listeners) fn();
  }

  // --- Cycle de vie -----------------------------------------------------------------------------

  /** À appeler depuis un geste de l'utilisateur : crée ou réveille le contexte audio. */
  unlock(): void {
    if (this.prefs.muted) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor({ latencyHint: "interactive" });
      } catch {
        return;
      }
      this.build(this.ctx);
    }
    this.apply();
  }

  /** Musique d'ambiance voulue ou non (salon et partie) ; elle ne joue que si le son est autorisé. */
  setMusic(on: boolean): void {
    this.wantMusic = on;
    this.apply();
  }

  /** Fin de manche proche ou annonces finales : la musique se tend. */
  setTension(on: boolean): void {
    this.tension = on;
    this.music?.setTension(on);
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.apply();
  }

  private build(ctx: AudioContext): void {
    const master = ctx.createGain();
    // Un léger compresseur évite que les sons superposés saturent sur un haut-parleur de téléphone.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    const musicBus = ctx.createGain();
    const sfxBus = ctx.createGain();
    musicBus.connect(master);
    sfxBus.connect(master);

    // Écho de sonar partagé par les effets : retard court, rebouclé et assourdi à chaque passage.
    const echoIn = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.23;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 2400;
    echoIn.connect(delay).connect(damp).connect(fb).connect(delay);
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    damp.connect(wet).connect(sfxBus);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    Object.assign(this, { master, musicBus, sfxBus, echo: echoIn, noise });
  }

  /** Recalcule volumes, musique et veille du contexte à partir de l'état courant. */
  private apply(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const { muted, music, sfx } = this.prefs;
    const now = ctx.currentTime;
    this.master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, now, 0.03);
    this.musicBus.gain.setTargetAtTime(sliderGain(music), now, 0.05);
    this.sfxBus.gain.setTargetAtTime(sliderGain(sfx), now, 0.03);

    const playMusic = this.wantMusic && !muted && music > 0 && !this.hidden;
    if (playMusic && !this.music) {
      this.music = new RadarMusic(ctx, this.musicBus, this.noise!);
      this.music.setTension(this.tension);
      this.music.start();
    } else if (!playMusic && this.music) {
      this.music.stop();
      this.music = null;
    }

    // Coupé ou onglet caché : le contexte dort, la batterie aussi.
    const awake = !muted && !this.hidden;
    // « interrupted » : iOS après un appel ou une alarme.
    if (awake && ctx.state !== "running") void ctx.resume().catch(() => {});
    else if (!awake && ctx.state === "running") {
      // On laisse au fondu de volume le temps de finir avant de couper.
      setTimeout(() => {
        if ((this.prefs.muted || this.hidden) && ctx.state === "running") void ctx.suspend().catch(() => {});
      }, 150);
    }
  }

  // --- Effets -------------------------------------------------------------------------------------

  play(cue: Cue): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || this.prefs.muted || this.prefs.sfx === 0 || this.hidden) return;
    if (ctx.state !== "running") {
      // Contexte en train de se réveiller (geste qui vient de le relancer) : le son part dès qu'il est prêt.
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") this.play(cue);
        })
        .catch(() => {});
      return;
    }
    const t = ctx.currentTime + 0.01;
    const s = (f: number, at: number, d: number, o: ToneOpts = {}) => this.tone(ctx, f, t + at, d, o);
    switch (cue) {
      case "select":
        s(1320, 0, 0.05, { gain: 0.12, type: "triangle" });
        break;
      case "strike":
        this.hiss(ctx, t, 0.06, { freq: 4200, q: 1.2, gain: 0.18 });
        break;
      case "send":
        s(620, 0, 0.16, { to: 1240, gain: 0.16, echo: true });
        break;
      case "otherActed":
        s(1760, 0, 0.04, { gain: 0.05 });
        break;
      case "answer":
        s(1046, 0, 0.08, { gain: 0.14, type: "triangle", echo: true });
        s(1568, 0.09, 0.14, { gain: 0.14, type: "triangle", echo: true });
        break;
      case "start":
        s(180, 0, 0.7, { to: 760, gain: 0.06, type: "sawtooth", lowpass: 1400, attack: 0.3 });
        this.ping(ctx, t + 0.55, 1046, 0.24);
        break;
      case "round":
        this.ping(ctx, t, 1175, 0.2);
        break;
      case "reveal":
        s(1200, 0, 0.3, { to: 480, gain: 0.08, type: "triangle" });
        break;
      case "tick":
        s(1000, 0, 0.06, { gain: 0.16 });
        break;
      case "tickLast":
        s(1500, 0, 0.14, { gain: 0.2, echo: true });
        break;
      case "final":
        for (let i = 0; i < 3; i++) {
          s(880, i * 0.3, 0.14, { gain: 0.12, type: "square", lowpass: 2200 });
          s(660, i * 0.3 + 0.15, 0.14, { gain: 0.12, type: "square", lowpass: 2200 });
        }
        break;
      case "decoded":
        [523, 659, 784, 1046].forEach((f, i) => s(f, i * 0.09, i === 3 ? 0.7 : 0.16, { gain: 0.16, type: "triangle", echo: true }));
        break;
      case "miss":
        s(170, 0, 0.38, { to: 105, gain: 0.2, type: "sawtooth", lowpass: 900 });
        break;
      case "out":
        s(170, 0, 0.38, { to: 105, gain: 0.2, type: "sawtooth", lowpass: 900 });
        s(420, 0.35, 0.9, { to: 70, gain: 0.16 });
        break;
      case "otherDecoded":
        [392, 494, 587].forEach((f, i) => s(f, i * 0.08, i === 2 ? 0.4 : 0.12, { gain: 0.1, type: "triangle" }));
        break;
      case "otherMiss":
        s(220, 0, 0.18, { to: 180, gain: 0.09 });
        break;
      case "win":
        [523, 659, 784, 1046].forEach((f, i) => s(f, i * 0.09, 0.16, { gain: 0.15, type: "triangle", echo: true }));
        [523, 659, 784, 1046].forEach((f) => s(f, 0.42, 1.4, { gain: 0.07, type: "triangle", detune: 6, attack: 0.05 }));
        break;
      case "end":
        [784, 659, 523].forEach((f, i) => s(f, i * 0.16, i === 2 ? 0.8 : 0.2, { gain: 0.12, type: "triangle", echo: true }));
        break;
    }
  }

  private tone(ctx: AudioContext, freq: number, at: number, dur: number, o: ToneOpts): void {
    const osc = ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    if (o.detune) osc.detune.value = o.detune;
    const env = ctx.createGain();
    envelope(env.gain, at, o.attack ?? 0.005, dur, o.gain ?? 0.15);
    let out: AudioNode = osc;
    if (o.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lowpass;
      out = out.connect(f);
    }
    out.connect(env).connect(this.sfxBus!);
    if (o.echo && this.echo) env.connect(this.echo);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** Ping de sonar : note pure, fondamentale et octave grave, longue queue d'écho. */
  private ping(ctx: AudioContext, at: number, freq: number, gain: number): void {
    this.tone(ctx, freq, at, 1.3, { gain, echo: true });
    this.tone(ctx, freq / 2, at, 0.8, { gain: gain * 0.35 });
  }

  private hiss(ctx: AudioContext, at: number, dur: number, o: { freq: number; q: number; gain: number }): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = o.freq;
    f.Q.value = o.q;
    const env = ctx.createGain();
    envelope(env.gain, at, 0.004, dur, o.gain);
    src.connect(f).connect(env).connect(this.sfxBus!);
    src.start(at, Math.random());
    src.stop(at + dur + 0.05);
  }
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Glissando jusqu'à cette fréquence. */
  to?: number;
  detune?: number;
  lowpass?: number;
  /** Envoie aussi le son dans l'écho de sonar. */
  echo?: boolean;
}

export const sound = new SoundEngine();

let installed = false;

/** Branche le déverrouillage au premier geste et la mise en veille quand l'onglet est caché. */
export function installSound(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const unlock = () => sound.unlock();
  // Pas de « once » : sur iOS, le contexte peut retomber en veille (appel, autre appli) et se réveille au geste suivant.
  for (const ev of ["pointerdown", "keydown", "touchend"] as const) window.addEventListener(ev, unlock, { capture: true, passive: true });
  const vis = () => sound.setHidden(document.visibilityState === "hidden");
  document.addEventListener("visibilitychange", vis);
  vis();
}

export function useSoundPrefs(): SoundPrefs {
  return useSyncExternalStore(sound.subscribe, sound.getPrefs, sound.getPrefs);
}
