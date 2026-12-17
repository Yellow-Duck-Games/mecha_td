// ============================================================================
// SECTOR AEGIS — Iteration 1 Balance Table, 4-Level Towers & 9-Unit Roster
// ============================================================================

export const VIRTUAL_W = 1920;
export const VIRTUAL_H = 1080;
export const ISO_Y_RATIO = 0.50;
export const START_CREDITS = 220;

// Classic 2:1 (Red Alert 2 / Tiberian Sun) dimetric barrel forward unit vectors for 8 directions (N, NE, E, SE, S, SW, W, NW)
export const DIR8_VECS = [
  { x: 0.0, y: -1.0 },
  { x: 0.894, y: -0.447 },
  { x: 1.0, y: 0.0 },
  { x: 0.894, y: 0.447 },
  { x: 0.0, y: 1.0 },
  { x: -0.894, y: 0.447 },
  { x: -1.0, y: 0.0 },
  { x: -0.894, y: -0.447 }
];

// Route A (Main long S-curve — 2893 px)
export const RAW_WAYPOINTS = [
  { x: 285, y: 304 },
  { x: 624, y: 472 },
  { x: 724, y: 472 },
  { x: 1022, y: 322 },
  { x: 1134, y: 322 },
  { x: 1240, y: 376 }, // Fork junction
  { x: 1190, y: 412 },
  { x: 600, y: 714 },
  { x: 600, y: 764 },
  { x: 836, y: 884 },
  { x: 934, y: 884 },
  { x: 1380, y: 672 }, // Merge T-junction
  { x: 1640, y: 798 }  // Command Core entrance
];

// Route B (Right flank bypass past P2 & P3 — 1806 px, unlocks on Wave 4!)
export const RAW_WAYPOINTS_ALT = [
  { x: 285, y: 304 },
  { x: 624, y: 472 },
  { x: 724, y: 472 },
  { x: 1022, y: 322 },
  { x: 1134, y: 322 },
  { x: 1240, y: 376 }, // Fork junction
  { x: 1528, y: 520 }, // Far-right bend
  { x: 1528, y: 580 },
  { x: 1380, y: 672 }, // Merge T-junction
  { x: 1640, y: 798 }  // Command Core entrance
];

function buildSmoothPath(pts, iterations = 2) {
  let curr = pts;
  for (let it = 0; it < iterations; it++) {
    const next = [curr[0]];
    for (let i = 0; i < curr.length - 1; i++) {
      const p0 = curr[i];
      const p1 = curr[i + 1];
      next.push({ x: p0.x * 0.78 + p1.x * 0.22, y: p0.y * 0.78 + p1.y * 0.22 });
      next.push({ x: p0.x * 0.22 + p1.x * 0.78, y: p0.y * 0.22 + p1.y * 0.78 });
    }
    next.push(curr[curr.length - 1]);
    curr = next;
  }
  let totalLen = 0;
  const nodes = [{ x: curr[0].x, y: curr[0].y, dist: 0, dx: 1, dy: 0 }];
  for (let i = 1; i < curr.length; i++) {
    const dx = curr[i].x - curr[i - 1].x;
    const dy = curr[i].y - curr[i - 1].y;
    const seg = Math.hypot(dx, dy);
    totalLen += seg;
    nodes[i - 1].dx = dx / Math.max(seg, 0.001);
    nodes[i - 1].dy = dy / Math.max(seg, 0.001);
    nodes.push({ x: curr[i].x, y: curr[i].y, dist: totalLen, dx: nodes[i - 1].dx, dy: nodes[i - 1].dy });
  }
  return { nodes, totalLen };
}

export const ROAD_PATH = buildSmoothPath(RAW_WAYPOINTS, 2);
export const ROAD_PATH_ALT = buildSmoothPath(RAW_WAYPOINTS_ALT, 2);
export const ROAD_PATHS = [ROAD_PATH, ROAD_PATH_ALT];

// 7 Heroic-Scale 2:1 Mounting Points mathematically centered inside each Variant C road pocket
export const BUILD_PADS = [
  { id: 0, x: 672, y: 305, rx: 88.0, ry: 46.0 },
  { id: 1, x: 885, y: 192, rx: 88.0, ry: 46.0 },
  { id: 2, x: 1320, y: 228, rx: 88.0, ry: 46.0 },
  { id: 3, x: 1520, y: 332, rx: 88.0, ry: 46.0 },
  { id: 4, x: 1210, y: 556, rx: 88.0, ry: 46.0 },
  { id: 5, x: 878, y: 725, rx: 88.0, ry: 46.0 },
  { id: 6, x: 1168, y: 892, rx: 88.0, ry: 46.0 }
];

