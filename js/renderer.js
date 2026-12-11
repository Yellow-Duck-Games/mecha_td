// ============================================================================
// SECTOR AEGIS — 5-Layer 2.5D Renderer (Hero Plasma Vertical Slice: Zero Recoil)
// ============================================================================

import {
  VIRTUAL_W,
  VIRTUAL_H,
  ISO_Y_RATIO,
  BUILD_PADS,
  WORLD_PROPS,
  ARCHWAY,
  TOWER_DEFS,
  getTowerRank,
  getBaseOffset,
  getTurretOffset,
  getTurretAnimConfig
} from "./config.js?v=0.1.2";

export function angleToDir8(dx, dy) {
  const deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  return Math.round(deg / 45) % 8;
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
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
    const res = await fetch("assets/manifest.json?v=0.1.1");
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
        fetch("assets/towers/vulcan_muzzles.json?v=0.1.1"),
        fetch("assets/towers/tesla_meta.json?v=0.1.1"),
        fetch("assets/towers/gauss_muzzles.json?v=0.1.1")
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
            img.src = src + "?v=0.1.1";
          })
      )
    );
    this.loaded = true;
  }

  // Heroic Variant C 2:1 geometry helper shared by rendering AND barrel muzzle spawn math!
  getTowerLevitationY(tower, nowSec) {
    const dp = tower.deployProgress !== undefined ? tower.deployProgress : 1;
    const animCfg = getTurretAnimConfig();
    const riseAmp = animCfg.deployRise ?? 28;
    const levAmp = animCfg.levAmp ?? 3;
    // Smooth cubic ease-out rise from inside the bunker shaft (+riseAmp below rest position -> 0)
    const rise = Math.pow(1 - Math.min(1, Math.max(0, dp)), 3) * riseAmp;
    // Gentle continuous magnetic levitation bob (±levAmp) once deployed!
    const bob = dp >= 0.85 ? Math.sin(nowSec * 2.4 + (tower.levPhase || 0)) * levAmp * Math.min(1, (dp - 0.85) / 0.15) : 0;
    return rise + bob;
  }

  computeTowerTransform(padRx, cx, cy, level = 1, dir8 = 0, extraY = 0) {
    const psc = (padRx * 2.38) / 320.0; // Heroic Variant C pad footprint: ~209x130 px!
    const bsc = psc * 0.82;
    const bsy = 0.87; // Exact 2:1 dimetric projection correction for plasma_base.png!
    const tsc = psc * 1.00;
    const baseOff = getBaseOffset();
    const bw = 256 * bsc;
    const bh = 256 * bsc * bsy;
    const bx = cx - bw / 2 + (baseOff.dx || 0) * bsc;
    const by = cy - 138 * bsc * bsy + (baseOff.dy || 0) * bsc;
    const socketY = by + 114 * bsc * bsy;
    const off = getTurretOffset(level, dir8);
    const tx = cx - 160 * tsc + (off.dx || 0) * tsc + (baseOff.dx || 0) * bsc;
    const ty = socketY - 186 * tsc + ((off.dy || 0) + extraY) * tsc;
    return { psc, bsc, bsy, tsc, bx, by, bw, bh, tx, ty, tw: 320 * tsc, socketY };
  }

  getWorldMuzzles(tower, nowSec = performance.now() / 1000) {
    const extraY = this.getTowerLevitationY(tower, nowSec);
    const tf = this.computeTowerTransform(tower.padRx || 74, tower.x, tower.y, tower.level, tower.dir8, extraY);
    if (tower.type === "tesla") {
      const tm = tower.level >= 2 ? this.teslaMeta.lv2 : this.teslaMeta.lv1;
      const tDrawY = tf.socketY - (tm.pivotY - 18) * tf.tsc + extraY * tf.tsc;
      return [{ x: tf.tx + tm.orbX * tf.tsc, y: tDrawY + tm.orbY * tf.tsc }];
    }
    const bank =
      tower.type === "vulcan" ? this.vulcanMuzzles : tower.type === "gauss" ? this.gaussMuzzles : this.muzzles;
    const list = (tower.level >= 2 ? bank.lv2 : bank.lv1)[tower.dir8] || [{ x: 160, y: 120 }];
    return list.map((mp) => ({
      x: tf.tx + mp.x * tf.tsc,
      y: tf.ty + mp.y * tf.tsc
    }));
  }

  render(state, nowSec) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    if (!this.loaded) {
      this.renderLoading(ctx);
      return;
    }

    // Apply cinematic camera shake during reactor destabilization & detonation!
    const md = state.coreMeltdown;
    const shakeAmt = md && md.shake > 0.2 ? md.shake : 0;
    ctx.save();
    if (shakeAmt > 0) {
      ctx.translate((Math.random() - 0.5) * 2 * shakeAmt, (Math.random() - 0.5) * 2 * shakeAmt);
    }

    // 1. LAYER 0: Clean Basalt Terrain + Modular Mounting Pads (Точки установки)
    if (this.images.map_ground) {
      ctx.drawImage(this.images.map_ground, 0, 0, VIRTUAL_W, VIRTUAL_H);
    }
    this.renderMountingPads(ctx, state, nowSec);

    // 2. LAYER 1: Decals, Dynamic Portal Ground Light Spill, 2.5D Range Preview, Contact Shadows & LOW GROUND FOG (UNDER towers/enemies!)
    this.renderGroundDecalsAndRange(ctx, state, nowSec);
    this.renderContactShadows(ctx, state);
    this.renderGroundFog(ctx, state, nowSec);

    // 3. LAYER 2: Dynamic Y-Sorted World Props, Archway, Plasma Towers & Enemies
    const yList = [];

    for (const p of WORLD_PROPS) {
      const img = this.images["prop_" + p.key];
      if (!img) continue;
      yList.push({
        sortY: p.y,
        draw: () => {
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

            // 1. 3-DEPTH 3D PARALLAX VOLUMETRIC ACCRETION FUNNEL (deep throat -> mid swirl -> front incandescent filaments!)
            ctx.save();
            // Clip cleanly to exact portal aperture ellipse so deep parallax layers stay tucked inside the arch!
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

            // Crackling inner plasma lightning arcs snapping across the inner emitter ring!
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

            // 2. STATIONARY ARMORED STARGATE ARCH + REAL-TIME FLICKERING METALLIC RIM-BOUNCE LIGHTING!
            ctx.drawImage(this.images.portal_frame, drawX, drawY, w, h);
            if (this.images.portal_rimlight) {
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha = Math.min(0.95, 0.36 + flicker * 0.24 + pulse * 0.38);
              ctx.drawImage(this.images.portal_rimlight, drawX, drawY, w, h);
              ctx.restore();
            }

            // 3. SOFT VOLUMETRIC HEAT-HAZE / SMOKE WISPS CURLING OUT OF THE PORTAL!
            if (state.portalWisps && state.portalWisps.length > 0) {
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              for (const ws of state.portalWisps) {
                const a = Math.sin(ws.progress * Math.PI) * 0.16;
                if (a <= 0.005) continue;
                const g = ctx.createRadialGradient(ws.x, ws.y, 1, ws.x, ws.y, ws.r);
                g.addColorStop(0, `rgba(255, 95, 45, ${a})`);
                g.addColorStop(0.55, `rgba(180, 35, 18, ${a * 0.55})`);
                g.addColorStop(1, "rgba(120, 15, 10, 0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(ws.x, ws.y, ws.r, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // 4. RESTRAINED DIRECTIONAL SPAWN RIPPLE RINGS (smooth volumetric shock-haze on enemy exit)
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

            // 5. CONTINUOUS 3D MOTION-BLURRED STREAKING SPARKS (orbiting & escaping forward onto the road!)
            if (state.portalEmbers && state.portalEmbers.length > 0) {
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.lineCap = "round";
              for (const em of state.portalEmbers) {
                const tailX = em.x - em.vx * 0.048;
                const tailY = em.y - em.vy * 0.048;
                // Outer fiery glow streak
                ctx.strokeStyle = `rgba(255, ${Math.round(85 + em.heat * 105)}, 35, ${em.alpha * 0.62})`;
                ctx.lineWidth = em.size * 2.1;
                ctx.beginPath();
                ctx.moveTo(tailX, tailY);
                ctx.lineTo(em.x, em.y);
                ctx.stroke();
                // Crisp incandescent white-gold tip core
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
            // === HOUDINI / PBR 4-STATE COMMAND REACTOR CORE (CYAN / ORANGE / RED / MELTDOWN & RUINS) ===
            const md = state.coreMeltdown || { active: false, elapsed: 0, detonated: false, flash: 0, rings: [] };
            const hp = state.coreHp;
            const halfHp = Math.floor((state.maxCoreHp || 20) * 0.5); // 10
            const tier = md.detonated ? "ruined" : hp <= 3 ? "red" : hp <= halfHp ? "orange" : "cyan";

            // Destabilization pre-detonation jitter on the core dome itself!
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

              // 1. Pixel-registered 16-frame curling plasma strictly behind the dome's armored ribs!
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

              // 2. Dynamic PBR metallic specular rim-bounce lighting matching core color tier!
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

              // 3. Upward Volumetric Ionized Crown Plume matching state color (cyan -> orange -> crimson/white overload!)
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

              // 3b. Destabilization overload volumetric god-rays bursting out of the dome before detonation!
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

            // 4. Dark Battle Damage Smoke (rising from cracked armor in Orange/Red & blown-out Ruined crater!)
            if (state.coreSmoke && state.coreSmoke.length > 0) {
              ctx.save();
              for (const sm of state.coreSmoke) {
                const a = Math.sin(sm.progress * Math.PI) * (sm.opacity || 0.42);
                if (a <= 0.005) continue;
                const g = ctx.createRadialGradient(sm.x, sm.y, 2, sm.x, sm.y, sm.r);
                g.addColorStop(0, `rgba(18, 16, 18, ${a})`);
                g.addColorStop(0.55, `rgba(34, 30, 32, ${a * 0.62})`);
                g.addColorStop(1, "rgba(20, 18, 22, 0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // 5. Soft Rising Ionized Wisps (tinted by active core state!)
            if (state.coreWisps && state.coreWisps.length > 0 && tier !== "ruined") {
              const wRgb =
                tier === "red" ? ["255, 95, 70", "210, 35, 25"] : tier === "orange" ? ["255, 175, 75", "215, 95, 22"] : ["115, 230, 255", "38, 145, 235"];
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              for (const ws of state.coreWisps) {
                const a = Math.sin(ws.progress * Math.PI) * 0.14;
                if (a <= 0.005) continue;
                const g = ctx.createRadialGradient(ws.x, ws.y, 1, ws.x, ws.y, ws.r);
                g.addColorStop(0, `rgba(${wRgb[0]}, ${a})`);
                g.addColorStop(0.55, `rgba(${wRgb[1]}, ${a * 0.52})`);
                g.addColorStop(1, "rgba(18, 40, 80, 0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(ws.x, ws.y, ws.r, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // 6. Crisp Electric Micro-Arcs crackling across the top reactor crown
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

            // 7. 60 FPS Rising Ionized / Overload / Crater Sparks (motion-blurred streaks)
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

            // 8. Thermonuclear 2:1 Detonation Shockwave Rings expanding from the destroyed core!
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

    // Modular Towers (Plasma, Rotary Vulcan, Tesla Coil, Gauss Railgun!)
    for (const tower of state.towers) {
      const baseImg = this.images.plasma_base;
      const baseFrontImg = this.images.plasma_base_front;
      const isVulcan = tower.type === "vulcan";
      const isTesla = tower.type === "tesla";
      const isGauss = tower.type === "gauss";
      const animImg = isVulcan
        ? (tower.level >= 2 ? this.images.vulcan_lv2_anim : this.images.vulcan_lv1_anim)
        : isTesla
          ? (tower.level >= 2 ? this.images.tesla_lv2_anim : this.images.tesla_lv1_anim)
          : isGauss
            ? (tower.level >= 2 ? this.images.gauss_lv2_anim : this.images.gauss_lv1_anim)
            : (tower.level >= 2 ? this.images.plasma_lv2_anim : this.images.plasma_lv1_anim);
      const dp = tower.deployProgress !== undefined ? tower.deployProgress : 1;
      const extraY = this.getTowerLevitationY(tower, nowSec);
      const tf = this.computeTowerTransform(tower.padRx || 74, tower.x, tower.y, tower.level, tower.dir8, extraY);

      yList.push({
        sortY: tower.y,
        draw: () => {
          // 1. Основа (Stationary radial bunker collar with soft silhouette contact shadow)
          if (baseImg) {
            ctx.save();
            ctx.shadowColor = "rgba(2, 5, 10, 0.72)";
            ctx.shadowBlur = 10;
            ctx.shadowOffsetX = 6;
            ctx.shadowOffsetY = 5;
            ctx.drawImage(baseImg, tf.bx, tf.by, tf.bw, tf.bh);
            ctx.restore();
          }

          // 1b. Magnetic Levitation Field Glow inside the circular bunker shaft (color-keyed per tower!)
          const sockCx = tf.bx + tf.bw * 0.5;
          const sockCy = tf.by + 98 * tf.bsc * tf.bsy;
          const magPulse = 0.78 + 0.22 * Math.sin(nowSec * 4.5 + (tower.levPhase || 0));
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const mg = ctx.createRadialGradient(sockCx, sockCy, 4 * tf.bsc, sockCx, sockCy, 52 * tf.bsc);
          if (isVulcan) {
            mg.addColorStop(0, `rgba(255, 200, 110, ${0.38 * magPulse})`);
            mg.addColorStop(0.55, `rgba(230, 140, 45, ${0.20 * magPulse})`);
            mg.addColorStop(1, "rgba(180, 90, 20, 0)");
          } else if (isTesla) {
            mg.addColorStop(0, `rgba(110, 235, 255, ${0.46 * magPulse})`);
            mg.addColorStop(0.55, `rgba(38, 165, 255, ${0.24 * magPulse})`);
            mg.addColorStop(1, "rgba(20, 90, 220, 0)");
          } else if (isGauss) {
            mg.addColorStop(0, `rgba(195, 165, 255, ${0.44 * magPulse})`);
            mg.addColorStop(0.55, `rgba(120, 85, 255, ${0.22 * magPulse})`);
            mg.addColorStop(1, "rgba(65, 40, 200, 0)");
          } else {
            mg.addColorStop(0, `rgba(110, 255, 205, ${0.42 * magPulse})`);
            mg.addColorStop(0.55, `rgba(38, 225, 165, ${0.22 * magPulse})`);
            mg.addColorStop(1, "rgba(20, 180, 120, 0)");
          }
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(sockCx, sockCy, 52 * tf.bsc, 26 * tf.bsc * tf.bsy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 2. Сама башня (Rises out of the shaft on deploy, then floats smoothly on magnetic levitation!)
          if (animImg) {
            ctx.save();
            if (isTesla) {
              const tm = tower.level >= 2 ? this.teslaMeta.lv2 : this.teslaMeta.lv1;
              const animFrame = Math.min(11, tower.animFrame || 0);
              const tDrawY = tf.socketY - (tm.pivotY - 18) * tf.tsc + extraY * tf.tsc;
              const tDrawH = tm.fh * tf.tsc;
              if (dp < 0.99) {
                ctx.beginPath();
                ctx.rect(tf.tx - 40, tDrawY - 40, tf.tw + 80, (tf.by + 118 * tf.bsc * tf.bsy) - (tDrawY - 40));
                ctx.clip();
              }
              ctx.shadowColor = "rgba(2, 5, 10, 0.58)";
              ctx.shadowBlur = 8;
              ctx.shadowOffsetX = 5;
              ctx.shadowOffsetY = 7;
              ctx.drawImage(animImg, 0, animFrame * tm.fh, tm.fw, tm.fh, tf.tx, tDrawY, tf.tw, tDrawH);

              // Live electric corona sparks & crackling micro-arcs around the Tesla discharge orb!
              if (dp >= 0.8) {
                const orbX = tf.tx + tm.orbX * tf.tsc;
                const orbY = tDrawY + tm.orbY * tf.tsc;
                const chargeBoost = tower.charging ? 0.55 + (tower.chargeElapsed / 0.24) * 1.15 : (tower.fireGlow || 0) * 0.9;
                const coronaAlpha = 0.28 + chargeBoost * 0.55;
                ctx.shadowBlur = 0;
                ctx.globalCompositeOperation = "lighter";
                const cg = ctx.createRadialGradient(orbX, orbY, 2, orbX, orbY, (22 + chargeBoost * 24) * tf.tsc);
                cg.addColorStop(0, `rgba(235, 252, 255, ${Math.min(0.95, coronaAlpha)})`);
                cg.addColorStop(0.45, `rgba(75, 215, 255, ${Math.min(0.7, coronaAlpha * 0.65)})`);
                cg.addColorStop(1, "rgba(20, 120, 255, 0)");
                ctx.fillStyle = cg;
                ctx.beginPath();
                ctx.arc(orbX, orbY, (22 + chargeBoost * 24) * tf.tsc, 0, Math.PI * 2);
                ctx.fill();

                // Crackling procedural corona tendrils around the orb & top insulator ring!
                const arcCount = tower.charging ? (tower.level >= 2 ? 4 : 3) : 1;
                const tickSeed = Math.floor(nowSec * 22) + tower.id * 17;
                for (let aIdx = 0; aIdx < arcCount; aIdx++) {
                  const s = Math.sin(tickSeed * 12.9898 + aIdx * 78.233) * 43758.5453;
                  const r0 = s - Math.floor(s);
                  const ang = r0 * Math.PI * 2;
                  const len = (14 + chargeBoost * 22 + (tower.level >= 2 ? 8 : 0)) * tf.tsc;
                  const ex = orbX + Math.cos(ang) * len;
                  const ey = orbY + Math.sin(ang) * len * 0.72 + (tower.charging ? 10 * tf.tsc : 0);
                  const mx = (orbX + ex) * 0.5 + (Math.cos(ang + 1.57) * (r0 - 0.5) * 14 * tf.tsc);
                  const my = (orbY + ey) * 0.5 + (Math.sin(ang + 1.57) * (r0 - 0.5) * 14 * tf.tsc);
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
              ctx.shadowColor = "rgba(2, 5, 10, 0.58)";
              ctx.shadowBlur = 8;
              ctx.shadowOffsetX = 5;
              ctx.shadowOffsetY = 7;
              ctx.drawImage(
                animImg,
                tower.dir8 * 320,
                animFrame * 320,
                320,
                320,
                tf.tx,
                tf.ty,
                tf.tw,
                tf.tw
              );
            }
            ctx.restore();
          }

          // 2b. Front lip of the circular bunker shaft drawn OVER the turret while emerging from below!
          if (baseFrontImg && dp < 0.92) {
            ctx.drawImage(baseFrontImg, tf.bx, tf.by, tf.bw, tf.bh);
          }

          // 3. Residual Thermal Barrel Glow while cooling down after firing!
          if (animImg && !isTesla && tower.heat > 0.12) {
            const heatRow = isVulcan ? 2 : isGauss ? 5 : 4;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = Math.min(0.32, tower.heat * 0.28);
            ctx.drawImage(animImg, tower.dir8 * 320, heatRow * 320, 320, 320, tf.tx, tf.ty, tf.tw, tf.tw);
            ctx.restore();
          }

          // 4. Red Alert 2 Veterancy Rank Chevrons / Elite Star Badge (only when RANK toggle is enabled!)
          if (state.veterancyEnabled) {
            const rankInfo = getTowerRank(tower.kills || 0);
            if (rankInfo.rank > 0) {
              this.drawVeterancyBadge(ctx, tower.x + 52, tower.y + 18, rankInfo.rank);
            }
          }
        }
      });
    }

    // Active Enemies (Smooth Sub-Frame Crossfaded PBR Units with Ground-Locked Shadows!)
    for (const enemy of state.enemies) {
      const eImg = this.images["enemy_" + enemy.type];
      if (!eImg) continue;
      const meta = this.enemyMeta[enemy.type] || { cols: 8, rows: 1 };
      yList.push({
        sortY: enemy.y,
        draw: () => {
          const fw = eImg.width / meta.cols;
          const fh = eImg.height / meta.rows;
          const phase = enemy.walkPhase || 0;
          const fA = meta.rows > 1 ? Math.floor(phase) % meta.rows : 0;
          const fB = meta.rows > 1 ? (fA + 1) % meta.rows : 0;
          const frac = meta.rows > 1 ? phase - Math.floor(phase) : 0;
          const emerge = Math.min(1.0, Math.max(0.0, enemy.dist / 28.0));
          const esc = 0.78 + 0.22 * emerge;
          const dw = fw * enemy.scale * esc;
          const dh = fh * enemy.scale * esc;

          ctx.save();
          ctx.globalAlpha = emerge;

          if (enemy.slowTimer > 0) {
            // Electric-blue Tesla electro-shock slow ring!
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.strokeStyle = "rgba(85, 225, 255, 0.88)";
            ctx.lineWidth = 2.6;
            const ringY = enemy.type === "siege_behemoth" ? enemy.y - 22 : enemy.y - 6;
            ctx.beginPath();
            ctx.ellipse(enemy.x, ringY, enemy.radius * 1.08, enemy.radius * ISO_Y_RATIO, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          const dx = enemy.x - dw / 2;
          const dy = enemy.y - dh * 0.84;

          // Siege Tank has its own true track-hugging contact shadow baked directly into its sprite (NO mismatched oval!);
          // Spider & Mech use tight contact shadows under feet.
          if (enemy.type !== "siege_behemoth") {
            ctx.save();
            const shRx = enemy.type === "assault_mech" ? 26 : 22;
            const shRy = shRx * ISO_Y_RATIO;
            const shY = enemy.type === "assault_mech" ? enemy.y - 6 : enemy.y - 9;
            const aoGrad = ctx.createRadialGradient(enemy.x + 4, shY + 2, 3, enemy.x + 4, shY + 2, shRx * 1.12);
            aoGrad.addColorStop(0, "rgba(2, 4, 9, 0.65)");
            aoGrad.addColorStop(0.62, "rgba(2, 4, 9, 0.30)");
            aoGrad.addColorStop(1, "rgba(2, 4, 9, 0)");
            ctx.fillStyle = aoGrad;
            ctx.beginPath();
            ctx.ellipse(enemy.x + 4, shY + 2, shRx * 1.12, shRy * 1.08, 0.08, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Crisp single-frame PBR sprite render (ZERO ghosting / ZERO double-leg crossfade!)
          ctx.drawImage(eImg, enemy.dir8 * fw, fA * fh, fw, fh, dx, dy, dw, dh);

          if (enemy.hitFlash > 0) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = Math.min(0.45, enemy.hitFlash * 3.5) * emerge;
            ctx.drawImage(eImg, enemy.dir8 * fw, fA * fh, fw, fh, dx, dy, dw, dh);
            ctx.restore();
          }
          ctx.restore();
          if (emerge > 0.65) this.renderEnemyHpBar(ctx, enemy, dh * 0.84);
        }
      });
    }

    yList.sort((a, b) => a.sortY - b.sortY);
    for (const item of yList) item.draw();

    // 4. LAYER 4: Conical Barrel Muzzle Plasma Plumes, Streaming Plasma Slugs & Splashes
    this.renderPlasmaVfx(ctx, state, nowSec);

    // 5. LAYER 5: Volumetric 3D-feel Atmosphere (Ground Fog, Vent Steam, Cooling Barrel Smoke, Dust Motes & Moonlight Shafts)
    this.renderAtmosphere(ctx, state, nowSec);

    ctx.restore();

    // Full-screen thermonuclear detonation flash overlay when the Command Core explodes!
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

  renderLoading(ctx) {
    ctx.fillStyle = "#080c14";
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
    ctx.fillStyle = "#2effb2";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`ЗАГРУЗКА ПЛАЗМЕННОГО МОДУЛЯ... ${Math.round(this.loadProgress * 100)}%`, VIRTUAL_W / 2, VIRTUAL_H / 2);
  }

  renderMountingPads(ctx, state, nowSec) {
    const towerByPad = new Map(state.towers.map((t) => [t.padId, t]));
    const idleImg = this.images.pad_idle;
    const actImg = this.images.pad_active;
    if (!idleImg || !actImg) return;

    const hoverPulse = 0.55 + 0.25 * Math.sin(nowSec * 5.0);

    for (const pad of BUILD_PADS) {
      const tower = towerByPad.get(pad.id) || null;
      const isSelected = state.selectedPadId === pad.id;
      const isHovered = state.hoveredPadId === pad.id;
      const tf = this.computeTowerTransform(pad.rx, pad.x, pad.y);
      const pw = 320 * tf.psc;
      const ph = 200 * tf.psc;
      const px = pad.x - pw / 2;
      const py = pad.y - ph / 2;

      // Soft silhouette-exact octagonal contact shadow (no mismatched oval!)
      if (tower) {
        // Powered-up Emerald Plasma Mounting Pad!
        ctx.save();
        ctx.shadowColor = "rgba(2, 5, 10, 0.72)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 5;
        ctx.shadowOffsetY = 5;
        ctx.drawImage(actImg, px, py, pw, ph);
        ctx.restore();
        if (tower.level >= 2 || isSelected || isHovered || tower.fireGlow > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha =
            (tower.level >= 2 ? 0.22 : 0.0) +
            (isSelected ? 0.28 : isHovered ? 0.16 : 0.0) +
            (tower.fireGlow || 0) * 0.35;
          ctx.drawImage(actImg, px, py, pw, ph);
          ctx.restore();
        }
      } else {
        // Dormant Mounting Pad (crossfades emerald LEDs smoothly on hover/selection!)
        ctx.save();
        ctx.shadowColor = "rgba(2, 5, 10, 0.72)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 5;
        ctx.shadowOffsetY = 5;
        ctx.drawImage(idleImg, px, py, pw, ph);
        ctx.restore();
        if (isSelected || isHovered || state.previewBuildType) {
          ctx.save();
          ctx.globalAlpha = isSelected ? 0.85 : hoverPulse * 0.7;
          ctx.drawImage(actImg, px, py, pw, ph);
          ctx.restore();
        }
      }
    }
  }

  renderGroundDecalsAndRange(ctx, state, nowSec = 0) {
    // Dynamic Volumetric Fiery Ground Light Spill cast SE from the Warp Portal onto the steel deck & road!
    const wp = WORLD_PROPS.find((p) => p.key === "warp_portal");
    if (wp) {
      const flk = 0.85 + 0.15 * Math.sin(nowSec * 9.3) + 0.07 * Math.sin(nowSec * 23.1);
      const pulse = Math.min(1.0, state.portalPulse || 0);
      const spillAlpha = Math.min(0.46, (0.24 + pulse * 0.18) * flk);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(wp.x + 56, wp.y + 10);
      ctx.rotate(0.4636); // Exact 2:1 SE road axis (+26.57 deg)!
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

    // Dynamic Volumetric 4-State Ground Light Spill cast around the Command Reactor Core!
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

    // Road dust puffs kicked up by enemy feet/treads + dark diesel exhaust from Siege Tanks!
    if (state.enemyDust && state.enemyDust.length > 0) {
      ctx.save();
      for (const ed of state.enemyDust) {
        const a = Math.sin(ed.progress * Math.PI) * ed.opacity;
        if (a <= 0.005) continue;
        const g = ctx.createRadialGradient(ed.x, ed.y, 1, ed.x, ed.y, ed.r);
        if (ed.exhaust) {
          g.addColorStop(0, `rgba(28, 26, 30, ${a})`);
          g.addColorStop(0.6, `rgba(45, 42, 48, ${a * 0.55})`);
          g.addColorStop(1, "rgba(25, 25, 30, 0)");
        } else {
          g.addColorStop(0, `rgba(135, 125, 112, ${a})`);
          g.addColorStop(0.6, `rgba(95, 88, 78, ${a * 0.5})`);
          g.addColorStop(1, "rgba(70, 65, 58, 0)");
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ed.x, ed.y, ed.r, 0, Math.PI * 2);
        ctx.fill();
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

    if (state.selectedPadId !== null) {
      const pad = BUILD_PADS.find((p) => p.id === state.selectedPadId);
      const tower = state.towers.find((t) => t.padId === state.selectedPadId);
      const def = TOWER_DEFS.plasma;
      const r = tower ? def.levels[tower.level - 1].range : def.levels[0].range;
      if (pad) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y, r, r * ISO_Y_RATIO, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(46, 255, 178, 0.05)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(46, 255, 178, 0.65)";
        ctx.setLineDash([10, 7]);
        ctx.stroke();
        ctx.restore();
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

    if (ARCHWAY) {
      const roadMidX = (ARCHWAY.leftFootX + ARCHWAY.rightFootX) / 2 + 12;
      const roadMidY = (ARCHWAY.leftFootY + ARCHWAY.rightFootY) / 2 - 6;
      ctx.save();
      ctx.translate(roadMidX, roadMidY);
      ctx.rotate(0.49);
      const rg = ctx.createRadialGradient(0, 0, 12, 0, 0, 82);
      rg.addColorStop(0, "rgba(4, 7, 14, 0.36)");
      rg.addColorStop(1, "rgba(4, 7, 14, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 82, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const [fx, fy] of [
        [ARCHWAY.leftFootX, ARCHWAY.leftFootY],
        [ARCHWAY.rightFootX, ARCHWAY.rightFootY]
      ]) {
        const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 24);
        g.addColorStop(0, "rgba(0, 0, 0, 0.5)");
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(fx, fy + 2, 24, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    for (const e of state.enemies) {
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 2, e.radius * 1.15, e.radius * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawVeterancyBadge(ctx, cx, cy, rank) {
    ctx.save();
    ctx.translate(cx, cy);

    // Compact dark armored shoulder-patch backing
    ctx.fillStyle = "rgba(8, 12, 18, 0.86)";
    ctx.strokeStyle = rank === 3 ? "rgba(255, 95, 110, 0.85)" : rank === 2 ? "rgba(255, 212, 96, 0.85)" : "rgba(215, 228, 245, 0.78)";
    ctx.lineWidth = 1.4;
    const bh = rank === 3 ? 28 : rank === 2 ? 22 : 17;
    ctx.beginPath();
    ctx.roundRect(-12, -bh / 2, 24, bh, 4);
    ctx.fill();
    ctx.stroke();

    // Draw 1, 2, or 3 crisp upward RA2 chevrons!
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

    // Rank 3 (Elite): crisp crimson-gold star above the 3 chevrons!
    if (rank >= 3) {
      ctx.fillStyle = "#ff5264";
      ctx.shadowColor = "rgba(255, 80, 96, 0.9)";
      ctx.shadowBlur = 6;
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

  renderEnemyHpBar(ctx, enemy, spriteH) {
    if (enemy.hp >= enemy.maxHp && enemy.type === "scout_drone") return;
    const bw = enemy.type === "siege_behemoth" ? 72 : enemy.type === "assault_mech" ? 50 : 36;
    const bh = enemy.type === "siege_behemoth" ? 7 : 5;
    const bx = enemy.x - bw / 2;
    const by = enemy.y - spriteH * 0.92 - 10;
    const pct = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

    ctx.save();
    ctx.fillStyle = "rgba(6, 10, 18, 0.82)";
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = pct > 0.5 ? "#2effb2" : pct > 0.25 ? "#ffb000" : "#ff3b4e";
    ctx.fillRect(bx, by, bw * pct, bh);
    ctx.restore();
  }

  renderPlasmaVfx(ctx, state, nowSec = 0) {
    // 0a. Rotary Vulcan Kinetic Tracers (hot amber-white supersonic rounds!)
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

    // 0b. Rotary Vulcan Starburst Muzzle Flashes
    if (state.vulcanFlashes && state.vulcanFlashes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const vf of state.vulcanFlashes) {
        const a = Math.max(0, 1 - vf.progress);
        const r = (14 + vf.progress * 10) * (vf.scale || 1);
        ctx.save();
        ctx.translate(vf.x, vf.y);
        ctx.rotate(vf.angle);
        const g = ctx.createRadialGradient(4, 0, 1, 8, 0, r * 1.45);
        g.addColorStop(0, `rgba(255, 252, 225, ${a * 0.95})`);
        g.addColorStop(0.4, `rgba(255, 175, 50, ${a * 0.65})`);
        g.addColorStop(1, "rgba(255, 95, 15, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(8, 0, r * 1.5, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 0c. Armor-Matrix Impact Sparks (Bright Gold/Cyan Crit vs Dull Grey Ricochet!)
    if (state.hitSparks && state.hitSparks.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const sp of state.hitSparks) {
        ctx.strokeStyle = sp.ricochet
          ? `rgba(175, 190, 205, ${sp.alpha * 0.72})`
          : sp.strong
            ? `rgba(255, 220, 110, ${sp.alpha * 0.95})`
            : `rgba(255, 180, 95, ${sp.alpha * 0.75})`;
        ctx.lineWidth = sp.strong ? 2.1 : 1.4;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 0d. Cinematic Branching Tesla Chain Lightning Bolts (3-Layer Additive Electric Arcs + Sub-Branches!)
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

        // Layer 1: Wide electric blue outer glow
        ctx.strokeStyle = `rgba(32, 138, 255, ${a * 0.45})`;
        ctx.lineWidth = (bolt.hop === 0 ? 14 : 10) * (0.7 + 0.3 * fade);
        strokePolyline(mainPts);

        // Layer 2: Crisp cyan ionized plasma channel
        ctx.strokeStyle = `rgba(110, 235, 255, ${a * 0.88})`;
        ctx.lineWidth = (bolt.hop === 0 ? 4.8 : 3.6);
        strokePolyline(mainPts);

        // Layer 3: Blinding white-cyan hot core filament
        ctx.strokeStyle = `rgba(245, 252, 255, ${a * 0.98})`;
        ctx.lineWidth = (bolt.hop === 0 ? 1.9 : 1.4);
        strokePolyline(mainPts);

        // Fractal forked sub-branches springing off mid-bolt nodes!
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

        // Electric impact flash halo on the struck enemy!
        const fg = ctx.createRadialGradient(bolt.x1, bolt.y1, 2, bolt.x1, bolt.y1, 34 * (0.6 + 0.5 * fade));
        fg.addColorStop(0, `rgba(245, 253, 255, ${a * 0.92})`);
        fg.addColorStop(0.45, `rgba(75, 215, 255, ${a * 0.55})`);
        fg.addColorStop(1, "rgba(25, 110, 255, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(bolt.x1, bolt.y1, 34 * (0.6 + 0.5 * fade), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 0e. Hypersonic Gauss Railgun Beams + Expanding Mach Shockwave Rings!
    if (state.gaussBeams && state.gaussBeams.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const gb of state.gaussBeams) {
        const a = Math.pow(Math.max(0, 1 - gb.progress), 1.35);
        const dx = gb.x1 - gb.x0, dy = gb.y1 - gb.y0;
        const ang = Math.atan2(dy, dx);
        const dist = Math.hypot(dx, dy);

        // Outer violet electromagnetic ionization wake
        ctx.strokeStyle = `rgba(145, 95, 255, ${a * 0.55})`;
        ctx.lineWidth = 14 * (0.45 + 0.55 * a);
        ctx.beginPath();
        ctx.moveTo(gb.x0, gb.y0);
        ctx.lineTo(gb.x1, gb.y1);
        ctx.stroke();

        // Mid indigo-cyan plasma rail beam
        ctx.strokeStyle = `rgba(195, 175, 255, ${a * 0.88})`;
        ctx.lineWidth = 5.2 * (0.5 + 0.5 * a);
        ctx.beginPath();
        ctx.moveTo(gb.x0, gb.y0);
        ctx.lineTo(gb.x1, gb.y1);
        ctx.stroke();

        // Blinding white core slug path
        ctx.strokeStyle = `rgba(252, 248, 255, ${a * 0.98})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(gb.x0, gb.y0);
        ctx.lineTo(gb.x1, gb.y1);
        ctx.stroke();

        // Expanding Mach shockwave rings spaced along the hypersonic trajectory!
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

    // 1. Continuous additive emerald-aquamarine slipstream ribbon behind every flying plasma slug!
    for (const p of state.projectiles) {
      if (p.history && p.history.length >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        for (let i = 1; i < p.history.length; i++) {
          const u = i / p.history.length; // 0 (oldest tail) -> 1 (right behind slug)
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

    // Soft detached ionized plasma micro-droplets lingering in the wake
    for (const tr of state.plasmaTrails) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(46, 255, 178, ${tr.alpha * 0.36})`;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 16-Frame Directional Supersonic Conical Barrel Muzzle Plasma Exhaust (4x4 of 220x140, bore anchor at (26, 70))!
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
        ctx.drawImage(
          plumeAtlas,
          col * 220,
          row * 140,
          220,
          140,
          -26 * sc,
          -70 * sc,
          220 * sc,
          140 * sc
        );
        ctx.restore();
      }
    }

    // 3. 12-Frame Seamless Boiling Hollow-Vortex Liquid-Plasma Teardrop Slugs (3x4 of 220x100, head at (164, 50))!
    const slugAtlas = this.images.plasma_slug_12f;
    for (const p of state.projectiles) {
      const emerge = Math.min(1.0, 0.45 + (p.age || 0) / 0.055 * 0.55);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      if (slugAtlas) {
        const fIdx = (Math.floor((nowSec * 36) + (p.animPhase || 0)) % 12 + 12) % 12;
        const col = fIdx % 3;
        const row = (fIdx / 3) | 0;
        const sc = 0.54 * emerge;
        ctx.drawImage(
          slugAtlas,
          col * 220,
          row * 100,
          220,
          100,
          -164 * sc,
          -50 * sc,
          220 * sc,
          100 * sc
        );
      } else {
        ctx.fillStyle = "#2effb2";
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Emerald AoE shockwave rings
    for (const ring of state.shockwaves) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(46, 255, 178, ${ring.alpha * 0.85})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r, ring.r * ISO_Y_RATIO, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. 16-Frame Emerald Liquid-Plasma Impact Splash (4x4 of 256x256) + 4-Frame Chassis Explosion on kill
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

    // 6. Floating credit / status popups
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
    // TRUE 2.5D LOW-ALTITUDE VOLUMETRIC GROUND FOG — drawn UNDER towers, enemies, portal & core
    // so every 3D structure physically rises OUT of the drifting canyon mist!
    const fogImg = this.images.volumetric_fog;
    if (fogImg) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // Layer 1 (Ground-hugging FBM tendrils drifting SE under structures)
      const sz1 = 768;
      const ox1 = (nowSec * 22) % sz1;
      const oy1 = (nowSec * 11) % sz1;
      ctx.globalAlpha = 0.18;
      for (let x = -sz1; x < VIRTUAL_W + sz1; x += sz1) {
        for (let y = -sz1; y < VIRTUAL_H + sz1; y += sz1) {
          ctx.drawImage(fogImg, x + ox1, y + oy1, sz1, sz1);
        }
      }
      ctx.restore();
    }

    // Industrial Deck Vent Steam Wisps (rising from the map's metallic floor grates under units!)
    if (this.puffTex && state.ventSteam && state.ventSteam.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const vs of state.ventSteam) {
        const a = Math.sin(vs.progress * Math.PI) * vs.opacity * 1.55;
        if (a <= 0.005) continue;
        ctx.save();
        ctx.translate(vs.x, vs.y);
        ctx.rotate(vs.rot);
        ctx.globalAlpha = Math.min(0.65, a);
        const d = vs.r * 2.2;
        ctx.drawImage(this.puffTex, -vs.r * 1.1, -vs.r * 1.1, d, d);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  renderAtmosphere(ctx, state, nowSec) {
    // 1. Volumetric Rolling FBM Mist Layers drifting OVER towers, enemies & cliffs (enveloping 3D silhouettes!)
    const fogImg = this.images.volumetric_fog;
    if (fogImg) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // Mid-altitude billowing layer sweeping directly across turrets & units
      const sz2 = 920;
      const ox2 = (nowSec * 34 + 310) % sz2;
      const oy2 = (nowSec * 15 + 180) % sz2;
      ctx.globalAlpha = 0.26;
      for (let x = -sz2; x < VIRTUAL_W + sz2; x += sz2) {
        for (let y = -sz2; y < VIRTUAL_H + sz2; y += sz2) {
          ctx.drawImage(fogImg, x + ox2, y + oy2, sz2, sz2);
        }
      }

      // High-altitude fast wispy veil for 3D parallax depth
      const sz3 = 1220;
      const ox3 = (nowSec * 52 + 520) % sz3;
      const oy3 = (nowSec * 22 + 90) % sz3;
      ctx.globalAlpha = 0.18;
      for (let x = -sz3; x < VIRTUAL_W + sz3; x += sz3) {
        for (let y = -sz3; y < VIRTUAL_H + sz3; y += sz3) {
          ctx.drawImage(fogImg, x + ox3, y + oy3, sz3, sz3);
        }
      }
      ctx.restore();
    }

    // 2. Subtle Diagonal Moonlight Volumetric Shafts (top-left -> bottom-right, breathing gently)
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const shafts = [
      { x: 340, w: 300, phase: 0.0 },
      { x: 960, w: 360, phase: 2.1 },
      { x: 1480, w: 280, phase: 4.3 }
    ];
    for (const sh of shafts) {
      const breath = 0.032 + 0.018 * Math.sin(nowSec * 0.45 + sh.phase);
      const sx = sh.x + Math.sin(nowSec * 0.2 + sh.phase) * 38;
      const grad = ctx.createLinearGradient(sx, 0, sx + 420, VIRTUAL_H);
      grad.addColorStop(0, `rgba(155, 208, 250, ${breath * 1.4})`);
      grad.addColorStop(0.55, `rgba(110, 165, 225, ${breath * 0.7})`);
      grad.addColorStop(1, "rgba(80, 130, 190, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - sh.w * 0.5, 0);
      ctx.lineTo(sx + sh.w * 0.5, 0);
      ctx.lineTo(sx + sh.w * 0.75 + 420, VIRTUAL_H);
      ctx.lineTo(sx - sh.w * 0.35 + 420, VIRTUAL_H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3. Subtle translucent cooling steam wisps rising softly from fired barrels
    if (this.puffTex && state.barrelSteam && state.barrelSteam.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const bs of state.barrelSteam) {
        const a = Math.sin(bs.progress * Math.PI) * bs.opacity * 0.42;
        if (a <= 0.005) continue;
        ctx.save();
        ctx.translate(bs.x, bs.y);
        ctx.rotate(bs.rot);
        ctx.globalAlpha = Math.min(0.26, a);
        const d = bs.r * 1.8;
        ctx.drawImage(this.puffTex, -bs.r * 0.9, -bs.r * 0.9, d, d);
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Airborne Volcanic Dust Motes & Lit Ash drifting through the canyon air
    if (state.dustMotes && state.dustMotes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const dm of state.dustMotes) {
        const twinkle = 0.55 + 0.45 * Math.sin(nowSec * dm.twinkleSpd + dm.phase);
        const alpha = dm.baseAlpha * twinkle * 1.25;
        const dPortal = Math.hypot(dm.x - 258, dm.y - 290);
        const dCore = Math.hypot(dm.x - 1705, dm.y - 835);
        if (dPortal < 340) {
          ctx.fillStyle = `rgba(255, 155, 95, ${alpha * 1.45})`;
        } else if (dCore < 380) {
          const coreHp = state.coreHp;
          const col = coreHp <= 3 ? "255, 110, 95" : coreHp <= 10 ? "255, 185, 95" : "130, 230, 255";
          ctx.fillStyle = `rgba(${col}, ${alpha * 1.4})`;
        } else {
          ctx.fillStyle = `rgba(195, 222, 248, ${alpha})`;
        }
        ctx.beginPath();
        ctx.arc(dm.x, dm.y, dm.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Subtle Cinematic Depth Vignette framing the volcanic canyon
    ctx.save();
    const vig = ctx.createRadialGradient(VIRTUAL_W * 0.5, VIRTUAL_H * 0.5, VIRTUAL_W * 0.36, VIRTUAL_W * 0.5, VIRTUAL_H * 0.5, VIRTUAL_W * 0.65);
    vig.addColorStop(0, "rgba(4, 8, 15, 0)");
    vig.addColorStop(1, "rgba(4, 8, 15, 0.28)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
    ctx.restore();
  }
}
