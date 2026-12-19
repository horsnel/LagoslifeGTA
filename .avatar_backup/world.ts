export type CityId = 'lagos' | 'accra' | 'nairobi' | 'diaspora';
export type InteriorId = 'exterior' | 'home' | 'workplace' | 'social_hub';
export type ZoneId = 'residential' | 'market' | 'workplace' | 'social_hub' | 'waterfront';
export type BackgroundType = 'nepo' | 'lapo';
export type EmoteType = 'none' | 'wave' | 'greet' | 'dance' | 'cheer' | 'sit' | 'jump' | 'interact';

export type HairStyle = 'fade' | 'afro' | 'braids' | 'locs' | 'bun' | 'twists';
export type TopStyle = 'bomber_hoodie' | 'hoodie' | 'jacket' | 'shirt' | 'tshirt';
export type BottomStyle = 'distressed_jeans' | 'jeans' | 'cargo' | 'trousers';
export type FootwearStyle = 'combat_boots' | 'sneakers' | 'slippers';
export type BeardStyle = 'boxed' | 'goatee' | 'stubble' | 'clean';
export type FacePreset = 'defined' | 'broad' | 'angular';
export type BodyBuild = 'lean' | 'athletic' | 'broad';
export type AccessoryId = 'bag' | 'chain' | 'watch' | 'earbuds' | 'tattoo';

export interface AvatarConfig {
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  outfit?: 'crown_tee' | 'varsity' | 'ankara' | 'polo' | 'street_bomber';
  outerColor?: string;
  topStyle?: TopStyle;
  bottomStyle?: BottomStyle;
  footwearStyle?: FootwearStyle;
  beardStyle?: BeardStyle;
  facePreset?: FacePreset;
  build?: BodyBuild;
  heightScale?: number;
  accessories?: AccessoryId[];
}

export const DEFAULT_HERO_AVATAR: AvatarConfig = {
  skinTone: '#6b3f28',
  hairStyle: 'fade',
  hairColor: '#161414',
  shirtColor: '#e8e5df',
  outerColor: '#2d2f33',
  pantsColor: '#24364a',
  shoeColor: '#18181b',
  outfit: 'street_bomber',
  topStyle: 'bomber_hoodie',
  bottomStyle: 'distressed_jeans',
  footwearStyle: 'combat_boots',
  beardStyle: 'boxed',
  facePreset: 'defined',
  build: 'athletic',
  heightScale: 1.0,
  accessories: ['bag', 'chain', 'watch', 'earbuds', 'tattoo'],
};

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface PortalDef {
  id: string;
  interior: Exclude<InteriorId, 'exterior'>;
  label: string;
  exteriorPos: { x: number; z: number };
  interiorSpawn: { x: number; z: number };
  exteriorExit: { x: number; z: number };
  zone: ZoneId;
}

export interface InteriorStation {
  id: string;
  interior: Exclude<InteriorId, 'exterior'>;
  kind: 'bed' | 'kitchen' | 'clock_in' | 'ayo' | 'quiz' | 'rhythm' | 'shop_bar' | 'exit';
  label: string;
  x: number;
  z: number;
  radius: number;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  zone: ZoneId;
  interior: InteriorId;
  x: number;
  z: number;
  yaw: number;
  persona: string;
  shirtColor: string;
  skinTone: string;
}

export interface JobDef {
  id: string;
  city: CityId;
  title: string;
  company: string;
  zone: ZoneId;
  payBase: number;
  shiftSeconds: number;
  workplacePos: { x: number; z: number };
  description: string;
}

export interface ShopItem {
  id: string;
  name: string;
  category: 'food' | 'gear' | 'luxury';
  priceBase: number;
  hungerRestore: number;
  energyRestore: number;
  description: string;
}

export interface CityConfig {
  id: CityId;
  route: string;
  name: string;
  country: string;
  countryCode: string;
  timezone: string;
  currencySymbol: string;
  currencyCode: string;
  fxDivisor: number;
  slangName: string;
  travelCostBase: number;
  rentWeeklyBase: number;
  accentHex: string;
  skyTint: string;
  groundTint: string;
  tagline: string;
  landmarks: string[];
}

export const WORLD_HALF_EXTENT = 90;
export const AOI_CELL_SIZE = 30;
export const WALK_SPEED = 5.0; // m/s
export const RUN_SPEED = 9.0;  // m/s
export const PLAYER_RADIUS = 0.48;

