// ============================================================================
// SECTOR AEGIS — Focused Hero Tower Slice: PLASMA CANNON ONLY (Lv1: 1-barrel, Lv2: 2-barrel)
// ============================================================================

export const VIRTUAL_W = 1920;
export const VIRTUAL_H = 1080;
export const ISO_Y_RATIO = 0.50;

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

// Route A (Main long S-curve) — pixel-locked onto Variant C's yellow dashed centerline!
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

// Route B (Right flank bypass past P2 & P3) — pixel-locked onto Variant C's second roadway!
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

// 7 Heroic-Scale 2:1 Mounting Points mathematically centered inside each Variant C road pocket!
export const BUILD_PADS = [
  { id: 0, x: 672, y: 305, rx: 88.0, ry: 46.0 },
  { id: 1, x: 885, y: 192, rx: 88.0, ry: 46.0 },
  { id: 2, x: 1320, y: 228, rx: 88.0, ry: 46.0 },
  { id: 3, x: 1520, y: 332, rx: 88.0, ry: 46.0 },
  { id: 4, x: 1210, y: 556, rx: 88.0, ry: 46.0 },
  { id: 5, x: 878, y: 725, rx: 88.0, ry: 46.0 },
  { id: 6, x: 1168, y: 892, rx: 88.0, ry: 46.0 }
];

// Clean Variant C Hero Structures ONLY (6-layer Houdini Portal + 2:1 Command Reactor Core — zero cluttering pylons!)
export const WORLD_PROPS = [
  { key: "warp_portal", x: 258, y: 308, scaleX: 0.86, scaleY: 0.86, anchorY: 0.88, shRx: 142, shRy: 72 },
  { key: "command_core", x: 1705, y: 875, scaleX: 0.96, scaleY: 0.96, anchorY: 0.68, shRx: 205, shRy: 105 }
];

// Archway disabled in clean Variant C composition
export const ARCHWAY = null;

// ============================================================================
// WARCRAFT 3 STYLE DAMAGE vs ARMOR MATRIX (4x4)
// ============================================================================
export const ARMOR_TYPES = {
  light:     { id: "light",     name: "Лёгкая",      short: "Лёгк." },
  medium:    { id: "medium",    name: "Средняя",     short: "Сред." },
  heavy:     { id: "heavy",     name: "Тяжёлая",     short: "Тяж." },
  fortified: { id: "fortified", name: "Укреплённая", short: "Укреп." }
};

export const DAMAGE_TYPES = {
  kinetic: { id: "kinetic", name: "Кинетический", short: "Кин.",  strongVs: "Лёгк. 165%" },
  plasma:  { id: "plasma",  name: "Плазменный",   short: "Плазм.", strongVs: "Сред. 150%" },
  arc:     { id: "arc",     name: "Эл.-ток",      short: "Ток",   strongVs: "Тяж. 165%" },
  siege:   { id: "siege",   name: "Осадный",      short: "Осад.", strongVs: "Укреп. 185%" }
};

export const DAMAGE_MATRIX = {
  kinetic: { light: 1.65, medium: 0.95, heavy: 0.40, fortified: 0.30 },
  plasma:  { light: 0.80, medium: 1.50, heavy: 0.85, fortified: 0.60 },
  arc:     { light: 0.55, medium: 0.95, heavy: 1.65, fortified: 1.00 },
  siege:   { light: 0.45, medium: 0.75, heavy: 1.35, fortified: 1.85 }
};

export function getDamageMultiplier(damageType, armorType) {
  const row = DAMAGE_MATRIX[damageType];
  if (!row) return 1.0;
  return row[armorType] ?? 1.0;
}

export const TOWER_ORDER = ["plasma", "vulcan", "tesla", "gauss"];

// Red Alert 2 inspired Tower Veterancy Ranks (Chevrons -> Elite Star!)
export const VETERANCY_RANKS = [
  { rank: 0, kills: 0,  name: "Новобранец", short: "",    dmgMult: 1.00, rateMult: 1.00, rangeMult: 1.00, color: "#9eb3cc" },
  { rank: 1, kills: 12, name: "Ветеран",    short: "▲",   dmgMult: 1.09, rateMult: 1.06, rangeMult: 1.03, color: "#e8eef7" },
  { rank: 2, kills: 30, name: "Гвардеец",   short: "▲▲",  dmgMult: 1.19, rateMult: 1.12, rangeMult: 1.06, color: "#ffd564" },
  { rank: 3, kills: 60, name: "Элита",      short: "★",   dmgMult: 1.32, rateMult: 1.18, rangeMult: 1.09, color: "#ff5c6c" }
];

