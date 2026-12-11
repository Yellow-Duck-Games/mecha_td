// ============================================================================
// SECTOR AEGIS — Studio Web Audio Engine (Gamemaster Audio MP3 Bank + Master Compressor)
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
  gauss_shot_b: "assets/audio/gauss_shot_b.mp3"
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = new Map();
    this.loading = false;
    this.muted = false;
    this.lastPlayed = new Map();
    this.ambientSrc = null;
    this.ambientGain = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      this.preloadAll();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    this.tryStartAmbient();
    return true;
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
    if (!this.ctx || !this.master || this.ambientSrc || this.muted) return;
    const buf = this.buffers.get("ambient_hum");
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.08;
      src.connect(g);
      g.connect(this.master);
      src.start(0);
      this.ambientSrc = src;
      this.ambientGain = g;
    } catch (_) {}
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
    }
    if (!this.muted) this.tryStartAmbient();
    return this.muted;
  }

  playBuffer(key, { volume = 0.5, pitchJitter = 0.06, minGapMs = 35, rate = 1.0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const nowMs = performance.now();
    if (minGapMs > 0) {
      const prev = this.lastPlayed.get(key) || 0;
      if (nowMs - prev < minGapMs) return;
      this.lastPlayed.set(key, nowMs);
    }
    const buf = this.buffers.get(key);
    if (!buf || !this.ctx || !this.master) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const jitter = pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * pitchJitter : 1;
    src.playbackRate.value = Math.max(0.5, rate * jitter);

    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.master);
    src.start(0);
  }

  playPlasma(level = 1) {
    if (level >= 2) {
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

  playVulcan(level = 1) {
    const k = Math.random() < 0.5 ? "vulcan_a" : "vulcan_b";
    this.playBuffer(k, { volume: level >= 2 ? 0.24 : 0.20, pitchJitter: 0.12, minGapMs: 52, rate: level >= 2 ? 1.15 : 1.05 });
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
