import type { CityId, ZoneId } from './world.ts';

export interface CityEventTemplate {
  id: string;
  title: string;
  description: string;
  zone: ZoneId | 'all';
  speedMultiplier: number;
  energyDrainMultiplier: number;
  payBonusMultiplier: number;
  durationSec: number;
}

const LAGOS_EVENTS: CityEventTemplate[] = [
  { id: 'lg_1', title: 'Third Mainland Go-Slow', description: 'Go-slow on Third Mainland Bridge, waterfront movement slowed 30% for 5 min.', zone: 'waterfront', speedMultiplier: 0.7, energyDrainMultiplier: 1.0, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'lg_2', title: 'Balogun Flash Market', description: 'Wholesale buyers flood Balogun Market; extra hustle tips in market zone.', zone: 'market', speedMultiplier: 1.0, energyDrainMultiplier: 1.05, payBonusMultiplier: 1.2, durationSec: 300 },
  { id: 'lg_3', title: 'Lekki Atlantic Breeze', description: 'Cool ocean wind sweeps Lekki towers; energy drain reduced 20%.', zone: 'workplace', speedMultiplier: 1.05, energyDrainMultiplier: 0.8, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'lg_4', title: 'Eko Afrobeats Jam', description: 'Live brass band warms up the Social Hub; movement speed +15%.', zone: 'social_hub', speedMultiplier: 1.15, energyDrainMultiplier: 0.9, payBonusMultiplier: 1.15, durationSec: 300 },
  { id: 'lg_5', title: 'NEPA Surge & Gen Hum', description: 'Evening power changeover across residential blocks; watch energy levels.', zone: 'residential', speedMultiplier: 1.0, energyDrainMultiplier: 1.15, payBonusMultiplier: 1.0, durationSec: 300 },
];

const ACCRA_EVENTS: CityEventTemplate[] = [
  { id: 'ac_1', title: 'Harmattan Haze Over Makola', description: 'Harmattan haze over Makola Market, energy drain +10% for 5 min.', zone: 'market', speedMultiplier: 0.95, energyDrainMultiplier: 1.1, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'ac_2', title: 'Coastal Road Sea Breeze', description: 'Fresh Atlantic wind cools Coastal Road near Independence Arch.', zone: 'waterfront', speedMultiplier: 1.1, energyDrainMultiplier: 0.8, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'ac_3', title: 'Osu Night Market Surge', description: 'Street food and design pop-ups boost Accra work payouts +20%.', zone: 'workplace', speedMultiplier: 1.0, energyDrainMultiplier: 1.0, payBonusMultiplier: 1.2, durationSec: 300 },
  { id: 'ac_4', title: 'Highlife Brass Parade', description: 'Celebration near the Social Hub boosts energy recovery.', zone: 'social_hub', speedMultiplier: 1.15, energyDrainMultiplier: 0.85, payBonusMultiplier: 1.1, durationSec: 300 },
  { id: 'ac_5', title: 'Trotro Rush Hour', description: 'Busy commuter wave around residential junctions slows foot traffic slightly.', zone: 'residential', speedMultiplier: 0.85, energyDrainMultiplier: 1.05, payBonusMultiplier: 1.0, durationSec: 300 },
];

const NAIROBI_EVENTS: CityEventTemplate[] = [
  { id: 'nb_1', title: 'Karura Canopy Mist', description: 'Crisp forest mist drifts from Karura Edge; energy drain -20%.', zone: 'waterfront', speedMultiplier: 1.1, energyDrainMultiplier: 0.8, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'nb_2', title: 'KICC Summit Rush', description: 'Tech conference delegates boost workplace payouts +25%.', zone: 'workplace', speedMultiplier: 1.0, energyDrainMultiplier: 1.05, payBonusMultiplier: 1.25, durationSec: 300 },
  { id: 'nb_3', title: 'Matatu Sound Clash', description: 'Colorful Ngong Rd matatus drop bass at the Social Hub.', zone: 'social_hub', speedMultiplier: 1.15, energyDrainMultiplier: 0.95, payBonusMultiplier: 1.15, durationSec: 300 },
  { id: 'nb_4', title: 'Highland Rain Shower', description: 'Quick Nairobi afternoon shower slows market streets 15%.', zone: 'market', speedMultiplier: 0.85, energyDrainMultiplier: 1.1, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'nb_5', title: 'Kilimani Coffee Hour', description: 'Fresh Kenyan AA roast perks up residential blocks.', zone: 'residential', speedMultiplier: 1.1, energyDrainMultiplier: 0.85, payBonusMultiplier: 1.0, durationSec: 300 },
];

const DIASPORA_EVENTS: CityEventTemplate[] = [
  { id: 'di_1', title: 'Transatlantic Flight Rush', description: 'Holiday arrivals fill Diaspora Plaza; transit speed slightly slowed.', zone: 'waterfront', speedMultiplier: 0.8, energyDrainMultiplier: 1.05, payBonusMultiplier: 1.0, durationSec: 300 },
  { id: 'di_2', title: 'Remittance Corridor Peak', description: 'Payday remittance surge boosts Diaspora workplace payouts +25%.', zone: 'workplace', speedMultiplier: 1.0, energyDrainMultiplier: 1.0, payBonusMultiplier: 1.25, durationSec: 300 },
  { id: 'di_3', title: 'Jollof Cook-Off Night', description: 'Packed Afro-Fusion Lounge raises energy & celebration vibes.', zone: 'social_hub', speedMultiplier: 1.15, energyDrainMultiplier: 0.8, payBonusMultiplier: 1.15, durationSec: 300 },
  { id: 'di_4', title: 'Little Lagos Pop-Up', description: 'Weekend Ankara & suya market draws crowds.', zone: 'market', speedMultiplier: 0.95, energyDrainMultiplier: 1.0, payBonusMultiplier: 1.15, durationSec: 300 },
  { id: 'di_5', title: 'Cold Front Drizzle', description: 'Chilly evening drizzle increases energy drain +12%.', zone: 'residential', speedMultiplier: 0.95, energyDrainMultiplier: 1.12, payBonusMultiplier: 1.0, durationSec: 300 },
];

function expandTo50(city: CityId, seeds: CityEventTemplate[]): CityEventTemplate[] {
  const out: CityEventTemplate[] = [];
  const zones: Array<ZoneId> = ['residential', 'market', 'workplace', 'social_hub', 'waterfront'];
  const prefixes = ['Morning', 'Midday', 'Afternoon', 'Rush Hour', 'Twilight', 'Night', 'Weekend', 'Pop-Up', 'Express', 'Festival'];
  for (let i = 0; i < 50; i++) {
    const base = seeds[i % seeds.length];
    const zone = zones[i % zones.length];
    const prefix = prefixes[Math.floor(i / seeds.length) % prefixes.length];
    out.push({
      ...base,
      id: `${city}_ev_${i + 1}`,
      title: i < seeds.length ? base.title : `${prefix}: ${base.title}`,
      zone: i < seeds.length ? base.zone : zone,
    });
  }
  return out;
}

export const PRE_GENERATED_CITY_EVENTS: Record<CityId, CityEventTemplate[]> = {
  lagos: expandTo50('lagos', LAGOS_EVENTS),
  accra: expandTo50('accra', ACCRA_EVENTS),
  nairobi: expandTo50('nairobi', NAIROBI_EVENTS),
  diaspora: expandTo50('diaspora', DIASPORA_EVENTS),
};
