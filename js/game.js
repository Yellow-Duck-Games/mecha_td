// ============================================================================
// SECTOR AEGIS — Core Game Engine (4-Level Towers, 9 Enemy Archetypes & WC3 Matrix UX)
// ============================================================================

import {
  VIRTUAL_W,
  VIRTUAL_H,
  ISO_Y_RATIO,
  START_CREDITS,
  DIR8_VECS,
  ROAD_PATH,
  ROAD_PATHS,
  BUILD_PADS,
  WORLD_PROPS,
  TOWER_ORDER,
  TOWER_DEFS,
  getTowerVisualTier,
  VETERANCY_RANKS,
  getTowerRank,
  ARMOR_TYPES,
  DAMAGE_TYPES,
  SHIELD_DAMAGE_MULT,
  getDamageMultiplier,
  ENEMY_DEFS,
  WAVES
} from "./config.js?v=0.2.0";
import { GameRenderer, angleToDir8 } from "./renderer.js?v=0.2.0";
import { sfx } from "./audio.js?v=0.2.0";

function setDomText(el, str) {
  if (!el) return;
  const s = String(str);
  if (el._cachedTxt !== s) {
    el._cachedTxt = s;
    el.textContent = s;
  }
}

function setDomClass(el, cls, active) {
  if (!el) return;
  const want = Boolean(active);
  if (el.classList.contains(cls) !== want) {
    el.classList.toggle(cls, want);
  }
}

function isoDistance(x0, y0, x1, y1) {
  return Math.hypot(x1 - x0, (y1 - y0) / ISO_Y_RATIO);
}

function normalizeAngle(rad) {
  while (rad > Math.PI) rad -= Math.PI * 2;
  while (rad < -Math.PI) rad += Math.PI * 2;
  return rad;
}

// Smoothly interpolates position AND tangent vector across road segments so walkers turn smoothly!
function sampleRoad(dist, lateralOffset = 0, pathObj = ROAD_PATH) {
  const nodes = pathObj.nodes;
  if (dist <= 0) {
    const n = nodes[0];
    return { x: n.x - n.dy * lateralOffset, y: n.y + n.dx * lateralOffset * ISO_Y_RATIO, dx: n.dx, dy: n.dy };
  }
  if (dist >= pathObj.totalLen) {
    const n = nodes[nodes.length - 1];
    return { x: n.x - n.dy * lateralOffset, y: n.y + n.dx * lateralOffset * ISO_Y_RATIO, dx: n.dx, dy: n.dy };
  }
  let lo = 0;
  let hi = nodes.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (nodes[mid].dist <= dist) lo = mid;
    else hi = mid;
  }
  const a = nodes[lo];
  const b = nodes[hi];
  const segLen = Math.max(0.001, b.dist - a.dist);
  const t = (dist - a.dist) / segLen;
  const rawDx = a.dx + (b.dx - a.dx) * t;
  const rawDy = a.dy + (b.dy - a.dy) * t;
  const dLen = Math.max(0.001, Math.hypot(rawDx, rawDy));
  const dx = rawDx / dLen;
  const dy = rawDy / dLen;
  return {
    x: a.x + (b.x - a.x) * t - dy * lateralOffset,
    y: a.y + (b.y - a.y) * t + dx * lateralOffset * ISO_Y_RATIO,
    dx,
    dy
  };
}

// Hysteresis quantizer prevents 8-dir sprite flicker when walking near 22.5° boundary angles
function smoothAngleToDir8(angleRad, prevDir8) {
  const deg = ((angleRad * 180) / Math.PI + 360) % 360;
  if (prevDir8 !== undefined && prevDir8 !== null) {
    const prevCenter = prevDir8 * 45;
    let diff = Math.abs(deg - prevCenter);
    if (diff > 180) diff = 360 - diff;
    if (diff <= 28.5) return prevDir8;
  }
  return Math.round(deg / 45) % 8;
}

