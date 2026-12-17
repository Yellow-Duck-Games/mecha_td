// ============================================================================
// SECTOR AEGIS — Studio Web Audio Engine (MP3 Bank + Procedural Armor Matrix SFX)
// ============================================================================

const SFX_FILES = {
  plasma_lv1_a: "assets/audio/plasma_lv1_a.mp3",
  plasma_lv1_b: "assets/audio/plasma_lv1_b.mp3",
  plasma_lv2_a: "assets/audio/plasma_lv2_a.mp3",
  plasma_lv2_b: "assets/audio/plasma_lv2_b.mp3",
  plasma_hit_a: "assets/audio/plasma_hit_a.mp3",
  plasma_hit_b: "assets/audio/plasma_hit_b.mp3",
  explosion_med: "assets/audio/explosion_med.mp3",
  explosion_heavy: "assets/audio/explosion_heavy.mp3",
  tower_deploy: "assets/audio/tower_deploy.mp3",
  tower_upgrade: "assets/audio/tower_upgrade.mp3",
  tower_sell: "assets/audio/tower_sell.mp3",
  ui_click: "assets/audio/ui_click.mp3",
  ui_select: "assets/audio/ui_select.mp3",
  wave_start: "assets/audio/wave_start.mp3",
  extra_wave: "assets/audio/extra_wave.mp3",
  core_hit: "assets/audio/core_hit.mp3",
  core_alarm: "assets/audio/core_alarm.mp3",
  ambient_hum: "assets/audio/ambient_hum.mp3",
  vulcan_a: "assets/audio/vulcan_a.mp3",
  vulcan_b: "assets/audio/vulcan_b.mp3",
  tesla_charge: "assets/audio/tesla_charge.mp3",
  tesla_zap_a: "assets/audio/tesla_zap_a.mp3",
  tesla_zap_b: "assets/audio/tesla_zap_b.mp3",
  gauss_shot_a: "assets/audio/gauss_shot_a.mp3",
  gauss_shot_b: "assets/audio/gauss_shot_b.mp3",
  armor_ricochet_a: "assets/audio/armor_ricochet_a.mp3",
  armor_ricochet_b: "assets/audio/armor_ricochet_b.mp3",
  armor_break_a: "assets/audio/armor_break_a.mp3",
  armor_break_b: "assets/audio/armor_break_b.mp3",
  shield_deflect: "assets/audio/shield_deflect.mp3",
  shield_break: "assets/audio/shield_break.mp3"
};