// Clean Variant C Hero Structures ONLY (6-layer Houdini Portal + 2:1 Command Reactor Core)
export const WORLD_PROPS = [
  { key: "warp_portal", x: 258, y: 308, scaleX: 0.86, scaleY: 0.86, anchorY: 0.88, shRx: 142, shRy: 72 },
  { key: "command_core", x: 1705, y: 875, scaleX: 0.96, scaleY: 0.96, anchorY: 0.68, shRx: 205, shRy: 105 }
];

export const ARCHWAY = null;

// ============================================================================
// WARCRAFT 3 STYLE DAMAGE vs ARMOR MATRIX (4x5 with Special 'Air' & 'Shield' Rules)
// ============================================================================
export const ARMOR_TYPES = {
  light:     { id: "light",     name: "Лёгкая",      short: "Лёгк." },
  medium:    { id: "medium",    name: "Средняя",     short: "Сред." },
  heavy:     { id: "heavy",     name: "Тяжёлая",     short: "Тяж." },
  fortified: { id: "fortified", name: "Укреплённая", short: "Укреп." },
  air:       { id: "air",       name: "Воздух",      short: "Возд." }
};

export const DAMAGE_TYPES = {
  kinetic: { id: "kinetic", name: "Кинетический", short: "Кин.",   strongVs: "Лёгк. • Возд.", weakVs: "Тяж./Укреп." },
  plasma:  { id: "plasma",  name: "Плазменный",   short: "Плазм.", strongVs: "Сред. • Толпа", weakVs: "Не бьёт Возд." },
  arc:     { id: "arc",     name: "Эл.-ток",      short: "Ток",    strongVs: "Тяж. • Щиты",   weakVs: "Лёгк. 60%" },
  siege:   { id: "siege",   name: "Осадный",      short: "Осад.",  strongVs: "Укреп. • Босс", weakVs: "Лёгк. 50%" }
};

export const DAMAGE_MATRIX = {
  kinetic: { light: 1.65, medium: 0.95, heavy: 0.35, fortified: 0.25, air: 1.50 },
  plasma:  { light: 0.85, medium: 1.50, heavy: 0.80, fortified: 0.55, air: 0.00 },
  arc:     { light: 0.55, medium: 0.95, heavy: 1.60, fortified: 0.95, air: 1.35 },
  siege:   { light: 0.45, medium: 0.75, heavy: 1.35, fortified: 1.90, air: 0.00 }
};

export const SHIELD_DAMAGE_MULT = {
  arc: 1.90,
  plasma: 1.15,
  siege: 0.65,
  kinetic: 0.65
};

export function getDamageMultiplier(damageType, armorType, isFlying = false) {
  const row = DAMAGE_MATRIX[damageType];
  if (!row) return 1.0;
  if (isFlying || armorType === "air") return row.air ?? 1.0;
  return row[armorType] ?? 1.0;
}

export const TOWER_ORDER = ["plasma", "vulcan", "tesla", "gauss"];

// Red Alert 2 inspired Tower Veterancy Ranks (Chevrons -> Elite Star)
export const VETERANCY_RANKS = [
  { rank: 0, kills: 0,  name: "Новобранец", short: "",   dmgMult: 1.00, rateMult: 1.00, rangeMult: 1.00, color: "#9eb3cc" },
  { rank: 1, kills: 14, name: "Ветеран",    short: "▲",  dmgMult: 1.09, rateMult: 1.06, rangeMult: 1.03, color: "#e8eef7" },
  { rank: 2, kills: 34, name: "Гвардеец",   short: "▲▲", dmgMult: 1.19, rateMult: 1.12, rangeMult: 1.06, color: "#ffd564" },
  { rank: 3, kills: 68, name: "Элита",      short: "★",  dmgMult: 1.32, rateMult: 1.18, rangeMult: 1.09, color: "#ff5c6c" }
];