export const CITY_CONFIGS: Record<CityId, CityConfig> = {
  lagos: {
    id: 'lagos',
    route: '/play/ng/lagos',
    name: 'Lagos',
    country: 'Nigeria',
    countryCode: 'NG',
    timezone: 'Africa/Lagos',
    currencySymbol: '₦',
    currencyCode: 'NGN',
    fxDivisor: 1,
    slangName: 'Nigerian Pidgin',
    travelCostBase: 12000,
    rentWeeklyBase: 25000,
    accentHex: '#F59E0B',
    skyTint: '#fbbf24',
    groundTint: '#3f3b36',
    tagline: 'Third Mainland hustle, yellow danfos, and Lekki ambition.',
    landmarks: ['Third Mainland Bridge', 'Lekki Towers', 'Balogun Market', 'Eko Social Club'],
  },
  accra: {
    id: 'accra',
    route: '/play/gh/accra',
    name: 'Accra',
    country: 'Ghana',
    countryCode: 'GH',
    timezone: 'Africa/Accra',
    currencySymbol: '₵',
    currencyCode: 'GHS',
    fxDivisor: 100,
    slangName: 'Ghanaian Pidgin',
    travelCostBase: 14000,
    rentWeeklyBase: 20000,
    accentHex: '#10B981',
    skyTint: '#38bdf8',
    groundTint: '#574a3a',
    tagline: 'Independence Arch, Makola spices, and coastal breeze.',
    landmarks: ['Independence Arch', 'Makola Market Stalls', 'Coastal Road', 'Osu Republic Hub'],
  },
  nairobi: {
    id: 'nairobi',
    route: '/play/ke/nairobi',
    name: 'Nairobi',
    country: 'Kenya',
    countryCode: 'KE',
    timezone: 'Africa/Nairobi',
    currencySymbol: 'KSh ',
    currencyCode: 'KES',
    fxDivisor: 10,
    slangName: 'Sheng',
    travelCostBase: 16000,
    rentWeeklyBase: 22000,
    accentHex: '#22C55E',
    skyTint: '#60a5fa',
    groundTint: '#3d4739',
    tagline: 'KICC skyline, vibrant matatus, and Karura forest edge.',
    landmarks: ['KICC Tower', 'Karura Forest Edge', 'Uhuru Matatu Stage', 'Kilimani Social Hub'],
  },
  diaspora: {
    id: 'diaspora',
    route: '/play/diaspora',
    name: 'Diaspora',
    country: 'Global Hub',
    countryCode: 'GLOBAL',
    timezone: 'America/New_York',
    currencySymbol: '$',
    currencyCode: 'USD',
    fxDivisor: 1000,
    slangName: 'Diaspora Pidgin',
    travelCostBase: 20000,
    rentWeeklyBase: 30000,
    accentHex: '#38BDF8',
    skyTint: '#93c5fd',
    groundTint: '#383d46',
    tagline: 'Lagos spirit abroad — remittances, culture lounges, and global gigs.',
    landmarks: ['Diaspora Plaza Bridge', 'Little Lagos Row', 'Afro-Fusion Lounge', 'Global Tech Loft'],
  },
};

export function routeToCityId(pathname: string): CityId | null {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/play/ng/lagos') return 'lagos';
  if (clean === '/play/gh/accra') return 'accra';
  if (clean === '/play/ke/nairobi') return 'nairobi';
  if (clean === '/play/diaspora') return 'diaspora';
  return null;
}

export function formatCurrency(baseAmount: number, city: CityId): string {
  const cfg = CITY_CONFIGS[city];
  const converted = Math.round(baseAmount / cfg.fxDivisor);
  return `${cfg.currencySymbol}${converted.toLocaleString('en-US')}`;
}