const VOL_STORAGE_KEY = "aegis_master_volume";
const MUTE_STORAGE_KEY = "aegis_master_muted";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxBus = null;
    this.master = null;
    this.noiseBuf = null;
    this.buffers = new Map();
    this.loading = false;
    this.volume = this.loadSavedVolume();
    this.muted = this.loadSavedMute();
    this.lastPlayed = new Map();
    this.ambientSrc = null;
    this.ambientGain = null;
  }

  loadSavedVolume() {
    try {
      const raw = localStorage.getItem(VOL_STORAGE_KEY);
      if (raw !== null) {
        const v = Number(raw);
        if (Number.isFinite(v)) return Math.max(0, Math.min(1, v));
      }
    } catch (_) {}
    return 0.8;
  }

  loadSavedMute() {
    try {
      return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  effectiveGain() {
    return this.muted ? 0 : this.volume * 0.9;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();

      // Master output gain (controlled by volume slider & mute toggle)
      this.master = this.ctx.createGain();
      this.master.gain.value = this.effectiveGain();
      this.master.connect(this.ctx.destination);

      // Combat SFX bus goes through compressor; ambient bypasses compressor so quiet pauses never pump bass hum!
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;
      this.sfxBus.connect(comp);
      comp.connect(this.master);

      // Gentle ear-comfort filter bus for rapid hit/armor feedback cues (tames harsh 3.5-7kHz metallic spikes)
      this.hitFeedbackFilter = this.ctx.createBiquadFilter();
      this.hitFeedbackFilter.type = "lowpass";
      this.hitFeedbackFilter.frequency.value = 2850;
      this.hitFeedbackFilter.Q.value = 0.6;
      this.hitFeedbackFilter.connect(this.sfxBus);

      this.noiseBuf = this.createNoiseBuffer(0.25);
      this.preloadAll();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    this.tryStartAmbient();
    return true;
  }

  createNoiseBuffer(seconds = 0.25) {
    if (!this.ctx) return null;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  async preloadAll() {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    await Promise.all(
      Object.entries(SFX_FILES).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const ab = await res.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(ab);
          this.buffers.set(key, buf);
        } catch (_) {}
      })
    );
    this.tryStartAmbient();
  }

  tryStartAmbient() {
    if (!this.ctx || !this.master || this.ambientSrc || this.muted || this.volume <= 0.005) return;
    const buf = this.buffers.get("ambient_hum");
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      // Trim MP3 encoder edge padding so loop seam never thumps every 3.5s
      if (buf.duration > 0.4) {
        src.loopStart = 0.04;
        src.loopEnd = buf.duration - 0.04;
      }

      // Cut only sub-85Hz speaker rumble while keeping the warm 90-900Hz sci-fi reactor hum audible!
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 85;
      hp.Q.value = 0.65;

      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 950;
      lp.Q.value = 0.7;

      const g = this.ctx.createGain();
      g.gain.value = 0.075; // Clearly audible atmospheric hum, bypassing compressor so it never pumps!

      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start(0);
      this.ambientSrc = src;
      this.ambientGain = g;
    } catch (_) {}
  }

  applyMasterGain() {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.025);
    }
    if (!this.muted && this.volume > 0.005) {
      this.tryStartAmbient();
    }
  }

  setVolume(vol01) {
    this.volume = Math.max(0, Math.min(1, Number(vol01) || 0));
    if (this.volume > 0.005 && this.muted) {
      this.muted = false;
    } else if (this.volume <= 0.005) {
      this.muted = true;
    }
    try {
      localStorage.setItem(VOL_STORAGE_KEY, this.volume.toFixed(2));
      localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? "1" : "0");
    } catch (_) {}
    this.ensure();
    this.applyMasterGain();
    return this.volume;
  }

  getVolume() {
    return this.volume;
  }

  isMuted() {
    return this.muted || this.volume <= 0.005;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted && this.volume <= 0.02) {
      this.volume = 0.65;
      try {
        localStorage.setItem(VOL_STORAGE_KEY, this.volume.toFixed(2));
      } catch (_) {}
    }
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? "1" : "0");
    } catch (_) {}
    this.applyMasterGain();
    return this.muted;
  }

  canTrigger(tag, minGapMs = 35) {
    if (minGapMs <= 0) return true;
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(tag) || 0;
    if (nowMs - prev < minGapMs) return false;
    this.lastPlayed.set(tag, nowMs);
    return true;
  }

  playBuffer(key, { volume = 0.5, pitchJitter = 0.06, minGapMs = 35, rate = 1.0, softFilter = false } = {}) {
    if (this.isMuted() || !this.ensure()) return;
    if (!this.canTrigger(key, minGapMs)) return;
    const buf = this.buffers.get(key);
    if (!buf || !this.ctx || !this.sfxBus) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const jitter = pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * pitchJitter : 1;
    src.playbackRate.value = Math.max(0.5, rate * jitter);

    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(softFilter && this.hitFeedbackFilter ? this.hitFeedbackFilter : this.sfxBus);
    src.start(0);
  }

  // Subtle metallic bullet ricochet cue (softened & throttled so rapid Vulcan fire never grates on ears!)
  playArmorRicochet() {
    if (!this.canTrigger("armor_ricochet_gate", 360)) return;
    const k = Math.random() < 0.5 ? "armor_ricochet_a" : "armor_ricochet_b";
    this.playBuffer(k, { volume: 0.14, pitchJitter: 0.06, minGapMs: 0, rate: 0.96, softFilter: true });
  }

  // Warm heavy armor-piercing thud for heavy counter-hits (never spammed by rapid machine guns!)
  playArmorBreak() {
    if (!this.canTrigger("armor_break_gate", 560)) return;
    const k = Math.random() < 0.5 ? "armor_break_a" : "armor_break_b";
    this.playBuffer(k, { volume: 0.15, pitchJitter: 0.05, minGapMs: 0, rate: 0.90, softFilter: true });
  }

  // Subtle Sci-Fi Energy Shield deflect cue
  playShieldDeflect() {
    if (!this.canTrigger("shield_deflect_gate", 340)) return;
    this.playBuffer("shield_deflect", { volume: 0.16, pitchJitter: 0.06, minGapMs: 0, softFilter: true });
  }

  // Holographic forcefield collapse for Shield Mech
  playShieldBreak() {
    this.playBuffer("shield_break", { volume: 0.34, pitchJitter: 0.04, minGapMs: 180 });
  }

  playPlasma(visualTier = 1) {
    if (visualTier >= 2) {
      const k = Math.random() < 0.5 ? "plasma_lv2_a" : "plasma_lv2_b";
      this.playBuffer(k, { volume: 0.34, pitchJitter: 0.06, minGapMs: 55 });
    } else {
      const k = Math.random() < 0.5 ? "plasma_lv1_a" : "plasma_lv1_b";
      this.playBuffer(k, { volume: 0.32, pitchJitter: 0.07, minGapMs: 50 });
    }
  }

  playPlasmaHit() {
    const k = Math.random() < 0.5 ? "plasma_hit_a" : "plasma_hit_b";
    this.playBuffer(k, { volume: 0.24, pitchJitter: 0.09, minGapMs: 55 });
  }

  playExplosion(heavy = false) {
    if (heavy) {
      this.playBuffer("explosion_heavy", { volume: 0.58, pitchJitter: 0.05, minGapMs: 80 });
    } else {
      this.playBuffer("explosion_med", { volume: 0.38, pitchJitter: 0.08, minGapMs: 65 });
    }
  }

  playBuild() {
    this.playBuffer("tower_deploy", { volume: 0.52, pitchJitter: 0.03, minGapMs: 60 });
  }

  playUpgrade() {
    this.playBuffer("tower_upgrade", { volume: 0.52, pitchJitter: 0.02, minGapMs: 60 });
  }

  playSell() {
    this.playBuffer("tower_sell", { volume: 0.45, pitchJitter: 0.04, minGapMs: 60 });
  }

  playUiClick() {
    this.playBuffer("ui_click", { volume: 0.42, pitchJitter: 0.04, minGapMs: 30 });
  }

  playUiSelect() {
    this.playBuffer("ui_select", { volume: 0.38, pitchJitter: 0.05, minGapMs: 30 });
  }

  playWaveStart() {
    this.playBuffer("wave_start", { volume: 0.46, pitchJitter: 0.0, minGapMs: 120 });
  }

  playExtraWave() {
    this.playBuffer("extra_wave", { volume: 0.55, pitchJitter: 0.0, minGapMs: 120 });
  }

  playCoreHit() {
    this.playBuffer("core_hit", { volume: 0.55, pitchJitter: 0.03, minGapMs: 90 });
  }

  playCoreMeltdown() {
    this.playBuffer("core_alarm", { volume: 0.62, pitchJitter: 0.0, minGapMs: 200 });
  }

  playVulcan(visualTier = 1) {
    const k = Math.random() < 0.5 ? "vulcan_a" : "vulcan_b";
    this.playBuffer(k, {
      volume: visualTier >= 2 ? 0.18 : 0.16,
      pitchJitter: 0.05,
      minGapMs: 78,
      rate: visualTier >= 2 ? 1.03 : 0.97,
      softFilter: true
    });
  }

  playTeslaCharge() {
    this.playBuffer("tesla_charge", { volume: 0.24, pitchJitter: 0.06, minGapMs: 120 });
  }

  playTeslaZap() {
    const k = Math.random() < 0.5 ? "tesla_zap_a" : "tesla_zap_b";
    this.playBuffer(k, { volume: 0.36, pitchJitter: 0.09, minGapMs: 75 });
  }

  playGauss() {
    const k = Math.random() < 0.5 ? "gauss_shot_a" : "gauss_shot_b";
    this.playBuffer(k, { volume: 0.44, pitchJitter: 0.04, minGapMs: 120 });
  }
}

export const sfx = new SoundEngine();