export function getTowerRank(kills = 0) {
  let cur = VETERANCY_RANKS[0];
  for (const r of VETERANCY_RANKS) {
    if (kills >= r.kills) cur = r;
  }
  return cur;
}

// ============================================================================
// 4-LEVEL TOWER PROGRESSION ("Fillers Lv2-Lv3" -> "Cactus MK-II Power Spike Lv4")
// visualTier 1 = 1-barrel hull (lv1_anim), visualTier 2 = twin-barrel MK-II hull (lv2_anim)
// ============================================================================
export const TOWER_DEFS = {
  plasma: {
    id: "plasma",
    name: "Плазма",
    fullName: "Плазменная Турель",
    damageType: "plasma",
    canTargetAir: false,
    roleTag: "AoE • Сплэш",
    shortRole: "Мощный плазменный сплэш по скоплениям противников.",
    color: "#2effb2",
    hotkey: "1",
    ready: true,
    levels: [
      { cost: 115, visualTier: 1, barrels: 1, damage: 42, fireRate: 0.88, range: 415, projSpeed: 650, splash: 92,  tag: "База" },
      { cost: 85,  visualTier: 1, barrels: 1, damage: 56, fireRate: 0.92, range: 430, projSpeed: 675, splash: 98,  tag: "Усил. катушки" },
      { cost: 125, visualTier: 1, barrels: 1, damage: 74, fireRate: 0.96, range: 450, projSpeed: 700, splash: 105, tag: "Сжатая плазма" },
      { cost: 250, visualTier: 2, barrels: 2, damage: 58, fireRate: 1.02, range: 475, projSpeed: 730, splash: 118, tag: "MK-II: 2 ствола!" },
      { cost: 190, visualTier: 2, barrels: 2, damage: 72, fireRate: 1.06, range: 490, projSpeed: 755, splash: 124, tag: "Термояд. камера" },
      { cost: 260, visualTier: 2, barrels: 2, damage: 88, fireRate: 1.10, range: 505, projSpeed: 780, splash: 130, tag: "Сверхновая MK-II" }
    ]
  },
  vulcan: {
    id: "vulcan",
    name: "Вулкан",
    fullName: "Роторная Турель «Вулкан»",
    damageType: "kinetic",
    canTargetAir: true,
    roleTag: "Очередь • ПВО",
    shortRole: "Скорострельный шестиствольный пулемёт. Атакует наземные и воздушные цели.",
    color: "#ffbe5c",
    hotkey: "2",
    ready: true,
    levels: [
      { cost: 100, visualTier: 1, barrels: 1, damage: 8.5,  fireRate: 5.50, range: 395, projSpeed: 1350, splash: 0, tag: "База" },
      { cost: 75,  visualTier: 1, barrels: 1, damage: 11.0, fireRate: 5.80, range: 410, projSpeed: 1400, splash: 0, tag: "Форсаж ротора" },
      { cost: 110, visualTier: 1, barrels: 1, damage: 14.0, fireRate: 6.10, range: 430, projSpeed: 1450, splash: 0, tag: "Сердечник AP" },
      { cost: 225, visualTier: 2, barrels: 2, damage: 11.5, fireRate: 6.40, range: 455, projSpeed: 1500, splash: 0, tag: "MK-II: Спаренный!" },
      { cost: 170, visualTier: 2, barrels: 2, damage: 14.5, fireRate: 6.65, range: 470, projSpeed: 1550, splash: 0, tag: "Урановый ротор" },
      { cost: 235, visualTier: 2, barrels: 2, damage: 18.0, fireRate: 6.90, range: 485, projSpeed: 1600, splash: 0, tag: "Шквал MK-II" }
    ]
  },
  tesla: {
    id: "tesla",
    name: "Тесла",
    fullName: "Катушка Тесла",
    damageType: "arc",
    canTargetAir: true,
    roleTag: "Цепь • Слоу • ПВО",
    shortRole: "Цепная молния с электрошок-замедлением. Атакует наземные и воздушные цели.",
    color: "#5eeeff",
    hotkey: "3",
    ready: true,
    levels: [
      { cost: 145, visualTier: 1, barrels: 1, damage: 38,  fireRate: 0.74, range: 385, chains: 3, slowPct: 0.28, slowDur: 1.60, tag: "3 цепи • Слоу 28%" },
      { cost: 100, visualTier: 1, barrels: 1, damage: 50,  fireRate: 0.78, range: 400, chains: 3, slowPct: 0.33, slowDur: 1.80, tag: "3 цепи • Слоу 33%" },
      { cost: 140, visualTier: 1, barrels: 1, damage: 64,  fireRate: 0.82, range: 420, chains: 4, slowPct: 0.38, slowDur: 2.00, tag: "4 цепи • Слоу 38%" },
      { cost: 275, visualTier: 2, barrels: 1, damage: 84,  fireRate: 0.90, range: 445, chains: 5, slowPct: 0.45, slowDur: 2.20, tag: "MK-II: 5 цепей • 45%" },
      { cost: 205, visualTier: 2, barrels: 1, damage: 106, fireRate: 0.94, range: 460, chains: 5, slowPct: 0.48, slowDur: 2.35, tag: "Сверхпроводник" },
      { cost: 280, visualTier: 2, barrels: 1, damage: 132, fireRate: 0.98, range: 475, chains: 6, slowPct: 0.52, slowDur: 2.50, tag: "6 цепей • Слоу 52%" }
    ]
  },
  gauss: {
    id: "gauss",
    name: "Гаусс",
    fullName: "Рельсотрон «Гаусс»",
    damageType: "siege",
    canTargetAir: false,
    roleTag: "Снайпер",
    shortRole: "Дальнобойный осадный рельсотрон с долгой перезарядкой против крупных целей и боссов.",
    color: "#b49dff",
    hotkey: "4",
    ready: true,
    levels: [
      { cost: 180, visualTier: 1, barrels: 1, damage: 112, fireRate: 0.26, range: 580, pierceMax: 1, tag: "База (раз в 3.8с)" },
      { cost: 125, visualTier: 1, barrels: 1, damage: 152, fireRate: 0.28, range: 610, pierceMax: 1, tag: "Конденсаторы" },
      { cost: 170, visualTier: 1, barrels: 1, damage: 202, fireRate: 0.30, range: 645, pierceMax: 1, tag: "Гиперрельс" },
      { cost: 320, visualTier: 2, barrels: 2, damage: 135, fireRate: 0.33, range: 685, pierceMax: 3, tag: "MK-II: Пробив 3 ц.!" },
      { cost: 240, visualTier: 2, barrels: 2, damage: 172, fireRate: 0.35, range: 705, pierceMax: 3, tag: "Магнитный разгон" },
      { cost: 330, visualTier: 2, barrels: 2, damage: 218, fireRate: 0.37, range: 725, pierceMax: 4, tag: "Омега: Пробив 4 ц." }
    ]
  }
};