export function getCityLocalTime(city: CityId, nowMs = Date.now()): {
  hour: number;
  minute: number;
  dayOfWeek: string;
  formatted: string;
  weekKey: string;
} {
  const tz = CITY_CONFIGS[city].timezone;
  const date = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const dayOfWeek = get('weekday');
  const yr = get('year');
  const mo = get('month');
  const dy = get('day');
  // Compute ISO week key in city-local calendar
  const localMidnight = new Date(`${yr}-${mo}-${dy}T00:00:00Z`);
  const weekNum = Math.floor(localMidnight.getTime() / (7 * 86400_000));
  return {
    hour,
    minute,
    dayOfWeek,
    formatted: `${dayOfWeek} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    weekKey: `${city}-w${weekNum}`,
  };
}

export function getAoiCell(x: number, z: number): { cx: number; cz: number; key: string } {
  const cx = Math.floor(x / AOI_CELL_SIZE);
  const cz = Math.floor(z / AOI_CELL_SIZE);
  return { cx, cz, key: `${cx},${cz}` };
}

export function get3x3AoiKeys(cx: number, cz: number): string[] {
  const keys: string[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      keys.push(`${cx + dx},${cz + dz}`);
    }
  }
  return keys;
}

export function getZoneAt(x: number, z: number): ZoneId {
  if (z < -42) return 'waterfront';
  if (x < -18 && z >= -42 && z <= 25) return 'market';
  if (x > 18 && z >= -42 && z <= 25) return 'workplace';
  if (z > 25 && x >= -24 && x <= 24) return 'social_hub';
  return 'residential';
}

// Shared Portals (3 enterable interiors per city)
export const CITY_PORTALS: PortalDef[] = [
  {
    id: 'portal_home',
    interior: 'home',
    label: 'Enter Apartment (Home)',
    exteriorPos: { x: -34, z: 48 },
    interiorSpawn: { x: 0, z: 5.5 },
    exteriorExit: { x: -34, z: 44 },
    zone: 'residential',
  },
  {
    id: 'portal_workplace',
    interior: 'workplace',
    label: 'Enter Office Tower (Workplace)',
    exteriorPos: { x: 38, z: -8 },
    interiorSpawn: { x: 0, z: 7 },
    exteriorExit: { x: 33, z: -8 },
    zone: 'workplace',
  },
  {
    id: 'portal_social_hub',
    interior: 'social_hub',
    label: 'Enter Continental Social Hub',
    exteriorPos: { x: 0, z: 44 },
    interiorSpawn: { x: 0, z: 8.5 },
    exteriorExit: { x: 0, z: 39 },
    zone: 'social_hub',
  },
];

export const INTERIOR_STATIONS: InteriorStation[] = [
  // Home
  { id: 'home_exit', interior: 'home', kind: 'exit', label: 'Exit to Street', x: 0, z: 7.2, radius: 2.2 },
  { id: 'home_bed', interior: 'home', kind: 'bed', label: 'Sleep on Bed (+45 Energy)', x: -4.5, z: -4.0, radius: 2.5 },
  { id: 'home_kitchen', interior: 'home', kind: 'kitchen', label: 'Cook Jollof / Ugali (+40 Hunger)', x: 4.5, z: -4.0, radius: 2.5 },
  // Workplace
  { id: 'work_exit', interior: 'workplace', kind: 'exit', label: 'Exit to Street', x: 0, z: 8.5, radius: 2.2 },
  { id: 'work_clock', interior: 'workplace', kind: 'clock_in', label: 'Workplace Shift Terminal', x: 0, z: -4.5, radius: 3.5 },
  // Social Hub
  { id: 'hub_exit', interior: 'social_hub', kind: 'exit', label: 'Exit to Plaza', x: 0, z: 10.2, radius: 2.2 },
  { id: 'hub_ayo', interior: 'social_hub', kind: 'ayo', label: 'Play Ayo (Mancala)', x: -6.5, z: -1.5, radius: 2.8 },
  { id: 'hub_quiz', interior: 'social_hub', kind: 'quiz', label: 'Play Culture Draft Quiz', x: 0, z: -5.5, radius: 2.8 },
  { id: 'hub_rhythm', interior: 'social_hub', kind: 'rhythm', label: 'Play Rhythm Tap Stage', x: 6.5, z: -1.5, radius: 2.8 },
  { id: 'hub_bar', interior: 'social_hub', kind: 'shop_bar', label: 'Suya & Small Chops Bar', x: -6.5, z: 5.5, radius: 2.6 },
];

export const INTERIOR_BOUNDS: Record<Exclude<InteriorId, 'exterior'>, { halfW: number; halfD: number; colliders: AABB[] }> = {
  home: {
    halfW: 8,
    halfD: 8,
    colliders: [
      { id: 'bed_box', minX: -6.8, maxX: -3.2, minZ: -6.5, maxZ: -3.2 },
      { id: 'kitchen_box', minX: 3.0, maxX: 6.8, minZ: -6.8, maxZ: -4.6 },
    ],
  },
  workplace: {
    halfW: 10,
    halfD: 10,
    colliders: [
      { id: 'desk_1', minX: -6.5, maxX: -2.5, minZ: -2.5, maxZ: -0.5 },
      { id: 'desk_2', minX: 2.5, maxX: 6.5, minZ: -2.5, maxZ: -0.5 },
      { id: 'clock_desk', minX: -2.0, maxX: 2.0, minZ: -7.2, maxZ: -5.4 },
    ],
  },
  social_hub: {
    halfW: 12,
    halfD: 12,
    colliders: [
      { id: 'ayo_table', minX: -8.0, maxX: -5.0, minZ: -3.0, maxZ: 0.0 },
      { id: 'quiz_podium', minX: -1.8, maxX: 1.8, minZ: -7.8, maxZ: -6.2 },
      { id: 'bar_counter', minX: -9.5, maxX: -5.0, minZ: 4.5, maxZ: 7.0 },
    ],
  },
};

// Shared City Static Colliders (Buildings, Landmarks, Market Stalls)
export function getCityColliders(city: CityId): AABB[] {
  const base: AABB[] = [
    // Residential block buildings
    { id: 'home_bldg', minX: -41, maxX: -27, minZ: 49, maxZ: 63, label: 'Apartments' },
    { id: 'res_2', minX: -64, maxX: -48, minZ: 34, maxZ: 50 },
    { id: 'res_3', minX: -64, maxX: -48, minZ: 58, maxZ: 74 },
    { id: 'res_4', minX: 34, maxX: 52, minZ: 44, maxZ: 62 },
    { id: 'res_5', minX: 60, maxX: 76, minZ: 38, maxZ: 56 },
    // Market stalls (West zone)
    { id: 'mkt_1', minX: -46, maxX: -36, minZ: -28, maxZ: -18 },
    { id: 'mkt_2', minX: -46, maxX: -36, minZ: -8, maxZ: 2 },
    { id: 'mkt_3', minX: -66, maxX: -54, minZ: -24, maxZ: -10 },
    { id: 'mkt_4', minX: -66, maxX: -54, minZ: 6, maxZ: 18 },
    // Workplace towers (East zone)
    { id: 'work_bldg', minX: 39, maxX: 57, minZ: -18, maxZ: 2, label: 'Office Tower' },
    { id: 'work_2', minX: 62, maxX: 78, minZ: -34, maxZ: -16 },
    { id: 'work_3', minX: 38, maxX: 56, minZ: -40, maxZ: -24 },
    { id: 'work_4', minX: 62, maxX: 78, minZ: 8, maxZ: 24 },
    // Social Hub (South-Center)
    { id: 'hub_bldg', minX: -11, maxX: 11, minZ: 45, maxZ: 65, label: 'Social Hub' },
    // Boulevard frontage blocks flanking main hero avenue (keep cross-streets open)
    { id: 'blvd_w_super', minX: -27, maxX: -16.6, minZ: -6, maxZ: 18, label: 'Lagos Supermarket' },
    { id: 'blvd_w_north', minX: -27, maxX: -16.6, minZ: -30, maxZ: -12 },
    { id: 'blvd_e_tower1', minX: 17.2, maxX: 29, minZ: -36, maxZ: -18, label: 'Skyline Tower' },
    { id: 'blvd_e_tower2', minX: 17.2, maxX: 29, minZ: -4, maxZ: 14 },
    // Waterfront barrier (North Lagoon / Coast / Karura Edge)
    { id: 'water_edge', minX: -90, maxX: 90, minZ: -95, maxZ: -56 },
  ];

  if (city === 'accra') {
    base.push({ id: 'arch_pillar_l', minX: -7, maxX: -3.5, minZ: -36, maxZ: -31 });
    base.push({ id: 'arch_pillar_r', minX: 3.5, maxX: 7, minZ: -36, maxZ: -31 });
  } else if (city === 'nairobi') {
    base.push({ id: 'kicc_base', minX: -8, maxX: 8, minZ: -39, maxZ: -25 });
  } else {
    // Lagos / Diaspora central roundabout monument
    base.push({ id: 'plaza_statue', minX: -3.5, maxX: 3.5, minZ: -25, maxZ: -19 });
  }

  return base;
}

export function stepPlayerMovement(params: {
  x: number;
  z: number;
  dx: number;
  dz: number;
  dt: number;
  sprint: boolean;
  interior: InteriorId;
  city: CityId;
  speedMultiplier?: number;
}): { x: number; z: number; moved: boolean; speed: number } {
  const { dx, dz, dt, sprint, interior, city, speedMultiplier = 1 } = params;
  let len = Math.hypot(dx, dz);
  if (len < 1e-4) {
    return { x: params.x, z: params.z, moved: false, speed: 0 };
  }
  const nx = dx / Math.max(1, len);
  const nz = dz / Math.max(1, len);
  const maxSpeed = (sprint ? RUN_SPEED : WALK_SPEED) * speedMultiplier;
  const stepX = nx * maxSpeed * dt;
  const stepZ = nz * maxSpeed * dt;

  let nextX = params.x + stepX;
  let nextZ = params.z + stepZ;

  const colliders = interior === 'exterior' ? getCityColliders(city) : INTERIOR_BOUNDS[interior].colliders;
  const boundX = interior === 'exterior' ? WORLD_HALF_EXTENT - 1.5 : INTERIOR_BOUNDS[interior].halfW - 0.8;
  const boundZ = interior === 'exterior' ? WORLD_HALF_EXTENT - 1.5 : INTERIOR_BOUNDS[interior].halfD - 0.8;

  // Clamp world/room bounds
  nextX = Math.max(-boundX, Math.min(boundX, nextX));
  nextZ = Math.max(-boundZ, Math.min(boundZ, nextZ));

  // Resolve AABB collisions iteratively (circle-AABB pushout)
  for (const box of colliders) {
    const closestX = Math.max(box.minX, Math.min(nextX, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(nextZ, box.maxZ));
    const distX = nextX - closestX;
    const distZ = nextZ - closestZ;
    const distSq = distX * distX + distZ * distZ;
    if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-5) {
        const push = PLAYER_RADIUS - dist;
        nextX += (distX / dist) * push;
        nextZ += (distZ / dist) * push;
      } else {
        // Inside box: push to nearest edge
        const dLeft = Math.abs(nextX - box.minX);
        const dRight = Math.abs(box.maxX - nextX);
        const dTop = Math.abs(nextZ - box.minZ);
        const dBot = Math.abs(box.maxZ - nextZ);
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) nextX = box.minX - PLAYER_RADIUS;
        else if (m === dRight) nextX = box.maxX + PLAYER_RADIUS;
        else if (m === dTop) nextZ = box.minZ - PLAYER_RADIUS;
        else nextZ = box.maxZ + PLAYER_RADIUS;
      }
    }
  }

  const actualDist = Math.hypot(nextX - params.x, nextZ - params.z);
  return {
    x: Number(nextX.toFixed(3)),
    z: Number(nextZ.toFixed(3)),
    moved: actualDist > 0.001,
    speed: dt > 0 ? actualDist / dt : 0,
  };
}

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'suya_wrap', name: 'Spicy Suya Wrap', category: 'food', priceBase: 1500, hungerRestore: 35, energyRestore: 10, description: 'Charcoal-grilled beef suya with yaji pepper and onions.' },
  { id: 'jollof_bowl', name: 'Smoky Party Jollof', category: 'food', priceBase: 2800, hungerRestore: 60, energyRestore: 20, description: 'Firewood-smoked jollof rice with fried plantain.' },
  { id: 'espresso_shot', name: 'Street Café Brew', category: 'food', priceBase: 1200, hungerRestore: 5, energyRestore: 40, description: 'Strong roasted Arabica energy boost for long shifts.' },
  { id: 'ankara_jacket', name: 'Tailored Ankara Blazer', category: 'luxury', priceBase: 18000, hungerRestore: 0, energyRestore: 0, description: 'Sharp bespoke print blazer respected at corporate offices.' },
  { id: 'power_bank', name: 'Solar Powerbank 20k', category: 'gear', priceBase: 9500, hungerRestore: 0, energyRestore: 0, description: 'Essential city backup gear for uninterrupted hustle.' },
  { id: 'vinyl_highlife', name: 'Classic Highlife Vinyl', category: 'luxury', priceBase: 14000, hungerRestore: 0, energyRestore: 0, description: 'Collector pressing from West & East African legends.' },
];

export const CITY_JOBS: Record<CityId, JobDef[]> = {
  lagos: [
    { id: 'lagos_fintech', city: 'lagos', title: 'Lekki Fintech Analyst', company: 'PayBridge NG', zone: 'workplace', payBase: 18000, shiftSeconds: 20, workplacePos: { x: 0, z: -4.5 }, description: 'Audit high-velocity settlement rails in Victoria Island.' },
    { id: 'lagos_danfo', city: 'lagos', title: 'Danfo Route Coordinator', company: 'Oshodi Transit Union', zone: 'workplace', payBase: 12000, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Dispatch yellow buses across Third Mainland peak windows.' },
    { id: 'lagos_balogun', city: 'lagos', title: 'Balogun Wholesale Broker', company: 'Eko Trade Guild', zone: 'workplace', payBase: 14500, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Negotiate textile and spice shipments across West Africa.' },
    { id: 'lagos_creative', city: 'lagos', title: 'Afrobeats Studio Producer', company: 'Surulere Soundworks', zone: 'workplace', payBase: 21000, shiftSeconds: 22, workplacePos: { x: 0, z: -4.5 }, description: 'Mix log-drum percussion and brass hooks for weekend drops.' },
  ],
  accra: [
    { id: 'accra_makola', city: 'accra', title: 'Makola Shea & Spice Exporter', company: 'GoldCoast Botanicals', zone: 'workplace', payBase: 16000, shiftSeconds: 20, workplacePos: { x: 0, z: -4.5 }, description: 'Manage organic shea butter contracts for global shipping.' },
    { id: 'accra_osu', city: 'accra', title: 'Osu Digital Strategist', company: 'Oxford St. Labs', zone: 'workplace', payBase: 19000, shiftSeconds: 20, workplacePos: { x: 0, z: -4.5 }, description: 'Run brand campaigns for Accra fashion and music festivals.' },
    { id: 'accra_trotro', city: 'accra', title: 'Coastal Trotro Dispatcher', company: 'Circle Transit Co-op', zone: 'workplace', payBase: 11500, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Keep coastal commuters flowing smoothly past Independence Arch.' },
    { id: 'accra_heritage', city: 'accra', title: 'Independence Heritage Curator', company: 'Black Star Arts', zone: 'workplace', payBase: 15000, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Host cultural tours and gallery exhibitions.' },
  ],
  nairobi: [
    { id: 'nairobi_cloud', city: 'nairobi', title: 'Kilimani Cloud Architect', company: 'Savannah Silicon', zone: 'workplace', payBase: 22000, shiftSeconds: 22, workplacePos: { x: 0, z: -4.5 }, description: 'Scale mobile-money infrastructure from KICC core nodes.' },
    { id: 'nairobi_matatu', city: 'nairobi', title: 'Matatu Art Fleet Lead', company: 'Ngong Rd Sacco', zone: 'workplace', payBase: 13500, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Coordinate sound-system matatus and express lane schedules.' },
    { id: 'nairobi_karura', city: 'nairobi', title: 'Karura Eco-Ranger', company: 'Green Belt Nairobi', zone: 'workplace', payBase: 14500, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Protect urban forest trails and biodiversity corridors.' },
    { id: 'nairobi_coffee', city: 'nairobi', title: 'AA Coffee Roast Master', company: 'Nyeri Direct Roasters', zone: 'workplace', payBase: 17500, shiftSeconds: 20, workplacePos: { x: 0, z: -4.5 }, description: 'Cupping and grading export-grade Kenyan Arabica.' },
  ],
  diaspora: [
    { id: 'diaspora_product', city: 'diaspora', title: 'Remote Product Lead', company: 'Atlantic Tech Guild', zone: 'workplace', payBase: 25000, shiftSeconds: 22, workplacePos: { x: 0, z: -4.5 }, description: 'Ship cross-border payments tools between Lagos and London.' },
    { id: 'diaspora_remit', city: 'diaspora', title: 'Remittance Treasury Ops', company: 'BridgeFX Hub', zone: 'workplace', payBase: 21000, shiftSeconds: 20, workplacePos: { x: 0, z: -4.5 }, description: 'Balance liquidity corridors across NGN, GHS, KES, and USD.' },
    { id: 'diaspora_lounge', city: 'diaspora', title: 'Afro-Fusion Lounge Director', company: 'Little Lagos Collective', zone: 'workplace', payBase: 17000, shiftSeconds: 18, workplacePos: { x: 0, z: -4.5 }, description: 'Curate live bands, suya pop-ups, and weekend cultural nights.' },
    { id: 'diaspora_media', city: 'diaspora', title: 'Diaspora Podcast Producer', company: 'Continental Waves', zone: 'workplace', payBase: 18500, shiftSeconds: 20, workplacePos: { x: 0, z: -4.5 }, description: 'Produce weekly interviews connecting hometown & diaspora creators.' },
  ],
};

// Generate 22 distinct named NPCs per city
const SKIN_TONES = ['#4a2c1d', '#623a25', '#7d4d32', '#956042', '#3a2014'];
const SHIRT_COLORS = ['#f59e0b', '#10b981', '#0ea5e9', '#ef4444', '#a855f7', '#ec4899', '#eab308', '#f97316'];

function buildNpcsForCity(city: CityId): NpcDef[] {
  const templates: Record<CityId, Array<{ name: string; role: string; zone: ZoneId; interior: InteriorId; x: number; z: number; persona: string }>> = {
    lagos: [
      { name: 'Mama Put', role: 'Street Food Legend', zone: 'market', interior: 'exterior', x: -30, z: -12, persona: 'Warm, sharp-tongued Lagos jollof vendor who knows everyone business.' },
      { name: 'Seyi Danfo', role: 'Danfo Conductor', zone: 'waterfront', interior: 'exterior', x: -12, z: -32, persona: 'Hyper-energetic bus conductor shouting Oshodi-Obalende rates.' },
      { name: 'Chief Adewale', role: 'Landlord', zone: 'residential', interior: 'exterior', x: -24, z: 42, persona: 'Strict but fair Lagos landlord checking rent every Saturday.' },
      { name: 'Tunde Tech', role: 'Office Manager', zone: 'workplace', interior: 'workplace', x: -4, z: -3, persona: 'Fast-talking Lekki fintech manager obsessed with shipping metrics.' },
      { name: 'Iya Risi', role: 'Textile Trader', zone: 'market', interior: 'exterior', x: -42, z: 8, persona: 'Balogun market veteran selling Ankara and lace at tough bargains.' },
      { name: 'DJ Kola', role: 'Social Hub MC', zone: 'social_hub', interior: 'social_hub', x: 5, z: -4, persona: 'Upbeat Afrobeats selector keeping Eko Social Club hyped.' },
      { name: 'Bola Suya', role: 'Suya Grill Master', zone: 'social_hub', interior: 'social_hub', x: -4.5, z: 4.5, persona: 'Midnight suya chef slicing tender beef with extra yaji spice.' },
      { name: 'Chinedu', role: 'Phone & Gadget Dealer', zone: 'market', interior: 'exterior', x: -28, z: -26, persona: 'Smooth-talking Computer Village trader.' },
      { name: 'Amina', role: 'Fintech Designer', zone: 'workplace', interior: 'exterior', x: 26, z: -12, persona: 'Stylish UI designer grabbing iced coffee before standup.' },
      { name: 'Baba Segun', role: 'Night Security', zone: 'residential', interior: 'exterior', x: -38, z: 36, persona: 'Watchful compound gatekeeper who greets everyone warmly.' },
      { name: 'Kemi Couture', role: 'Fashion Stylist', zone: 'market', interior: 'exterior', x: -50, z: -16, persona: 'Bespoke Aso-Ebi designer eyeing Lagos Fashion Week.' },
      { name: 'Femi Logistics', role: 'Dispatch Rider', zone: 'waterfront', interior: 'exterior', x: 14, z: -34, persona: 'Speedy Lekki-Ikoyi bridge dispatch courier dodging traffic.' },
      { name: 'Ngozi', role: 'Bank Credit Officer', zone: 'workplace', interior: 'exterior', x: 32, z: 10, persona: 'No-nonsense loan officer tracking credit scores.' },
      { name: 'Dapo', role: 'Ayo Champion', zone: 'social_hub', interior: 'social_hub', x: -5.5, z: -0.5, persona: 'Calm tactical master of Ayo Mancala.' },
      { name: 'Yinka', role: 'Real Estate Scout', zone: 'residential', interior: 'exterior', x: 20, z: 40, persona: 'Always pitching newly renovated studios in Yaba and Surulere.' },
      { name: 'Sadiq', role: 'Waterfront Fisherman', zone: 'waterfront', interior: 'exterior', x: -24, z: -48, persona: 'Early-morning lagoon boatman watching Third Mainland Bridge.' },
      { name: 'Temi', role: 'Podcast Host', zone: 'social_hub', interior: 'exterior', x: 12, z: 30, persona: 'Curious storyteller collecting Lagos street hot takes.' },
      { name: 'Oga Musa', role: 'Bureau de Change', zone: 'market', interior: 'exterior', x: -13.6, z: 12, persona: 'Knows exact Naira, Cedi, and Shilling street rates.' },
      { name: 'Simi', role: 'Barista', zone: 'workplace', interior: 'exterior', x: 46, z: 14, persona: 'Friendly espresso maker fueling Victoria Island analysts.' },
      { name: 'Uche', role: 'Film Extra', zone: 'social_hub', interior: 'exterior', x: -12, z: 34, persona: 'Nollywood actor rehearsing dramatic monologues in the plaza.' },
      { name: 'Gbenga', role: 'Generator Mechanic', zone: 'residential', interior: 'exterior', x: -50, z: 26, persona: 'Reliable engineer keeping every compound humming.' },
      { name: 'Folake', role: 'Travel Agent', zone: 'waterfront', interior: 'exterior', x: 2, z: -40, persona: 'Books quick hops between Lagos, Accra, Nairobi, and Diaspora.' },
    ],
    accra: [
      { name: 'Auntie Araba', role: 'Makola Spice Queen', zone: 'market', interior: 'exterior', x: -30, z: -12, persona: 'Generous Makola Market trader famous for kelewele and shito.' },
      { name: 'Kwame Trotro', role: 'Trotro Mate', zone: 'waterfront', interior: 'exterior', x: -12, z: -32, persona: 'Rhythmic trotro mate calling Circle-Osu stops.' },
      { name: 'Nii Armah', role: 'Landlord', zone: 'residential', interior: 'exterior', x: -24, z: 42, persona: 'Proud Osu compound owner keeping the courtyard spotless.' },
      { name: 'Abena Ops', role: 'Office Manager', zone: 'workplace', interior: 'workplace', x: -4, z: -3, persona: 'Calm, sharp Accra digital agency director.' },
      { name: 'Kofi Kente', role: 'Kente Weaver', zone: 'market', interior: 'exterior', x: -42, z: 8, persona: 'Master artisan weaving ceremonial Kente patterns.' },
      { name: 'DJ Mensah', role: 'Social Hub MC', zone: 'social_hub', interior: 'social_hub', x: 5, z: -4, persona: 'Hiplife and Azonto curator spinning golden vinyl.' },
      { name: 'Akosua Grill', role: 'Tilapia Chef', zone: 'social_hub', interior: 'social_hub', x: -4.5, z: 4.5, persona: 'Grills whole spicy tilapia with banku and pepper.' },
      { name: 'Yaw Tech', role: 'Startup Founder', zone: 'workplace', interior: 'exterior', x: 26, z: -12, persona: 'Building agritech tools for Ghana cocoa farmers.' },
      { name: 'Esi', role: 'Arch Tour Guide', zone: 'waterfront', interior: 'exterior', x: 0, z: -26, persona: 'Knows every piece of history around Independence Arch.' },
      { name: 'Kojo', role: 'Shea Exporter', zone: 'market', interior: 'exterior', x: -28, z: -26, persona: 'Ships northern shea butter crates down to Tema port.' },
      { name: 'Maame Efua', role: 'Waakye Seller', zone: 'residential', interior: 'exterior', x: -38, z: 36, persona: 'Sells legendary morning waakye wrapped in plantain leaves.' },
      { name: 'Nana B', role: 'Oware Master', zone: 'social_hub', interior: 'social_hub', x: -5.5, z: -0.5, persona: 'Strategist who treats Oware/Ayo like grandmaster chess.' },
      { name: 'Sena', role: 'Sound Engineer', zone: 'social_hub', interior: 'exterior', x: 12, z: 30, persona: 'Records coastal brass sessions in Jamestown.' },
      { name: 'Tetteh', role: 'Fisherman', zone: 'waterfront', interior: 'exterior', x: -24, z: -48, persona: 'Paints colorful wooden canoes along the Atlantic coast.' },
      { name: 'Adwoa', role: 'Credit Officer', zone: 'workplace', interior: 'exterior', x: 32, z: 10, persona: 'Helps newcomers build credit in Accra.' },
      { name: 'Kobby', role: 'Motor Courier', zone: 'waterfront', interior: 'exterior', x: 14, z: -34, persona: 'Zips down Liberation Road with hot food orders.' },
      { name: 'Afia', role: 'Gallery Curator', zone: 'social_hub', interior: 'exterior', x: -12, z: 34, persona: 'Organizes Chale Wote street art showcases.' },
      { name: 'Gideon', role: 'Tailor', zone: 'market', interior: 'exterior', x: -50, z: -16, persona: 'Cuts crisp Friday wear shirts in 24 hours.' },
      { name: 'Dela', role: 'Barista', zone: 'workplace', interior: 'exterior', x: 46, z: 14, persona: 'Brews iced hibiscus and ginger lattes.' },
      { name: 'Paapa', role: 'Compound Caretaker', zone: 'residential', interior: 'exterior', x: -50, z: 26, persona: 'Keeps the mango tree shaded and the gate welcoming.' },
      { name: 'Dzifa', role: 'Flight Desk', zone: 'waterfront', interior: 'exterior', x: 2, z: -40, persona: 'Books Kotoka departures across the continent.' },
      { name: 'Baffour', role: 'FX Trader', zone: 'market', interior: 'exterior', x: -22, z: 12, persona: 'Tracks Cedi and regional exchange windows.' },
    ],
    nairobi: [
      { name: 'Mama Mboga', role: 'Market Grocer', zone: 'market', interior: 'exterior', x: -30, z: -12, persona: 'Cheerful Nairobi trader selling fresh mangoes and sukuma wiki.' },
      { name: 'Brayo Matatu', role: 'Matatu Conductor', zone: 'waterfront', interior: 'exterior', x: -12, z: -32, persona: 'Flashy Ngong Rd matatu tout speaking rapid Sheng.' },
      { name: 'Mzee Kamau', role: 'Landlord', zone: 'residential', interior: 'exterior', x: -24, z: 42, persona: 'Respectable Kilimani caretaker checking Saturday rent.' },
      { name: 'Wanjiku CTO', role: 'Office Manager', zone: 'workplace', interior: 'workplace', x: -4, z: -3, persona: 'Sharp tech engineering lead overlooking the KICC skyline.' },
      { name: 'Achieng', role: 'Maasai Bead Artist', zone: 'market', interior: 'exterior', x: -42, z: 8, persona: 'Crafts intricate beaded bracelets and Maasai shukas.' },
      { name: 'DJ Oti', role: 'Social Hub MC', zone: 'social_hub', interior: 'social_hub', x: 5, z: -4, persona: 'Spins Arbantone, Gengetone, and Afro-house hits.' },
      { name: 'Kiprop Grill', role: 'Nyama Choma Chef', zone: 'social_hub', interior: 'social_hub', x: -4.5, z: 4.5, persona: 'Roasts smoky nyama choma with kachumbari.' },
      { name: 'Mwangi', role: 'Karura Ranger', zone: 'waterfront', interior: 'exterior', x: -24, z: -48, persona: 'Guards the lush Karura forest edge and waterfalls.' },
      { name: 'Zuri', role: 'KICC Guide', zone: 'waterfront', interior: 'exterior', x: 0, z: -26, persona: 'Welcomes visitors to the iconic helipad skyscraper.' },
      { name: 'Njoroge', role: 'Tech Hardware', zone: 'market', interior: 'exterior', x: -28, z: -26, persona: 'Repairs laptops and sells solar kits.' },
      { name: 'Faith', role: 'Coffee Roaster', zone: 'workplace', interior: 'exterior', x: 46, z: 14, persona: 'Serves single-origin Nyeri pour-overs.' },
      { name: 'Otieno', role: 'Bao / Ayo Master', zone: 'social_hub', interior: 'social_hub', x: -5.5, z: -0.5, persona: 'Unbeaten East African mancala strategist.' },
      { name: 'Njeri', role: 'Fintech PM', zone: 'workplace', interior: 'exterior', x: 26, z: -12, persona: 'Designs mobile wallet flows for Nairobi commuters.' },
      { name: 'Hassan', role: 'Boda Rider', zone: 'waterfront', interior: 'exterior', x: 14, z: -34, persona: 'Navigates Westlands traffic in record time.' },
      { name: 'Chebet', role: 'Track Coach', zone: 'residential', interior: 'exterior', x: -38, z: 36, persona: 'Morning runner training around Karura trails.' },
      { name: 'Kevin', role: 'Matatu Painter', zone: 'market', interior: 'exterior', x: -50, z: -16, persona: 'Airbrushes neon portraits onto matatu bodies.' },
      { name: 'Linet', role: 'Credit Officer', zone: 'workplace', interior: 'exterior', x: 32, z: 10, persona: 'Audits business microloans and credit history.' },
      { name: 'Dennis', role: 'Music Producer', zone: 'social_hub', interior: 'exterior', x: 12, z: 30, persona: 'Produces clean Afro-soul beats in Kilimani.' },
      { name: 'Salma', role: 'Samosa Chef', zone: 'market', interior: 'exterior', x: -22, z: 12, persona: 'Crispy Swahili samosas and spiced chai.' },
      { name: 'Victor', role: 'Estate Agent', zone: 'residential', interior: 'exterior', x: 20, z: 40, persona: 'Lists modern bedsitters and Westlands apartments.' },
      { name: 'Grace', role: 'JKIA Travel Desk', zone: 'waterfront', interior: 'exterior', x: 2, z: -40, persona: 'Books Nairobi-Lagos-Accra regional flights.' },
      { name: 'Baraka', role: 'Security Guard', zone: 'residential', interior: 'exterior', x: -50, z: 26, persona: 'Polite night watchman waving every neighbor inside.' },
    ],
    diaspora: [
      { name: 'Aunty Titi', role: 'Afro-Market Grocer', zone: 'market', interior: 'exterior', x: -30, z: -12, persona: 'Stocks pounded yam flour, palm oil, and suya spice abroad.' },
      { name: 'Deji Express', role: 'Shuttle Captain', zone: 'waterfront', interior: 'exterior', x: -12, z: -32, persona: 'Runs the Little Lagos community shuttle across the bridge.' },
      { name: 'Mr. Balogun', role: 'Landlord', zone: 'residential', interior: 'exterior', x: -24, z: 42, persona: 'Reminds tenants about Saturday rent and winter heating.' },
      { name: 'Nadia Lead', role: 'Product Director', zone: 'workplace', interior: 'workplace', x: -4, z: -3, persona: 'Leads cross-continental engineering sprints.' },
      { name: 'Chef Seyi', role: 'Pop-Up Caterer', zone: 'social_hub', interior: 'social_hub', x: -4.5, z: 4.5, persona: 'Turns Diaspora brunches into full jollof wars.' },
      { name: 'DJ AfroVibe', role: 'Lounge Selector', zone: 'social_hub', interior: 'social_hub', x: 5, z: -4, persona: 'Blends Afrobeats, Amapiano, and UK grime.' },
      { name: 'Chidi', role: 'Remittance Broker', zone: 'market', interior: 'exterior', x: -22, z: 12, persona: 'Sends instant funds home to Lagos, Accra, and Nairobi.' },
      { name: 'Yemi', role: 'Aso-Ebi Stylist', zone: 'market', interior: 'exterior', x: -42, z: 8, persona: 'Ships custom headties and senator suits worldwide.' },
      { name: 'Tariq', role: 'Tech Consultant', zone: 'workplace', interior: 'exterior', x: 26, z: -12, persona: 'Always taking Zoom calls from a coffee counter.' },
      { name: 'Moyo', role: 'Ayo Club Host', zone: 'social_hub', interior: 'social_hub', x: -5.5, z: -0.5, persona: 'Teaches diaspora youth traditional Ayo Mancala.' },
      { name: 'Kelechi', role: 'Sound Podcaster', zone: 'social_hub', interior: 'exterior', x: 12, z: 30, persona: 'Interviews diaspora founders and artists.' },
      { name: 'Sonia', role: 'Immigration Advisor', zone: 'workplace', interior: 'exterior', x: 32, z: 10, persona: 'Guides newcomers through visas and credit building.' },
      { name: 'Gbemisola', role: 'Plantain Baker', zone: 'market', interior: 'exterior', x: -28, z: -26, persona: 'Bakes warm puff-puff and plantain chips daily.' },
      { name: 'Emeka', role: 'Rideshare Driver', zone: 'waterfront', interior: 'exterior', x: 14, z: -34, persona: 'Plays nonstop 2000s Naija classics in his cab.' },
      { name: 'Tolu', role: 'Art Curator', zone: 'social_hub', interior: 'exterior', x: -12, z: 34, persona: 'Hosts contemporary African art exhibitions.' },
      { name: 'Bisi', role: 'Travel Concierge', zone: 'waterfront', interior: 'exterior', x: 2, z: -40, persona: 'Books Detty December flights back to Lagos and Accra.' },
      { name: 'Kolawole', role: 'Building Super', zone: 'residential', interior: 'exterior', x: -38, z: 36, persona: 'Friendly superintendent fixing pipes and packages.' },
      { name: 'Nnenna', role: 'Barista', zone: 'workplace', interior: 'exterior', x: 46, z: 14, persona: 'Crafts spiced ginger espresso shots.' },
      { name: 'Olu', role: 'Tailor', zone: 'market', interior: 'exterior', x: -50, z: -16, persona: 'Measures sharp agbada fits for weekend weddings.' },
      { name: 'Ayo', role: 'Community DJ', zone: 'residential', interior: 'exterior', x: 20, z: 40, persona: 'Organizes block parties every Sunday afternoon.' },
      { name: 'Zainab', role: 'Fintech Analyst', zone: 'workplace', interior: 'exterior', x: -50, z: 26, persona: 'Builds diaspora savings circles online.' },
      { name: 'Fola', role: 'Bridge Watcher', zone: 'waterfront', interior: 'exterior', x: -24, z: -48, persona: 'Admires the twilight skyline missing home.' },
    ],
  };

  return templates[city].map((t, idx) => ({
    id: `${city}_npc_${idx + 1}`,
    name: t.name,
    role: t.role,
    zone: t.zone,
    interior: t.interior,
    x: t.x,
    z: t.z,
    yaw: (idx * 1.1) % (Math.PI * 2),
    persona: t.persona,
    shirtColor: SHIRT_COLORS[idx % SHIRT_COLORS.length],
    skinTone: SKIN_TONES[idx % SKIN_TONES.length],
  }));
}

export const CITY_NPCS: Record<CityId, NpcDef[]> = {
  lagos: buildNpcsForCity('lagos'),
  accra: buildNpcsForCity('accra'),
  nairobi: buildNpcsForCity('nairobi'),
  diaspora: buildNpcsForCity('diaspora'),
};
