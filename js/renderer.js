// ============================================================================
// SECTOR AEGIS — 5-Layer 2.5D Renderer (Phantom Build UX, WC3 Shield Icons & 9 Enemy VFX)
// ============================================================================

import {
  VIRTUAL_W,
  VIRTUAL_H,
  ISO_Y_RATIO,
  DIR8_VECS,
  ROAD_PATHS,
  BUILD_PADS,
  WORLD_PROPS,
  ARCHWAY,
  TOWER_DEFS,
  getTowerVisualTier,
  getTowerRank,
  getBaseOffset,
  getTurretOffset,
  getTurretAnimConfig
} from "./config.js?v=0.2.0";

export function angleToDir8(dx, dy) {
  const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return Math.round(deg / 45) % 8;
}

function hexToRgba(hex, alpha) {
  const h = (hex || "#2effb2").replace("#", "");
  const num = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function samplePathAt(pathObj, dist) {
  const nodes = pathObj.nodes;
  if (dist <= 0) return nodes[0];
  if (dist >= pathObj.totalLen) return nodes[nodes.length - 1];
  let lo = 0;
  let hi = nodes.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (nodes[mid].dist <= dist) lo = mid;
    else hi = mid;
  }
  const a = nodes[lo];
  const b = nodes[hi];
  const t = (dist - a.dist) / Math.max(0.001, b.dist - a.dist);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    dx: a.dx + (b.dx - a.dx) * t,
    dy: a.dy + (b.dy - a.dy) * t
  };
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.isMobile =
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "") ||
      Boolean(window.matchMedia?.("(pointer: coarse)")?.matches && Math.min(window.screen?.width || 1920, window.screen?.height || 1080) <= 920);
    this.renderScale = this.isMobile ? 2 / 3 : 1.0;
    if (this.isMobile) {
      this.canvas.width = Math.round(VIRTUAL_W * this.renderScale);
      this.canvas.height = Math.round(VIRTUAL_H * this.renderScale);
    }
    this.images = {};
    this.enemyMeta = {};
    this.muzzles = { lv1: [], lv2: [] };
    this.vulcanMuzzles = { lv1: [], lv2: [] };
    this.gaussMuzzles = { lv1: [], lv2: [] };
    this.teslaMeta = {
      lv1: { orbX: 160, orbY: 58, pivotY: 272, fw: 320, fh: 340 },
      lv2: { orbX: 160, orbY: 34, pivotY: 272, fw: 320, fh: 340 }
    };
    this.portalAperture = null;
    this.coreCrown = null;
    this.loaded = false;
    this.loadProgress = 0;
    this.puffTex = this.createSmokePuffTexture(128);
    this.texShadow = this.makeRadialSprite(64, [
      [0, "rgba(2, 4, 9, 0.68)"],
      [0.62, "rgba(2, 4, 9, 0.30)"],
      [1, "rgba(2, 4, 9, 0)"]
    ]);
    this.texDust = this.makeRadialSprite(48, [
      [0, "rgba(135, 125, 112, 0.9)"],
      [0.6, "rgba(95, 88, 78, 0.45)"],
      [1, "rgba(70, 65, 58, 0)"]
    ]);
    this.texExhaust = this.makeRadialSprite(48, [
      [0, "rgba(28, 26, 30, 0.95)"],
      [0.6, "rgba(45, 42, 48, 0.5)"],
      [1, "rgba(25, 25, 30, 0)"]
    ]);
    this.texFlashAmber = this.makeRadialSprite(64, [
      [0, "rgba(255, 252, 225, 0.95)"],
      [0.4, "rgba(255, 175, 50, 0.65)"],
      [1, "rgba(255, 95, 15, 0)"]
    ]);
    this.texFlashCyan = this.makeRadialSprite(64, [
      [0, "rgba(245, 253, 255, 0.92)"],
      [0.45, "rgba(75, 215, 255, 0.55)"],
      [1, "rgba(25, 110, 255, 0)"]
    ]);
    this.texFlashCrimson = this.makeRadialSprite(64, [
      [0, "rgba(255, 230, 215, 0.92)"],
      [0.45, "rgba(255, 65, 55, 0.58)"],
      [1, "rgba(180, 15, 25, 0)"]
    ]);
    this.texShieldDome = this.makeRadialSprite(64, [
      [0, "rgba(90, 230, 255, 0.06)"],
      [0.72, "rgba(72, 215, 255, 0.24)"],
      [0.94, "rgba(175, 248, 255, 0.52)"],
      [1, "rgba(175, 248, 255, 0)"]
    ]);
    this.moonlightCanvas = this.createMoonlightTexture();
    this.vignetteCanvas = this.createVignetteTexture();
  }

  createMoonlightTexture() {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 270;
    const g = c.getContext("2d");
    const shafts = [
      { x: 85, w: 75 },
      { x: 240, w: 90 },
      { x: 370, w: 70 }
    ];
    for (const sh of shafts) {
      const grad = g.createLinearGradient(sh.x, 0, sh.x + 105, 270);
      grad.addColorStop(0, "rgba(155, 208, 250, 0.048)");
      grad.addColorStop(0.55, "rgba(110, 165, 225, 0.024)");
      grad.addColorStop(1, "rgba(80, 130, 190, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(sh.x - sh.w * 0.5, 0);
      g.lineTo(sh.x + sh.w * 0.5, 0);
      g.lineTo(sh.x + sh.w * 0.75 + 105, 270);
      g.lineTo(sh.x - sh.w * 0.35 + 105, 270);
      g.closePath();
      g.fill();
    }
    return c;
  }

  makeRadialSprite(size, stops) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    const r = size * 0.5;
    const grad = g.createRadialGradient(r, r, 1, r, r, r);
    for (const [off, col] of stops) grad.addColorStop(off, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  createVignetteTexture() {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 270;
    const g = c.getContext("2d");
    const vig = g.createRadialGradient(240, 135, 172, 240, 135, 312);
    vig.addColorStop(0, "rgba(4, 8, 15, 0)");
    vig.addColorStop(1, "rgba(4, 8, 15, 0.28)");
    g.fillStyle = vig;
    g.fillRect(0, 0, 480, 270);
    return c;
  }

  createSmokePuffTexture(size = 128) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;
    let seed = 4201;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 12; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = rand() * size * 0.16;
      const r = size * (0.22 + rand() * 0.18);
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      const grad = g.createRadialGradient(px, py, 2, px, py, r);
      grad.addColorStop(0, "rgba(215, 235, 245, 0.24)");
      grad.addColorStop(0.55, "rgba(155, 180, 205, 0.10)");
      grad.addColorStop(1, "rgba(110, 135, 160, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  async loadAssets() {
    const res = await fetch("assets/manifest.json?v=0.2.0");
    const manifest = await res.json();
    const entries = [];

    if (manifest.map?.ground) entries.push(["map_ground", manifest.map.ground.path]);
    if (manifest.portal_vfx) {
      entries.push(["portal_frame", manifest.portal_vfx.frame]);
      entries.push(["portal_vortex_24f", manifest.portal_vfx.vortex_24f]);
      if (manifest.portal_vfx.rimlight) entries.push(["portal_rimlight", manifest.portal_vfx.rimlight]);
      this.portalAperture = manifest.portal_vfx.aperture;
    }
    if (manifest.core_vfx) {
      entries.push(["core_energy_16f", manifest.core_vfx.energy_16f]);
      if (manifest.core_vfx.energy_orange_16f) entries.push(["core_energy_orange_16f", manifest.core_vfx.energy_orange_16f]);
      if (manifest.core_vfx.energy_red_16f) entries.push(["core_energy_red_16f", manifest.core_vfx.energy_red_16f]);
      if (manifest.core_vfx.rimlight) entries.push(["core_rimlight", manifest.core_vfx.rimlight]);
      if (manifest.core_vfx.rimlight_orange) entries.push(["core_rimlight_orange", manifest.core_vfx.rimlight_orange]);
      if (manifest.core_vfx.rimlight_red) entries.push(["core_rimlight_red", manifest.core_vfx.rimlight_red]);
      if (manifest.core_vfx.body_orange) entries.push(["core_body_orange", manifest.core_vfx.body_orange]);
      if (manifest.core_vfx.body_red) entries.push(["core_body_red", manifest.core_vfx.body_red]);
      if (manifest.core_vfx.body_ruined) entries.push(["core_body_ruined", manifest.core_vfx.body_ruined]);
      this.coreCrown = manifest.core_vfx.crown;
    }
    if (manifest.plasma_hero) {
      const ph = manifest.plasma_hero;
      entries.push(["pad_idle", ph.pad_idle]);
      entries.push(["pad_active", ph.pad_active]);
      entries.push(["plasma_base", ph.base]);
      entries.push(["plasma_base_front", "assets/towers/plasma_base_front.webp"]);
      entries.push(["plasma_lv1_anim", ph.lv1_anim]);
      entries.push(["plasma_lv2_anim", ph.lv2_anim]);
      entries.push(["plasma_slug_12f", ph.slug_12f || ph.slug]);
      entries.push(["plasma_muzzle_16f", ph.muzzle_16f || ph.muzzle_4f]);
      entries.push(["plasma_splash_16f", ph.splash_16f || ph.splash_4f]);
      if (ph.muzzles) this.muzzles = ph.muzzles;
    }

    for (const [k, v] of Object.entries(manifest.props || {})) {
      if (v.path) entries.push(["prop_" + k, v.path]);
      if (v.pillar_back) entries.push(["arch_pillar_back", v.pillar_back]);
      if (v.pillar_front) entries.push(["arch_pillar_front", v.pillar_front]);
      if (v.top_canopy) entries.push(["arch_top", v.top_canopy]);
    }
    for (const [eKey, info] of Object.entries(manifest.enemies || {})) {
      entries.push(["enemy_" + eKey, info.path]);
      this.enemyMeta[eKey] = { cols: info.cols || 8, rows: info.rows || 1 };
    }
    if (manifest.vfx?.explosion) {
      entries.push(["vfx_explosion", manifest.vfx.explosion.path]);
    }
    entries.push(["volumetric_fog", "assets/vfx/volumetric_fog.webp"]);
    entries.push(["vulcan_lv1_anim", "assets/towers/vulcan_lv1_anim_8x6.webp"]);
    entries.push(["vulcan_lv2_anim", "assets/towers/vulcan_lv2_anim_8x6.webp"]);
    entries.push(["tesla_lv1_anim", "assets/towers/tesla_lv1_anim_1x12.webp"]);
    entries.push(["tesla_lv2_anim", "assets/towers/tesla_lv2_anim_1x12.webp"]);
    entries.push(["gauss_lv1_anim", "assets/towers/gauss_lv1_anim_8x8.webp"]);
    entries.push(["gauss_lv2_anim", "assets/towers/gauss_lv2_anim_8x8.webp"]);

    try {
      const [vmRes, tmRes, gmRes] = await Promise.all([
        fetch("assets/towers/vulcan_muzzles.json?v=0.2.0"),
        fetch("assets/towers/tesla_meta.json?v=0.2.0"),
        fetch("assets/towers/gauss_muzzles.json?v=0.2.0")
      ]);
      if (vmRes.ok) this.vulcanMuzzles = await vmRes.json();
      if (tmRes.ok) this.teslaMeta = await tmRes.json();
      if (gmRes.ok) this.gaussMuzzles = await gmRes.json();
    } catch (_) {}

    let done = 0;
    await Promise.all(
      entries.map(
        ([key, src]) =>
          new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              this.images[key] = img;
              done++;
              this.loadProgress = done / entries.length;
              resolve();
            };
            img.onerror = () => {
              console.warn("Failed to load sprite:", src);
              done++;
              this.loadProgress = done / entries.length;
              resolve();
            };
            img.src = src + "?v=0.2.0";
          })
      )
    );
    this.loaded = true;
  }

  getTowerLevitationY(tower, nowSec) {
    const dp = tower.deployProgress !== undefined ? tower.deployProgress : 1;
    const animCfg = getTurretAnimConfig();
    const riseAmp = animCfg.deployRise ?? 28;
    const levAmp = animCfg.levAmp ?? 3;
    const rise = Math.pow(1 - Math.min(1, Math.max(0, dp)), 3) * riseAmp;
    const bob = dp >= 0.85 ? Math.sin(nowSec * 2.4 + (tower.levPhase || 0)) * levAmp * Math.min(1, (dp - 0.85) / 0.15) : 0;
    return rise + bob;
  }

  computeTowerTransform(padRx, cx, cy, visualTier = 1, dir8 = 0, extraY = 0) {
    const psc = (padRx * 2.38) / 320.0;
    const bsc = psc * 0.82;
    const bsy = 0.87;
    const tsc = psc * 1.00;
    const baseOff = getBaseOffset();
    const bw = 256 * bsc;
    const bh = 256 * bsc * bsy;
    const bx = cx - bw / 2 + (baseOff.dx || 0) * bsc;
    const by = cy - 138 * bsc * bsy + (baseOff.dy || 0) * bsc;
    const socketY = by + 114 * bsc * bsy;
    const off = getTurretOffset(visualTier, dir8);
    const tx = cx - 160 * tsc + (off.dx || 0) * tsc + (baseOff.dx || 0) * bsc;
    const ty = socketY - 186 * tsc + ((off.dy || 0) + extraY) * tsc;
    return { psc, bsc, bsy, tsc, bx, by, bw, bh, tx, ty, tw: 320 * tsc, socketY };
  }

  getWorldMuzzles(tower, nowSec = performance.now() / 1000) {
    const vTier = getTowerVisualTier(tower);
    const extraY = this.getTowerLevitationY(tower, nowSec);
    const tf = this.computeTowerTransform(tower.padRx || 74, tower.x, tower.y, vTier, tower.dir8, extraY);
    if (tower.type === "tesla") {
      const tm = vTier >= 2 ? this.teslaMeta.lv2 : this.teslaMeta.lv1;
      const tDrawY = tf.socketY - (tm.pivotY - 18) * tf.tsc + extraY * tf.tsc;
      return [{ x: tf.tx + tm.orbX * tf.tsc, y: tDrawY + tm.orbY * tf.tsc }];
    }
    const bank =
      tower.type === "vulcan" ? this.vulcanMuzzles : tower.type === "gauss" ? this.gaussMuzzles : this.muzzles;
    const list = (vTier >= 2 ? bank.lv2 : bank.lv1)[tower.dir8] || [{ x: 160, y: 120 }];
    return list.map((mp) => ({
      x: tf.tx + mp.x * tf.tsc,
      y: tf.ty + mp.y * tf.tsc
    }));
  }

  render(state, nowSec) {
    const ctx = this.ctx;
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.clearRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    if (!this.loaded) {
      this.renderLoading(ctx);
      return;
    }

    const md = state.coreMeltdown;
    const shakeAmt = md && md.shake > 0.2 ? md.shake : 0;
    ctx.save();
    if (shakeAmt > 0) {
      ctx.translate((Math.random() - 0.5) * 2 * shakeAmt, (Math.random() - 0.5) * 2 * shakeAmt);
    }

    // 1. LAYER 0: Basalt Terrain + Animated Route Lane Chevrons + Modular Mounting Pads
    if (this.images.map_ground) {
      ctx.drawImage(this.images.map_ground, 0, 0, VIRTUAL_W, VIRTUAL_H);
    }
    this.renderRouteTelegraph(ctx, state, nowSec);
    this.renderMountingPads(ctx, state, nowSec);

    // 2. LAYER 1: Decals, True Colored Range Ellipses, Contact Shadows & Low Ground Fog
    this.renderGroundDecalsAndRange(ctx, state, nowSec);
    this.renderContactShadows(ctx, state);
    this.renderGroundFog(ctx, state, nowSec);

    // 3. LAYER 2: Y-Sorted World Props, Towers, Holographic Phantom Preview & 9 Enemy Archetypes
    const yList = [];

    for (const p of WORLD_PROPS) {
      const img = this.images["prop_" + p.key];
      if (!img) continue;
      yList.push({
        sortY: p.y,
        draw: () => this.drawWorldProp(ctx, p, img, state, nowSec)
      });
    }

    if (ARCHWAY && this.images.arch_pillar_back) {
      const img = this.images.arch_pillar_back;
      yList.push({
        sortY: ARCHWAY.backSortY,
        draw: () => ctx.drawImage(img, ARCHWAY.drawX, ARCHWAY.drawY, img.width * ARCHWAY.scale, img.height * ARCHWAY.scale)
      });
    }
    if (ARCHWAY && this.images.arch_pillar_front) {
      const img = this.images.arch_pillar_front;
      yList.push({
        sortY: ARCHWAY.frontSortY,
        draw: () => ctx.drawImage(img, ARCHWAY.drawX, ARCHWAY.drawY, img.width * ARCHWAY.scale, img.height * ARCHWAY.scale)
      });
    }
    if (ARCHWAY && this.images.arch_top) {
      const img = this.images.arch_top;
      yList.push({
        sortY: ARCHWAY.canopySortY,
        draw: () => ctx.drawImage(img, ARCHWAY.drawX, ARCHWAY.drawY, img.width * ARCHWAY.scale, img.height * ARCHWAY.scale)
      });
    }

    // Holographic Phantom Turret on Selected Empty Pad!
    if (
      state.selectedPadId !== null &&
      state.previewBuildType &&
      !state.towers.some((t) => t.padId === state.selectedPadId)
    ) {
      const pad = BUILD_PADS.find((p) => p.id === state.selectedPadId);
      if (pad) {
        yList.push({
          sortY: pad.y,
          draw: () => this.drawPhantomTower(ctx, pad, state.previewBuildType, state.previewDir8 || 4, nowSec)
        });
      }
    }

    // Active Built Towers (4 Levels: Lv1-3 single-barrel hull -> Lv4 MK-II twin-barrel hull!)
    for (const tower of state.towers) {
      const baseImg = this.images.plasma_base;
      const baseFrontImg = this.images.plasma_base_front;
      const vTier = getTowerVisualTier(tower);
      const isVulcan = tower.type === "vulcan";
      const isTesla = tower.type === "tesla";
      const isGauss = tower.type === "gauss";
      const animImg = isVulcan
        ? (vTier >= 2 ? this.images.vulcan_lv2_anim : this.images.vulcan_lv1_anim)
        : isTesla
          ? (vTier >= 2 ? this.images.tesla_lv2_anim : this.images.tesla_lv1_anim)
          : isGauss
            ? (vTier >= 2 ? this.images.gauss_lv2_anim : this.images.gauss_lv1_anim)
            : (vTier >= 2 ? this.images.plasma_lv2_anim : this.images.plasma_lv1_anim);
      const dp = tower.deployProgress !== undefined ? tower.deployProgress : 1;
      const extraY = this.getTowerLevitationY(tower, nowSec);
      const tf = this.computeTowerTransform(tower.padRx || 74, tower.x, tower.y, vTier, tower.dir8, extraY);

      yList.push({
        sortY: tower.y,
        draw: () => {
          if (baseImg) {
            ctx.drawImage(baseImg, tf.bx, tf.by, tf.bw, tf.bh);
          }

          const sockCx = tf.bx + tf.bw * 0.5;
          const sockCy = tf.by + 98 * tf.bsc * tf.bsy;
          const lvlBoost = 1 + (tower.level - 1) * 0.14;
          const magPulse = (0.78 + 0.22 * Math.sin(nowSec * 4.5 + (tower.levPhase || 0))) * Math.min(1.4, lvlBoost);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const mg = ctx.createRadialGradient(sockCx, sockCy, 4 * tf.bsc, sockCx, sockCy, 52 * tf.bsc);
          if (isVulcan) {
            mg.addColorStop(0, `rgba(255, 200, 110, ${Math.min(0.85, 0.38 * magPulse)})`);
            mg.addColorStop(0.55, `rgba(230, 140, 45, ${Math.min(0.5, 0.20 * magPulse)})`);
            mg.addColorStop(1, "rgba(180, 90, 20, 0)");
          } else if (isTesla) {
            mg.addColorStop(0, `rgba(110, 235, 255, ${Math.min(0.85, 0.46 * magPulse)})`);
            mg.addColorStop(0.55, `rgba(38, 165, 255, ${Math.min(0.5, 0.24 * magPulse)})`);
            mg.addColorStop(1, "rgba(20, 90, 220, 0)");
          } else if (isGauss) {
            mg.addColorStop(0, `rgba(195, 165, 255, ${Math.min(0.85, 0.44 * magPulse)})`);
            mg.addColorStop(0.55, `rgba(120, 85, 255, ${Math.min(0.5, 0.22 * magPulse)})`);
            mg.addColorStop(1, "rgba(65, 40, 200, 0)");
          } else {
            mg.addColorStop(0, `rgba(110, 255, 205, ${Math.min(0.85, 0.42 * magPulse)})`);
            mg.addColorStop(0.55, `rgba(38, 225, 165, ${Math.min(0.5, 0.22 * magPulse)})`);
            mg.addColorStop(1, "rgba(20, 180, 120, 0)");
          }
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(sockCx, sockCy, 52 * tf.bsc, 26 * tf.bsc * tf.bsy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (animImg) {
            ctx.save();
            if (isTesla) {
              const tm = vTier >= 2 ? this.teslaMeta.lv2 : this.teslaMeta.lv1;
              const animFrame = Math.min(11, tower.animFrame || 0);
              const tDrawY = tf.socketY - (tm.pivotY - 18) * tf.tsc + extraY * tf.tsc;
              const tDrawH = tm.fh * tf.tsc;
              if (dp < 0.99) {
                ctx.beginPath();
                ctx.rect(tf.tx - 40, tDrawY - 40, tf.tw + 80, (tf.by + 118 * tf.bsc * tf.bsy) - (tDrawY - 40));
                ctx.clip();
              }
              ctx.drawImage(animImg, 0, animFrame * tm.fh, tm.fw, tm.fh, tf.tx, tDrawY, tf.tw, tDrawH);

              if (dp >= 0.8) {
                const orbX = tf.tx + tm.orbX * tf.tsc;
                const orbY = tDrawY + tm.orbY * tf.tsc;
                const chargeBoost = tower.charging ? 0.55 + (tower.chargeElapsed / 0.24) * 1.15 : (tower.fireGlow || 0) * 0.9;
                const coronaAlpha = 0.28 + chargeBoost * 0.55;
                ctx.globalCompositeOperation = "lighter";
                const cg = ctx.createRadialGradient(orbX, orbY, 2, orbX, orbY, (22 + chargeBoost * 24) * tf.tsc);
                cg.addColorStop(0, `rgba(235, 252, 255, ${Math.min(0.95, coronaAlpha)})`);
                cg.addColorStop(0.45, `rgba(75, 215, 255, ${Math.min(0.7, coronaAlpha * 0.65)})`);
                cg.addColorStop(1, "rgba(20, 120, 255, 0)");
                ctx.fillStyle = cg;
                ctx.beginPath();
                ctx.arc(orbX, orbY, (22 + chargeBoost * 24) * tf.tsc, 0, Math.PI * 2);
                ctx.fill();

                const arcCount = tower.charging ? (vTier >= 2 ? 4 : 3) : 1;
                const tickSeed = Math.floor(nowSec * 22) + tower.id * 17;
                for (let aIdx = 0; aIdx < arcCount; aIdx++) {
                  const s = Math.sin(tickSeed * 12.9898 + aIdx * 78.233) * 43758.5453;
                  const r0 = s - Math.floor(s);
                  const ang = r0 * Math.PI * 2;
                  const len = (14 + chargeBoost * 22 + (vTier >= 2 ? 8 : 0)) * tf.tsc;
                  const ex = orbX + Math.cos(ang) * len;
                  const ey = orbY + Math.sin(ang) * len * 0.72 + (tower.charging ? 10 * tf.tsc : 0);
                  const mx = (orbX + ex) * 0.5 + Math.cos(ang + 1.57) * (r0 - 0.5) * 14 * tf.tsc;
                  const my = (orbY + ey) * 0.5 + Math.sin(ang + 1.57) * (r0 - 0.5) * 14 * tf.tsc;
                  ctx.strokeStyle = `rgba(180, 245, 255, ${Math.min(0.95, 0.45 + chargeBoost * 0.5)})`;
                  ctx.lineWidth = 1.6;
                  ctx.beginPath();
                  ctx.moveTo(orbX, orbY);
                  ctx.lineTo(mx, my);
                  ctx.lineTo(ex, ey);
                  ctx.stroke();
                }
              }
            } else {
              const maxF = isVulcan ? 5 : isGauss ? 7 : 11;
              const animFrame = Math.min(maxF, tower.animFrame || 0);
              if (dp < 0.99) {
                ctx.beginPath();
                ctx.rect(tf.tx - 40, tf.ty - 40, tf.tw + 80, (tf.by + 118 * tf.bsc * tf.bsy) - (tf.ty - 40));
                ctx.clip();
              }
              ctx.drawImage(animImg, tower.dir8 * 320, animFrame * 320, 320, 320, tf.tx, tf.ty, tf.tw, tf.tw);
            }
            ctx.restore();
          }

          if (baseFrontImg && dp < 0.92) {
            ctx.drawImage(baseFrontImg, tf.bx, tf.by, tf.bw, tf.bh);
          }

          if (animImg && !isTesla && tower.heat > 0.12) {
            const heatRow = isVulcan ? 2 : isGauss ? 5 : 4;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = Math.min(0.32, tower.heat * 0.28);
            ctx.drawImage(animImg, tower.dir8 * 320, heatRow * 320, 320, 320, tf.tx, tf.ty, tf.tw, tf.tw);
            ctx.restore();
          }

          // Compact Level Pip Indicator right on the tower base (Lv 2, 3, MK-II)
          if (tower.level >= 2) {
            this.drawTowerLevelTag(ctx, tower.x - 50, tower.y + 20, tower.level, TOWER_DEFS[tower.type]?.color || "#2effb2");
          }

          if (state.veterancyEnabled) {
            const rankInfo = getTowerRank(tower.kills || 0);
            if (rankInfo.rank > 0) {
              this.drawVeterancyBadge(ctx, tower.x + 52, tower.y + 18, rankInfo.rank);
            }
          }
        }
      });
    }

    // Active Enemies (All 9 Archetypes with Distinct Prototype VFX!)
    for (const enemy of state.enemies) {
      const spriteKey = enemy.spriteKey || enemy.type;
      const eImg = this.images["enemy_" + spriteKey];
      if (!eImg) continue;
      const meta = this.enemyMeta[spriteKey] || { cols: 8, rows: 1 };
      yList.push({
        sortY: enemy.y + (enemy.flying ? 18 : 0),
        draw: () => this.drawEnemyUnit(ctx, enemy, eImg, meta, nowSec)
      });
    }

    yList.sort((a, b) => a.sortY - b.sortY);
    for (const item of yList) item.draw();

    // First-time player onboarding converging arrows on empty pads before first turret is placed!
    if (state.waveIndex === 0 && state.towers.length === 0 && state.selectedPadId === null) {
      this.renderPadOnboardingArrows(ctx, nowSec);
    }

    // 4. LAYER 4: Weapons VFX, Repair Beams, Cracked/Intact Armor Matrix Shield Icons & Popups
    this.renderPlasmaVfx(ctx, state, nowSec);

    // 5. LAYER 5: Volumetric Atmosphere
    this.renderAtmosphere(ctx, state, nowSec);

    ctx.restore();

    if (md && md.flash > 0.01) {
      ctx.save();
      const fg = ctx.createRadialGradient(1705, 815, 20, 1705, 815, 1350);
      fg.addColorStop(0, `rgba(255, 250, 235, ${Math.min(0.95, md.flash * 1.15)})`);
      fg.addColorStop(0.35, `rgba(255, 135, 55, ${md.flash * 0.65})`);
      fg.addColorStop(1, `rgba(255, 55, 30, ${md.flash * 0.25})`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.restore();
    }
  }

  drawPhantomTower(ctx, pad, towerType, dir8, nowSec) {
    const def = TOWER_DEFS[towerType] || TOWER_DEFS.plasma;
    const baseImg = this.images.plasma_base;
    const isVulcan = towerType === "vulcan";
    const isTesla = towerType === "tesla";
    const isGauss = towerType === "gauss";
    const animImg = isVulcan
      ? this.images.vulcan_lv1_anim
      : isTesla
        ? this.images.tesla_lv1_anim
        : isGauss
          ? this.images.gauss_lv1_anim
          : this.images.plasma_lv1_anim;

    const bob = Math.sin(nowSec * 4.2) * 3.5;
    const pulse = 0.56 + 0.16 * Math.sin(nowSec * 6.0);
    const tf = this.computeTowerTransform(pad.rx || 74, pad.x, pad.y, 1, dir8, bob);

    ctx.save();
    // Glowing holographic placement ring on the pad
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = hexToRgba(def.color, 0.82);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(pad.x, pad.y, 68, 68 * ISO_Y_RATIO, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Translucent holographic base + turret silhouette
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = pulse;
    if (baseImg) ctx.drawImage(baseImg, tf.bx, tf.by, tf.bw, tf.bh);
    if (animImg) {
      if (isTesla) {
        const tm = this.teslaMeta.lv1;
        const tDrawY = tf.socketY - (tm.pivotY - 18) * tf.tsc + bob * tf.tsc;
        ctx.drawImage(animImg, 0, 0, tm.fw, tm.fh, tf.tx, tDrawY, tf.tw, tm.fh * tf.tsc);
      } else {
        ctx.drawImage(animImg, dir8 * 320, 0, 320, 320, tf.tx, tf.ty, tf.tw, tf.tw);
      }
    }

    // Additive hologram shimmer pass
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.25 + 0.12 * Math.sin(nowSec * 8.0);
    if (animImg && !isTesla) {
      ctx.drawImage(animImg, dir8 * 320, 0, 320, 320, tf.tx, tf.ty, tf.tw, tf.tw);
    }
    ctx.restore();
  }

  drawTowerLevelTag(ctx, cx, cy, level, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const isMk2 = level >= 4;
    const isMax = level >= 6;
    const txt = level === 4 ? "MK2" : level === 5 ? "MK2+" : isMax ? "MAX" : `L${level}`;
    ctx.fillStyle = "rgba(7, 11, 17, 0.90)";
    ctx.strokeStyle = isMax ? "rgba(255, 232, 130, 0.98)" : isMk2 ? "rgba(255, 208, 92, 0.9)" : hexToRgba(color, 0.8);
    ctx.lineWidth = isMax ? 1.8 : 1.4;
    ctx.beginPath();
    ctx.roundRect(-18, -8, 36, 16, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = "900 9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isMax ? "#fff0a6" : isMk2 ? "#ffd96a" : color;
    ctx.fillText(txt, 0, 0.5);
    ctx.restore();
  }

  drawEnemyUnit(ctx, enemy, eImg, meta, nowSec) {
    const fw = eImg.width / meta.cols;
    const fh = eImg.height / meta.rows;
    const phase = enemy.walkPhase || 0;
    const fA = meta.rows > 1 ? Math.floor(phase) % meta.rows : 0;
    const emerge = Math.min(1.0, Math.max(0.0, enemy.dist / 28.0));
    const esc = 0.78 + 0.22 * emerge;
    const dw = fw * enemy.scale * esc;
    const dh = fh * enemy.scale * esc;

    // Airborne elevation for sky_drone ("Перехватчик")
    const airBob = enemy.flying ? Math.sin(nowSec * 5.6 + enemy.id * 1.7) * 5.5 : 0;
    const altY = enemy.flying ? (enemy.flyHeight || 54) + airBob : 0;
    const unitY = enemy.y - altY;

    ctx.save();
    ctx.globalAlpha = emerge;

    // 1. Repair Bot Ground Aura Ring (zero setLineDash tessellation!)
    if (enemy.vfxKind === "repair") {
      const pulse = 0.55 + 0.25 * Math.sin(nowSec * 4.5 + enemy.id);
      const hr = enemy.healRadius || 175;
      ctx.save();
      ctx.strokeStyle = `rgba(62, 255, 158, ${0.28 * pulse})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y - 2, hr, hr * ISO_Y_RATIO, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Boss Crimson Reactor Hazard Ring on Ground
    if (enemy.vfxKind === "boss") {
      const bPulse = 0.65 + 0.35 * Math.sin(nowSec * 4.0);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(255, 68, 78, ${0.55 * bPulse})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y - 10, enemy.radius * 1.25, enemy.radius * 1.25 * ISO_Y_RATIO, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Tesla Slow Ring
    if (enemy.slowTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(85, 225, 255, 0.88)";
      ctx.lineWidth = 2.6;
      const ringY = enemy.spriteKey === "siege_behemoth" ? unitY - 22 : unitY - 6;
      ctx.beginPath();
      ctx.ellipse(enemy.x, ringY, enemy.radius * 1.08, enemy.radius * ISO_Y_RATIO, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Contact Shadow (stays on the ground at enemy.y even for flying drones!)
    if (enemy.spriteKey !== "siege_behemoth") {
      const shRx = enemy.flying ? 18 : enemy.spriteKey === "assault_mech" ? 28 : Math.max(15, enemy.radius);
      const shRy = shRx * ISO_Y_RATIO;
      const shY = enemy.flying ? enemy.y + 2 : enemy.spriteKey === "assault_mech" ? enemy.y - 4 : enemy.y - 7;
      ctx.save();
      if (enemy.flying) ctx.globalAlpha = emerge * 0.62;
      ctx.drawImage(this.texShadow, enemy.x + 4 - shRx, shY - shRy, shRx * 2, shRy * 2);
      ctx.restore();
    }

    const dx = enemy.x - dw / 2;
    const dy = unitY - dh * 0.84;

    // 5. Flying Interceptor Jet Thrusters & Holo-Wings (behind/under sprite)
    if (enemy.vfxKind === "air") {
      const vec = DIR8_VECS[enemy.dir8] || { x: 1, y: 0 };
      const perpX = -vec.y;
      const perpY = vec.x * ISO_Y_RATIO;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      // Cyan holographic swept wings
      ctx.strokeStyle = "rgba(92, 232, 255, 0.78)";
      ctx.fillStyle = "rgba(52, 195, 255, 0.22)";
      ctx.lineWidth = 2.0;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(enemy.x, unitY - 18);
        ctx.lineTo(enemy.x + perpX * 30 * side - vec.x * 12, unitY - 18 + perpY * 26 * side - vec.y * 8);
        ctx.lineTo(enemy.x + perpX * 14 * side - vec.x * 20, unitY - 16 + perpY * 12 * side - vec.y * 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Jet exhaust flare
      const jx = enemy.x - vec.x * 16;
      const jy = unitY - 18 - vec.y * 10;
      ctx.drawImage(this.texFlashCyan, jx - 16, jy - 16, 32, 32);
      ctx.restore();
    }

    // 6. Base Sprite Render
    ctx.drawImage(eImg, enemy.dir8 * fw, fA * fh, fw, fh, dx, dy, dw, dh);

    // 7. Archetype Overlays (Swarm volatile core, Repair beacon, Boss crimson core, Heal shimmer)
    if (enemy.vfxKind === "swarm") {
      const pulse = 14 + 4 * Math.sin(nowSec * 14 + enemy.id);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(this.texFlashAmber, enemy.x - pulse, unitY - 15 - pulse, pulse * 2, pulse * 2);
      ctx.restore();
    } else if (enemy.vfxKind === "repair") {
      // Glowing emerald medical cross beacon over hull
      const cy = unitY - dh * 0.56;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(62, 255, 162, 0.9)";
      ctx.fillRect(enemy.x - 6, cy - 2, 12, 4);
      ctx.fillRect(enemy.x - 2, cy - 6, 4, 12);
      ctx.restore();
    } else if (enemy.vfxKind === "boss") {
      const rSz = 64 + 10 * Math.sin(nowSec * 6.5);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(this.texFlashCrimson, enemy.x - rSz, unitY - 46 - rSz * 0.7, rSz * 2, rSz * 1.4);
      ctx.restore();
    }

    if (enemy.healFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(72, 255, 168, ${Math.min(0.9, enemy.healFlash * 3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(enemy.x, unitY - 18, enemy.radius * 0.95, enemy.radius * 0.75, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Energy Shield Forcefield Dome (pre-baked radial sprite — ZERO per-frame createRadialGradient!)
    if (enemy.shield > 0) {
      const flare = (enemy.shieldFlash || 0) * 2.2;
      const domeRx = enemy.radius * 1.25;
      const domeRy = enemy.radius * 1.28;
      const domeCy = unitY - dh * 0.42;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = emerge * Math.min(1, 0.82 + flare * 0.4);
      ctx.drawImage(this.texShieldDome, enemy.x - domeRx, domeCy - domeRy, domeRx * 2, domeRy * 2);
      ctx.strokeStyle = `rgba(145, 245, 255, ${Math.min(1, 0.62 + flare * 0.38)})`;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + nowSec * 0.6;
        const px = enemy.x + Math.cos(a) * domeRx * 0.94;
        const py = domeCy + Math.sin(a) * domeRy * 0.94;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    if (enemy.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(0.45, enemy.hitFlash * 3.5) * emerge;
      ctx.drawImage(eImg, enemy.dir8 * fw, fA * fh, fw, fh, dx, dy, dw, dh);
      ctx.restore();
    }
    ctx.restore();

    if (emerge > 0.65) this.renderEnemyHpBar(ctx, enemy, dh * 0.84, unitY);
  }

  // Batched single-draw-call route telegraph chevrons (1 stroke per lane instead of 22 save/rotate/restore calls!)
  renderRouteTelegraph(ctx, state, nowSec) {
    const betweenWaves = !state.spawningActive && state.enemies.length === 0 && !state.gameOver;
    const highlightActive = (state.routeHighlightTimer || 0) > 0;
    if (!betweenWaves && !highlightActive) return;

    const lanes = state.nextActiveLanes && state.nextActiveLanes.length > 0 ? state.nextActiveLanes : [0];
    const fade = highlightActive ? Math.min(1, state.routeHighlightTimer * 0.6) : 0.72;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const laneIdx of lanes) {
      const pathObj = ROAD_PATHS[laneIdx];
      if (!pathObj) continue;
      const isFlank = laneIdx === 1;
      const startDist = isFlank ? 860 : 120;
      const endDist = pathObj.totalLen - 100;
      const spacing = 160;
      const flow = (nowSec * (isFlank ? 135 : 100)) % spacing;
      const alpha = fade * (isFlank ? 0.68 : 0.30);

      ctx.strokeStyle = isFlank
        ? `rgba(255, 162, 52, ${alpha})`
        : `rgba(78, 232, 255, ${alpha})`;
      ctx.lineWidth = isFlank ? 3.2 : 2.2;
      ctx.beginPath();

      for (let d = startDist + flow; d < endDist; d += spacing) {
        const pt = samplePathAt(pathObj, d);
        const len = Math.max(0.001, Math.hypot(pt.dx, pt.dy));
        const ux = pt.dx / len;
        const uy = pt.dy / len;
        const nx = -uy;
        const ny = ux;
        ctx.moveTo(pt.x - ux * 9 - nx * 8, pt.y - uy * 9 - ny * 8);
        ctx.lineTo(pt.x + ux * 5, pt.y + uy * 5);
        ctx.lineTo(pt.x - ux * 9 + nx * 8, pt.y - uy * 9 + ny * 8);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Batched 2-draw-call pad onboarding arrows across all 7 pads!
  renderPadOnboardingArrows(ctx, nowSec) {
    const bounce = Math.sin(nowSec * 5.2) * 7;
    const pulse = 0.62 + 0.35 * Math.sin(nowSec * 5.2);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = `rgba(46, 255, 178, ${0.44 * pulse})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    const rx = 72 + bounce * 0.6;
    const ry = rx * ISO_Y_RATIO;
    for (const pad of BUILD_PADS) {
      ctx.moveTo(pad.x + rx, pad.y);
      ctx.ellipse(pad.x, pad.y, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.stroke();

    ctx.strokeStyle = `rgba(110, 255, 205, ${0.88 * pulse})`;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (const pad of BUILD_PADS) {
      for (let i = 0; i < 2; i++) {
        const ay = pad.y - 48 - i * 13 + bounce;
        ctx.moveTo(pad.x - 13, ay - 9);
        ctx.lineTo(pad.x, ay);
        ctx.lineTo(pad.x + 13, ay - 9);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  drawWorldProp(ctx, p, img, state, nowSec) {
    const w = img.width * (p.scaleX ?? 1);
    const h = img.height * (p.scaleY ?? 1);
    const drawX = p.x - w / 2;
    const drawY = p.y - h * (p.anchorY ?? 0.88);

    if (p.key === "warp_portal" && this.images.portal_frame && this.images.portal_vortex_24f && this.portalAperture) {
      const ap = this.portalAperture;
      const sx = p.scaleX ?? 1;
      const sy = p.scaleY ?? 1;
      const acx = drawX + ap.cx * sx;
      const acy = drawY + ap.cy * sy;
      const vw = ap.majR * 1.96 * sx;
      const vh = ap.minR * 1.96 * sy;
      const vAtlas = this.images.portal_vortex_24f;
      const flicker = 0.5 + 0.28 * Math.sin(nowSec * 9.3) + 0.14 * Math.sin(nowSec * 21.7) + 0.08 * Math.cos(nowSec * 37.1);
      const pulse = Math.min(1.0, state.portalPulse || 0);
      const spdMult = state.spawningActive ? 1.35 : 1.0;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(acx, acy, vw * 0.51, vh * 0.51, ap.angleRad, 0, Math.PI * 2);
      ctx.clip();

      const layers = [
        { ox: -7.5, oy: -3.8, sc: 1.05, fps: 16 * spdMult, off: 0, alpha: 0.96, comp: "source-over" },
        { ox: -3.2, oy: -1.6, sc: 0.98, fps: 24 * spdMult, off: 8, alpha: 0.68, comp: "lighter" },
        { ox:  0.0, oy:  0.0, sc: 0.91, fps: 31 * spdMult, off: 16, alpha: 0.42 + pulse * 0.25, comp: "lighter" }
      ];
      for (const L of layers) {
        const fIdx = (Math.floor(nowSec * L.fps) + L.off) % 24;
        const col = fIdx % 6;
        const row = (fIdx / 6) | 0;
        ctx.save();
        ctx.globalCompositeOperation = L.comp;
        ctx.globalAlpha = L.alpha;
        ctx.translate(acx + L.ox, acy + L.oy);
        ctx.rotate(ap.angleRad);
        ctx.drawImage(vAtlas, col * 256, row * 256, 256, 256, -(vw * L.sc) / 2, -(vh * L.sc) / 2, vw * L.sc, vh * L.sc);
        ctx.restore();
      }

      if (state.portalArcs && state.portalArcs.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const arc of state.portalArcs) {
          const a = Math.sin(arc.progress * Math.PI) * 0.85;
          if (a <= 0.02 || arc.pts.length < 2) continue;
          ctx.strokeStyle = `rgba(255, 110, 45, ${a * 0.7})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(acx + arc.pts[0].x, acy + arc.pts[0].y);
          for (let k = 1; k < arc.pts.length; k++) ctx.lineTo(acx + arc.pts[k].x, acy + arc.pts[k].y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 232, 195, ${a * 0.9})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      ctx.drawImage(this.images.portal_frame, drawX, drawY, w, h);
      if (this.images.portal_rimlight) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(0.95, 0.36 + flicker * 0.24 + pulse * 0.38);
        ctx.drawImage(this.images.portal_rimlight, drawX, drawY, w, h);
        ctx.restore();
      }

      if (state.portalWisps && state.portalWisps.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const ws of state.portalWisps) {
          const a = Math.sin(ws.progress * Math.PI) * 0.22;
          if (a <= 0.005) continue;
          ctx.globalAlpha = a;
          ctx.drawImage(this.texFlashCrimson, ws.x - ws.r, ws.y - ws.r, ws.r * 2, ws.r * 2);
        }
        ctx.restore();
      }

      if (state.portalRipples && state.portalRipples.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const rp of state.portalRipples) {
          const u = rp.progress;
          const alpha = Math.sin(u * Math.PI) * (1 - u) * 0.48;
          if (alpha <= 0.01) continue;
          const drift = u * 44;
          const rx = acx + drift * 0.894;
          const ry = acy + drift * 0.447;
          const sc = (0.44 + u * 0.62) * (rp.maxScale || 1.0);
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ap.angleRad);
          ctx.strokeStyle = `rgba(255, 125, 62, ${alpha})`;
          ctx.lineWidth = 3.0 * (1 - u * 0.55);
          ctx.beginPath();
          ctx.ellipse(0, 0, ap.majR * 0.86 * sx * sc, ap.minR * 0.86 * sy * sc, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      if (state.portalEmbers && state.portalEmbers.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        for (const em of state.portalEmbers) {
          const tailX = em.x - em.vx * 0.048;
          const tailY = em.y - em.vy * 0.048;
          ctx.strokeStyle = `rgba(255, ${Math.round(85 + em.heat * 105)}, 35, ${em.alpha * 0.62})`;
          ctx.lineWidth = em.size * 2.1;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(em.x, em.y);
          ctx.stroke();
          ctx.strokeStyle = `rgba(255, 240, 205, ${em.alpha * 0.92})`;
          ctx.lineWidth = Math.max(0.9, em.size * 0.85);
          ctx.beginPath();
          ctx.moveTo((tailX + em.x) * 0.5, (tailY + em.y) * 0.5);
          ctx.lineTo(em.x, em.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (p.key === "command_core") {
      const md = state.coreMeltdown || { active: false, elapsed: 0, detonated: false, flash: 0, rings: [] };
      const hp = state.coreHp;
      const halfHp = Math.floor((state.maxCoreHp || 20) * 0.5);
      const tier = md.detonated ? "ruined" : hp <= 3 ? "red" : hp <= halfHp ? "orange" : "cyan";

      const preBlast = md.active && !md.detonated ? Math.min(1.0, md.elapsed / 1.35) : 0;
      const jx = preBlast > 0 ? (Math.random() - 0.5) * 14 * preBlast * preBlast : 0;
      const jy = preBlast > 0 ? (Math.random() - 0.5) * 8 * preBlast * preBlast : 0;
      const cdx = drawX + jx;
      const cdy = drawY + jy;

      const bodyImg =
        tier === "ruined"
          ? this.images.core_body_ruined || img
          : tier === "red"
            ? this.images.core_body_red || img
            : tier === "orange"
              ? this.images.core_body_orange || img
              : img;
      ctx.drawImage(bodyImg, cdx, cdy, w, h);

      const sx = w / img.width;
      const sy = h / img.height;
      const cr = this.coreCrown || { cx: 220, cy: 108, rx: 67, ry: 36 };
      const ccx = cdx + cr.cx * sx;
      const ccy = cdy + cr.cy * sy;
      const crx = cr.rx * sx;
      const cry = cr.ry * sy;

      if (tier !== "ruined") {
        const hit = Math.min(1.0, state.coreHitTimer || 0);
        const freq = tier === "red" ? 9.5 + preBlast * 16.0 : tier === "orange" ? 5.2 : 3.1;
        const heartbeat =
          0.84 +
          (tier === "red" ? 0.22 : 0.12) * Math.sin(nowSec * freq) +
          0.06 * Math.sin(nowSec * (freq * 2.7)) +
          preBlast * 0.45;

        const coreEnergy =
          tier === "red"
            ? this.images.core_energy_red_16f || this.images.core_energy_16f
            : tier === "orange"
              ? this.images.core_energy_orange_16f || this.images.core_energy_16f
              : this.images.core_energy_16f;
        if (coreEnergy) {
          const fps = tier === "red" ? 26 + preBlast * 18 : tier === "orange" ? 21 : 18;
          const fIdx = Math.floor(nowSec * fps) % 16;
          const col = fIdx % 4;
          const row = Math.floor(fIdx / 4);
          const fw = coreEnergy.width / 4;
          const fh = coreEnergy.height / 4;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = Math.min(1.0, (0.72 + preBlast * 0.35) * heartbeat + hit * 0.24);
          ctx.drawImage(coreEnergy, col * fw, row * fh, fw, fh, cdx, cdy, w, h);
          ctx.restore();
        }

        const coreRim =
          tier === "red"
            ? this.images.core_rimlight_red || this.images.core_rimlight
            : tier === "orange"
              ? this.images.core_rimlight_orange || this.images.core_rimlight
              : this.images.core_rimlight;
        if (coreRim) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = Math.min(1.0, (0.58 + hit * 0.32 + preBlast * 0.45) * heartbeat);
          ctx.drawImage(coreRim, cdx, cdy, w, h);
          ctx.restore();
        }

        const plumeRgb =
          tier === "red"
            ? ["255, 110, 75", "255, 42, 32", "200, 15, 15"]
            : tier === "orange"
              ? ["255, 195, 95", "255, 125, 30", "190, 65, 10"]
              : ["110, 232, 255", "45, 185, 255", "20, 120, 255"];
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const plumeH = (92 + 12 * Math.sin(nowSec * 4.2) + preBlast * 120) * sy;
        const colGrad = ctx.createLinearGradient(ccx, ccy + cry * 0.15, ccx, ccy - plumeH);
        colGrad.addColorStop(0, `rgba(${plumeRgb[0]}, ${(0.34 + preBlast * 0.48) * heartbeat})`);
        colGrad.addColorStop(0.35, `rgba(${plumeRgb[1]}, ${(0.16 + preBlast * 0.28) * heartbeat})`);
        colGrad.addColorStop(1, `rgba(${plumeRgb[2]}, 0)`);
        ctx.fillStyle = colGrad;
        ctx.beginPath();
        ctx.moveTo(ccx - crx * (0.72 + preBlast * 0.35), ccy);
        ctx.quadraticCurveTo(ccx - crx * 0.42, ccy - plumeH * 0.55, ccx - crx * (0.18 + preBlast * 0.25), ccy - plumeH);
        ctx.lineTo(ccx + crx * (0.18 + preBlast * 0.25), ccy - plumeH);
        ctx.quadraticCurveTo(ccx + crx * 0.42, ccy - plumeH * 0.55, ccx + crx * (0.72 + preBlast * 0.35), ccy);
        ctx.closePath();
        ctx.fill();

        const crownBloom = ctx.createRadialGradient(ccx, ccy, crx * 0.12, ccx, ccy, crx * (1.15 + preBlast * 1.4));
        crownBloom.addColorStop(0, `rgba(255, 248, 240, ${(0.34 + preBlast * 0.62) * heartbeat})`);
        crownBloom.addColorStop(0.5, `rgba(${plumeRgb[1]}, ${(0.18 + preBlast * 0.40) * heartbeat})`);
        crownBloom.addColorStop(1, `rgba(${plumeRgb[2]}, 0)`);
        ctx.fillStyle = crownBloom;
        ctx.beginPath();
        ctx.ellipse(ccx, ccy, crx * (1.15 + preBlast * 1.4), cry * (1.25 + preBlast * 1.5), 0, 0, Math.PI * 2);
        ctx.fill();

        if (preBlast > 0.05) {
          const rayCount = 9;
          for (let ri = 0; ri < rayCount; ri++) {
            const ang = (ri / rayCount) * Math.PI * 2 + nowSec * (1.8 + preBlast * 3.5);
            const rayLen = (85 + 165 * preBlast) * (0.75 + 0.25 * Math.sin(nowSec * 14 + ri * 2.1));
            const spread = 0.08 + 0.06 * preBlast;
            const rg = ctx.createLinearGradient(ccx, ccy, ccx + Math.cos(ang) * rayLen, ccy + Math.sin(ang) * rayLen * 0.65);
            rg.addColorStop(0, `rgba(255, 242, 225, ${0.72 * preBlast})`);
            rg.addColorStop(0.45, `rgba(255, 90, 42, ${0.42 * preBlast})`);
            rg.addColorStop(1, "rgba(255, 40, 20, 0)");
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.moveTo(ccx, ccy);
            ctx.lineTo(ccx + Math.cos(ang - spread) * rayLen, ccy + Math.sin(ang - spread) * rayLen * 0.65);
            ctx.lineTo(ccx + Math.cos(ang + spread) * rayLen, ccy + Math.sin(ang + spread) * rayLen * 0.65);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Tactical Reactor Energy-Shield Ripple on Core Breach (replaces awkward "-1 ЯДРО" floating text!)
      if (state.coreShieldRipples && state.coreShieldRipples.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const sr of state.coreShieldRipples) {
          const u = sr.progress;
          const a = Math.max(0, (1 - u) * 0.9);
          const rx = 85 + u * 125;
          const ry = rx * 0.62;
          ctx.strokeStyle = sr.critical ? `rgba(255, 72, 88, ${a})` : `rgba(255, 165, 68, ${a})`;
          ctx.lineWidth = 4.5 * (1 - u * 0.6);
          ctx.beginPath();
          ctx.ellipse(ccx, ccy + 36, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (state.coreSmoke && state.coreSmoke.length > 0) {
        ctx.save();
        for (const sm of state.coreSmoke) {
          const a = Math.sin(sm.progress * Math.PI) * (sm.opacity || 0.42);
          if (a <= 0.005) continue;
          ctx.globalAlpha = a;
          ctx.drawImage(this.texExhaust, sm.x - sm.r, sm.y - sm.r, sm.r * 2, sm.r * 2);
        }
        ctx.restore();
      }

      if (state.coreWisps && state.coreWisps.length > 0 && tier !== "ruined") {
        const wTex = tier === "red" ? this.texFlashCrimson : tier === "orange" ? this.texFlashAmber : this.texFlashCyan;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const ws of state.coreWisps) {
          const a = Math.sin(ws.progress * Math.PI) * 0.20;
          if (a <= 0.005) continue;
          ctx.globalAlpha = a;
          ctx.drawImage(wTex, ws.x - ws.r, ws.y - ws.r, ws.r * 2, ws.r * 2);
        }
        ctx.restore();
      }

      if (state.coreArcs && state.coreArcs.length > 0 && tier !== "ruined") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (const arc of state.coreArcs) {
          const a = Math.sin(arc.progress * Math.PI);
          if (a <= 0.02 || !arc.pts || arc.pts.length < 2) continue;
          const arcCol =
            arc.alert || tier === "red"
              ? `rgba(255, 72, 58, ${a * 0.78})`
              : tier === "orange"
                ? `rgba(255, 165, 52, ${a * 0.72})`
                : `rgba(70, 215, 255, ${a * 0.65})`;
          ctx.strokeStyle = arcCol;
          ctx.lineWidth = tier === "red" ? 3.8 : 3.2;
          ctx.beginPath();
          ctx.moveTo(ccx + arc.pts[0].x * sx, ccy + arc.pts[0].y * sy);
          for (let k = 1; k < arc.pts.length; k++) {
            ctx.lineTo(ccx + arc.pts[k].x * sx, ccy + arc.pts[k].y * sy);
          }
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 248, 238, ${a * 0.95})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (state.coreSparks && state.coreSparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        for (const sp of state.coreSparks) {
          const tailX = sp.x - sp.vx * 0.048;
          const tailY = sp.y - sp.vy * 0.048;
          if (sp.alert || tier === "red" || tier === "ruined") {
            ctx.strokeStyle = `rgba(255, ${Math.round(60 + sp.heat * 85)}, 35, ${sp.alpha * 0.78})`;
          } else if (tier === "orange") {
            ctx.strokeStyle = `rgba(255, ${Math.round(135 + sp.heat * 85)}, 35, ${sp.alpha * 0.74})`;
          } else {
            ctx.strokeStyle = `rgba(55, ${Math.round(185 + sp.heat * 65)}, 255, ${sp.alpha * 0.68})`;
          }
          ctx.lineWidth = sp.size * 2.0;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 248, 235, ${sp.alpha * 0.94})`;
          ctx.lineWidth = Math.max(0.85, sp.size * 0.8);
          ctx.beginPath();
          ctx.moveTo((tailX + sp.x) * 0.5, (tailY + sp.y) * 0.5);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (md.rings && md.rings.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const rg of md.rings) {
          const u = rg.progress;
          const alpha = Math.max(0, (1 - u) * (1 - u * 0.35));
          const rad = 40 + u * rg.maxR;
          ctx.strokeStyle = rg.hot
            ? `rgba(255, 210, 130, ${alpha * 0.92})`
            : `rgba(255, 82, 42, ${alpha * 0.82})`;
          ctx.lineWidth = (1 - u * 0.75) * (rg.hot ? 16 : 9);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y - 30, rad, rad * ISO_Y_RATIO, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      ctx.drawImage(img, drawX, drawY, w, h);
    }

    if (p.key === "command_core" && state.coreHitTimer > 0 && !(state.coreMeltdown && state.coreMeltdown.detonated)) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const grad = ctx.createRadialGradient(p.x, p.y - 85, 15, p.x, p.y - 85, 210);
      grad.addColorStop(0, `rgba(255, 75, 92, ${state.coreHitTimer * 0.78})`);
      grad.addColorStop(0.55, `rgba(255, 40, 65, ${state.coreHitTimer * 0.32})`);
      grad.addColorStop(1, "rgba(255, 30, 50, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 85, 210, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderLoading(ctx) {
    ctx.fillStyle = "#080c14";
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
    ctx.fillStyle = "#2effb2";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`ЗАГРУЗКА СЕКТОРА ЭГИДА... ${Math.round(this.loadProgress * 100)}%`, VIRTUAL_W / 2, VIRTUAL_H / 2);
  }

  renderMountingPads(ctx, state, nowSec) {
    const towerByPad = new Map(state.towers.map((t) => [t.padId, t]));
    const idleImg = this.images.pad_idle;
    const actImg = this.images.pad_active;
    if (!idleImg || !actImg) return;

    const hoverPulse = 0.55 + 0.25 * Math.sin(nowSec * 5.0);
    const onboardingGlow = state.waveIndex === 0 && state.towers.length === 0;

    for (const pad of BUILD_PADS) {
      const tower = towerByPad.get(pad.id) || null;
      const isSelected = state.selectedPadId === pad.id;
      const isHovered = state.hoveredPadId === pad.id;
      const tf = this.computeTowerTransform(pad.rx, pad.x, pad.y);
      const pw = 320 * tf.psc;
      const ph = 200 * tf.psc;
      const px = pad.x - pw / 2;
      const py = pad.y - ph / 2;

      if (tower) {
        const vTier = getTowerVisualTier(tower);
        ctx.drawImage(actImg, px, py, pw, ph);
        if (vTier >= 2 || tower.level >= 2 || isSelected || isHovered || tower.fireGlow > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha =
            (vTier >= 2 ? 0.26 : tower.level >= 2 ? 0.12 : 0.0) +
            (isSelected ? 0.28 : isHovered ? 0.16 : 0.0) +
            (tower.fireGlow || 0) * 0.35;
          ctx.drawImage(actImg, px, py, pw, ph);
          ctx.restore();
        }
      } else {
        ctx.drawImage(idleImg, px, py, pw, ph);
        if (isSelected || isHovered || onboardingGlow) {
          ctx.save();
          ctx.globalAlpha = isSelected ? 0.92 : isHovered ? 0.72 : hoverPulse * 0.62;
          ctx.drawImage(actImg, px, py, pw, ph);
          ctx.restore();
        }
      }
    }
  }

  renderGroundDecalsAndRange(ctx, state, nowSec = 0) {
    const wp = WORLD_PROPS.find((p) => p.key === "warp_portal");
    if (wp) {
      const flk = 0.85 + 0.15 * Math.sin(nowSec * 9.3) + 0.07 * Math.sin(nowSec * 23.1);
      const pulse = Math.min(1.0, state.portalPulse || 0);
      const spillAlpha = Math.min(0.46, (0.24 + pulse * 0.18) * flk);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(wp.x + 56, wp.y + 10);
      ctx.rotate(0.4636);
      ctx.scale(1.0, 0.56);
      const g = ctx.createRadialGradient(-25, 0, 12, 10, 0, 175);
      g.addColorStop(0, `rgba(255, 96, 36, ${spillAlpha})`);
      g.addColorStop(0.45, `rgba(220, 42, 18, ${spillAlpha * 0.52})`);
      g.addColorStop(1, "rgba(180, 20, 10, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(10, 0, 175, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const cc = WORLD_PROPS.find((p) => p.key === "command_core");
    if (cc) {
      const md = state.coreMeltdown || { active: false, detonated: false, elapsed: 0 };
      const halfHp = Math.floor((state.maxCoreHp || 20) * 0.5);
      const tier = md.detonated ? "ruined" : state.coreHp <= 3 ? "red" : state.coreHp <= halfHp ? "orange" : "cyan";
      const freq = tier === "red" ? 9.5 : tier === "orange" ? 5.2 : 3.1;
      const pulse = 0.86 + 0.14 * Math.sin(nowSec * freq) + 0.05 * Math.sin(nowSec * (freq * 2.5));
      const hit = Math.min(1.0, state.coreHitTimer || 0);
      const preBlast = md.active && !md.detonated ? Math.min(1.0, md.elapsed / 1.35) : 0;
      const spillAlpha = tier === "ruined" ? 0.14 : Math.min(0.55, (0.24 + hit * 0.16 + preBlast * 0.28) * pulse);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(cc.x - 10, cc.y + 18);
      ctx.scale(1.0, 0.52);
      const cg = ctx.createRadialGradient(0, 0, 48, 0, 0, 275 + preBlast * 120);
      if (tier === "red" || hit > 0.2) {
        cg.addColorStop(0, `rgba(255, 68, 52, ${spillAlpha})`);
        cg.addColorStop(0.5, `rgba(210, 28, 30, ${spillAlpha * 0.48})`);
        cg.addColorStop(1, "rgba(150, 15, 20, 0)");
      } else if (tier === "orange") {
        cg.addColorStop(0, `rgba(255, 155, 42, ${spillAlpha})`);
        cg.addColorStop(0.5, `rgba(215, 92, 18, ${spillAlpha * 0.48})`);
        cg.addColorStop(1, "rgba(140, 45, 10, 0)");
      } else if (tier === "ruined") {
        cg.addColorStop(0, `rgba(220, 72, 24, ${spillAlpha})`);
        cg.addColorStop(0.5, `rgba(120, 32, 12, ${spillAlpha * 0.42})`);
        cg.addColorStop(1, "rgba(60, 12, 8, 0)");
      } else {
        cg.addColorStop(0, `rgba(70, 215, 255, ${spillAlpha})`);
        cg.addColorStop(0.5, `rgba(28, 135, 240, ${spillAlpha * 0.48})`);
        cg.addColorStop(1, "rgba(15, 70, 180, 0)");
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 275 + preBlast * 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (state.enemyDust && state.enemyDust.length > 0) {
      ctx.save();
      for (const ed of state.enemyDust) {
        const a = Math.sin(ed.progress * Math.PI) * ed.opacity;
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        const tex = ed.exhaust ? this.texExhaust : this.texDust;
        const d = ed.r * 2;
        ctx.drawImage(tex, ed.x - ed.r, ed.y - ed.r, d, d);
      }
      ctx.restore();
    }

    for (const sc of state.scorchDecals) {
      ctx.save();
      ctx.fillStyle = `rgba(6, 26, 20, ${sc.alpha * 0.42})`;
      ctx.beginPath();
      ctx.ellipse(sc.x, sc.y, sc.r, sc.r * ISO_Y_RATIO, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // TRUE COLORED RANGE PREVIEW (Supports both Preview Phantom & Actual Built Tower + Next-Level Upgrade Ring!)
    if (state.selectedPadId !== null) {
      const pad = BUILD_PADS.find((p) => p.id === state.selectedPadId);
      const tower = state.towers.find((t) => t.padId === state.selectedPadId);
      if (pad) {
        const activeType = tower ? tower.type : state.previewBuildType;
        const def = TOWER_DEFS[activeType] || null;
        if (def) {
          const rankMult = tower && state.veterancyEnabled ? getTowerRank(tower.kills || 0).rangeMult : 1.0;
          const r = (tower ? def.levels[tower.level - 1].range : def.levels[0].range) * rankMult;

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(pad.x, pad.y, r, r * ISO_Y_RATIO, 0, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(def.color, 0.065);
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = hexToRgba(def.color, 0.78);
          ctx.setLineDash([11, 7]);
          ctx.lineDashOffset = -(nowSec * 22) % 18;
          ctx.stroke();

          // If existing tower has an upgrade level, preview next level's range as a subtle outer ring
          if (tower && tower.level < def.levels.length) {
            const nextR = def.levels[tower.level].range * rankMult;
            if (nextR > r + 2) {
              ctx.beginPath();
              ctx.ellipse(pad.x, pad.y, nextR, nextR * ISO_Y_RATIO, 0, 0, Math.PI * 2);
              ctx.lineWidth = 1.4;
              ctx.strokeStyle = hexToRgba(def.color, 0.34);
              ctx.setLineDash([5, 8]);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
    }
  }

  renderContactShadows(ctx, state) {
    ctx.save();
    for (const p of WORLD_PROPS) {
      if (!p.shRx) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, p.shRy / p.shRx);
      const g = ctx.createRadialGradient(0, 0, p.shRx * 0.25, 0, 0, p.shRx);
      g.addColorStop(0, "rgba(0, 0, 0, 0.45)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.shRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
    for (const e of state.enemies) {
      const shRx = e.flying ? e.radius * 0.75 : e.radius * 1.15;
      const shRy = e.flying ? e.radius * 0.40 : e.radius * 0.62;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 2, shRx, shRy, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawVeterancyBadge(ctx, cx, cy, rank) {
    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = "rgba(8, 12, 18, 0.86)";
    ctx.strokeStyle = rank === 3 ? "rgba(255, 95, 110, 0.85)" : rank === 2 ? "rgba(255, 212, 96, 0.85)" : "rgba(215, 228, 245, 0.78)";
    ctx.lineWidth = 1.4;
    const bh = rank === 3 ? 28 : rank === 2 ? 22 : 17;
    ctx.beginPath();
    ctx.roundRect(-12, -bh / 2, 24, bh, 4);
    ctx.fill();
    ctx.stroke();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = rank === 1 ? "#e6effa" : "#ffd559";
    const chevrons = Math.min(3, rank);
    const startY = rank === 3 ? 8 : rank === 2 ? 4 : 2;
    for (let i = 0; i < chevrons; i++) {
      const y = startY - i * 5.2;
      ctx.beginPath();
      ctx.moveTo(-6.5, y);
      ctx.lineTo(0, y - 4.2);
      ctx.lineTo(6.5, y);
      ctx.stroke();
    }

    if (rank >= 3) {
      ctx.fillStyle = "#ff5264";
      const sy = -8.5;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a1 = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
        const a2 = a1 + Math.PI / 5;
        const r1 = 4.6, r2 = 2.1;
        if (k === 0) ctx.moveTo(Math.cos(a1) * r1, sy + Math.sin(a1) * r1);
        else ctx.lineTo(Math.cos(a1) * r1, sy + Math.sin(a1) * r1);
        ctx.lineTo(Math.cos(a2) * r2, sy + Math.sin(a2) * r2);
      }
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  renderEnemyHpBar(ctx, enemy, spriteH, unitY = enemy.y) {
    const hasShield = (enemy.maxShield || 0) > 0;
    if (!hasShield && !enemy.isBoss && enemy.hp >= enemy.maxHp && (enemy.type === "scout_drone" || enemy.type === "swarm_bug")) {
      return;
    }
    const bw = enemy.isBoss ? 96 : enemy.type === "siege_behemoth" ? 72 : enemy.spriteKey === "assault_mech" ? 50 : 34;
    const bh = enemy.isBoss ? 8 : enemy.type === "siege_behemoth" ? 7 : 5;
    const bx = enemy.x - bw / 2;
    const by = unitY - spriteH * 0.92 - 10;
    const pct = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));

    ctx.save();
    ctx.fillStyle = "rgba(6, 10, 18, 0.85)";
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = enemy.isBoss
      ? "#ff4a5e"
      : pct > 0.5
        ? "#2effb2"
        : pct > 0.25
          ? "#ffb000"
          : "#ff3b4e";
    ctx.fillRect(bx, by, bw * pct, bh);

    // Cyan Energy Shield Bar stacked right above HP bar for Shield Mech
    if (hasShield && enemy.shield > 0) {
      const shPct = Math.max(0, Math.min(1, enemy.shield / enemy.maxShield));
      const sby = by - 5;
      ctx.fillStyle = "rgba(6, 12, 22, 0.85)";
      ctx.fillRect(bx - 1, sby - 1, bw + 2, 4.5);
      ctx.fillStyle = "#58e8ff";
      ctx.fillRect(bx, sby, bw * shPct, 3);
    }
    ctx.restore();
  }

  // Crisp Vector Cracked-Shield (Counter Hit) vs Intact Steel Deflect-Shield (Armor Resistance)!
  drawArmorMatrixIcons(ctx, armorIcons) {
    if (!armorIcons || armorIcons.length === 0) return;

    for (const ic of armorIcons) {
      const u = ic.progress;
      const alpha = u < 0.15 ? u / 0.15 : Math.pow(Math.max(0, 1 - (u - 0.15) / 0.85), 1.2);
      if (alpha <= 0.02) continue;

      ctx.save();
      ctx.translate(ic.x, ic.y);
      const popScale = u < 0.18 ? 0.75 + (u / 0.18) * 0.35 : 1.1 - u * 0.15;
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = alpha;

      if (ic.kind === "break") {
        // SHATTERED / CRACKED SHIELD (2 halves splitting apart + lightning crack!)
        const split = 1.6 + u * 5.5;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";

        // Left shield half
        ctx.save();
        ctx.translate(-split, 0);
        ctx.rotate(-0.08 - u * 0.16);
        ctx.fillStyle = "rgba(38, 22, 10, 0.85)";
        ctx.strokeStyle = ic.color || "#ffd15c";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(-9, -6.5);
        ctx.lineTo(-8, 2.5);
        ctx.lineTo(0, 10.5);
        ctx.lineTo(-2.2, 2);
        ctx.lineTo(1.4, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Right shield half
        ctx.save();
        ctx.translate(split, 0.5);
        ctx.rotate(0.08 + u * 0.16);
        ctx.fillStyle = "rgba(38, 22, 10, 0.85)";
        ctx.strokeStyle = ic.color || "#ffd15c";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(9, -6.5);
        ctx.lineTo(8, 2.5);
        ctx.lineTo(0, 10.5);
        ctx.lineTo(-1.2, 2);
        ctx.lineTo(2.0, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Hot white crack flash down the center
        ctx.strokeStyle = `rgba(255, 250, 220, ${alpha * 0.95})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0.5, -11);
        ctx.lineTo(-2, -3);
        ctx.lineTo(2, 2.5);
        ctx.lineTo(-0.5, 11);
        ctx.stroke();
      } else {
        // INTACT STEEL SHIELD + DEFLECTION RICOCHET GLINT (Resistance!)
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.fillStyle = "rgba(32, 42, 56, 0.92)";
        ctx.strokeStyle = "#a8bed8";
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(0, -10.5);
        ctx.lineTo(9.5, -6.8);
        ctx.lineTo(8.2, 2.8);
        ctx.lineTo(0, 10.8);
        ctx.lineTo(-8.2, 2.8);
        ctx.lineTo(-9.5, -6.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner armor rivet cross / sheen
        ctx.strokeStyle = "rgba(230, 242, 255, 0.88)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-4.5, -3.5);
        ctx.lineTo(3.5, 4.5);
        ctx.moveTo(1.5, -5.5);
        ctx.lineTo(6.5, -9.5);
        ctx.lineTo(10.5, -7.5);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  renderPlasmaVfx(ctx, state, nowSec = 0) {
    // 0a. Repair Bot Emerald Nano-Healing Beams
    if (state.repairBeams && state.repairBeams.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const rb of state.repairBeams) {
        const a = Math.sin(rb.progress * Math.PI);
        if (a <= 0.02) continue;
        ctx.strokeStyle = `rgba(48, 255, 152, ${a * 0.65})`;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(rb.x0, rb.y0);
        ctx.lineTo(rb.x1, rb.y1);
        ctx.stroke();

        ctx.strokeStyle = `rgba(215, 255, 232, ${a * 0.92})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rb.x0, rb.y0);
        ctx.lineTo(rb.x1, rb.y1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 0b. Rotary Vulcan Kinetic Tracers
    if (state.tracers && state.tracers.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const tr of state.tracers) {
        const a = Math.max(0, 1 - tr.progress);
        const curX = tr.x0 + (tr.x1 - tr.x0) * tr.progress;
        const curY = tr.y0 + (tr.y1 - tr.y0) * tr.progress;
        const tailP = Math.max(0, tr.progress - 0.36);
        const tailX = tr.x0 + (tr.x1 - tr.x0) * tailP;
        const tailY = tr.y0 + (tr.y1 - tr.y0) * tailP;

        ctx.strokeStyle = `rgba(255, 165, 45, ${a * 0.72})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 248, 215, ${a * 0.95})`;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(tailX + (curX - tailX) * 0.35, tailY + (curY - tailY) * 0.35);
        ctx.lineTo(curX, curY);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 0c. Rotary Vulcan Starburst Muzzle Flashes
    if (state.vulcanFlashes && state.vulcanFlashes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const vf of state.vulcanFlashes) {
        const a = Math.max(0, 1 - vf.progress);
        const r = (14 + vf.progress * 10) * (vf.scale || 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(vf.x, vf.y);
        ctx.rotate(vf.angle);
        ctx.drawImage(this.texFlashAmber, 8 - r * 1.5, -r * 0.62, r * 3.0, r * 1.24);
        ctx.restore();
      }
      ctx.restore();
    }

    // 0d. Armor-Matrix Impact Sparks
    if (state.hitSparks && state.hitSparks.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const sp of state.hitSparks) {
        ctx.strokeStyle = sp.ricochet
          ? `rgba(175, 192, 212, ${sp.alpha * 0.78})`
          : sp.strong
            ? `rgba(255, 222, 110, ${sp.alpha * 0.96})`
            : `rgba(255, 180, 95, ${sp.alpha * 0.75})`;
        ctx.lineWidth = sp.strong ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 0e. Branching Tesla Chain Lightning Bolts
    if (state.teslaBolts && state.teslaBolts.length > 0) {
      const buildBoltPts = (x0, y0, x1, y1, jitter, depth, seedBase) => {
        let pts = [{ x: x0, y: y0 }, { x: x1, y: y1 }];
        let disp = jitter;
        for (let d = 0; d < depth; d++) {
          const next = [pts[0]];
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i], b = pts[i + 1];
            const mx = (a.x + b.x) * 0.5;
            const my = (a.y + b.y) * 0.5;
            const dx = b.x - a.x, dy = b.y - a.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = -dy / len, ny = dx / len;
            const s = Math.sin((seedBase + d * 31 + i * 17) * 12.9898) * 43758.5453;
            const rnd = (s - Math.floor(s)) * 2 - 1;
            next.push({ x: mx + nx * rnd * disp, y: my + ny * rnd * disp });
            next.push(b);
          }
          pts = next;
          disp *= 0.54;
        }
        return pts;
      };

      const strokePolyline = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      };

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const flickerStep = Math.floor(nowSec * 30);

      for (const bolt of state.teslaBolts) {
        if (bolt.age < bolt.delay) continue;
        const localT = (bolt.age - bolt.delay) / bolt.dur;
        if (localT >= 1) continue;
        const fade = Math.pow(1 - localT, 1.35);
        const hopFade = Math.max(0.55, 1 - bolt.hop * 0.12);
        const a = fade * hopFade;
        const seed = bolt.seed + flickerStep * 13;
        const dist = Math.hypot(bolt.x1 - bolt.x0, bolt.y1 - bolt.y0);
        const mainPts = buildBoltPts(bolt.x0, bolt.y0, bolt.x1, bolt.y1, Math.min(28, dist * 0.14), 4, seed);

        ctx.strokeStyle = `rgba(32, 138, 255, ${a * 0.45})`;
        ctx.lineWidth = (bolt.hop === 0 ? 14 : 10) * (0.7 + 0.3 * fade);
        strokePolyline(mainPts);

        ctx.strokeStyle = `rgba(110, 235, 255, ${a * 0.88})`;
        ctx.lineWidth = bolt.hop === 0 ? 4.8 : 3.6;
        strokePolyline(mainPts);

        ctx.strokeStyle = `rgba(245, 252, 255, ${a * 0.98})`;
        ctx.lineWidth = bolt.hop === 0 ? 1.9 : 1.4;
        strokePolyline(mainPts);

        const branchCount = bolt.hop === 0 ? 3 : 2;
        for (let b = 0; b < branchCount; b++) {
          const idx = Math.min(mainPts.length - 2, Math.max(2, Math.floor(((b + 1) / (branchCount + 1)) * mainPts.length)));
          const st = mainPts[idx];
          const s1 = Math.sin((seed + b * 73) * 45.164) * 43758.5453;
          const r1 = s1 - Math.floor(s1);
          const baseAng = Math.atan2(bolt.y1 - bolt.y0, bolt.x1 - bolt.x0) + (r1 - 0.5) * 1.45;
          const bLen = (24 + r1 * 38) * (bolt.hop === 0 ? 1.0 : 0.72);
          const bPts = buildBoltPts(st.x, st.y, st.x + Math.cos(baseAng) * bLen, st.y + Math.sin(baseAng) * bLen, 9, 2, seed + b * 97);

          ctx.strokeStyle = `rgba(85, 220, 255, ${a * 0.58})`;
          ctx.lineWidth = 2.2;
          strokePolyline(bPts);
          ctx.strokeStyle = `rgba(235, 250, 255, ${a * 0.78})`;
          ctx.lineWidth = 0.9;
          strokePolyline(bPts);
        }

        const fr = 34 * (0.6 + 0.5 * fade);
        ctx.globalAlpha = a;
        ctx.drawImage(this.texFlashCyan, bolt.x1 - fr, bolt.y1 - fr, fr * 2, fr * 2);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // 0f. Hypersonic Gauss Railgun Beams
    if (state.gaussBeams && state.gaussBeams.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const gb of state.gaussBeams) {
        const a = Math.pow(Math.max(0, 1 - gb.progress), 1.35);
        const dx = gb.x1 - gb.x0, dy = gb.y1 - gb.y0;
        const ang = Math.atan2(dy, dx);
        const dist = Math.hypot(dx, dy);

        ctx.strokeStyle = `rgba(145, 95, 255, ${a * 0.55})`;
        ctx.lineWidth = 14 * (0.45 + 0.55 * a);
        ctx.beginPath();
        ctx.moveTo(gb.x0, gb.y0);
        ctx.lineTo(gb.x1, gb.y1);
        ctx.stroke();

        ctx.strokeStyle = `rgba(195, 175, 255, ${a * 0.88})`;
        ctx.lineWidth = 5.2 * (0.5 + 0.5 * a);
        ctx.beginPath();
        ctx.moveTo(gb.x0, gb.y0);
        ctx.lineTo(gb.x1, gb.y1);
        ctx.stroke();

        ctx.strokeStyle = `rgba(252, 248, 255, ${a * 0.98})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(gb.x0, gb.y0);
        ctx.lineTo(gb.x1, gb.y1);
        ctx.stroke();

        const ringCount = Math.min(7, Math.max(3, Math.floor(dist / 68)));
        for (let r = 1; r <= ringCount; r++) {
          const u = r / (ringCount + 0.5);
          const rx = gb.x0 + dx * u;
          const ry = gb.y0 + dy * u;
          const rad = (6 + gb.progress * 22) * (1.15 - u * 0.35);
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ang);
          ctx.strokeStyle = `rgba(195, 165, 255, ${a * 0.72})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(0, 0, rad * 0.34, rad, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    if (state.rankUpRings && state.rankUpRings.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const rg of state.rankUpRings) {
        const a = Math.pow(Math.max(0, 1 - rg.progress), 1.3);
        const rx = 28 + rg.progress * 110;
        const ry = rx * ISO_Y_RATIO;
        ctx.strokeStyle = rg.elite
          ? `rgba(255, 110, 120, ${a * 0.92})`
          : `rgba(255, 215, 95, ${a * 0.9})`;
        ctx.lineWidth = 4.2 * (1 - rg.progress * 0.5);
        ctx.beginPath();
        ctx.ellipse(rg.x, rg.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 250, 215, ${a * 0.65})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(rg.x, rg.y, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1. Plasma Slug Slipstream
    for (const p of state.projectiles) {
      if (p.history && p.history.length >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        for (let i = 1; i < p.history.length; i++) {
          const u = i / p.history.length;
          const a = p.history[i - 1];
          const b = p.history[i];
          ctx.strokeStyle = `rgba(46, 255, 178, ${u * u * 0.42})`;
          ctx.lineWidth = 1.5 + u * 8.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(215, 255, 240, ${u * u * 0.28})`;
          ctx.lineWidth = 0.8 + u * 3.0;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    for (const tr of state.plasmaTrails) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(46, 255, 178, ${tr.alpha * 0.36})`;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const plumeAtlas = this.images.plasma_muzzle_16f;
    if (plumeAtlas) {
      for (const mp of state.muzzlePlumes) {
        const fIdx = Math.min(15, Math.floor(mp.progress * 16));
        const col = fIdx % 4;
        const row = (fIdx / 4) | 0;
        const sc = mp.scale || 0.66;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(1, (1 - mp.progress) * 2.6);
        ctx.translate(mp.x, mp.y);
        ctx.rotate(mp.angle);
        ctx.drawImage(plumeAtlas, col * 220, row * 140, 220, 140, -26 * sc, -70 * sc, 220 * sc, 140 * sc);
        ctx.restore();
      }
    }

    const slugAtlas = this.images.plasma_slug_12f;
    for (const p of state.projectiles) {
      const emerge = Math.min(1.0, 0.45 + ((p.age || 0) / 0.055) * 0.55);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      if (slugAtlas) {
        const fIdx = (Math.floor(nowSec * 36 + (p.animPhase || 0)) % 12 + 12) % 12;
        const col = fIdx % 3;
        const row = (fIdx / 3) | 0;
        const sc = 0.54 * emerge;
        ctx.drawImage(slugAtlas, col * 220, row * 100, 220, 100, -164 * sc, -50 * sc, 220 * sc, 100 * sc);
      } else {
        ctx.fillStyle = "#2effb2";
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Shockwave rings (Emerald Plasma AoE or Cyan Shield Break!)
    for (const ring of state.shockwaves) {
      const prefix = ring.color || "rgba(46, 255, 178,";
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `${prefix} ${ring.alpha * 0.85})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r, ring.r * ISO_Y_RATIO, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const ex of state.explosions) {
      if (ex.kind === "plasma") {
        const sheet = this.images.plasma_splash_16f;
        if (!sheet) continue;
        const fIdx = Math.min(15, Math.floor(ex.progress * 16));
        const col = fIdx % 4;
        const row = (fIdx / 4) | 0;
        const sz = ex.size;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(1, (1 - ex.progress) * 2.4);
        ctx.drawImage(sheet, col * 256, row * 256, 256, 256, ex.x - sz / 2, ex.y - sz / 2, sz, sz);
        ctx.restore();
      } else {
        const sheet = this.images.vfx_explosion;
        if (!sheet) continue;
        const fw = sheet.width / 4;
        const fh = sheet.height;
        const fIdx = Math.min(3, Math.floor(ex.progress * 4));
        const sz = ex.size;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - ex.progress) * 2.2);
        ctx.drawImage(sheet, fIdx * fw, 0, fw, fh, ex.x - sz / 2, ex.y - sz / 2, sz, sz);
        ctx.restore();
      }
    }

    // Warcraft 3 Matrix Cracked-Shield vs Intact Deflect-Shield Icons!
    this.drawArmorMatrixIcons(ctx, state.armorIcons);

    // Floating credit / status popups
    for (const ft of state.floatingTexts) {
      ctx.save();
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.globalAlpha = ft.alpha;
      ctx.fillStyle = "#060a12";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  renderGroundFog(ctx, state, nowSec) {
    // Hardware Porter-Duff "lighter" 2x2 wrap instead of 3x3 "screen" blend (4.5x less fillrate, zero software blend fallback!)
    if (!this.isMobile) {
      const fogImg = this.images.volumetric_fog;
      if (fogImg) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const ox1 = (nowSec * 22) % VIRTUAL_W;
        const oy1 = (nowSec * 11) % VIRTUAL_H;
        ctx.globalAlpha = 0.085;
        ctx.drawImage(fogImg, ox1 - VIRTUAL_W, oy1 - VIRTUAL_H, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(fogImg, ox1, oy1 - VIRTUAL_H, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(fogImg, ox1 - VIRTUAL_W, oy1, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(fogImg, ox1, oy1, VIRTUAL_W, VIRTUAL_H);
        ctx.restore();
      }
    }

    if (!this.isMobile && this.puffTex && state.ventSteam && state.ventSteam.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const vs of state.ventSteam) {
        const a = Math.sin(vs.progress * Math.PI) * vs.opacity * 1.15;
        if (a <= 0.005) continue;
        ctx.globalAlpha = Math.min(0.45, a);
        const d = vs.r * 2.2;
        ctx.drawImage(this.puffTex, vs.x - vs.r * 1.1, vs.y - vs.r * 1.1, d, d);
      }
      ctx.restore();
    }
  }

  renderAtmosphere(ctx, state, nowSec) {
    if (!this.isMobile) {
      const fogImg = this.images.volumetric_fog;
      if (fogImg) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const ox2 = (nowSec * 34 + 310) % VIRTUAL_W;
        const oy2 = (nowSec * 15 + 180) % VIRTUAL_H;
        ctx.globalAlpha = 0.125;
        ctx.drawImage(fogImg, ox2 - VIRTUAL_W, oy2 - VIRTUAL_H, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(fogImg, ox2, oy2 - VIRTUAL_H, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(fogImg, ox2 - VIRTUAL_W, oy2, VIRTUAL_W, VIRTUAL_H);
        ctx.drawImage(fogImg, ox2, oy2, VIRTUAL_W, VIRTUAL_H);
        ctx.restore();
      }

      if (this.moonlightCanvas) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(nowSec * 0.45);
        ctx.drawImage(this.moonlightCanvas, 0, 0, VIRTUAL_W, VIRTUAL_H);
        ctx.restore();
      }
    }

    if (this.puffTex && state.barrelSteam && state.barrelSteam.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const bs of state.barrelSteam) {
        const a = Math.sin(bs.progress * Math.PI) * bs.opacity * 0.34;
        if (a <= 0.01) continue;
        ctx.globalAlpha = Math.min(0.22, a);
        const d = bs.r * 1.8;
        ctx.drawImage(this.puffTex, bs.x - bs.r * 0.9, bs.y - bs.r * 0.9, d, d);
      }
      ctx.restore();
    }

    if (state.dustMotes && state.dustMotes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const step = this.isMobile ? 2 : 1;
      for (let i = 0; i < state.dustMotes.length; i += step) {
        const dm = state.dustMotes[i];
        const twinkle = 0.55 + 0.45 * Math.sin(nowSec * dm.twinkleSpd + dm.phase);
        const alpha = dm.baseAlpha * twinkle * 1.25;
        ctx.fillStyle = `rgba(195, 222, 248, ${alpha})`;
        const sz = dm.size * 2;
        ctx.fillRect(dm.x - dm.size, dm.y - dm.size, sz, sz);
      }
      ctx.restore();
    }

    if (this.vignetteCanvas) {
      ctx.drawImage(this.vignetteCanvas, 0, 0, VIRTUAL_W, VIRTUAL_H);
    }
  }
}