export function getTowerVisualTier(tower) {
  if (!tower) return 1;
  const def = TOWER_DEFS[tower.type];
  const lvl = def?.levels?.[Math.max(0, (tower.level || 1) - 1)];
  return lvl?.visualTier || (tower.level >= 4 ? 2 : 1);
}

// ============================================================================
// 9 ENEMY ARCHETYPES (Iteration 1: Zero hidden flat armor, transparent matrix!)
// ============================================================================
export const ENEMY_DEFS = {
  swarm_bug: {
    id: "swarm_bug",
    spriteKey: "scout_drone",
    vfxKind: "swarm",
    name: "Рой-камикадзе",
    armorType: "light",
    hp: 48,
    speed: 168,
    armor: 0.0,
    reward: 5,
    coreDmg: 1,
    scale: 0.26,
    radius: 17
  },
  scout_drone: {
    id: "scout_drone",
    spriteKey: "scout_drone",
    name: "Кибер-паук",
    armorType: "light",
    hp: 84,
    speed: 138,
    armor: 0.0,
    reward: 8,
    coreDmg: 1,
    scale: 0.36,
    radius: 22
  },
  sky_drone: {
    id: "sky_drone",
    spriteKey: "scout_drone",
    vfxKind: "air",
    name: "Перехватчик",
    armorType: "air",
    flying: true,
    flyHeight: 54,
    hp: 135,
    speed: 126,
    armor: 0.0,
    reward: 14,
    coreDmg: 1,
    scale: 0.35,
    radius: 22
  },
  assault_mech: {
    id: "assault_mech",
    spriteKey: "assault_mech",
    name: "Штурмовой Мех",
    armorType: "medium",
    hp: 275,
    speed: 86,
    armor: 0.0,
    reward: 16,
    coreDmg: 2,
    scale: 0.46,
    radius: 28
  },
  repair_bot: {
    id: "repair_bot",
    spriteKey: "assault_mech",
    vfxKind: "repair",
    name: "Ремонтный Бот",
    armorType: "medium",
    hp: 240,
    speed: 84,
    armor: 0.0,
    healRadius: 175,
    healPerSec: 24,
    reward: 22,
    coreDmg: 2,
    scale: 0.42,
    radius: 26
  },
  shield_mech: {
    id: "shield_mech",
    spriteKey: "assault_mech",
    vfxKind: "shield",
    name: "Энерго-щитовик",
    armorType: "heavy",
    hp: 320,
    shield: 220,
    shieldRegenDelay: 3.5,
    shieldRegenRate: 45,
    speed: 74,
    armor: 0.0,
    reward: 28,
    coreDmg: 3,
    scale: 0.50,
    radius: 30
  },
  siege_behemoth: {
    id: "siege_behemoth",
    spriteKey: "siege_behemoth",
    name: "Осадный Танк",
    armorType: "heavy",
    hp: 1050,
    speed: 52,
    armor: 0.0,
    reward: 45,
    coreDmg: 4,
    scale: 0.62,
    radius: 40
  },
  tire_walker: {
    id: "tire_walker",
    spriteKey: "tire_walker",
    name: "Шиноход",
    armorType: "fortified",
    hp: 1350,
    speed: 96,
    armor: 0.0,
    reward: 65,
    coreDmg: 4,
    scale: 0.48,
    radius: 30
  },
  boss_colossus: {
    id: "boss_colossus",
    spriteKey: "siege_behemoth",
    vfxKind: "boss",
    isBoss: true,
    slowResist: 0.55,
    name: "Босс «Колосс»",
    armorType: "fortified",
    hp: 4200,
    speed: 40,
    armor: 0.0,
    reward: 180,
    coreDmg: 10,
    scale: 0.86,
    radius: 52
  }
};

