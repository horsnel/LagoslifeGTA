import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AvatarConfig, BackgroundType, CityId, InteriorId } from '../shared/world.ts';
import { CITY_CONFIGS, getCityLocalTime } from '../shared/world.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const VOICE_DIR = path.resolve(DATA_DIR, 'voice_notes');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(VOICE_DIR)) fs.mkdirSync(VOICE_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'lagos_life.sqlite'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    background TEXT NOT NULL CHECK (background IN ('nepo', 'lapo')),
    home_city TEXT NOT NULL,
    current_city TEXT NOT NULL,
    balance INTEGER NOT NULL,
    credit_score INTEGER NOT NULL DEFAULT 650,
    loan_principal INTEGER NOT NULL DEFAULT 0,
    rent_due_amount INTEGER NOT NULL DEFAULT 0,
    rent_penalty_tier INTEGER NOT NULL DEFAULT 0,
    last_rent_week TEXT NOT NULL DEFAULT '',
    hunger REAL NOT NULL DEFAULT 88,
    energy REAL NOT NULL DEFAULT 92,
    needs_updated_at INTEGER NOT NULL,
    avatar_json TEXT NOT NULL,
    inventory_json TEXT NOT NULL DEFAULT '[]',
    job_history_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ledger (
    id TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    action TEXT NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    target_id TEXT,
    city TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS city_player_state (
    player_id TEXT NOT NULL,
    city TEXT NOT NULL,
    assigned_job_id TEXT,
    has_paid_home INTEGER NOT NULL DEFAULT 0,
    clocked_in_at INTEGER,
    x REAL NOT NULL DEFAULT 0,
    z REAL NOT NULL DEFAULT 8,
    interior TEXT NOT NULL DEFAULT 'exterior',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, city)
  );

  CREATE TABLE IF NOT EXISTS voice_notes (
    id TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    username TEXT NOT NULL,
    city TEXT NOT NULL,
    zone TEXT NOT NULL,
    duration_sec REAL NOT NULL,
    mime_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    transcript TEXT NOT NULL DEFAULT '',
    moderation_status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS npc_memories (
    player_id TEXT NOT NULL,
    city TEXT NOT NULL,
    npc_id TEXT NOT NULL,
    interactions_json TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (player_id, city, npc_id)
  );

  CREATE TABLE IF NOT EXISTS anomaly_queue (
    id TEXT PRIMARY KEY,
    player_id TEXT NOT NULL,
    type TEXT NOT NULL,
    details_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
`);

export interface AccountRow {
  id: string;
  username: string;
  password_hash: string;
  background: BackgroundType;
  home_city: CityId;
  current_city: CityId;
  balance: number;
  credit_score: number;
  loan_principal: number;
  rent_due_amount: number;
  rent_penalty_tier: number;
  last_rent_week: string;
  hunger: number;
  energy: number;
  needs_updated_at: number;
  avatar_json: string;
  inventory_json: string;
  job_history_json: string;
  created_at: number;
}

export interface CityPlayerStateRow {
  player_id: string;
  city: CityId;
  assigned_job_id: string | null;
  has_paid_home: number;
  clocked_in_at: number | null;
  x: number;
  z: number;
  interior: InteriorId;
  updated_at: number;
}

export interface InventoryEntry {
  itemId: string;
  name: string;
  qty: number;
  acquiredAt: number;
}

export interface JobHistoryEntry {
  jobId: string;
  title: string;
  city: CityId;
  score: number;
  hiredAt: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Server-computed needs decay from timestamp on every read/write
export function computeAndPersistNeeds(playerId: string, energyDrainMult = 1): { hunger: number; energy: number } {
  const row = db.prepare('SELECT hunger, energy, needs_updated_at FROM accounts WHERE id = ?').get(playerId) as
    | { hunger: number; energy: number; needs_updated_at: number }
    | undefined;
  if (!row) return { hunger: 80, energy: 80 };

  const now = Date.now();
  const elapsedMin = Math.max(0, (now - row.needs_updated_at) / 60_000);
  if (elapsedMin < 0.02) {
    return { hunger: Number(row.hunger.toFixed(1)), energy: Number(row.energy.toFixed(1)) };
  }

  // Decay: ~1.2 hunger/min, ~1.5 energy/min * event multiplier
  const nextHunger = Math.max(0, Math.min(100, row.hunger - elapsedMin * 1.2));
  const nextEnergy = Math.max(0, Math.min(100, row.energy - elapsedMin * 1.5 * energyDrainMult));

  db.prepare('UPDATE accounts SET hunger = ?, energy = ?, needs_updated_at = ? WHERE id = ?').run(
    nextHunger,
    nextEnergy,
    now,
    playerId,
  );
  return { hunger: Number(nextHunger.toFixed(1)), energy: Number(nextEnergy.toFixed(1)) };
}

export function adjustNeeds(playerId: string, hungerDelta: number, energyDelta: number): { hunger: number; energy: number } {
  const current = computeAndPersistNeeds(playerId);
  const nextHunger = Math.max(0, Math.min(100, current.hunger + hungerDelta));
  const nextEnergy = Math.max(0, Math.min(100, current.energy + energyDelta));
  db.prepare('UPDATE accounts SET hunger = ?, energy = ?, needs_updated_at = ? WHERE id = ?').run(
    nextHunger,
    nextEnergy,
    Date.now(),
    playerId,
  );
  return { hunger: Number(nextHunger.toFixed(1)), energy: Number(nextEnergy.toFixed(1)) };
}

export function logAnomaly(playerId: string, type: string, details: Record<string, unknown>): void {
  db.prepare('INSERT INTO anomaly_queue (id, player_id, type, details_json, created_at) VALUES (?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    playerId,
    type,
    JSON.stringify(details),
    Date.now(),
  );
}

// Atomic, idempotent server-authoritative currency mutation
export function mutateBalance(params: {
  playerId: string;
  idempotencyKey: string;
  action: string;
  amount: number; // positive = credit, negative = debit
  targetId?: string;
  city: CityId;
  allowNegative?: boolean;
  metadata?: Record<string, unknown>;
}): { ok: true; balance: number; duplicate: boolean; ledgerId: string } | { ok: false; error: string } {
  const { playerId, idempotencyKey, action, amount, targetId = null, city, allowNegative = false, metadata = {} } = params;
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
    return { ok: false, error: 'Amount must be an integer.' };
  }
  if (Math.abs(amount) > 5_000_000) {
    logAnomaly(playerId, 'impossible_money_delta', { action, amount, city });
    return { ok: false, error: 'Transaction flagged for excessive delta.' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT id, balance_after FROM ledger WHERE idempotency_key = ?').get(idempotencyKey) as
      | { id: string; balance_after: number }
      | undefined;
    if (existing) {
      db.exec('COMMIT');
      return { ok: true, balance: existing.balance_after, duplicate: true, ledgerId: existing.id };
    }

    const account = db.prepare('SELECT balance FROM accounts WHERE id = ?').get(playerId) as { balance: number } | undefined;
    if (!account) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'Account not found.' };
    }

    const nextBalance = account.balance + amount;
    if (!allowNegative && nextBalance < 0) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'Insufficient funds.' };
    }

    const ledgerId = crypto.randomUUID();
    db.prepare('UPDATE accounts SET balance = ? WHERE id = ?').run(nextBalance, playerId);
    db.prepare(
      'INSERT INTO ledger (id, player_id, idempotency_key, action, amount, balance_after, target_id, city, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(ledgerId, playerId, idempotencyKey, action, amount, nextBalance, targetId, city, JSON.stringify(metadata), Date.now());

    db.exec('COMMIT');
    return { ok: true, balance: nextBalance, duplicate: false, ledgerId };
  } catch (err) {
    db.exec('ROLLBACK');
    return { ok: false, error: err instanceof Error ? err.message : 'Ledger error' };
  }
}

export function createAccount(params: {
  username: string;
  password: string;
  city: CityId;
  avatar: AvatarConfig;
}): AccountRow {
  const id = crypto.randomUUID();
  const now = Date.now();
  // Server assigns Nepo vs Lapo randomly (35% Nepo, 65% Lapo) — never client-trusted
  const background: BackgroundType = crypto.randomInt(100) < 35 ? 'nepo' : 'lapo';
  const cfg = CITY_CONFIGS[params.city];
  const startingBalance = background === 'nepo' ? 250_000 : 18_000;
  const loanPrincipal = background === 'lapo' ? 50_000 : 0;
  const rentDue = background === 'lapo' ? cfg.rentWeeklyBase : 0;
  const creditScore = background === 'nepo' ? 740 : 610;
  const localTime = getCityLocalTime(params.city, now);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO accounts (
        id, username, password_hash, background, home_city, current_city,
        balance, credit_score, loan_principal, rent_due_amount, rent_penalty_tier,
        last_rent_week, hunger, energy, needs_updated_at, avatar_json,
        inventory_json, job_history_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]', ?)`,
    ).run(
      id,
      params.username,
      hashPassword(params.password),
      background,
      params.city,
      params.city,
      startingBalance,
      creditScore,
      loanPrincipal,
      rentDue,
      0,
      localTime.weekKey,
      90,
      95,
      now,
      JSON.stringify(params.avatar),
      now,
    );

    db.prepare(
      `INSERT INTO city_player_state (player_id, city, assigned_job_id, has_paid_home, clocked_in_at, x, z, interior, updated_at)
       VALUES (?, ?, NULL, ?, NULL, -10.8, 20, 'exterior', ?)`,
    ).run(id, params.city, background === 'nepo' ? 1 : 0, now);

    db.prepare(
      `INSERT INTO ledger (id, player_id, idempotency_key, action, amount, balance_after, target_id, city, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      id,
      `genesis_${id}`,
      background === 'nepo' ? 'nepo_trust_grant' : 'lapo_microloan_start',
      startingBalance,
      startingBalance,
      params.city,
      JSON.stringify({ background, loanPrincipal, rentDue }),
      now,
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as unknown as AccountRow;
}

export function ensureCityState(playerId: string, city: CityId): CityPlayerStateRow {
  const existing = db.prepare('SELECT * FROM city_player_state WHERE player_id = ? AND city = ?').get(playerId, city) as
    | CityPlayerStateRow
    | undefined;
  if (existing) return existing;

  const account = db.prepare('SELECT background, home_city FROM accounts WHERE id = ?').get(playerId) as
    | { background: BackgroundType; home_city: CityId }
    | undefined;
  const hasPaidHome = account && account.background === 'nepo' && account.home_city === city ? 1 : 0;
  const now = Date.now();
  db.prepare(
    `INSERT INTO city_player_state (player_id, city, assigned_job_id, has_paid_home, clocked_in_at, x, z, interior, updated_at)
     VALUES (?, ?, NULL, ?, NULL, -10.8, 20, 'exterior', ?)`,
  ).run(playerId, city, hasPaidHome, now);
  return db.prepare('SELECT * FROM city_player_state WHERE player_id = ? AND city = ?').get(playerId, city) as unknown as CityPlayerStateRow;
}

// Evaluate Saturday 00:00 city-local rent cycle
export function evaluateWeeklyRent(playerId: string, forceCycle = false): {
  triggered: boolean;
  status: string;
  penaltyTier: number;
  balance: number;
  creditScore: number;
} {
  const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(playerId) as AccountRow | undefined;
  if (!acc) throw new Error('Account not found');

  const cityState = ensureCityState(playerId, acc.current_city);
  const local = getCityLocalTime(acc.current_city);
  const isSaturdayWindow = local.dayOfWeek === 'Sat' && local.hour >= 0;

  if (!forceCycle && (acc.last_rent_week === local.weekKey || !isSaturdayWindow)) {
    return {
      triggered: false,
      status: cityState.has_paid_home ? 'Paid Home (No Rent)' : acc.rent_penalty_tier > 0 ? `Penalty Tier ${acc.rent_penalty_tier}` : 'Current',
      penaltyTier: acc.rent_penalty_tier,
      balance: acc.balance,
      creditScore: acc.credit_score,
    };
  }

  if (cityState.has_paid_home) {
    db.prepare('UPDATE accounts SET last_rent_week = ? WHERE id = ?').run(local.weekKey, playerId);
    return { triggered: true, status: 'Paid Home (Exempt)', penaltyTier: 0, balance: acc.balance, creditScore: acc.credit_score };
  }

  const baseRent = CITY_CONFIGS[acc.current_city].rentWeeklyBase;
  const due = acc.rent_due_amount > 0 ? acc.rent_due_amount : baseRent;
  const key = forceCycle ? `rent_manual_${playerId}_${Date.now()}` : `rent_${local.weekKey}_${playerId}`;

  if (acc.balance >= due) {
    const res = mutateBalance({
      playerId,
      idempotencyKey: key,
      action: 'weekly_rent_payment',
      amount: -due,
      city: acc.current_city,
      metadata: { weekKey: local.weekKey, baseRent },
    });
    const newCredit = Math.min(850, acc.credit_score + 10);
    db.prepare('UPDATE accounts SET rent_due_amount = ?, rent_penalty_tier = 0, last_rent_week = ?, credit_score = ? WHERE id = ?').run(
      baseRent,
      local.weekKey,
      newCredit,
      playerId,
    );
    return {
      triggered: true,
      status: 'Rent Paid on Time (+10 Credit)',
      penaltyTier: 0,
      balance: res.ok ? res.balance : acc.balance,
      creditScore: newCredit,
    };
  }

  // Insufficient funds -> escalate penalty tier (1: Late Fee -> 2: Eviction Notice -> 3: Credit Score Drop)
  const nextTier = Math.min(3, acc.rent_penalty_tier + 1);
  const lateFee = Math.round(baseRent * 0.15);
  const nextDue = due + lateFee;
  const creditDrop = nextTier >= 3 ? 40 : nextTier === 2 ? 20 : 10;
  const nextCredit = Math.max(300, acc.credit_score - creditDrop);

  db.prepare('UPDATE accounts SET rent_due_amount = ?, rent_penalty_tier = ?, last_rent_week = ?, credit_score = ? WHERE id = ?').run(
    nextDue,
    nextTier,
    local.weekKey,
    nextCredit,
    playerId,
  );
  db.prepare(
    'INSERT OR IGNORE INTO ledger (id, player_id, idempotency_key, action, amount, balance_after, target_id, city, metadata_json, created_at) VALUES (?, ?, ?, ?, 0, ?, NULL, ?, ?, ?)',
  ).run(
    crypto.randomUUID(),
    playerId,
    key,
    `rent_penalty_tier_${nextTier}`,
    acc.balance,
    acc.current_city,
    JSON.stringify({ nextDue, lateFee, creditDrop, nextTier }),
    Date.now(),
  );

  const label = nextTier === 1 ? 'Late Fee (+15%)' : nextTier === 2 ? 'Eviction Warning' : 'Credit Score Drop (-40)';
  return { triggered: true, status: label, penaltyTier: nextTier, balance: acc.balance, creditScore: nextCredit };
}