export function getTowerRank(kills = 0) {
  let cur = VETERANCY_RANKS[0];
  for (const r of VETERANCY_RANKS) {
    if (kills >= r.kills) cur = r;
  }
  return cur;
}

export const TOWER_DEFS = {
  plasma: {
    id: "plasma",
    name: "Плазма",
    fullName: "Плазменная Турель",
    damageType: "plasma",
    roleTag: "AoE • Сплэш",
    shortRole: "Мощный AoE-сплэш по группам. Выжигает Среднюю броню (150%), слаба по Укрепл. (60%).",
    color: "#2effb2",
    hotkey: "1",
    ready: true,
    levels: [
      {
        cost: 110,
        barrels: 1,
        damage: 40,
        fireRate: 0.98,
        range: 405,
        projSpeed: 640,
        splash: 88
      },
      {
        cost: 270,
        barrels: 2,
        damage: 42, // 2 parallel AoE slugs = 84 burst splash
        fireRate: 1.18,
        range: 465,
        projSpeed: 700,
        splash: 110
      }
    ]
  },
  vulcan: {
    id: "vulcan",
    name: "Вулкан",
    fullName: "Роторная Турель «Вулкан»",
    damageType: "kinetic",
    roleTag: "Рой • Очередь",
    shortRole: "Сверхбыстрые очереди. Косит Лёгкую броню (165%), рикошетит от Тяжёлой (40%).",
    color: "#ffbe5c",
    hotkey: "2",
    ready: true,
    levels: [
      {
        cost: 100,
        barrels: 1,
        damage: 8.5,
        fireRate: 5.5,
        range: 385,
        projSpeed: 1350,
        splash: 0
      },
      {
        cost: 240,
        barrels: 2,
        damage: 10.5,
        fireRate: 6.6,
        range: 445,
        projSpeed: 1450,
        splash: 0
      }
    ]
  },
  tesla: {
    id: "tesla",
    name: "Тесла",
    fullName: "Катушка Тесла",
    damageType: "arc",
    roleTag: "Шок • Замедл.",
    shortRole: "Цепная молния (3→5 ц.) с электрошок-замедлением. Прошивает Тяжёлую (165%), слаба по Лёгкой (55%).",
    color: "#5eeeff",
    hotkey: "3",
    ready: true,
    levels: [
      { cost: 150, barrels: 1, damage: 42, fireRate: 0.80, range: 360, chains: 3, slowPct: 0.32, slowDur: 1.65 },
      { cost: 320, barrels: 1, damage: 66, fireRate: 0.95, range: 420, chains: 5, slowPct: 0.45, slowDur: 2.15 }
    ]
  },
  gauss: {
    id: "gauss",
    name: "Гаусс",
    fullName: "Рельсотрон «Гаусс»",
    damageType: "siege",
    roleTag: "Снайп • Пробив",
    shortRole: "Сверхдальний снайперский рельс (680→840). Сокрушает Укрепл. (185%) и Тяжёлую (135%).",
    color: "#b49dff",
    hotkey: "4",
    ready: true,
    levels: [
      { cost: 175, barrels: 1, damage: 138, fireRate: 0.48, range: 680, pierceLine: false },
      { cost: 380, barrels: 2, damage: 255, fireRate: 0.58, range: 840, pierceLine: true }
    ]
  }
};

export const ENEMY_DEFS = {
  scout_drone: {
    id: "scout_drone",
    name: "Кибер-паук",
    armorType: "light",
    hp: 96,
    speed: 145,
    armor: 0.0,
    reward: 9,
    coreDmg: 1,
    scale: 0.36,
    radius: 22
  },
  assault_mech: {
    id: "assault_mech",
    name: "Штурмовой Мех",
    armorType: "medium",
    hp: 300,
    speed: 88,
    armor: 0.14,
    reward: 18,
    coreDmg: 2,
    scale: 0.46,
    radius: 28
  },
  siege_behemoth: {
    id: "siege_behemoth",
    name: "Осадный Танк",
    armorType: "heavy",
    hp: 1150,
    speed: 52,
    armor: 0.22,
    reward: 48,
    coreDmg: 5,
    scale: 0.62,
    radius: 40
  },
  tire_walker: {
    id: "tire_walker",
    name: "Шиноход",
    armorType: "fortified",
    hp: 1700,
    speed: 102,
    armor: 0.20,
    reward: 80,
    coreDmg: 4,
    scale: 0.48,
    radius: 30
  }
};