// ============================================================================
// 20-WAVE SCHEDULE ("Fillers & Cactuses" — W1-W3 Route A Only, W4 Flank Unlock)
// lane: 0 = Main S-Loop (Route A), 1 = Right Bypass (Route B), "mix" = 2:1 split
// ============================================================================
export const WAVES = [
  // W1: Forgiving Tutorial Wave — teaches basic building & damage feedback without instant loss
  {
    title: "Волна 1 — Разведка периметра",
    lanes: [0],
    groups: [
      { type: "scout_drone", count: 8, interval: 0.80, delay: 0, hpMult: 0.90, lane: 0 }
    ]
  },
  // W2: Filler — introduces Medium armor (Assault Mech)
  {
    title: "Волна 2 — Патруль штурмовиков",
    lanes: [0],
    groups: [
      { type: "scout_drone", count: 10, interval: 0.58, delay: 0, hpMult: 1.00, lane: 0 },
      { type: "assault_mech", count: 2, interval: 1.60, delay: 3.0, hpMult: 0.95, lane: 0 }
    ]
  },
  // W3: Filler — introduces fast Swarm Bugs (AoE / Vulcan food)
  {
    title: "Волна 3 — Натиск роя",
    lanes: [0],
    groups: [
      { type: "swarm_bug", count: 16, interval: 0.32, delay: 0, hpMult: 1.00, lane: 0 },
      { type: "assault_mech", count: 4, interval: 1.25, delay: 2.2, hpMult: 1.00, lane: 0 }
    ]
  },
  // W4: CACTUS #1 — Unlocks Right Flank (Route B) + Armored Infantry Column!
  {
    title: "Волна 4 — Прорыв правого фланга!",
    lanes: [0, 1],
    flankUnlock: true,
    isCactus: true,
    groups: [
      { type: "assault_mech", count: 6, interval: 1.05, delay: 0, hpMult: 1.05, lane: 0 },
      { type: "scout_drone", count: 10, interval: 0.45, delay: 1.5, hpMult: 1.05, lane: 1 },
      { type: "assault_mech", count: 3, interval: 1.20, delay: 4.0, hpMult: 1.05, lane: 1 }
    ]
  },
  // W5: Filler — First Heavy Siege Tank (teaches Heavy armor ricochet vs Vulcan)
  {
    title: "Волна 5 — Первый Осадный Танк",
    lanes: [0, 1],
    groups: [
      { type: "scout_drone", count: 12, interval: 0.48, delay: 0, hpMult: 1.10, lane: "mix" },
      { type: "assault_mech", count: 5, interval: 1.00, delay: 1.8, hpMult: 1.10, lane: 0 },
      { type: "siege_behemoth", count: 1, interval: 3.0, delay: 4.5, hpMult: 1.00, lane: 0 }
    ]
  },
  // W6: Filler — Swarm surge + income before Air/Shield cactus
  {
    title: "Волна 6 — Роевой шторм",
    lanes: [0, 1],
    groups: [
      { type: "swarm_bug", count: 26, interval: 0.24, delay: 0, hpMult: 1.12, lane: "mix" },
      { type: "assault_mech", count: 7, interval: 0.95, delay: 2.0, hpMult: 1.12, lane: 0 }
    ]
  },
  // W7: CACTUS #2 — First Air Squadron + Energy Shield Mechs! (Anti-Plasma skill check)
  {
    title: "Волна 7 — Воздушный налёт и Щиты!",
    lanes: [0, 1],
    isCactus: true,
    groups: [
      { type: "sky_drone", count: 8, interval: 0.68, delay: 0, hpMult: 1.00, lane: 0 },
      { type: "shield_mech", count: 4, interval: 1.45, delay: 1.8, hpMult: 1.00, lane: 0 },
      { type: "sky_drone", count: 4, interval: 0.72, delay: 4.2, hpMult: 1.00, lane: 1 }
    ]
  },
  // W8: Filler — Introduces Repair Bots supporting Assault & Heavy units
  {
    title: "Волна 8 — Ремонтный конвой",
    lanes: [0, 1],
    groups: [
      { type: "assault_mech", count: 8, interval: 0.85, delay: 0, hpMult: 1.18, lane: 0 },
      { type: "repair_bot", count: 3, interval: 1.80, delay: 1.4, hpMult: 1.10, lane: 0 },
      { type: "siege_behemoth", count: 2, interval: 3.00, delay: 3.6, hpMult: 1.12, lane: 0 },
      { type: "swarm_bug", count: 16, interval: 0.28, delay: 2.5, hpMult: 1.18, lane: 1 }
    ]
  },
  // W9: Filler — First Fortified Tire-Walker + Air Harassment
  {
    title: "Волна 9 — Прорыв Шиноходов",
    lanes: [0, 1],
    groups: [
      { type: "tire_walker", count: 2, interval: 2.60, delay: 0, hpMult: 1.00, lane: 0 },
      { type: "shield_mech", count: 5, interval: 1.20, delay: 1.6, hpMult: 1.15, lane: "mix" },
      { type: "sky_drone", count: 10, interval: 0.55, delay: 3.2, hpMult: 1.15, lane: "mix" }
    ]
  },
  // W10: CACTUS #3 — BOSS WAVE (Colossus MK-I + Repair Escort)
  {
    title: "ВОЛНА 10 — БОСС: ОСАДНЫЙ КОЛОСС MK-I!",
    lanes: [0, 1],
    isCactus: true,
    isBoss: true,
    groups: [
      { type: "swarm_bug", count: 20, interval: 0.24, delay: 0, hpMult: 1.25, lane: 1 },
      { type: "boss_colossus", count: 1, interval: 4.0, delay: 1.5, hpMult: 1.00, lane: 0 },
      { type: "repair_bot", count: 3, interval: 1.90, delay: 3.2, hpMult: 1.20, lane: 0 },
      { type: "shield_mech", count: 4, interval: 1.30, delay: 4.8, hpMult: 1.20, lane: 0 }
    ]
  },
  // W11: Filler — Fast Air & Swarm Blitz
  {
    title: "Волна 11 — Небесный рой",
    lanes: [0, 1],
    groups: [
      { type: "sky_drone", count: 16, interval: 0.44, delay: 0, hpMult: 1.28, lane: "mix" },
      { type: "swarm_bug", count: 32, interval: 0.20, delay: 1.5, hpMult: 1.32, lane: "mix" }
    ]
  },
  // W12: Filler — Heavy Shield Phalanx
  {
    title: "Волна 12 — Щитовая фаланга",
    lanes: [0, 1],
    groups: [
      { type: "shield_mech", count: 9, interval: 0.95, delay: 0, hpMult: 1.32, lane: "mix" },
      { type: "siege_behemoth", count: 4, interval: 2.30, delay: 2.4, hpMult: 1.32, lane: 0 },
      { type: "repair_bot", count: 4, interval: 1.60, delay: 3.0, hpMult: 1.30, lane: 0 }
    ]
  },
  // W13: Filler — High-speed Tire-Walker Pack
  {
    title: "Волна 13 — Охота Шиноходов",
    lanes: [0, 1],
    groups: [
      { type: "tire_walker", count: 4, interval: 1.95, delay: 0, hpMult: 1.28, lane: "mix" },
      { type: "scout_drone", count: 26, interval: 0.25, delay: 1.4, hpMult: 1.45, lane: "mix" },
      { type: "assault_mech", count: 10, interval: 0.72, delay: 3.0, hpMult: 1.40, lane: 0 }
    ]
  },
  // W14: Filler — Mechanized Hammer
  {
    title: "Волна 14 — Бронетанковый клин",
    lanes: [0, 1],
    groups: [
      { type: "siege_behemoth", count: 6, interval: 2.00, delay: 0, hpMult: 1.48, lane: 0 },
      { type: "assault_mech", count: 16, interval: 0.60, delay: 1.5, hpMult: 1.52, lane: "mix" },
      { type: "sky_drone", count: 14, interval: 0.45, delay: 3.5, hpMult: 1.48, lane: 1 }
    ]
  },
  // W15: CACTUS #4 — Dual-Lane Combined Arms Assault!
  {
    title: "Волна 15 — Двойной клещевой штурм!",
    lanes: [0, 1],
    isCactus: true,
    groups: [
      { type: "shield_mech", count: 8, interval: 0.85, delay: 0, hpMult: 1.58, lane: 1 },
      { type: "repair_bot", count: 5, interval: 1.30, delay: 1.0, hpMult: 1.55, lane: 1 },
      { type: "siege_behemoth", count: 5, interval: 1.90, delay: 0.5, hpMult: 1.62, lane: 0 },
      { type: "tire_walker", count: 4, interval: 2.00, delay: 3.5, hpMult: 1.52, lane: 0 },
      { type: "sky_drone", count: 18, interval: 0.38, delay: 2.5, hpMult: 1.60, lane: "mix" }
    ]
  },
  // W16: Filler — Kamikaze & Tire-Walker Stampede
  {
    title: "Волна 16 — Лавина Шиноходов",
    lanes: [0, 1],
    groups: [
      { type: "swarm_bug", count: 44, interval: 0.16, delay: 0, hpMult: 1.85, lane: "mix" },
      { type: "tire_walker", count: 6, interval: 1.65, delay: 2.0, hpMult: 1.80, lane: "mix" }
    ]
  },
  // W17: Filler — Air Superiority & Shield Wall
  {
    title: "Волна 17 — Воздушное господство",
    lanes: [0, 1],
    groups: [
      { type: "sky_drone", count: 26, interval: 0.32, delay: 0, hpMult: 1.98, lane: "mix" },
      { type: "shield_mech", count: 12, interval: 0.75, delay: 1.8, hpMult: 1.95, lane: "mix" },
      { type: "repair_bot", count: 6, interval: 1.25, delay: 2.6, hpMult: 1.95, lane: "mix" }
    ]
  },
  // W18: Filler — Heavy Iron Guard
  {
    title: "Волна 18 — Тяжёлая гвардия",
    lanes: [0, 1],
    groups: [
      { type: "siege_behemoth", count: 8, interval: 1.75, delay: 0, hpMult: 2.18, lane: "mix" },
      { type: "assault_mech", count: 22, interval: 0.48, delay: 1.5, hpMult: 2.20, lane: "mix" },
      { type: "tire_walker", count: 5, interval: 1.85, delay: 4.0, hpMult: 2.12, lane: 0 }
    ]
  },
  // W19: Filler — Penultimate Onslaught
  {
    title: "Волна 19 — Предпоследний рубеж",
    lanes: [0, 1],
    groups: [
      { type: "swarm_bug", count: 48, interval: 0.15, delay: 0, hpMult: 2.40, lane: "mix" },
      { type: "sky_drone", count: 24, interval: 0.30, delay: 1.2, hpMult: 2.40, lane: "mix" },
      { type: "shield_mech", count: 12, interval: 0.70, delay: 2.2, hpMult: 2.40, lane: "mix" },
      { type: "siege_behemoth", count: 8, interval: 1.65, delay: 3.2, hpMult: 2.45, lane: 0 }
    ]
  },
  // W20: CACTUS #5 — FINAL BOSS: TWIN OMEGA COLOSSI + FULL COMBINED ARMS!
  {
    title: "ВОЛНА 20 — ФИНАЛЬНЫЙ БОСС: КОЛОСС «ОМЕГА»!",
    lanes: [0, 1],
    isCactus: true,
    isBoss: true,
    groups: [
      { type: "swarm_bug", count: 40, interval: 0.15, delay: 0, hpMult: 2.60, lane: "mix" },
      { type: "boss_colossus", count: 1, interval: 5.0, delay: 1.2, hpMult: 2.70, lane: 0 },
      { type: "repair_bot", count: 6, interval: 1.15, delay: 2.5, hpMult: 2.55, lane: "mix" },
      { type: "shield_mech", count: 10, interval: 0.75, delay: 3.0, hpMult: 2.60, lane: 1 },
      { type: "sky_drone", count: 22, interval: 0.32, delay: 4.0, hpMult: 2.60, lane: "mix" },
      { type: "tire_walker", count: 5, interval: 1.65, delay: 5.5, hpMult: 2.55, lane: "mix" },
      { type: "boss_colossus", count: 1, interval: 5.0, delay: 7.5, hpMult: 2.15, lane: 1 }
    ]
  }
];