class SectorAegisGame {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.stageWrap = document.getElementById("stage-wrap");
    this.cam = { scale: 1, minScale: 1, maxScale: 2, tx: 0, ty: 0 };
    this.tg = null;
    this.initTelegramMiniApp();
    this.renderer = new GameRenderer(this.canvas);
    this.resetState();
    this.initCamera();
    this.bindEvents();
    this.syncAudioUi();
    this.start();
  }

  initTelegramMiniApp() {
    try {
      const tg = window.Telegram && window.Telegram.WebApp;
      if (!tg) return;
      this.tg = tg;
      tg.ready();
      tg.expand();
      if (typeof tg.disableVerticalSwipes === "function") tg.disableVerticalSwipes();
      if (typeof tg.setHeaderColor === "function") tg.setHeaderColor("#0d1219");
      if (typeof tg.setBackgroundColor === "function") tg.setBackgroundColor("#0d1219");
      tg.onEvent?.("viewportChanged", () => this.updateCameraBounds(false));
    } catch (_) {}
  }

  haptic(style = "light") {
    try {
      this.tg?.HapticFeedback?.impactOccurred?.(style);
    } catch (_) {}
  }

  initCamera() {
    this.updateCameraBounds(true);
    window.addEventListener("resize", () => this.updateCameraBounds(false));
    if (window.ResizeObserver && this.stageWrap) {
      this._ro = new ResizeObserver(() => this.updateCameraBounds(false));
      this._ro.observe(this.stageWrap);
    }
  }

  updateCameraBounds(center = false) {
    const sw = Math.max(1, this.stageWrap ? this.stageWrap.clientWidth : window.innerWidth);
    const sh = Math.max(1, this.stageWrap ? this.stageWrap.clientHeight : window.innerHeight);
    const coverScale = Math.max(sw / VIRTUAL_W, sh / VIRTUAL_H);
    this.cam.minScale = coverScale;
    this.cam.maxScale = coverScale * 1.9;
    if (center || this.cam.scale < coverScale) {
      this.cam.scale = coverScale;
      // Slightly bias initial horizontal camera center toward active build pads (#0, #4, #5) in portrait!
      const focusX = sw < sh ? VIRTUAL_W * 0.48 : VIRTUAL_W * 0.5;
      this.cam.tx = sw * 0.5 - focusX * this.cam.scale;
      this.cam.ty = (sh - VIRTUAL_H * this.cam.scale) * 0.5;
    }
    this.clampCamera();
  }

  clampCamera() {
    const sw = Math.max(1, this.stageWrap ? this.stageWrap.clientWidth : window.innerWidth);
    const sh = Math.max(1, this.stageWrap ? this.stageWrap.clientHeight : window.innerHeight);
    this.cam.scale = Math.max(this.cam.minScale, Math.min(this.cam.maxScale, this.cam.scale));
    const minTx = Math.min(0, sw - VIRTUAL_W * this.cam.scale);
    const minTy = Math.min(0, sh - VIRTUAL_H * this.cam.scale);
    this.cam.tx = Math.min(0, Math.max(minTx, this.cam.tx));
    this.cam.ty = Math.min(0, Math.max(minTy, this.cam.ty));
    this.canvas.style.transform = `translate3d(${this.cam.tx.toFixed(2)}px, ${this.cam.ty.toFixed(2)}px, 0) scale(${this.cam.scale.toFixed(5)})`;
  }

  zoomAt(clientX, clientY, nextScale) {
    const rect = this.stageWrap.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - this.cam.tx) / this.cam.scale;
    const wy = (sy - this.cam.ty) / this.cam.scale;
    this.cam.scale = Math.max(this.cam.minScale, Math.min(this.cam.maxScale, nextScale));
    this.cam.tx = sx - wx * this.cam.scale;
    this.cam.ty = sy - wy * this.cam.scale;
    this.clampCamera();
  }

  resetState() {
    this.state = {
      credits: START_CREDITS,
      coreHp: 20,
      maxCoreHp: 20,
      waveIndex: 0,
      wavesCleared: 0,
      activeWavePendingClear: false,
      endlessMode: false,
      gameSpeed: 1,
      paused: false,
      veterancyEnabled: this.loadVeterancyPref(),
      gameOver: false,
      victoryShown: false,

      selectedPadId: null,
      hoveredPadId: null,
      previewBuildType: null,
      previewDir8: 4,

      spawningActive: false,
      spawnQueue: [],
      waveElapsed: 0,
      autoWaveTimer: 0,
      autoWaveDuration: 16.0,
      routeHighlightTimer: 0,
      nextActiveLanes: [0],

      coreHitTimer: 0,
      coreShieldRipples: [],
      portalPulse: 0,
      portalRipples: [],
      portalEmbers: [],
      portalWisps: [],
      portalArcs: [],
      portalAmbientTimer: 0,
      portalArcTimer: 0.25,

      coreSparks: [],
      coreWisps: [],
      coreArcs: [],
      coreSmoke: [],
      coreAmbientTimer: 0,
      coreArcTimer: 0.35,
      coreSmokeTimer: 0,
      coreMeltdown: {
        active: false,
        elapsed: 0,
        detonated: false,
        shake: 0,
        flash: 0,
        rings: []
      },

      towers: [],
      enemies: [],
      projectiles: [],
      tracers: [],
      vulcanFlashes: [],
      teslaBolts: [],
      gaussBeams: [],
      repairBeams: [],
      armorIcons: [],
      hitSparks: [],
      rankUpRings: [],
      muzzlePlumes: [],
      plasmaTrails: [],
      shockwaves: [],
      explosions: [],
      scorchDecals: [],
      floatingTexts: [],

      dustMotes: Array.from({ length: 54 }, () => ({
        x: Math.random() * VIRTUAL_W,
        y: Math.random() * VIRTUAL_H,
        vx: 10 + Math.random() * 18,
        vy: 3 + Math.random() * 9,
        size: 0.9 + Math.random() * 1.9,
        baseAlpha: 0.16 + Math.random() * 0.28,
        twinkleSpd: 1.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2
      })),
      ventSteam: [],
      barrelSteam: [],
      enemyDust: [],
      ventTimer: 0.25
    };

    this.nextEntityId = 1;
    this.hideModal();
    this.closeContextPanel();
    this.updateNextActiveLanes();
    this.syncHud();
    this.renderNextWavePreview();
    this.syncBossHud();
  }

  loadVeterancyPref() {
    try {
      return localStorage.getItem("aegis_veterancy_on") === "1";
    } catch (_) {
      return false;
    }
  }

  getActiveTowerRank(kills = 0) {
    return this.state.veterancyEnabled ? getTowerRank(kills) : VETERANCY_RANKS[0];
  }

  async start() {
    this.lastFrameMs = performance.now();
    requestAnimationFrame((now) => this.frame(now));
    await this.renderer.loadAssets();
    this.showBanner("НАЖМИТЕ НА СВЕТЯЩУЮСЯ ПЛОЩАДКУ, ЧТОБЫ УСТАНОВИТЬ ТУРЕЛЬ");
  }

  canvasPoint(clientX, clientY) {
    const rect = this.stageWrap.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.cam.tx) / this.cam.scale,
      y: (clientY - rect.top - this.cam.ty) / this.cam.scale
    };
  }

  findPadAt(x, y, maxRadius = 92) {
    let best = null;
    let bestD = maxRadius;
    for (const pad of BUILD_PADS) {
      const d = isoDistance(x, y, pad.x, pad.y);
      if (d < bestD) {
        bestD = d;
        best = pad;
      }
    }
    return best;
  }

  computePadRoadAimDir8(pad) {
    let bestRoad = ROAD_PATH.nodes[0];
    let minD = Infinity;
    for (const nd of ROAD_PATH.nodes) {
      const d = Math.hypot(nd.x - pad.x, nd.y - pad.y);
      if (d < minD) {
        minD = d;
        bestRoad = nd;
      }
    }
    return angleToDir8(bestRoad.x - pad.x, bestRoad.y - pad.y);
  }

  syncAudioUi() {
    const muted = sfx.isMuted();
    const volPct = Math.round(sfx.getVolume() * 100);
    const btn = document.getElementById("btnMute");
    const lbl = document.getElementById("btnAudioLabel");
    const slider = document.getElementById("volumeSlider");
    const valTxt = document.getElementById("volumeValText");
    const mutePill = document.getElementById("btnAudioMuteToggle");

    if (btn) {
      btn.classList.toggle("on", !muted);
      btn.setAttribute("aria-pressed", String(!muted));
    }
    if (lbl) lbl.textContent = muted ? "MUTE" : `VOL ${volPct}`;
    if (slider) slider.value = String(muted ? 0 : volPct);
    if (valTxt) valTxt.textContent = muted ? "0%" : `${volPct}%`;
    if (mutePill) {
      mutePill.textContent = muted ? "ВЫКЛ" : "ВКЛ";
      mutePill.classList.toggle("muted", muted);
    }
  }

  bindEvents() {
    const unlockAudio = () => sfx.ensure();
    window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    window.addEventListener("keydown", unlockAudio, { once: true, passive: true });

    const pointers = new Map();
    let dragStart = null;
    let didDrag = false;
    let pinchStartDist = 0;
    let pinchStartScale = 1;

    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.pointerType === "touch") e.preventDefault();
      sfx.ensure();
      this.closeAudioPopover();
      this.canvas.setPointerCapture?.(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

      if (pointers.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY, tx: this.cam.tx, ty: this.cam.ty, type: e.pointerType };
        didDrag = false;
      } else if (pointers.size === 2) {
        const pts = [...pointers.values()];
        pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStartScale = this.cam.scale;
        didDrag = true;
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (pointers.has(e.pointerId)) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
        if (pointers.size === 1 && dragStart) {
          const dx = e.clientX - dragStart.x;
          const dy = e.clientY - dragStart.y;
          if (!didDrag && Math.hypot(dx, dy) > 10) {
            didDrag = true;
            this.canvas.classList.add("dragging");
          }
          if (didDrag) {
            this.cam.tx = dragStart.tx + dx;
            this.cam.ty = dragStart.ty + dy;
            this.clampCamera();
          }
        } else if (pointers.size === 2 && pinchStartDist > 8) {
          const pts = [...pointers.values()];
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const midX = (pts[0].x + pts[1].x) * 0.5;
          const midY = (pts[0].y + pts[1].y) * 0.5;
          this.zoomAt(midX, midY, pinchStartScale * (dist / pinchStartDist));
        }
        return;
      }

      if (e.pointerType !== "mouse") return;
      const pt = this.canvasPoint(e.clientX, e.clientY);
      const pad = this.findPadAt(pt.x, pt.y, 92);
      this.state.hoveredPadId = pad ? pad.id : null;
      this.canvas.style.cursor = pad ? "pointer" : "grab";
    });

    const endPointer = (e, cancelled = false) => {
      const wasTracked = pointers.has(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        this.canvas.classList.remove("dragging");
      }
      if (wasTracked && !cancelled && !didDrag && !this.state.gameOver && pointers.size === 0) {
        const pt = this.canvasPoint(e.clientX, e.clientY);
        const hitRadius = e.pointerType === "touch" ? 132 : 92;
        const pad = this.findPadAt(pt.x, pt.y, hitRadius);
        if (pad) {
          this.state.hoveredPadId = pad.id;
          this.selectPad(pad.id);
          sfx.playUiSelect();
          this.haptic("light");
        } else {
          this.state.hoveredPadId = null;
          if (this.state.selectedPadId !== null) sfx.playUiClick();
          this.closeContextPanel();
        }
      }
      if (pointers.size === 1) {
        const rem = [...pointers.values()][0];
        dragStart = { x: rem.x, y: rem.y, tx: this.cam.tx, ty: this.cam.ty, type: rem.type };
      } else if (pointers.size === 0) {
        dragStart = null;
      }
    };

    this.canvas.addEventListener("pointerup", (e) => endPointer(e, false));
    this.canvas.addEventListener("pointercancel", (e) => endPointer(e, true));
    this.canvas.addEventListener("pointerleave", () => {
      if (pointers.size === 0) this.state.hoveredPadId = null;
    });

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
        this.zoomAt(e.clientX, e.clientY, this.cam.scale * factor);
      },
      { passive: false }
    );

    const handleStartWaveClick = () => {
      sfx.ensure();
      this.closeAudioPopover();
      this.triggerNextWave();
    };
    document.getElementById("btnStartWave").addEventListener("click", handleStartWaveClick);
    const btnBigWave = document.getElementById("btnBigStartWave");
    if (btnBigWave) btnBigWave.addEventListener("click", handleStartWaveClick);

    document.getElementById("btnSpeed").addEventListener("click", () => {
      sfx.playUiClick();
      this.state.gameSpeed = this.state.gameSpeed === 1 ? 2 : 1;
      this.syncHud();
    });

    document.getElementById("btnPause").addEventListener("click", () => {
      sfx.playUiClick();
      this.setPaused(!this.state.paused);
    });

    // Audio Popover & Volume Slider
    const audioPop = document.getElementById("audioPopover");
    const btnMute = document.getElementById("btnMute");
    const btnAudioMuteToggle = document.getElementById("btnAudioMuteToggle");
    const volSlider = document.getElementById("volumeSlider");

    btnMute.addEventListener("click", (e) => {
      e.stopPropagation();
      sfx.ensure();
      if (audioPop) {
        audioPop.classList.toggle("visible");
        sfx.playUiClick();
      } else {
        sfx.toggleMute();
        this.syncAudioUi();
      }
    });

    if (btnAudioMuteToggle) {
      btnAudioMuteToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        const muted = sfx.toggleMute();
        this.syncAudioUi();
        if (!muted) sfx.playUiClick();
      });
    }

    if (volSlider) {
      volSlider.addEventListener("input", (e) => {
        e.stopPropagation();
        const val = Number(volSlider.value) / 100;
        sfx.setVolume(val);
        this.syncAudioUi();
      });
      volSlider.addEventListener("change", () => {
        if (!sfx.isMuted()) sfx.playUiSelect();
      });
    }

    if (audioPop) {
      audioPop.addEventListener("pointerdown", (e) => e.stopPropagation());
      audioPop.addEventListener("click", (e) => e.stopPropagation());
    }
    window.addEventListener("pointerdown", (e) => {
      if (audioPop && audioPop.classList.contains("visible") && !e.target.closest(".key-col-audio")) {
        this.closeAudioPopover();
      }
    });

    // Subtle CRT phosphor / scanline toggle
    const btnCrt = document.getElementById("btnCrt");
    const stageWrap = document.getElementById("stage-wrap");
    if (btnCrt && stageWrap) {
      let crtOn = true;
      try {
        const saved = localStorage.getItem("aegis_crt_on");
        if (saved !== null) crtOn = saved === "1";
      } catch (_) {}
      const applyCrt = () => {
        stageWrap.classList.toggle("crt-on", crtOn);
        btnCrt.classList.toggle("on", crtOn);
        btnCrt.setAttribute("aria-pressed", String(crtOn));
      };
      applyCrt();
      btnCrt.addEventListener("click", () => {
        sfx.playUiClick();
        crtOn = !crtOn;
        try {
          localStorage.setItem("aegis_crt_on", crtOn ? "1" : "0");
        } catch (_) {}
        applyCrt();
      });
    }

    // Optional Red Alert 2 Veterancy toggle
    const btnRank = document.getElementById("btnRank");
    if (btnRank) {
      const applyRankBtn = () => {
        btnRank.classList.toggle("on", Boolean(this.state.veterancyEnabled));
        btnRank.setAttribute("aria-pressed", String(Boolean(this.state.veterancyEnabled)));
      };
      applyRankBtn();
      btnRank.addEventListener("click", () => {
        sfx.playUiClick();
        this.state.veterancyEnabled = !this.state.veterancyEnabled;
        try {
          localStorage.setItem("aegis_veterancy_on", this.state.veterancyEnabled ? "1" : "0");
        } catch (_) {}
        applyRankBtn();
        if (this.state.selectedPadId !== null) this.renderContextPanel();
        this.showBanner(this.state.veterancyEnabled ? "ЗВАНИЯ БАШЕН (ЛЫЧКИ): ВКЛ" : "ЗВАНИЯ БАШЕН (ЛЫЧКИ): ВЫКЛ");
      });
    }

    document.getElementById("btnClosePanel").addEventListener("click", () => {
      sfx.playUiClick();
      this.closeContextPanel();
    });

    document.getElementById("btnModalRestart").addEventListener("click", () => {
      sfx.playUiClick();
      this.resetState();
    });

    document.getElementById("btnModalEndless").addEventListener("click", () => {
      sfx.playUiClick();
      this.state.endlessMode = true;
      this.state.victoryShown = true;
      this.hideModal();
      this.updateNextActiveLanes();
      this.syncHud();
      this.renderNextWavePreview();
    });

    window.addEventListener("keydown", (e) => {
      if (this.state.gameOver) return;
      if (e.code === "Space") {
        e.preventDefault();
        this.triggerNextWave();
      } else if (e.key === "Escape") {
        this.closeAudioPopover();
        this.closeContextPanel();
      } else if (e.key === "1") {
        this.handleHotkeyBuild("plasma");
      } else if (e.key === "2") {
        this.handleHotkeyBuild("vulcan");
      } else if (e.key === "3") {
        this.handleHotkeyBuild("tesla");
      } else if (e.key === "4") {
        this.handleHotkeyBuild("gauss");
      } else if (e.key === "Enter") {
        if (this.state.selectedPadId !== null && !this.getTowerOnPad(this.state.selectedPadId) && this.state.previewBuildType) {
          this.buildTower(this.state.selectedPadId, this.state.previewBuildType);
        }
      } else if (e.key === "u" || e.key === "U" || e.key === "г" || e.key === "Г") {
        if (this.state.selectedPadId !== null) this.upgradeSelectedTower();
      } else if (e.key === "f" || e.key === "F" || e.key === "а" || e.key === "А") {
        if (this.state.selectedPadId !== null) this.testFireSelectedTower();
      } else if (e.key === "s" || e.key === "S" || e.key === "ы" || e.key === "Ы") {
        if (this.state.selectedPadId !== null) this.sellSelectedTower();
      }
    });
  }

  closeAudioPopover() {
    const audioPop = document.getElementById("audioPopover");
    if (audioPop) audioPop.classList.remove("visible");
  }

  handleHotkeyBuild(type) {
    if (this.state.selectedPadId === null || this.getTowerOnPad(this.state.selectedPadId)) return;
    if (this.state.previewBuildType !== type) {
      sfx.playUiSelect();
      this.state.previewBuildType = type;
      this.renderContextPanel();
    } else {
      this.buildTower(this.state.selectedPadId, type);
    }
  }

  // --------------------------------------------------------------------------
  // 2-Step Phantom Preview Build / 4-Level Upgrade / Sell
  // --------------------------------------------------------------------------
  getTowerOnPad(padId) {
    return this.state.towers.find((t) => t.padId === padId) || null;
  }

  setPaused(paused) {
    this.state.paused = Boolean(paused);
    this.syncHud();
  }

  selectPad(padId) {
    this.state.selectedPadId = padId;
    const existing = this.getTowerOnPad(padId);
    if (!existing) {
      const pad = BUILD_PADS.find((p) => p.id === padId);
      this.state.previewDir8 = pad ? this.computePadRoadAimDir8(pad) : 4;
      // Default phantom to first affordable turret (or plasma) so player immediately sees phantom + real range!
      const affordable = TOWER_ORDER.find((id) => this.state.credits >= TOWER_DEFS[id].levels[0].cost);
      this.state.previewBuildType = affordable || "plasma";
    } else {
      this.state.previewBuildType = null;
    }
    this.setPaused(true);
    this.renderContextPanel();
  }

  closeContextPanel() {
    this.state.selectedPadId = null;
    this.state.previewBuildType = null;
    document.getElementById("contextPanel").classList.remove("visible", "build-mode");
    this.setPaused(false);
  }

  buildTower(padId, type = "plasma") {
    const def = TOWER_DEFS[type];
    if (!def || !def.ready || this.getTowerOnPad(padId)) return;
    const cost = def.levels[0].cost;
    if (this.state.credits < cost) return;

    const pad = BUILD_PADS.find((p) => p.id === padId);
    if (!pad) return;

    this.state.credits -= cost;
    const aimDir8 = this.computePadRoadAimDir8(pad);

    this.state.towers.push({
      id: this.nextEntityId++,
      padId: pad.id,
      x: pad.x,
      y: pad.y,
      padRx: pad.rx,
      padRy: pad.ry,
      type: def.id,
      level: 1,
      invested: cost,
      cooldown: 0.15,
      dir8: aimDir8,
      charging: false,
      chargeElapsed: 0,
      pendingTarget: null,
      heat: 0,
      steamTimer: 0,
      deployProgress: 0,
      levPhase: Math.random() * Math.PI * 2,
      postFireTimer: 0,
      animFrame: 0,
      fireGlow: 0,
      barrelToggle: 0,
      spinPhase: 0,
      spinVel: 0,
      priority: def.id === "gauss" ? "strong" : "first",
      kills: 0
    });

    sfx.playBuild();
    this.haptic("medium");
    this.addFloatingText(pad.x, pad.y - 52, `-${cost}⚡`, def.color);
    this.state.previewBuildType = null;
    this.closeContextPanel();
    this.syncHud();
  }

  upgradeSelectedTower() {
    if (this.state.selectedPadId === null) return;
    const tower = this.getTowerOnPad(this.state.selectedPadId);
    if (!tower) return;
    const def = TOWER_DEFS[tower.type];
    if (!def || tower.level >= def.levels.length) return;
    const nextStats = def.levels[tower.level];
    if (this.state.credits < nextStats.cost) return;

    const prevTier = getTowerVisualTier(tower);
    this.state.credits -= nextStats.cost;
    tower.level += 1;
    tower.invested += nextStats.cost;
    tower.fireGlow = 1.0;

    const newTier = getTowerVisualTier(tower);
    if (newTier > prevTier) {
      // MK-II Twin-Barrel evolution animation & celebration ring!
      tower.deployProgress = 0.25;
      this.state.rankUpRings.push({
        x: tower.x,
        y: tower.y + 4,
        color: def.color,
        elite: true,
        progress: 0
      });
    }

    sfx.playUpgrade();
    this.haptic("medium");
    const label =
      newTier > prevTier
        ? `${def.name.toUpperCase()} MK-II!`
        : newTier >= 2
          ? `${def.name.toUpperCase()} MK-II УР. ${tower.level}!`
          : `${def.name.toUpperCase()} УР. ${tower.level}!`;
    this.addFloatingText(tower.x, tower.y - 65, label, def.color);
    this.syncHud();
    this.renderContextPanel();
  }

  testFireSelectedTower() {
    if (this.state.selectedPadId === null) return;
    const tower = this.getTowerOnPad(this.state.selectedPadId);
    if (!tower) return;
    const vec = DIR8_VECS[tower.dir8];
    if (tower.type === "vulcan") {
      const stats = TOWER_DEFS.vulcan.levels[tower.level - 1];
      tower.spinVel = stats.fireRate * 6;
      this.fireVulcanBurst(tower, stats, {
        x: tower.x + vec.x * 260,
        y: tower.y + vec.y * 260,
        id: null
      });
      return;
    }
    if (tower.type === "tesla") {
      const stats = TOWER_DEFS.tesla.levels[tower.level - 1];
      this.fireTeslaChain(tower, stats, {
        x: tower.x + vec.x * 230,
        y: tower.y + vec.y * 230,
        id: null
      });
      return;
    }
    if (tower.type === "gauss") {
      const stats = TOWER_DEFS.gauss.levels[tower.level - 1];
      this.fireGaussRail(tower, stats, {
        x: tower.x + vec.x * 360,
        y: tower.y + vec.y * 360,
        id: null
      });
      return;
    }
    if (tower.charging) return;
    tower.charging = true;
    tower.chargeElapsed = 0;
    tower.pendingTarget = {
      x: tower.x + vec.x * 260,
      y: tower.y + vec.y * 260,
      id: null
    };
  }

  sellSelectedTower() {
    if (this.state.selectedPadId === null) return;
    const idx = this.state.towers.findIndex((t) => t.padId === this.state.selectedPadId);
    if (idx === -1) return;
    const tower = this.state.towers[idx];
    const refund = Math.round(tower.invested * 0.7);
    this.state.credits += refund;
    this.state.towers.splice(idx, 1);

    sfx.playSell();
    this.addFloatingText(tower.x, tower.y - 45, `+${refund}⚡`, "#2effb2");
    this.closeContextPanel();
    this.syncHud();
  }

  renderContextPanel() {
    const panel = document.getElementById("contextPanel");
    const body = document.getElementById("panelBody");
    const title = document.getElementById("panelTitle");

    if (this.state.selectedPadId === null) {
      panel.classList.remove("visible", "build-mode");
      this.syncHud();
      return;
    }

    panel.classList.add("visible");
    const tower = this.getTowerOnPad(this.state.selectedPadId);

    if (!tower) {
      panel.classList.add("build-mode");
      title.textContent = `ПЛОЩАДКА #${this.state.selectedPadId + 1} — ВЫБЕРИТЕ ТУРЕЛЬ`;
      title.style.color = "#d6e4f7";

      const selectedType = this.state.previewBuildType || "plasma";
      const slotsHtml = TOWER_ORDER.map((tId) => {
        const d = TOWER_DEFS[tId];
        const cost = d.levels[0].cost;
        const canAfford = d.ready && this.state.credits >= cost;
        const isArmed = selectedType === tId;
        const iconHtml = `<img class="slot-thumb" src="assets/towers/icon_${tId}.webp?v=0.2.0" alt="${d.name}" />`;

        return `
          <button class="build-slot ${!canAfford ? "unaffordable" : ""} ${isArmed ? "armed" : ""}" style="--slot-color:${d.color}" data-tower="${tId}" type="button">
            <span class="slot-key">[${d.hotkey}]</span>
            ${iconHtml}
            <span class="slot-name" style="color:${d.color}">${d.name}</span>
            <span class="slot-role">${d.roleTag}</span>
            <span class="slot-cost">${cost} ⚡</span>
          </button>
        `;
      }).join("");

      const activeDef = TOWER_DEFS[selectedType] || TOWER_DEFS.plasma;
      const lv0 = activeDef.levels[0];
      const canBuy = this.state.credits >= lv0.cost;

      body.innerHTML = `
        <div class="build-strip">${slotsHtml}</div>
        <div class="build-confirm-box">
          <div class="build-info-col">
            <span class="build-info-title" style="color:${activeDef.color}">${activeDef.fullName}</span>
            <span class="build-info-desc">${activeDef.shortRole}</span>
          </div>
          <button class="btn-confirm-build" id="btnConfirmBuild" type="button" ${!canBuy ? "disabled" : ""}>
            ${canBuy ? `УСТАНОВИТЬ • ${lv0.cost} ⚡` : `НУЖНО ${lv0.cost} ⚡`}
          </button>
        </div>
      `;

      body.querySelectorAll(".build-slot").forEach((btn) => {
        const tId = btn.dataset.tower;
        const d = TOWER_DEFS[tId];
        if (!d) return;

        btn.addEventListener("click", () => {
          if (this.state.previewBuildType !== tId) {
            sfx.playUiSelect();
            this.haptic("light");
            this.state.previewBuildType = tId;
            this.renderContextPanel();
            return;
          }
          if (this.state.credits >= d.levels[0].cost) {
            this.buildTower(this.state.selectedPadId, tId);
          } else {
            sfx.playUiClick();
          }
        });
      });

      const confirmBtn = document.getElementById("btnConfirmBuild");
      if (confirmBtn) {
        confirmBtn.addEventListener("click", () => {
          this.buildTower(this.state.selectedPadId, selectedType);
        });
      }
    } else {
      panel.classList.remove("build-mode");
      const def = TOWER_DEFS[tower.type] || TOWER_DEFS.plasma;
      const dmgMeta = DAMAGE_TYPES[def.damageType];
      const cur = def.levels[tower.level - 1];
      const nxt = tower.level < def.levels.length ? def.levels[tower.level] : null;
      const refund = Math.round(tower.invested * 0.7);
      const rankInfo = this.getActiveTowerRank(tower.kills || 0);
      const nextRank = this.state.veterancyEnabled ? (VETERANCY_RANKS[rankInfo.rank + 1] || null) : null;

      const rankBadge = rankInfo.rank > 0 ? ` • ${rankInfo.short} ${rankInfo.name.toUpperCase()}` : "";
      const pipsHtml = def.levels
        .map((lv, idx) => `<i class="level-pip ${lv.visualTier >= 2 ? "mk2" : ""} ${idx < tower.level ? "filled" : ""}"></i>`)
        .join("");
      const tierLabel = cur.visualTier >= 2 ? `MK-II (УР. ${tower.level})` : `УР. ${tower.level}`;
      title.innerHTML = `${def.fullName.toUpperCase()} — ${tierLabel}${rankBadge} <span class="level-pips">${pipsHtml}</span>`;
      title.style.color = def.color;

      const effDmg = Math.round(cur.damage * rankInfo.dmgMult);
      const effRate = cur.fireRate * rankInfo.rateMult;
      const effRange = Math.round(cur.range * rankInfo.rangeMult);
      const curDmgText = cur.barrels > 1 ? `${effDmg}×${cur.barrels}` : `${effDmg}`;
      const nxtDmgVal = nxt ? Math.round(nxt.damage * rankInfo.dmgMult) : 0;
      const nxtDmgText = nxt ? ` → ${nxt.barrels > 1 ? `${nxtDmgVal}×${nxt.barrels}` : nxtDmgVal}` : "";
      const nxtRangeText = nxt ? ` → ${Math.round(nxt.range * rankInfo.rangeMult)}` : "";
      const rateText = effRate < 0.65 ? `раз в ${(1 / effRate).toFixed(1)}с` : `${effRate.toFixed(1)}/с`;

      const killsLabel = !this.state.veterancyEnabled
        ? `${tower.kills || 0}`
        : nextRank
          ? `${tower.kills || 0} / ${nextRank.kills}`
          : `${tower.kills || 0} (МАКС)`;

      const isMk2Upgrade = Boolean(nxt && nxt.visualTier > cur.visualTier);
      const upgradeLabel = !nxt
        ? `МАКС. MK-II (УР. ${tower.level})`
        : isMk2Upgrade
          ? `[U] ${nxt.tag} (${nxt.cost} ⚡)`
          : `[U] Ур. ${tower.level + 1}: ${nxt.tag} (${nxt.cost} ⚡)`;

      body.innerHTML = `
        <div class="tower-stats-grid">
          <div class="mini-stat"><span class="k">Урон</span><span class="v">${curDmgText}${nxtDmgText}</span></div>
          <div class="mini-stat"><span class="k">Темп / Рад.</span><span class="v">${rateText} • ${effRange}${nxtRangeText}</span></div>
          <div class="mini-stat"><span class="k">${this.state.veterancyEnabled ? "Фраги / Звание" : "Уничтожено"}</span><span class="v" style="color:${rankInfo.color};">${killsLabel}${rankInfo.rank > 0 ? ` (+${Math.round((rankInfo.dmgMult - 1) * 100)}%)` : ""}</span></div>
        </div>
        <div class="priority-bar">
          <span style="color:#8ba0bd;font-weight:600;">Приоритет:</span>
          <div class="prio-btns">
            <button class="prio-btn ${tower.priority === "first" ? "active" : ""}" data-prio="first" type="button">Первый</button>
            <button class="prio-btn ${tower.priority === "strong" ? "active" : ""}" data-prio="strong" type="button">Сильный</button>
            <button class="prio-btn ${tower.priority === "close" ? "active" : ""}" data-prio="close" type="button">Ближний</button>
          </div>
          <button class="prio-btn" id="btnSpinTest" type="button" title="Повернуть и сделать пробный залп [F]" style="color:${def.color};">↻ [F]</button>
        </div>
        <div class="upgrade-actions">
          <button class="btn-upgrade ${isMk2Upgrade ? "mk2-spike" : ""}" id="btnDoUpgrade" type="button" ${!nxt || this.state.credits < nxt.cost ? "disabled" : ""}>
            ${upgradeLabel}
          </button>
          <button class="btn-sell" id="btnDoSell" type="button">[S] Снять (+${refund} ⚡)</button>
        </div>
      `;

      document.getElementById("btnSpinTest").addEventListener("click", () => {
        if (this.state.enemies.length === 0) {
          tower.dir8 = (tower.dir8 + 1) % 8;
        }
        this.setPaused(false);
        this.testFireSelectedTower();
      });
      body.querySelectorAll(".prio-btn[data-prio]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.playUiClick();
          tower.priority = btn.dataset.prio;
          this.renderContextPanel();
        });
      });
      document.getElementById("btnDoUpgrade").addEventListener("click", () => this.upgradeSelectedTower());
      document.getElementById("btnDoSell").addEventListener("click", () => this.sellSelectedTower());
    }
    this.syncHud();
  }

  // --------------------------------------------------------------------------
  // Waves, Honest Wave Tracking & Lane Routing
  // --------------------------------------------------------------------------
  getWaveConfig(waveNumber) {
    if (waveNumber <= WAVES.length) return WAVES[waveNumber - 1];
    const extra = waveNumber - WAVES.length;
    const hpMult = 2.85 * Math.pow(1.17, extra);
    const isBoss = waveNumber % 5 === 0;
    const groups = [
      { type: "swarm_bug", count: 28 + extra * 3, interval: 0.17, delay: 0, hpMult, lane: "mix" },
      { type: "sky_drone", count: 14 + extra * 2, interval: 0.34, delay: 1.2, hpMult, lane: "mix" },
      { type: "shield_mech", count: 8 + extra, interval: 0.80, delay: 2.0, hpMult, lane: "mix" },
      { type: "repair_bot", count: 4 + Math.floor(extra * 0.6), interval: 1.30, delay: 2.8, hpMult, lane: "mix" },
      { type: "siege_behemoth", count: 4 + extra, interval: 1.80, delay: 3.4, hpMult, lane: 0 },
      { type: "tire_walker", count: 3 + Math.floor(extra * 0.8), interval: 1.85, delay: 4.8, hpMult: hpMult * 0.94, lane: "mix" }
    ];
    if (isBoss) {
      groups.push({ type: "boss_colossus", count: 1 + Math.floor(extra / 5), interval: 4.5, delay: 3.0, hpMult, lane: 0 });
    }
    return {
      title: `Бесконечная Волна ${waveNumber}${isBoss ? " — БОСС!" : ""}`,
      lanes: [0, 1],
      isCactus: isBoss,
      isBoss,
      groups
    };
  }

  updateNextActiveLanes() {
    const nextNum = this.state.waveIndex + 1;
    if (!this.state.endlessMode && nextNum > WAVES.length) {
      this.state.nextActiveLanes = [];
      return;
    }
    const cfg = this.getWaveConfig(nextNum);
    this.state.nextActiveLanes = cfg.lanes || [0];
  }

  // Prevents wave-spam abuse while dying or fighting a boss!
  canCallNextWave() {
    if (this.state.gameOver || this.state.coreMeltdown.active) return false;
    if (!this.state.endlessMode && this.state.waveIndex >= WAVES.length) return false;
    if (this.state.spawningActive) return false;
    // Between waves (0 enemies alive): always ready!
    if (this.state.enemies.length === 0) return true;
    // Early-call during mop-up: allowed ONLY if <= 3 non-boss enemies remain and Core is not in critical state
    if (this.state.coreHp <= 3) return false;
    if (this.state.enemies.length > 3) return false;
    if (this.state.enemies.some((e) => e.isBoss)) return false;
    return true;
  }

  triggerNextWave(isAuto = false) {
    if (!this.canCallNextWave()) return;
    if (!isAuto && this.state.waveIndex > 0) {
      const bonus = this.state.autoWaveTimer > 0
        ? Math.max(6, Math.round(this.state.autoWaveTimer * 1.5))
        : this.state.enemies.length > 0
          ? 16
          : 0;
      if (bonus > 0) {
        this.state.credits += bonus;
        this.addFloatingText(258, 190, `РАННИЙ СТАРТ +${bonus}⚡`, "#2effb2");
      }
    }
    this.state.autoWaveTimer = 0;

    this.state.waveIndex += 1;
    this.state.activeWavePendingClear = true;
    const cfg = this.getWaveConfig(this.state.waveIndex);

    for (const grp of cfg.groups) {
      for (let i = 0; i < grp.count; i++) {
        let pathIdx = 0;
        if (grp.lane === 1) pathIdx = 1;
        else if (grp.lane === "mix") pathIdx = i % 3 === 1 ? 1 : 0;
        this.state.spawnQueue.push({
          spawnTime: this.state.waveElapsed + (grp.delay || 0) + i * grp.interval,
          type: grp.type,
          hpMult: grp.hpMult || 1.0,
          pathIdx
        });
      }
    }
    this.state.spawnQueue.sort((a, b) => a.spawnTime - b.spawnTime);
    this.state.spawningActive = true;
    this.state.routeHighlightTimer = cfg.flankUnlock ? 5.5 : 2.8;
    this.closeContextPanel();
    this.setPaused(false);
    sfx.playWaveStart();

    if (cfg.flankUnlock) {
      this.showBanner("⚠ ВОЛНА 4: ОТКРЫТ ПРАВЫЙ ОБХОДНОЙ МАРШРУТ!");
    } else {
      this.showBanner(cfg.title.toUpperCase());
    }
    this.updateNextActiveLanes();
    this.syncHud();
    this.renderNextWavePreview();
  }

  triggerTireWalkerExtraWave() {
    if (this.state.gameOver || this.state.coreMeltdown.active) return;
    for (let i = 0; i < 6; i++) {
      this.state.spawnQueue.push({
        spawnTime: this.state.waveElapsed + i * 1.25,
        type: "tire_walker",
        hpMult: 1.0,
        pathIdx: i % 2
      });
    }
    this.state.spawnQueue.sort((a, b) => a.spawnTime - b.spawnTime);
    this.state.spawningActive = true;
    sfx.playExtraWave();
    this.showBanner("🛞 ЭКСТРА-УРОВЕНЬ: ПРОРЫВ ШИНОХОДОВ!");
    this.syncHud();
  }

  spawnEnemy(type, hpMult = 1.0, pathIdx = 0) {
    const def = ENEMY_DEFS[type];
    if (!def) return;
    const lateral = def.isBoss || type === "siege_behemoth" ? 0 : (Math.random() - 0.5) * (type === "swarm_bug" ? 24 : 16);
    const safePathIdx = ROAD_PATHS[pathIdx] ? pathIdx : 0;
    const pathObj = ROAD_PATHS[safePathIdx];
    const start = sampleRoad(0, lateral, pathObj);
    const maxHp = Math.round(def.hp * hpMult);
    const maxShield = def.shield ? Math.round(def.shield * hpMult) : 0;
    const initAngle = Math.atan2(start.dx, -start.dy);

    this.state.enemies.push({
      id: this.nextEntityId++,
      type,
      spriteKey: def.spriteKey || type,
      vfxKind: def.vfxKind || null,
      isBoss: Boolean(def.isBoss),
      flying: Boolean(def.flying),
      flyHeight: def.flyHeight || 0,
      slowResist: def.slowResist || 0,
      pathIdx: safePathIdx,
      x: start.x,
      y: start.y,
      dist: 0,
      lateral,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      shieldRegenDelay: def.shieldRegenDelay || 3.5,
      shieldRegenRate: (def.shieldRegenRate || 40) * hpMult,
      shieldRegenTimer: 0,
      shieldFlash: 0,
      healRadius: def.healRadius || 0,
      healPerSec: (def.healPerSec || 0) * Math.sqrt(hpMult),
      healTimer: 0.25 + Math.random() * 0.25,
      healFlash: 0,
      baseSpeed: def.speed,
      armor: def.armor || 0,
      armorType: def.armorType || "medium",
      reward: def.reward,
      coreDmg: def.coreDmg,
      scale: def.scale,
      radius: def.radius,
      facingAngle: initAngle,
      dir8: angleToDir8(start.dx, start.dy),
      walkPhase: Math.random() * 6,
      dustTimer: Math.random() * 0.25,
      slowPct: 0,
      slowTimer: 0,
      hitFlash: 0,
      lastArmorIconMs: 0
    });

    if (def.isBoss) this.syncBossHud(true);

    const isHeavySpawn = def.isBoss || type === "siege_behemoth";
    this.state.portalPulse = Math.min(1.0, (this.state.portalPulse || 0) + (isHeavySpawn ? 0.9 : 0.45));
    if (this.state.portalRipples.length < 3) {
      this.state.portalRipples.push({
        progress: 0,
        maxScale: isHeavySpawn ? 1.22 : 0.92
      });
    }
    const emberCount = isHeavySpawn ? 14 : type === "swarm_bug" ? 4 : 8;
    for (let k = 0; k < emberCount; k++) {
      if (this.state.portalEmbers.length >= 64) break;
      const spread = (Math.random() - 0.5) * 0.85;
      const baseAng = Math.atan2(0.447, 0.894) + spread;
      const spd = 72 + Math.random() * 115;
      this.state.portalEmbers.push({
        x: start.x - 14 + (Math.random() - 0.5) * 34,
        y: start.y - 36 + (Math.random() - 0.5) * 42,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd - 16 - Math.random() * 24,
        size: 1.3 + Math.random() * 1.5,
        heat: 0.35 + Math.random() * 0.65,
        alpha: 0.95
      });
    }
  }

  update(dt) {
    if (this.state.paused || !this.renderer.loaded) return;

    const md = this.state.coreMeltdown;
    if (md.active) {
      md.elapsed += dt;
      if (md.flash > 0) md.flash = Math.max(0, md.flash - dt * 1.45);

      if (!md.detonated) {
        const pre = Math.min(1.0, md.elapsed / 1.35);
        md.shake = 2.5 + pre * pre * 14.0;
        if (Math.random() < 0.45 + pre * 0.5 && this.state.coreSparks.length < 95) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 85 + Math.random() * 190 * (0.6 + pre);
          this.state.coreSparks.push({
            x: 1705 + (Math.random() - 0.5) * 90,
            y: 790 + (Math.random() - 0.5) * 60,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.55 - 80 - pre * 90,
            size: 1.3 + Math.random() * 1.7,
            heat: 0.7 + Math.random() * 0.3,
            alpha: 1.0,
            alert: true
          });
        }
        if (md.elapsed >= 1.35) {
          md.detonated = true;
          md.flash = 1.0;
          md.shake = 28.0;
          sfx.playExplosion(true);
          sfx.playCoreHit();
          md.rings.push({ progress: 0, maxR: 540, hot: true });
          md.rings.push({ progress: 0, maxR: 380, hot: false });
          this.state.explosions.push({ kind: "chassis", x: 1705, y: 780, size: 420, progress: 0 });
          this.state.explosions.push({ kind: "chassis", x: 1650, y: 825, size: 280, progress: 0 });
          this.state.explosions.push({ kind: "chassis", x: 1765, y: 815, size: 260, progress: 0 });
          for (let k = 0; k < 65; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 110 + Math.random() * 340;
            this.state.coreSparks.push({
              x: 1705 + (Math.random() - 0.5) * 70,
              y: 800 + (Math.random() - 0.5) * 50,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd * 0.55 - 95 - Math.random() * 140,
              size: 1.6 + Math.random() * 2.2,
              heat: Math.random(),
              alpha: 1.0,
              alert: true
            });
          }
          for (let k = 0; k < 18; k++) {
            this.state.coreSmoke.push({
              x: 1705 + (Math.random() - 0.5) * 140,
              y: 800 + (Math.random() - 0.5) * 70,
              vx: (Math.random() - 0.5) * 35,
              vy: -32 - Math.random() * 44,
              r: 28 + Math.random() * 38,
              opacity: 0.62,
              progress: 0
            });
          }
        }
      } else {
        md.shake = Math.max(0, md.shake - dt * 26.0);
        if (!this.state.gameOver && md.elapsed >= 2.75) {
          this.onDefeat();
        }
      }

      this.tickList(md.rings, dt, (rg) => {
        rg.progress += dt * 1.45;
        return rg.progress < 1;
      });
    }

    const simDt = this.state.gameOver ? dt * 0.5 : dt * this.state.gameSpeed;
    this.state.waveElapsed += simDt;
    if (this.state.coreHitTimer > 0) {
      this.state.coreHitTimer = Math.max(0, this.state.coreHitTimer - simDt * 1.8);
    }
    if (this.state.portalPulse > 0) {
      this.state.portalPulse = Math.max(0, this.state.portalPulse - simDt * 2.2);
    }
    if (this.state.routeHighlightTimer > 0) {
      this.state.routeHighlightTimer = Math.max(0, this.state.routeHighlightTimer - simDt);
    }

    // Ambient Portal & Core VFX
    this.updatePortalAndCoreAmbient(simDt, dt);

    if (this.state.gameOver || md.active) {
      this.tickList(this.state.explosions, dt, (ex) => {
        ex.progress += dt * 1.35;
        return ex.progress < 1;
      });
      this.tickList(this.state.floatingTexts, dt, (ft) => {
        ft.y -= 28 * dt;
        ft.alpha -= dt * 0.9;
        return ft.alpha > 0;
      });
      this.tickList(this.state.coreShieldRipples, dt, (sr) => {
        sr.progress += dt * 1.8;
        return sr.progress < 1;
      });
      return;
    }

    // 1. Spawn enemies
    while (this.state.spawnQueue.length > 0 && this.state.spawnQueue[0].spawnTime <= this.state.waveElapsed) {
      const item = this.state.spawnQueue.shift();
      this.spawnEnemy(item.type, item.hpMult, item.pathIdx);
    }
    if (this.state.spawningActive && this.state.spawnQueue.length === 0) {
      this.state.spawningActive = false;
      this.syncHud();
    }

    // Honest Wave Clear Check: triggers inter-wave countdown ONLY once all enemies of the wave are defeated!
    if (!this.state.spawningActive && this.state.activeWavePendingClear && this.state.enemies.length === 0) {
      this.state.activeWavePendingClear = false;
      this.state.wavesCleared = Math.max(this.state.wavesCleared, this.state.waveIndex);

      if (!this.state.endlessMode && !this.state.victoryShown && this.state.wavesCleared >= WAVES.length) {
        this.onVictory();
        return;
      }
      if (this.canCallNextWave() && this.state.waveIndex >= 1) {
        this.state.autoWaveTimer = this.state.autoWaveDuration;
      }
      this.syncHud();
    }

    // Inter-wave countdown timer (throttled DOM updates to 5 Hz so 60 FPS loop never thrashes layout!)
    if (!this.state.spawningActive && this.state.enemies.length === 0 && this.state.autoWaveTimer > 0 && this.canCallNextWave()) {
      const prevBucket = Math.floor(this.state.autoWaveTimer * 5);
      this.state.autoWaveTimer -= simDt;
      if (this.state.autoWaveTimer <= 0) {
        this.state.autoWaveTimer = 0;
        this.triggerNextWave(true);
      } else if (Math.floor(this.state.autoWaveTimer * 5) !== prevBucket) {
        this.syncWaveButtonOnly();
      }
    }

    // 2. Move enemies + Shield Regen + Repair Bot Aura
    for (let i = this.state.enemies.length - 1; i >= 0; i--) {
      const e = this.state.enemies[i];
      if (e.slowTimer > 0) {
        e.slowTimer -= simDt;
        if (e.slowTimer <= 0) e.slowPct = 0;
      }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - simDt);
      if (e.shieldFlash > 0) e.shieldFlash = Math.max(0, e.shieldFlash - simDt);
      if (e.healFlash > 0) e.healFlash = Math.max(0, e.healFlash - simDt);

      // Energy Shield regeneration after 3.5s out of combat
      if (e.maxShield > 0 && e.shield < e.maxShield) {
        if (e.shieldRegenTimer > 0) {
          e.shieldRegenTimer -= simDt;
        } else {
          e.shield = Math.min(e.maxShield, e.shield + e.shieldRegenRate * simDt);
        }
      }

      // Repair Bot periodic AoE healing pulse
      if (e.healRadius > 0 && e.healPerSec > 0) {
        e.healTimer -= simDt;
        if (e.healTimer <= 0) {
          e.healTimer = 0.45;
          const healAmt = e.healPerSec * 0.45;
          let healedCount = 0;
          for (const ally of this.state.enemies) {
            if (ally.id === e.id || ally.hp >= ally.maxHp || ally.flying) continue;
            if (isoDistance(e.x, e.y, ally.x, ally.y) <= e.healRadius) {
              ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
              ally.healFlash = 0.30;
              if (ally.isBoss) this.syncBossHud();
              this.state.repairBeams.push({
                x0: e.x,
                y0: e.y - 34,
                x1: ally.x,
                y1: ally.y - 24,
                progress: 0
              });
              healedCount++;
              if (healedCount >= 3) break;
            }
          }
        }
      }

      const curSpeed = e.baseSpeed * (1 - e.slowPct);
      e.dist += curSpeed * simDt;
      const animRate =
        e.type === "swarm_bug"
          ? 0.11
          : e.type === "scout_drone" || e.type === "tire_walker"
            ? 0.095
            : e.type === "sky_drone"
              ? 0.08
              : e.spriteKey === "assault_mech"
                ? 0.085
                : 0.13;
      e.walkPhase = (e.walkPhase + curSpeed * simDt * animRate) % 6;

      // Ground dust & exhaust (skipped for airborne sky_drone!)
      if (!e.flying) {
        e.dustTimer = (e.dustTimer || 0) - simDt;
        if (e.dustTimer <= 0 && e.dist > 22 && this.state.enemyDust.length < 55) {
          const isTank = e.spriteKey === "siege_behemoth";
          e.dustTimer = isTank ? 0.12 : e.spriteKey === "assault_mech" ? 0.24 : 0.32;
          const vec = DIR8_VECS[e.dir8] || { x: 1, y: 0 };
          this.state.enemyDust.push({
            x: e.x - vec.x * (e.radius * 0.55) + (Math.random() - 0.5) * 12,
            y: e.y - vec.y * (e.radius * 0.35) + (Math.random() - 0.5) * 6,
            vx: -vec.x * 12 + (Math.random() - 0.5) * 10,
            vy: -8 - Math.random() * 8,
            r: e.isBoss ? 14 : isTank ? 10 : 6,
            opacity: isTank ? 0.34 : 0.22,
            exhaust: false,
            progress: 0
          });
          if (isTank) {
            this.state.enemyDust.push({
              x: e.x - vec.x * (e.isBoss ? 36 : 26) + (Math.random() - 0.5) * 10,
              y: e.y - (e.isBoss ? 48 : 34) - vec.y * 12,
              vx: -vec.x * 16 + 8,
              vy: -26 - Math.random() * 14,
              r: (e.isBoss ? 13 : 9) + Math.random() * 6,
              opacity: 0.44,
              exhaust: true,
              progress: 0
            });
          }
        }
      }

      const pathObj = ROAD_PATHS[e.pathIdx || 0] || ROAD_PATH;
      if (e.dist >= pathObj.totalLen) {
        const wasBoss = e.isBoss;
        this.state.enemies.splice(i, 1);
        if (wasBoss) this.syncBossHud(true);
        this.applyCoreDamage(e.coreDmg);
        if (this.state.coreMeltdown.active) {
          this.syncBossHud(true);
          return;
        }
        continue;
      }

      const pos = sampleRoad(e.dist, e.lateral, pathObj);
      e.x = pos.x;
      e.y = pos.y;
      e.dirX = pos.dx;
      e.dirY = pos.dy;

      // Smooth angular turn interpolation + hysteresis dir8 quantization!
      const targetAngle = Math.atan2(pos.dx, -pos.dy);
      const prevAngle = e.facingAngle !== undefined ? e.facingAngle : targetAngle;
      const deltaAng = normalizeAngle(targetAngle - prevAngle);
      e.facingAngle = prevAngle + deltaAng * Math.min(1, simDt * 10.5);
      e.dir8 = smoothAngleToDir8(e.facingAngle, e.dir8);
    }

    // 3. Towers firing cycle
    for (const tower of this.state.towers) {
      if ((tower.deployProgress ?? 1) < 1) {
        tower.deployProgress = Math.min(1, (tower.deployProgress || 0) + simDt * 1.35);
      }
      if (tower.fireGlow > 0) tower.fireGlow = Math.max(0, tower.fireGlow - simDt * 2.8);
      if (tower.heat > 0) {
        tower.heat = Math.max(0, tower.heat - simDt * 0.16);
        tower.steamTimer = (tower.steamTimer || 0) - simDt;
        if (tower.heat > 0.08 && tower.steamTimer <= 0 && this.state.barrelSteam.length < 48) {
          tower.steamTimer = 0.11 + (1 - tower.heat) * 0.22;
          const muzzles = this.renderer.getWorldMuzzles(tower);
          for (const m of muzzles) {
            this.state.barrelSteam.push({
              x: m.x + (Math.random() - 0.5) * 6,
              y: m.y - 2 + (Math.random() - 0.5) * 5,
              vx: 7 + Math.random() * 12,
              vy: -18 - Math.random() * 18,
              r: 9 + Math.random() * 8 * (0.6 + tower.heat * 0.6),
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 1.1,
              opacity: 0.22 + tower.heat * 0.28,
              hot: tower.heat > 0.45,
              progress: 0
            });
          }
        }
      }
      if (tower.cooldown > 0) tower.cooldown -= simDt;

      const def = TOWER_DEFS[tower.type] || TOWER_DEFS.plasma;
      const baseStats = def.levels[tower.level - 1];
      const rankInfo = this.getActiveTowerRank(tower.kills || 0);
      const stats = {
        ...baseStats,
        damage: baseStats.damage * rankInfo.dmgMult,
        fireRate: baseStats.fireRate * rankInfo.rateMult,
        range: baseStats.range * rankInfo.rangeMult
      };
      const liveTarget = this.acquireTarget(tower, stats.range, def.canTargetAir !== false);

      if (liveTarget) {
        const aimY = liveTarget.y - (liveTarget.flyHeight || 0);
        tower.dir8 = angleToDir8(liveTarget.x - tower.x, aimY - tower.y);
      }

      if (tower.type === "vulcan") {
        const targetVel = liveTarget ? stats.fireRate * 6 : 0;
        if (liveTarget) {
          tower.spinVel = Math.min(targetVel, (tower.spinVel || 0) + simDt * targetVel * 6.5);
        } else {
          tower.spinVel = Math.max(0, (tower.spinVel || 0) - simDt * 42);
        }

        const prevPhase = tower.spinPhase || 0;
        const nextPhase = prevPhase + tower.spinVel * simDt;
        const wrapped = Math.floor(nextPhase / 6) > Math.floor(prevPhase / 6);
        tower.spinPhase = nextPhase % 6;

        if (tower.spinVel > 0.5) {
          tower.animFrame = Math.floor(tower.spinPhase) % 6;
        } else {
          tower.animFrame = 0;
          tower.spinPhase = 0;
        }

        if (liveTarget && wrapped && tower.spinVel >= targetVel * 0.45) {
          tower.fireGlow = 0.85;
          this.fireVulcanBurst(tower, stats, liveTarget);
        }
        continue;
      }

      if (tower.type === "tesla") {
        const CHARGE_DUR = 0.24;
        const POST_DUR = 0.26;
        if (tower.charging) {
          tower.chargeElapsed += simDt;
          if (liveTarget) tower.pendingTarget = liveTarget;
          if (tower.chargeElapsed < CHARGE_DUR) {
            const u = tower.chargeElapsed / CHARGE_DUR;
            tower.animFrame = Math.min(7, 1 + Math.floor(u * 7));
          } else {
            tower.charging = false;
            tower.animFrame = 8;
            tower.postFireTimer = POST_DUR;
            tower.fireGlow = 1.0;
            tower.cooldown = Math.max(0.35, 1 / stats.fireRate - CHARGE_DUR);
            this.fireTeslaChain(tower, stats, liveTarget || tower.pendingTarget);
            tower.pendingTarget = null;
          }
        } else {
          if (tower.postFireTimer > 0) {
            tower.postFireTimer = Math.max(0, tower.postFireTimer - simDt);
            const uOut = 1 - tower.postFireTimer / POST_DUR;
            tower.animFrame = tower.postFireTimer > 0 ? Math.min(11, 8 + Math.floor(uOut * 4)) : 0;
          } else {
            tower.animFrame = 0;
          }
          if (liveTarget && tower.cooldown <= 0) {
            tower.charging = true;
            tower.chargeElapsed = 0;
            tower.animFrame = 1;
            tower.pendingTarget = liveTarget;
            sfx.playTeslaCharge();
          }
        }
        continue;
      }

      if (tower.type === "gauss") {
        const CHARGE_DUR = 0.22;
        const POST_DUR = 0.34;
        if (tower.charging) {
          tower.chargeElapsed += simDt;
          if (liveTarget) tower.pendingTarget = liveTarget;
          if (tower.chargeElapsed < CHARGE_DUR) {
            const u = tower.chargeElapsed / CHARGE_DUR;
            tower.animFrame = Math.min(3, 1 + Math.floor(u * 3));
          } else {
            tower.charging = false;
            tower.animFrame = 4;
            tower.postFireTimer = POST_DUR;
            tower.fireGlow = 1.0;
            tower.cooldown = Math.max(0.45, 1 / stats.fireRate - CHARGE_DUR);
            this.fireGaussRail(tower, stats, liveTarget || tower.pendingTarget);
            tower.pendingTarget = null;
          }
        } else {
          if (tower.postFireTimer > 0) {
            tower.postFireTimer = Math.max(0, tower.postFireTimer - simDt);
            const uOut = 1 - tower.postFireTimer / POST_DUR;
            tower.animFrame = tower.postFireTimer > 0 ? Math.min(7, 4 + Math.floor(uOut * 4)) : 0;
          } else {
            tower.animFrame = 0;
          }
          if (liveTarget && tower.cooldown <= 0) {
            tower.charging = true;
            tower.chargeElapsed = 0;
            tower.animFrame = 1;
            tower.pendingTarget = liveTarget;
          }
        }
        continue;
      }

      if (tower.charging) {
        const CHARGE_DUR = 0.16;
        tower.chargeElapsed += simDt;
        if (liveTarget) tower.pendingTarget = liveTarget;

        if (tower.chargeElapsed < CHARGE_DUR) {
          const u = tower.chargeElapsed / CHARGE_DUR;
          tower.animFrame = Math.min(5, 1 + Math.floor(u * 5));
        } else {
          tower.charging = false;
          tower.animFrame = 6;
          tower.postFireTimer = 0.30;
          tower.fireGlow = 1.0;
          tower.cooldown = Math.max(0.24, 1 / stats.fireRate - CHARGE_DUR);
          this.dischargePlasmaBarrels(tower, stats, liveTarget || tower.pendingTarget);
          tower.pendingTarget = null;
        }
      } else {
        const POST_DUR = 0.30;
        if (tower.postFireTimer > 0) {
          tower.postFireTimer = Math.max(0, tower.postFireTimer - simDt);
          if (tower.postFireTimer > 0) {
            const uOut = 1.0 - tower.postFireTimer / POST_DUR;
            tower.animFrame = Math.min(11, 6 + Math.floor(uOut * 6));
          } else {
            tower.animFrame = 0;
          }
        } else {
          tower.animFrame = 0;
        }

        if (liveTarget && tower.cooldown <= 0) {
          tower.charging = true;
          tower.chargeElapsed = 0;
          tower.animFrame = 1;
          tower.pendingTarget = liveTarget;
        }
      }
    }

    // 4. Flying Plasma Projectiles
    for (let i = this.state.projectiles.length - 1; i >= 0; i--) {
      const p = this.state.projectiles[i];
      p.age = (p.age || 0) + simDt;
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * simDt;

      if (p.history) {
        p.history.push({ x: p.x - Math.cos(p.angle) * 14, y: p.y - Math.sin(p.angle) * 14 });
        if (p.history.length > 10) p.history.shift();
      }

      p.trailTimer -= simDt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.020;
        this.state.plasmaTrails.push({
          x: p.x - Math.cos(p.angle) * 24 + (Math.random() - 0.5) * 5,
          y: p.y - Math.sin(p.angle) * 24 + (Math.random() - 0.5) * 5,
          size: 3.2 + Math.random() * 2.2,
          alpha: 0.80
        });
      }

      if (dist <= step + 8) {
        this.resolvePlasmaImpact(p);
        this.state.projectiles.splice(i, 1);
      } else {
        p.angle = Math.atan2(dy, dx);
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }

    // 5. Update combat VFX lists
    this.tickList(this.state.tracers, simDt, (tr) => {
      tr.progress += simDt * 12.5;
      return tr.progress < 1;
    });
    this.tickList(this.state.vulcanFlashes, simDt, (vf) => {
      vf.progress += simDt * 14.0;
      return vf.progress < 1;
    });
    this.tickList(this.state.teslaBolts, simDt, (tb) => {
      tb.age += simDt;
      return tb.age < tb.delay + tb.dur;
    });
    this.tickList(this.state.gaussBeams, simDt, (gb) => {
      gb.progress += simDt * 2.8;
      return gb.progress < 1;
    });
    this.tickList(this.state.repairBeams, simDt, (rb) => {
      rb.progress += simDt * 2.6;
      return rb.progress < 1;
    });
    this.tickList(this.state.armorIcons, simDt, (ic) => {
      ic.y -= simDt * 26;
      ic.progress += simDt * 1.45;
      return ic.progress < 1;
    });
    this.tickList(this.state.coreShieldRipples, simDt, (sr) => {
      sr.progress += simDt * 1.85;
      return sr.progress < 1;
    });
    this.tickList(this.state.hitSparks, simDt, (sp) => {
      sp.x += sp.vx * simDt;
      sp.y += sp.vy * simDt;
      sp.vy += 190 * simDt;
      sp.alpha -= simDt * 4.2;
      return sp.alpha > 0;
    });
    this.tickList(this.state.rankUpRings, simDt, (rg) => {
      rg.progress += simDt * 1.65;
      return rg.progress < 1;
    });
    this.tickList(this.state.muzzlePlumes, simDt, (mp) => {
      mp.progress += simDt * 3.1;
      return mp.progress < 1;
    });
    this.tickList(this.state.plasmaTrails, simDt, (tr) => {
      tr.size *= 0.94;
      tr.alpha -= simDt * 3.4;
      return tr.alpha > 0;
    });
    this.tickList(this.state.shockwaves, simDt, (s) => {
      s.r += (s.maxR - s.r) * Math.min(1, simDt * 12);
      s.alpha -= simDt * 3.4;
      return s.alpha > 0;
    });
    this.tickList(this.state.explosions, simDt, (ex) => {
      ex.progress += simDt * (ex.kind === "plasma" ? 2.6 : 2.8);
      return ex.progress < 1;
    });
    this.tickList(this.state.scorchDecals, simDt, (sc) => {
      sc.alpha -= simDt * 0.16;
      return sc.alpha > 0;
    });
    this.tickList(this.state.floatingTexts, simDt, (ft) => {
      ft.y -= simDt * 38;
      ft.alpha -= simDt * 1.15;
      return ft.alpha > 0;
    });
  }

  updatePortalAndCoreAmbient(simDt, dt) {
    this.state.portalAmbientTimer -= simDt;
    if (this.state.portalAmbientTimer <= 0) {
      this.state.portalAmbientTimer = this.state.spawningActive ? 0.045 : 0.085;
      const startPt = sampleRoad(0, 0);
      if (this.state.portalEmbers.length < 56) {
        const theta = Math.random() * Math.PI * 2;
        const rad = 28 + Math.random() * 44;
        const baseAng = Math.atan2(0.447, 0.894) + (Math.random() - 0.5) * 1.15;
        const spd = 46 + Math.random() * 82;
        this.state.portalEmbers.push({
          x: startPt.x - 16 + Math.cos(theta) * rad * 0.85,
          y: startPt.y - 42 + Math.sin(theta) * rad,
          vx: Math.cos(baseAng) * spd - Math.sin(theta) * 28,
          vy: Math.sin(baseAng) * spd + Math.cos(theta) * 22 - 18,
          size: 1.0 + Math.random() * 1.3,
          heat: Math.random(),
          alpha: 0.88
        });
      }
      if (this.state.portalWisps.length < 10 && Math.random() < 0.42) {
        this.state.portalWisps.push({
          x: startPt.x - 18 + (Math.random() - 0.5) * 58,
          y: startPt.y - 54 + (Math.random() - 0.5) * 32,
          vx: 14 + Math.random() * 18,
          vy: -22 - Math.random() * 20,
          r: 18 + Math.random() * 20,
          progress: 0
        });
      }
    }

    this.state.portalArcTimer -= simDt;
    if (this.state.portalArcTimer <= 0) {
      this.state.portalArcTimer = (this.state.spawningActive ? 0.16 : 0.36) + Math.random() * 0.28;
      if (this.state.portalArcs.length < 3) {
        const a0 = Math.random() * Math.PI * 2;
        const a1 = a0 + (0.65 + Math.random() * 0.95) * (Math.random() < 0.5 ? 1 : -1);
        const R = 74;
        const x0 = Math.cos(a0) * R * 0.82, y0 = Math.sin(a0) * R;
        const x1 = Math.cos(a1) * R * 0.82, y1 = Math.sin(a1) * R;
        const pts = [{ x: x0, y: y0 }];
        for (let s = 1; s <= 5; s++) {
          const u = s / 6;
          const bx = (x0 + (x1 - x0) * u) * 0.84 + (Math.random() - 0.5) * 14;
          const by = (y0 + (y1 - y0) * u) * 0.84 + (Math.random() - 0.5) * 14;
          pts.push({ x: bx, y: by });
        }
        pts.push({ x: x1, y: y1 });
        this.state.portalArcs.push({ pts, progress: 0 });
      }
    }

    this.tickList(this.state.portalRipples, simDt, (rp) => {
      rp.progress += simDt * 2.5;
      return rp.progress < 1;
    });
    this.tickList(this.state.portalEmbers, simDt, (em) => {
      em.x += em.vx * simDt;
      em.y += em.vy * simDt;
      em.vy -= 14 * simDt;
      em.vx *= 0.975;
      em.vy *= 0.975;
      em.alpha -= simDt * 1.35;
      return em.alpha > 0;
    });
    this.tickList(this.state.portalWisps, simDt, (ws) => {
      ws.x += ws.vx * simDt;
      ws.y += ws.vy * simDt;
      ws.r += 16 * simDt;
      ws.progress += simDt * 0.85;
      return ws.progress < 1;
    });
    this.tickList(this.state.portalArcs, simDt, (arc) => {
      arc.progress += simDt * 6.5;
      return arc.progress < 1;
    });

    const md = this.state.coreMeltdown;
    const coreProp = WORLD_PROPS.find((p) => p.key === "command_core");
    if (coreProp) {
      const cr = this.renderer.coreCrown || { cx: 220, cy: 108, rx: 67, ry: 36 };
      const coreImg = this.renderer.images.prop_command_core;
      const cw = coreImg ? coreImg.width * coreProp.scaleX : 440 * coreProp.scaleX;
      const ch = coreImg ? coreImg.height * coreProp.scaleY : 400 * coreProp.scaleY;
      const drawX = coreProp.x - cw / 2;
      const drawY = coreProp.y - ch * coreProp.anchorY;
      const sx = cw / 440;
      const sy = ch / 400;
      const ccx = drawX + cr.cx * sx;
      const ccy = drawY + cr.cy * sy;

      const halfHp = Math.floor(this.state.maxCoreHp * 0.5);
      const coreTier = md.detonated ? "ruined" : this.state.coreHp <= 3 ? "red" : this.state.coreHp <= halfHp ? "orange" : "cyan";

      this.state.coreAmbientTimer -= simDt;
      if (this.state.coreAmbientTimer <= 0) {
        this.state.coreAmbientTimer = coreTier === "red" ? 0.045 : coreTier === "orange" ? 0.068 : 0.085;
        if (this.state.coreSparks.length < (coreTier === "red" ? 54 : 34)) {
          const fromCrown = coreTier === "ruined" || Math.random() < 0.72;
          const theta = Math.random() * Math.PI * 2;
          const spx = fromCrown
            ? ccx + Math.cos(theta) * (10 + Math.random() * cr.rx * 0.78 * sx)
            : coreProp.x + (Math.random() - 0.5) * cw * 0.62;
          const spy = fromCrown
            ? ccy + (coreTier === "ruined" ? 18 : 0) + Math.sin(theta) * (6 + Math.random() * cr.ry * 0.65 * sy)
            : coreProp.y - 38 + (Math.random() - 0.5) * 70;
          this.state.coreSparks.push({
            x: spx,
            y: spy,
            vx: (Math.random() - 0.5) * (coreTier === "red" ? 48 : 26) + (fromCrown ? -Math.sin(theta) * 14 : 0),
            vy: -(coreTier === "red" ? 46 : 34) - Math.random() * 48,
            size: 0.95 + Math.random() * 1.25,
            heat: Math.random(),
            alpha: coreTier === "ruined" ? 0.72 : 0.88,
            alert: coreTier === "red" || coreTier === "ruined"
          });
        }
        if (coreTier !== "ruined" && this.state.coreWisps.length < 8 && Math.random() < 0.36) {
          this.state.coreWisps.push({
            x: ccx + (Math.random() - 0.5) * cr.rx * sx,
            y: ccy - 6 + (Math.random() - 0.5) * 12,
            vx: (Math.random() - 0.5) * 12,
            vy: -24 - Math.random() * 18,
            r: 18 + Math.random() * 22,
            progress: 0
          });
        }
      }

      if (coreTier !== "cyan") {
        this.state.coreSmokeTimer -= simDt;
        if (this.state.coreSmokeTimer <= 0) {
          this.state.coreSmokeTimer = coreTier === "orange" ? 0.24 : coreTier === "red" ? 0.12 : 0.14;
          if (this.state.coreSmoke.length < 24) {
            const smX =
              coreTier === "ruined"
                ? ccx + (Math.random() - 0.5) * 110
                : coreProp.x + (Math.random() < 0.5 ? -55 : 52) + (Math.random() - 0.5) * 40;
            const smY =
              coreTier === "ruined"
                ? ccy + 14 + (Math.random() - 0.5) * 28
                : coreProp.y - 68 + (Math.random() - 0.5) * 35;
            this.state.coreSmoke.push({
              x: smX,
              y: smY,
              vx: -6 + Math.random() * 18,
              vy: -26 - Math.random() * 24,
              r: coreTier === "orange" ? 16 + Math.random() * 14 : 22 + Math.random() * 20,
              opacity: coreTier === "orange" ? 0.34 : coreTier === "red" ? 0.48 : 0.54,
              progress: 0
            });
          }
        }
      }

      if (coreTier !== "ruined") {
        this.state.coreArcTimer -= simDt;
        if (this.state.coreArcTimer <= 0) {
          this.state.coreArcTimer =
            coreTier === "red"
              ? 0.08 + Math.random() * 0.14
              : coreTier === "orange"
                ? 0.20 + Math.random() * 0.25
                : 0.34 + Math.random() * 0.42;
          if (this.state.coreArcs.length < (coreTier === "red" ? 4 : 2)) {
            const a0 = Math.random() * Math.PI * 2;
            const a1 = a0 + (0.7 + Math.random() * 1.1) * (Math.random() < 0.5 ? 1 : -1);
            const x0 = Math.cos(a0) * cr.rx * 0.78;
            const y0 = Math.sin(a0) * cr.ry * 0.78;
            const x1 = Math.cos(a1) * cr.rx * 0.78;
            const y1 = Math.sin(a1) * cr.ry * 0.78;
            const pts = [{ x: x0, y: y0 }];
            for (let s = 1; s <= 4; s++) {
              const u = s / 5;
              pts.push({
                x: x0 + (x1 - x0) * u + (Math.random() - 0.5) * 12,
                y: y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 10 + (Math.random() - 0.5) * 8
              });
            }
            pts.push({ x: x1, y: y1 });
            this.state.coreArcs.push({ pts, progress: 0, alert: coreTier === "red" });
          }
        }
      }
    }

    this.tickList(this.state.coreSparks, simDt, (sp) => {
      sp.x += sp.vx * simDt;
      sp.y += sp.vy * simDt;
      sp.vy -= 10 * simDt;
      sp.vx *= 0.97;
      sp.alpha -= simDt * 1.15;
      return sp.alpha > 0;
    });
    this.tickList(this.state.coreWisps, simDt, (ws) => {
      ws.x += ws.vx * simDt;
      ws.y += ws.vy * simDt;
      ws.r += 15 * simDt;
      ws.progress += simDt * 0.78;
      return ws.progress < 1;
    });
    this.tickList(this.state.coreSmoke, simDt, (sm) => {
      sm.x += sm.vx * simDt;
      sm.y += sm.vy * simDt;
      sm.r += 18 * simDt;
      sm.progress += simDt * 0.52;
      return sm.progress < 1;
    });
    this.tickList(this.state.coreArcs, simDt, (arc) => {
      arc.progress += simDt * 6.8;
      return arc.progress < 1;
    });

    for (const dm of this.state.dustMotes) {
      dm.x += (dm.vx + Math.sin(this.state.waveElapsed * 0.7 + dm.phase) * 5) * dt;
      dm.y += (dm.vy + Math.cos(this.state.waveElapsed * 0.5 + dm.phase) * 3.5) * dt;
      if (dm.x > VIRTUAL_W + 20) dm.x = -20;
      if (dm.y > VIRTUAL_H + 20) dm.y = -20;
      if (dm.y < -20) dm.y = VIRTUAL_H + 20;
    }

    const DECK_VENTS = [
      { x: 445, y: 435 },
      { x: 1380, y: 315 },
      { x: 1360, y: 620 },
      { x: 1425, y: 860 },
      { x: 315, y: 730 }
    ];
    this.state.ventTimer -= dt;
    if (this.state.ventTimer <= 0) {
      this.state.ventTimer = 0.28 + Math.random() * 0.34;
      if (this.state.ventSteam.length < 22) {
        const v = DECK_VENTS[Math.floor(Math.random() * DECK_VENTS.length)];
        this.state.ventSteam.push({
          x: v.x + (Math.random() - 0.5) * 42,
          y: v.y + (Math.random() - 0.5) * 18,
          vx: 14 + Math.random() * 14,
          vy: -14 - Math.random() * 14,
          r: 18 + Math.random() * 16,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.6,
          opacity: 0.24 + Math.random() * 0.14,
          progress: 0
        });
      }
    }
    this.tickList(this.state.ventSteam, dt, (vs) => {
      vs.x += vs.vx * dt;
      vs.y += vs.vy * dt;
      vs.r += 16 * dt;
      vs.rot += vs.vrot * dt;
      vs.progress += dt * 0.36;
      return vs.progress < 1;
    });
    this.tickList(this.state.barrelSteam, dt, (bs) => {
      bs.x += bs.vx * dt;
      bs.y += bs.vy * dt;
      bs.vx *= 0.98;
      bs.r += 12 * dt;
      bs.rot += bs.vrot * dt;
      bs.progress += dt * 0.62;
      return bs.progress < 1;
    });
    this.tickList(this.state.enemyDust, dt, (ed) => {
      ed.x += ed.vx * dt;
      ed.y += ed.vy * dt;
      ed.r += (ed.exhaust ? 14 : 9) * dt;
      ed.progress += dt * (ed.exhaust ? 0.95 : 1.5);
      return ed.progress < 1;
    });
  }

  tickList(arr, dt, keepFn) {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (!keepFn(arr[i], dt)) arr.splice(i, 1);
    }
  }

  acquireTarget(tower, range, canTargetAir = true) {
    let best = null;
    let bestScore = -Infinity;
    for (const e of this.state.enemies) {
      if (e.flying && !canTargetAir) continue;
      const d = isoDistance(tower.x, tower.y, e.x, e.y);
      if (d > range) continue;
      const pathObj = ROAD_PATHS[e.pathIdx || 0] || ROAD_PATH;
      const prog = e.dist / Math.max(1, pathObj.totalLen);
      const effPool = e.hp + (e.shield || 0);
      const score =
        tower.priority === "first" ? prog : tower.priority === "strong" ? effPool * 1000 + prog : -d;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  fireTeslaChain(tower, stats, firstTarget) {
    sfx.playTeslaZap();
    const orb = this.renderer.getWorldMuzzles(tower)[0];
    const maxChains = stats.chains || 3;
    const JUMP_RANGE = 205;

    if (!firstTarget || firstTarget.id == null) {
      const tx = firstTarget ? firstTarget.x : tower.x + 180;
      const ty = firstTarget ? firstTarget.y : tower.y + 80;
      this.state.teslaBolts.push({
        x0: orb.x, y0: orb.y, x1: tx, y1: ty,
        hop: 0, delay: 0, dur: 0.28, age: 0, seed: Math.random() * 1000
      });
      return;
    }

    const hitSet = new Set();
    let cur = firstTarget;
    let fromX = orb.x;
    let fromY = orb.y;

    for (let hop = 0; hop < maxChains && cur; hop++) {
      hitSet.add(cur.id);
      const tx = cur.x;
      const ty = cur.y - (cur.flyHeight || 0) - 18;
      this.state.teslaBolts.push({
        x0: fromX,
        y0: fromY,
        x1: tx,
        y1: ty,
        hop,
        delay: hop * 0.032,
        dur: 0.25,
        age: 0,
        seed: Math.random() * 1000
      });

      const hopDmg = stats.damage * Math.pow(0.80, hop);
      if (this.state.enemies.includes(cur)) {
        if (stats.slowPct > 0) {
          const effSlow = stats.slowPct * (1 - (cur.slowResist || 0));
          cur.slowPct = Math.max(cur.slowPct, effSlow);
          cur.slowTimer = Math.max(cur.slowTimer, stats.slowDur || 1.6);
        }
        this.damageEnemy(cur, hopDmg, "arc", tower);
      }

      fromX = tx;
      fromY = ty;

      let nextBest = null;
      let bestD = JUMP_RANGE;
      for (const e of this.state.enemies) {
        if (hitSet.has(e.id)) continue;
        const d = isoDistance(cur.x, cur.y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          nextBest = e;
        }
      }
      cur = nextBest;
    }
  }

  fireGaussRail(tower, stats, target) {
    sfx.playGauss();
    tower.heat = Math.min(1.0, (tower.heat || 0) + 0.55);
    const muzzles = this.renderer.getWorldMuzzles(tower);
    const barrelVec = DIR8_VECS[tower.dir8];
    const baseTx = target ? target.x : tower.x + barrelVec.x * 360;
    const baseTy = target ? target.y - (target.flyHeight || 0) - 16 : tower.y + barrelVec.y * 360;

    let midMx = 0, midMy = 0;
    for (const m of muzzles) { midMx += m.x; midMy += m.y; }
    midMx /= muzzles.length;
    midMy /= muzzles.length;

    const totalDamage = stats.damage * (stats.barrels || 1);
    const pierceMax = stats.pierceMax || 1;
    const beamAng = Math.atan2(baseTy - midMy, baseTx - midMx);
    const beamLen = pierceMax > 1 ? stats.range + 75 : Math.hypot(baseTx - midMx, baseTy - midMy);
    const endX = midMx + Math.cos(beamAng) * beamLen;
    const endY = midMy + Math.sin(beamAng) * beamLen;

    for (const m of muzzles) {
      const offX = (m.x - midMx) * 0.7;
      const offY = (m.y - midMy) * 0.7;
      this.state.gaussBeams.push({
        x0: m.x,
        y0: m.y,
        x1: endX + offX,
        y1: endY + offY,
        progress: 0
      });
    }

    if (pierceMax > 1) {
      const ux = Math.cos(beamAng), uy = Math.sin(beamAng);
      const candidates = [];
      for (const e of this.state.enemies) {
        if (e.flying) continue;
        const vx = e.x - midMx, vy = (e.y - 16) - midMy;
        const proj = vx * ux + vy * uy;
        if (proj < 0 || proj > beamLen + 16) continue;
        const perp = Math.abs(vx * (-uy) + vy * ux);
        if (perp <= e.radius + 16) {
          candidates.push({ e, proj });
        }
      }
      candidates.sort((a, b) => a.proj - b.proj);
      const falloffs = [1.0, 0.65, 0.45, 0.30];
      for (let i = 0; i < Math.min(pierceMax, candidates.length); i++) {
        this.damageEnemy(candidates[i].e, totalDamage * (falloffs[i] || 0.3), "siege", tower);
      }
    } else if (target && target.id != null && this.state.enemies.includes(target)) {
      this.damageEnemy(target, totalDamage, "siege", tower);
    }
  }

  fireVulcanBurst(tower, stats, target) {
    const vTier = getTowerVisualTier(tower);
    sfx.playVulcan(vTier);
    tower.heat = Math.min(1.0, (tower.heat || 0) + 0.18);
    const muzzles = this.renderer.getWorldMuzzles(tower);
    const barrelVec = DIR8_VECS[tower.dir8];
    const txBase = target ? target.x : tower.x + barrelVec.x * 260;
    const tyBase = target ? target.y - (target.flyHeight || 0) - 16 : tower.y + barrelVec.y * 260;

    for (const m of muzzles) {
      const tx = txBase + (Math.random() - 0.5) * 14;
      const ty = tyBase + (Math.random() - 0.5) * 10;
      const ang = Math.atan2(ty - m.y, tx - m.x);

      this.state.tracers.push({
        x0: m.x,
        y0: m.y,
        x1: tx,
        y1: ty,
        progress: 0
      });
      this.state.vulcanFlashes.push({
        x: m.x,
        y: m.y,
        angle: ang,
        scale: vTier >= 2 ? 0.94 : 0.85,
        progress: 0
      });
      if (target && target.id != null && this.state.enemies.includes(target)) {
        this.damageEnemy(target, stats.damage, "kinetic", tower);
      }
    }
  }

  dischargePlasmaBarrels(tower, stats, target) {
    const vTier = getTowerVisualTier(tower);
    sfx.playPlasma(vTier);
    tower.heat = Math.min(1.0, (tower.heat || 0) + 0.45);

    const muzzles = this.renderer.getWorldMuzzles(tower);
    for (const m of muzzles) {
      if (this.state.barrelSteam.length < 56) {
        this.state.barrelSteam.push({
          x: m.x,
          y: m.y,
          vx: 10 + Math.random() * 14,
          vy: -24 - Math.random() * 16,
          r: 11 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 1.4,
          opacity: 0.42,
          hot: true,
          progress: 0
        });
      }
    }
    const barrelVec = DIR8_VECS[tower.dir8];
    const baseTx = target ? target.x : tower.x + barrelVec.x * 260;
    const baseTy = target ? target.y - 14 : tower.y + barrelVec.y * 260;

    let midMx = 0, midMy = 0;
    for (const m of muzzles) {
      midMx += m.x;
      midMy += m.y;
    }
    midMx /= muzzles.length;
    midMy /= muzzles.length;

    for (const m of muzzles) {
      const offX = (m.x - midMx) * 0.85;
      const offY = (m.y - midMy) * 0.85;
      const tx = baseTx + offX;
      const ty = baseTy + offY;
      const flyAngle = Math.atan2(ty - m.y, tx - m.x);

      this.state.muzzlePlumes.push({
        x: m.x,
        y: m.y,
        angle: flyAngle,
        scale: (tower.padRx || 74) / 118.0,
        progress: 0
      });

      const sx = m.x + Math.cos(flyAngle) * 8;
      const sy = m.y + Math.sin(flyAngle) * 8;
      this.state.projectiles.push({
        towerId: tower.id,
        x: sx,
        y: sy,
        tx,
        ty,
        speed: stats.projSpeed,
        angle: flyAngle,
        age: 0,
        animPhase: Math.random() * 12,
        history: [{ x: m.x, y: m.y }, { x: sx, y: sy }],
        trailTimer: 0,
        damage: stats.damage,
        splash: stats.splash
      });
    }
  }

  resolvePlasmaImpact(p) {
    const sourceTower = this.state.towers.find((t) => t.id === p.towerId) || null;
    sfx.playPlasmaHit();

    this.state.explosions.push({
      kind: "plasma",
      x: p.tx,
      y: p.ty,
      size: 132,
      progress: 0
    });
    this.state.shockwaves.push({
      x: p.tx,
      y: p.ty + 10,
      r: 16,
      maxR: p.splash,
      alpha: 0.9,
      color: "rgba(46, 255, 178,"
    });
    this.state.scorchDecals.push({ x: p.tx, y: p.ty + 12, r: 26, alpha: 0.65 });

    for (const e of [...this.state.enemies]) {
      // Ground plasma splash does NOT hit airborne interceptors!
      if (e.flying) continue;
      const d = isoDistance(p.tx, p.ty + 10, e.x, e.y);
      if (d <= p.splash) {
        const falloff = 1 - 0.30 * (d / p.splash);
        this.damageEnemy(e, p.damage * falloff, "plasma", sourceTower);
      }
    }
  }

  // Warcraft 3 Matrix Damage Resolution + Shield Absorption + Cracked/Intact Shield Visual & Audio Feedback!
  damageEnemy(enemy, rawDmg, damageType = "plasma", sourceTower = null) {
    const armorMult = getDamageMultiplier(damageType, enemy.armorType || "medium", enemy.flying);
    if (armorMult <= 0.01) return;

    const hitY = enemy.y - (enemy.flyHeight || 0);
    enemy.shieldRegenTimer = enemy.shieldRegenDelay || 3.5;

    let effFeedbackMult = armorMult;
    let remainingRaw = rawDmg;
    const hitActiveShield = enemy.shield > 0;

    // 1. Energy Shield absorption layer (Shield Mech)
    if (hitActiveShield) {
      const shMult = SHIELD_DAMAGE_MULT[damageType] ?? 1.0;
      effFeedbackMult = shMult;
      const shDmg = remainingRaw * shMult;
      enemy.shieldFlash = 0.22;

      if (shDmg < enemy.shield) {
        enemy.shield -= shDmg;
        remainingRaw = 0;
        if (shMult <= 0.78) sfx.playShieldDeflect();
      } else {
        const usedRatio = enemy.shield / Math.max(0.01, shDmg);
        remainingRaw = Math.max(0, remainingRaw * (1 - usedRatio));
        enemy.shield = 0;
        sfx.playShieldBreak();
        this.state.shockwaves.push({
          x: enemy.x,
          y: hitY - 12,
          r: 12,
          maxR: 62,
          alpha: 0.95,
          color: "rgba(94, 238, 255,"
        });
      }
    }

    // 2. Hull HP damage
    if (remainingRaw > 0) {
      const effectiveArmor = Math.max(0, (enemy.armor || 0) * (damageType === "siege" ? 0.25 : 0.75));
      const finalDmg = Math.max(0.5, remainingRaw * armorMult * (1 - effectiveArmor));
      enemy.hp -= finalDmg;
      enemy.hitFlash = 0.14;
      if (enemy.isBoss && enemy.hp > 0) this.syncBossHud();
    }

    // 3. Audiovisual Armor-Matrix Feedback (Cracked Shield + Crunch vs Intact Steel Shield + Metallic Ricochet!)
    const isStrong = effFeedbackMult >= 1.35;
    const isResisted = effFeedbackMult <= 0.72;

    // Skip heavy metallic armor-break clang on rapid-fire Vulcan bullets against light targets so gunfire stays smooth!
    if (isStrong && damageType !== "kinetic") {
      sfx.playArmorBreak();
    } else if (isResisted && !hitActiveShield) {
      sfx.playArmorRicochet();
    }

    const nowMs = performance.now();
    if ((isStrong || isResisted) && nowMs - (enemy.lastArmorIconMs || 0) >= 820 && this.state.armorIcons.length < 28) {
      enemy.lastArmorIconMs = nowMs;
      const towerColor = sourceTower ? (TOWER_DEFS[sourceTower.type]?.color || "#ffd564") : "#ffd564";
      this.state.armorIcons.push({
        x: enemy.x + (Math.random() - 0.5) * 14,
        y: hitY - (enemy.isBoss ? 68 : 42),
        kind: isStrong ? "break" : "resist",
        color: towerColor,
        progress: 0
      });
    }

    // Directional impact sparks (gold/hot shatter vs grey ricochet deflecting sideways)
    if (this.state.hitSparks.length < 80 && (isStrong || isResisted || damageType === "kinetic")) {
      const cnt = isStrong ? 5 : 3;
      for (let k = 0; k < cnt; k++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isResisted ? 115 : 135) + Math.random() * 110;
        this.state.hitSparks.push({
          x: enemy.x + (Math.random() - 0.5) * 16,
          y: hitY - 18 + (Math.random() - 0.5) * 12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isResisted ? 65 : 40),
          alpha: 0.95,
          strong: isStrong,
          ricochet: isResisted
        });
      }
    }

    if (enemy.hp <= 0) {
      const idx = this.state.enemies.indexOf(enemy);
      if (idx !== -1) {
        this.state.enemies.splice(idx, 1);
        this.state.credits += enemy.reward;
        if (sourceTower) {
          const prevRank = this.getActiveTowerRank(sourceTower.kills || 0).rank;
          sourceTower.kills = (sourceTower.kills || 0) + 1;
          const newRankInfo = this.getActiveTowerRank(sourceTower.kills);
          if (this.state.veterancyEnabled && newRankInfo.rank > prevRank) {
            sourceTower.fireGlow = 1.0;
            sfx.playUpgrade();
            const label =
              newRankInfo.rank === 3
                ? "★ ЭЛИТА!"
                : newRankInfo.rank === 2
                  ? "▲▲ ГВАРДЕЕЦ!"
                  : "▲ ВЕТЕРАН!";
            this.addFloatingText(sourceTower.x, sourceTower.y - 78, label, newRankInfo.color);
            this.state.rankUpRings.push({
              x: sourceTower.x,
              y: sourceTower.y + 4,
              color: newRankInfo.color,
              elite: newRankInfo.rank === 3,
              progress: 0
            });
          }
        }

        const expSize = enemy.isBoss ? 260 : enemy.type === "siege_behemoth" ? 168 : enemy.type === "swarm_bug" ? 78 : 104;
        this.state.explosions.push({
          kind: "chassis",
          x: enemy.x,
          y: hitY - 24,
          size: expSize,
          progress: 0
        });
        sfx.playExplosion(enemy.isBoss || enemy.type === "siege_behemoth" || enemy.type === "tire_walker");
        this.addFloatingText(enemy.x, hitY - 44, `+${enemy.reward}⚡`, "#ffd15c");
        this.syncHud();
        if (enemy.isBoss) this.syncBossHud(true);
        if (sourceTower && this.state.selectedPadId === sourceTower.padId) this.renderContextPanel();
      }
    }
  }

  addFloatingText(x, y, text, color) {
    this.state.floatingTexts.push({ x, y, text, color, alpha: 1.0 });
  }

  showBanner(text) {
    const el = document.getElementById("waveBanner");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  // Clean Tactical Reactor Breach Feedback (replaces awkward "-1 ЯДРО" floating text!)
  applyCoreDamage(dmg) {
    const prevHp = this.state.coreHp;
    this.state.coreHp = Math.max(0, this.state.coreHp - dmg);
    this.state.coreHitTimer = 1.0;
    sfx.playCoreHit();
    this.haptic("heavy");

    // Visual reactor energy-shield ripple ring on the Command Core
    this.state.coreShieldRipples.push({
      x: 1705,
      y: 825,
      dmg,
      critical: this.state.coreHp <= 5,
      progress: 0
    });

    // Screen border & VFD Core Breach Badge pulse
    if (this.stageWrap) {
      this.stageWrap.classList.remove("core-breach");
      void this.stageWrap.offsetWidth;
      this.stageWrap.classList.add("core-breach");
    }
    const hitBadge = document.getElementById("coreHitBadge");
    if (hitBadge) {
      hitBadge.textContent = `-${dmg}`;
      hitBadge.classList.remove("show");
      void hitBadge.offsetWidth;
      hitBadge.classList.add("show");
    }

    for (let k = 0; k < 18; k++) {
      if (this.state.coreSparks.length >= 75) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 135;
      this.state.coreSparks.push({
        x: 1705 + (Math.random() - 0.5) * 90,
        y: 805 + (Math.random() - 0.5) * 65,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.6 - 55,
        size: 1.4 + Math.random() * 1.4,
        heat: 0.9,
        alpha: 1.0,
        alert: true
      });
    }

    const halfHp = Math.floor(this.state.maxCoreHp * 0.5);
    if (prevHp > halfHp && this.state.coreHp <= halfHp && this.state.coreHp > 3) {
      this.showBanner("ВНИМАНИЕ: ЦЕЛОСТНОСТЬ ЯДРА ≤ 50%");
    } else if (prevHp > 3 && this.state.coreHp <= 3 && this.state.coreHp > 0) {
      this.showBanner("ТРЕВОГА: КРИТИЧЕСКИЙ ЗАРЯД ЯДРА!");
    }

    this.syncHud();
    if (this.state.coreHp <= 0 && !this.state.coreMeltdown.active) {
      this.startCoreMeltdown();
    }
  }

  startCoreMeltdown() {
    this.state.coreMeltdown = {
      active: true,
      elapsed: 0,
      detonated: false,
      shake: 4.0,
      flash: 0,
      rings: []
    };
    this.closeContextPanel();
    sfx.playCoreMeltdown();
    this.showBanner("КРИТИЧЕСКАЯ ДЕСТАБИЛИЗАЦИЯ ЯДРА!");
    this.syncHud();
  }

  syncBossHud(force = false) {
    const nowMs = performance.now();
    if (!force && nowMs - (this._lastBossSyncMs || 0) < 95) return;
    this._lastBossSyncMs = nowMs;

    const hud = document.getElementById("bossHud");
    if (!hud) return;
    let bossCount = 0;
    let curHp = 0;
    let maxHp = 0;
    for (const b of this.state.enemies) {
      if (b.isBoss) {
        bossCount++;
        curHp += Math.max(0, b.hp);
        maxHp += b.maxHp;
      }
    }
    if (bossCount === 0) {
      setDomClass(hud, "visible", false);
      return;
    }
    setDomClass(hud, "visible", true);
    setDomText(document.getElementById("bossHudName"), bossCount > 1 ? `БОССЫ «КОЛОСС» ×${bossCount}` : "БОСС «КОЛОСС»");
    setDomText(document.getElementById("bossHudHp"), `${Math.ceil(curHp)} / ${maxHp}`);
    const fillEl = document.getElementById("bossBarFill");
    if (fillEl) {
      const wStr = `${Math.max(0, Math.min(100, (curHp / Math.max(1, maxHp)) * 100)).toFixed(1)}%`;
      if (fillEl._cachedW !== wStr) {
        fillEl._cachedW = wStr;
        fillEl.style.width = wStr;
      }
    }
  }

  syncHud() {
    document.getElementById("valCredits").textContent = this.state.credits;
    document.getElementById("valCore").textContent = `${this.state.coreHp}/${this.state.maxCoreHp}`;
    const pillCore = document.getElementById("pillCore");
    const halfHp = Math.floor(this.state.maxCoreHp * 0.5);
    const isCritical = this.state.coreHp <= 3;
    const isWarning = !isCritical && this.state.coreHp <= halfHp;
    pillCore.classList.toggle("warning", isWarning);
    pillCore.classList.toggle("danger", isCritical);

    const ledBar = document.getElementById("coreLedBar");
    if (ledBar) {
      const litCount = Math.ceil((this.state.coreHp / Math.max(1, this.state.maxCoreHp)) * 10);
      const segs = ledBar.children;
      for (let i = 0; i < segs.length; i++) {
        segs[i].classList.toggle("lit", i < litCount);
      }
    }

    const totalWavesLabel = this.state.endlessMode ? "∞" : WAVES.length;
    document.getElementById("valWave").textContent = `${this.state.waveIndex}/${totalWavesLabel}`;

    this.syncWaveButtonOnly();

    const btnSpeed = document.getElementById("btnSpeed");
    const btnSpeedLabel = document.getElementById("btnSpeedLabel");
    btnSpeed.classList.toggle("active", this.state.gameSpeed === 2);
    btnSpeed.setAttribute("aria-pressed", String(this.state.gameSpeed === 2));
    if (btnSpeedLabel) btnSpeedLabel.textContent = `F.FWD ${this.state.gameSpeed}×`;

    const isPaused = Boolean(this.state.paused);
    const btnPause = document.getElementById("btnPause");
    const btnPauseLabel = document.getElementById("btnPauseLabel");
    btnPause.classList.toggle("active", isPaused);
    btnPause.setAttribute("aria-pressed", String(isPaused));
    if (btnPauseLabel) btnPauseLabel.textContent = isPaused ? "PAUSED" : "PAUSE";

    const vfdPause = document.getElementById("vfdPauseFlag");
    if (vfdPause) vfdPause.classList.toggle("active", isPaused);

    const stageWrap = document.getElementById("stage-wrap");
    if (stageWrap) stageWrap.classList.toggle("is-paused", isPaused);

    const pauseInd = document.getElementById("pauseIndicator");
    const pauseIndTxt = document.getElementById("pauseIndicatorText");
    if (pauseInd) {
      pauseInd.classList.toggle("show", isPaused);
      if (pauseIndTxt) pauseIndTxt.textContent = this.state.selectedPadId !== null ? "ТАКТИЧЕСКАЯ ПАУЗА" : "ПАУЗА";
    }
  }

  syncWaveButtonOnly() {
    const btnWave = document.getElementById("btnStartWave");
    const btnWaveLabel = document.getElementById("btnStartWaveLabel");
    const btnWaveFill = document.getElementById("btnStartWaveFill");
    const canCall = this.canCallNextWave();
    const counting = canCall && this.state.autoWaveTimer > 0 && this.state.enemies.length === 0;
    const nextNum = this.state.waveIndex + 1;

    if (btnWave) {
      if (btnWave.disabled !== !canCall) btnWave.disabled = !canCall;
      setDomClass(btnWave, "ready-pulse", canCall);
      setDomClass(btnWave, "counting", counting);
    }

    let waveText;
    if (this.state.waveIndex === 0) {
      waveText = "START W1";
    } else if (counting) {
      const sec = Math.ceil(this.state.autoWaveTimer);
      const bonus = Math.max(6, Math.round(this.state.autoWaveTimer * 1.5));
      waveText = `W${nextNum} · ${sec}s +${bonus}⚡`;
    } else if (canCall) {
      waveText = `START W${nextNum}`;
    } else {
      waveText = "В БОЮ";
    }
    setDomText(btnWaveLabel, waveText);

    const pct = counting ? Math.max(0, Math.min(100, (1 - this.state.autoWaveTimer / this.state.autoWaveDuration) * 100)) : 0;
    const pctStr = `${pct.toFixed(1)}%`;
    if (btnWaveFill && btnWaveFill._cachedW !== pctStr) {
      btnWaveFill._cachedW = pctStr;
      btnWaveFill.style.width = pctStr;
    }

    // Prominent centered Big Start Wave CTA (shown between waves when build console isn't open)
    const bigBtn = document.getElementById("btnBigStartWave");
    if (bigBtn) {
      const showBig =
        canCall &&
        this.state.enemies.length === 0 &&
        this.state.selectedPadId === null &&
        !this.state.gameOver &&
        !this.state.coreMeltdown.active;
      setDomClass(bigBtn, "hidden", !showBig);

      if (showBig) {
        const nextCfg = (!this.state.endlessMode && nextNum > WAVES.length) ? null : this.getWaveConfig(nextNum);
        const isWarn = Boolean(nextCfg && (nextCfg.flankUnlock || nextCfg.isBoss || nextCfg.isCactus));
        setDomClass(bigBtn, "cactus-warn", isWarn);

        const bigTitle = document.getElementById("bigWaveTitle");
        const bigSub = document.getElementById("bigWaveSub");
        const bigFill = document.getElementById("bigWaveFill");

        setDomText(
          bigTitle,
          nextCfg?.isBoss ? `НАЧАТЬ БОСС-ВОЛНУ ${nextNum}` : `НАЧАТЬ ВОЛНУ ${nextNum}`
        );

        let subTxt;
        if (this.state.waveIndex === 0 && this.state.towers.length === 0) {
          subTxt = "Сначала установите турель на площадку!";
        } else if (nextCfg?.flankUnlock) {
          const bonusTxt = counting ? ` • Бонус +${Math.max(6, Math.round(this.state.autoWaveTimer * 1.5))}⚡` : "";
          subTxt = `⚠ Открывается правый обход!${bonusTxt}`;
        } else if (counting) {
          const sec = Math.ceil(this.state.autoWaveTimer);
          const bonus = Math.max(6, Math.round(this.state.autoWaveTimer * 1.5));
          subTxt = `Автостарт через ${sec}с • Ранний старт +${bonus}⚡`;
        } else {
          subTxt = nextCfg?.lanes?.includes(1) ? "Активны оба маршрута" : "Маршрут: Главная петля";
        }
        setDomText(bigSub, subTxt);

        if (bigFill && bigFill._cachedW !== pctStr) {
          bigFill._cachedW = pctStr;
          bigFill.style.width = pctStr;
        }
      }
    }
  }

  renderNextWavePreview() {
    const strip = document.getElementById("wavePreview");
    if (!strip) return;
    const nextNum = this.state.waveIndex + 1;
    if (!this.state.endlessMode && nextNum > WAVES.length) {
      strip.innerHTML = `<span style="color:#7dffbe;font-weight:800;">ФИНАЛЬНАЯ ВОЛНА ${WAVES.length}: УДЕРЖИТЕ ЯДРО!</span>`;
      return;
    }
    const cfg = this.getWaveConfig(nextNum);
    const counts = {};
    for (const g of cfg.groups) counts[g.type] = (counts[g.type] || 0) + g.count;

    const flankBadge = cfg.flankUnlock
      ? `<span class="wave-flank-tag">⚠ ПРАВЫЙ ОБХОД</span>`
      : cfg.lanes?.includes(1)
        ? `<span class="wave-flank-tag">2 ПУТИ</span>`
        : "";

    const tags = Object.entries(counts)
      .map(([type, cnt]) => {
        const ed = ENEMY_DEFS[type];
        if (!ed) return "";
        const extraCls = ed.isBoss ? "boss-tag" : ed.flying ? "air-tag" : "";
        return `<span class="wave-enemy-tag ${extraCls}">${ed.name} ×${cnt}</span>`;
      })
      .join("");
    strip.innerHTML = `<span style="color:#8ba0bd;font-weight:800;">ВОЛНА ${nextNum}:</span> ${flankBadge} ${tags}`;
  }

  onVictory() {
    this.state.victoryShown = true;
    const modal = document.getElementById("gameModal");
    document.getElementById("modalTitle").textContent = "СЕКТОР ЭГИДА ЗАЩИЩЁН!";
    document.getElementById("modalTitle").style.color = "#2effb2";
    document.getElementById("modalDesc").textContent = `Все ${WAVES.length} волн полностью отбиты! Заряд ядра: ${this.state.coreHp} / ${this.state.maxCoreHp}.`;
    document.getElementById("btnModalEndless").style.display = "inline-flex";
    modal.classList.add("visible");
    this.syncHud();
  }

  onDefeat() {
    this.state.gameOver = true;
    const modal = document.getElementById("gameModal");
    document.getElementById("modalTitle").textContent = "ЯДРО РЕАКТОРА УНИЧТОЖЕНО";
    document.getElementById("modalTitle").style.color = "#ff4d60";
    const totalLabel = this.state.endlessMode ? "" : ` из ${WAVES.length}`;
    document.getElementById("modalDesc").textContent = `Отбито волн: ${this.state.wavesCleared}${totalLabel} (прорыв обороны на волне ${this.state.waveIndex}).`;
    document.getElementById("btnModalEndless").style.display = "none";
    modal.classList.add("visible");
    this.syncHud();
  }

  hideModal() {
    document.getElementById("gameModal").classList.remove("visible");
  }

  frame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.update(dt);
    this.renderer.render(this.state, nowMs / 1000);
    requestAnimationFrame((t) => this.frame(t));
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.game = new SectorAegisGame();
});