export const WAVES = [
  {
    title: "Волна 1 — Разведка периметра",
    groups: [
      { type: "scout_drone", count: 12, interval: 0.55, delay: 0, hpMult: 1.0 },
      { type: "assault_mech", count: 1, interval: 1.0, delay: 4.4, hpMult: 0.95 }
    ]
  },
  {
    title: "Волна 2 — Рой пауков + авангард",
    groups: [
      { type: "scout_drone", count: 16, interval: 0.42, delay: 0, hpMult: 1.05 },
      { type: "assault_mech", count: 3, interval: 1.3, delay: 2.0, hpMult: 1.0 }
    ]
  },
  {
    title: "Волна 3 — Авангард штурмовиков",
    groups: [
      { type: "assault_mech", count: 7, interval: 1.1, delay: 0, hpMult: 1.05 },
      { type: "scout_drone", count: 12, interval: 0.45, delay: 3.0, hpMult: 1.1 }
    ]
  },
  {
    title: "Волна 4 — Бронированная колонна",
    groups: [
      { type: "assault_mech", count: 10, interval: 0.95, delay: 0, hpMult: 1.12 },
      { type: "scout_drone", count: 16, interval: 0.38, delay: 3.2, hpMult: 1.15 }
    ]
  },
  {
    title: "Волна 5 — Первый Осадный Танк",
    groups: [
      { type: "scout_drone", count: 14, interval: 0.44, delay: 0, hpMult: 1.15 },
      { type: "assault_mech", count: 7, interval: 0.92, delay: 2.0, hpMult: 1.15 },
      { type: "siege_behemoth", count: 1, interval: 3.0, delay: 4.8, hpMult: 1.05 }
    ]
  },
  {
    title: "Волна 6 — Скоростной прорыв",
    groups: [
      { type: "scout_drone", count: 28, interval: 0.28, delay: 0, hpMult: 1.22 },
      { type: "assault_mech", count: 10, interval: 0.85, delay: 2.4, hpMult: 1.2 }
    ]
  },
  {
    title: "Волна 7 — Первый Шиноход",
    groups: [
      { type: "assault_mech", count: 10, interval: 0.85, delay: 0, hpMult: 1.22 },
      { type: "siege_behemoth", count: 2, interval: 3.2, delay: 2.8, hpMult: 1.15 },
      { type: "tire_walker", count: 1, interval: 2.0, delay: 6.2, hpMult: 0.95 }
    ]
  },
  {
    title: "Волна 8 — Двойной фланг",
    groups: [
      { type: "scout_drone", count: 26, interval: 0.30, delay: 0, hpMult: 1.28 },
      { type: "assault_mech", count: 12, interval: 0.78, delay: 1.6, hpMult: 1.26 },
      { type: "siege_behemoth", count: 2, interval: 2.8, delay: 4.4, hpMult: 1.22 }
    ]
  },
  {
    title: "Волна 9 — Стальной клин",
    groups: [
      { type: "siege_behemoth", count: 4, interval: 2.5, delay: 0, hpMult: 1.28 },
      { type: "assault_mech", count: 14, interval: 0.72, delay: 1.8, hpMult: 1.3 }
    ]
  },
  {
    title: "Волна 10 — Рубеж обороны",
    groups: [
      { type: "scout_drone", count: 26, interval: 0.28, delay: 0, hpMult: 1.35 },
      { type: "assault_mech", count: 14, interval: 0.70, delay: 1.8, hpMult: 1.35 },
      { type: "siege_behemoth", count: 4, interval: 2.4, delay: 3.8, hpMult: 1.35 },
      { type: "tire_walker", count: 2, interval: 2.8, delay: 6.0, hpMult: 1.12 }
    ]
  },
  {
    title: "Волна 11 — Охота Шиноходов",
    groups: [
      { type: "tire_walker", count: 4, interval: 2.0, delay: 0, hpMult: 1.18 },
      { type: "scout_drone", count: 24, interval: 0.26, delay: 1.5, hpMult: 1.42 }
    ]
  },
  {
    title: "Волна 12 — Механизированный вал",
    groups: [
      { type: "assault_mech", count: 20, interval: 0.58, delay: 0, hpMult: 1.48 },
      { type: "siege_behemoth", count: 5, interval: 2.2, delay: 2.5, hpMult: 1.45 }
    ]
  },
  {
    title: "Волна 13 — Паучий шторм",
    groups: [
      { type: "scout_drone", count: 42, interval: 0.20, delay: 0, hpMult: 1.58 },
      { type: "tire_walker", count: 3, interval: 2.2, delay: 3.0, hpMult: 1.32 }
    ]
  },
  {
    title: "Волна 14 — Бронетанковый прорыв",
    groups: [
      { type: "siege_behemoth", count: 7, interval: 1.95, delay: 0, hpMult: 1.62 },
      { type: "assault_mech", count: 18, interval: 0.60, delay: 2.0, hpMult: 1.62 },
      { type: "tire_walker", count: 2, interval: 2.6, delay: 5.5, hpMult: 1.42 }
    ]
  },
  {
    title: "Волна 15 — Штурм Сектора (Фаза III)",
    groups: [
      { type: "scout_drone", count: 34, interval: 0.22, delay: 0, hpMult: 1.75 },
      { type: "assault_mech", count: 20, interval: 0.55, delay: 1.5, hpMult: 1.75 },
      { type: "siege_behemoth", count: 6, interval: 2.0, delay: 3.5, hpMult: 1.75 },
      { type: "tire_walker", count: 4, interval: 2.2, delay: 5.5, hpMult: 1.55 }
    ]
  },
  {
    title: "Волна 16 — Колонна Шиноходов",
    groups: [
      { type: "tire_walker", count: 6, interval: 1.65, delay: 0, hpMult: 1.72 },
      { type: "assault_mech", count: 18, interval: 0.55, delay: 2.0, hpMult: 1.85 }
    ]
  },
  {
    title: "Волна 17 — Стальной ураган",
    groups: [
      { type: "scout_drone", count: 46, interval: 0.18, delay: 0, hpMult: 1.95 },
      { type: "siege_behemoth", count: 8, interval: 1.85, delay: 2.0, hpMult: 1.95 }
    ]
  },
  {
    title: "Волна 18 — Тяжёлая гвардия",
    groups: [
      { type: "assault_mech", count: 24, interval: 0.50, delay: 0, hpMult: 2.08 },
      { type: "siege_behemoth", count: 8, interval: 1.8, delay: 1.8, hpMult: 2.1 },
      { type: "tire_walker", count: 5, interval: 1.9, delay: 4.5, hpMult: 1.95 }
    ]
  },
  {
    title: "Волна 19 — Предпоследний рубеж",
    groups: [
      { type: "scout_drone", count: 44, interval: 0.18, delay: 0, hpMult: 2.22 },
      { type: "assault_mech", count: 24, interval: 0.48, delay: 1.5, hpMult: 2.25 },
      { type: "siege_behemoth", count: 9, interval: 1.7, delay: 3.0, hpMult: 2.28 },
      { type: "tire_walker", count: 5, interval: 1.8, delay: 5.0, hpMult: 2.15 }
    ]
  },
  {
    title: "ВОЛНА 20 — ФИНАЛЬНАЯ ОСАДА СЕКТОРА ЭГИДА!",
    groups: [
      { type: "scout_drone", count: 48, interval: 0.17, delay: 0, hpMult: 2.4 },
      { type: "assault_mech", count: 26, interval: 0.46, delay: 1.5, hpMult: 2.45 },
      { type: "siege_behemoth", count: 10, interval: 1.65, delay: 3.0, hpMult: 2.5 },
      { type: "tire_walker", count: 7, interval: 1.65, delay: 5.0, hpMult: 2.35 }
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

export function getTurretOffset(level, dir8) {
  const all = loadTurretOffsets();
  const list = level >= 2 ? all.lv2 : all.lv1;
  return list[dir8] || { dx: 0, dy: 0 };
}