// Per-direction turret alignment offsets (in 320x320 turret sprite pixels) — editable live in preview.html!
export const TURRET_OFFSETS_STORAGE_KEY = "aegis_turret_offsets_v2";

export const DEFAULT_TURRET_OFFSETS = {
  base: { dx: -4, dy: 3 },
  anim: { deployRise: 24, levAmp: 3 },
  lv1: [
    { dx: 0, dy: -40 }, // 0: N (0°)
    { dx: 0, dy: -40 }, // 1: NE (45°)
    { dx: 0, dy: -40 }, // 2: E (90°)
    { dx: 0, dy: -40 }, // 3: SE (135°)
    { dx: 0, dy: -40 }, // 4: S (180°)
    { dx: 0, dy: -40 }, // 5: SW (225°)
    { dx: 0, dy: -40 }, // 6: W (270°)
    { dx: 0, dy: -40 }  // 7: NW (315°)
  ],
  lv2: [
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 },
    { dx: 0, dy: -40 }
  ]
};

let _cachedTurretOffsets = null;
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === TURRET_OFFSETS_STORAGE_KEY) _cachedTurretOffsets = null;
  });
}

export function loadTurretOffsets(forceReload = false) {
  if (_cachedTurretOffsets && !forceReload) return _cachedTurretOffsets;
  try {
    const raw = localStorage.getItem(TURRET_OFFSETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.lv1) && parsed.lv1.length === 8 && Array.isArray(parsed.lv2) && parsed.lv2.length === 8) {
        if (!parsed.base) parsed.base = { dx: -4, dy: 3 };
        if (!parsed.anim) parsed.anim = { ...DEFAULT_TURRET_OFFSETS.anim };
        _cachedTurretOffsets = parsed;
        return _cachedTurretOffsets;
      }
    }
  } catch (_) {}
  _cachedTurretOffsets = {
    base: { ...DEFAULT_TURRET_OFFSETS.base },
    anim: { ...DEFAULT_TURRET_OFFSETS.anim },
    lv1: DEFAULT_TURRET_OFFSETS.lv1.map((o) => ({ ...o })),
    lv2: DEFAULT_TURRET_OFFSETS.lv2.map((o) => ({ ...o }))
  };
  return _cachedTurretOffsets;
}

export function getBaseOffset() {
  return loadTurretOffsets().base || { dx: 0, dy: 0 };
}

export function getTurretAnimConfig() {
  return loadTurretOffsets().anim || { deployRise: 28, levAmp: 3 };
}

export function getTurretOffset(visualTier, dir8) {
  const all = loadTurretOffsets();
  const list = visualTier >= 2 ? all.lv2 : all.lv1;
  return list[dir8] || { dx: 0, dy: 0 };
}
