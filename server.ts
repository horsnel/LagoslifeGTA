import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import {
  CITY_CONFIGS,
  CITY_JOBS,
  CITY_NPCS,
  CITY_PORTALS,
  SHOP_ITEMS,
  getCityLocalTime,
  getZoneAt,
  type AvatarConfig,
  type CityId,
  type EmoteType,
  type InteriorId,
} from './src/shared/world.ts';
import {
  adjustNeeds,
  computeAndPersistNeeds,
  createAccount,
  db,
  ensureCityState,
  evaluateWeeklyRent,
  logAnomaly,
  mutateBalance,
  verifyPassword,
  VOICE_DIR,
  type AccountRow,
  type InventoryEntry,
  type JobHistoryEntry,
} from './src/server/db.ts';
import {
  aiLatencySamples,
  generateInterviewQuestions,
  generateNpcDialogue,
  scoreInterviewAnswers,
  transcribeAndModerateVoiceNote,
} from './src/server/aiService.ts';
import { cityManager, wsLatencySamples } from './src/server/cityManager.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VALID_CITIES: CityId[] = ['lagos', 'accra', 'nairobi', 'diaspora'];
function isCityId(v: unknown): v is CityId {
  return typeof v === 'string' && VALID_CITIES.includes(v as CityId);
}

// Signed stateless HMAC Bearer token
function signToken(playerId: string): string {
  const payload = Buffer.from(JSON.stringify({ sub: playerId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string };
    return parsed.sub || null;
  } catch {
    return null;
  }
}

// Rate limiter: 30 game actions / min per player
const gameActionTimestamps = new Map<string, number[]>();
function checkGameActionLimit(playerId: string): boolean {
  const now = Date.now();
  const list = (gameActionTimestamps.get(playerId) || []).filter((t) => now - t < 60_000);
  if (list.length >= 30) {
    gameActionTimestamps.set(playerId, list);
    return false;
  }
  list.push(now);
  gameActionTimestamps.set(playerId, list);
  return true;
}

const httpLatencySamples: number[] = [];
function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx]);
}

// Active interview sessions keyed by playerId
const pendingInterviews = new Map<
  string,
  { id: string; city: CityId; jobId: string; questions: string[]; createdAt: number }
>();

// Pending voice-note presign tokens
const pendingVoiceUploads = new Map<
  string,
  { id: string; playerId: string; username: string; city: CityId; durationSec: number; mimeType: string; expiresAt: number }
>();

function buildPlayerSnapshot(playerId: string) {
  const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(playerId) as AccountRow | undefined;
  if (!acc) return null;

  const inst = cityManager.get(acc.current_city);
  const ev = inst.activeEvent.expiresAt > Date.now() ? inst.activeEvent : null;
  const cityState = ensureCityState(playerId, acc.current_city);
  const zone = getZoneAt(cityState.x, cityState.z);
  const energyMult = ev && (ev.zone === 'all' || ev.zone === zone) ? ev.energyDrainMultiplier : 1;
  const needs = computeAndPersistNeeds(playerId, energyMult);
  const rentStatus = evaluateWeeklyRent(playerId, false);

  return {
    id: acc.id,
    username: acc.username,
    background: acc.background,
    homeCity: acc.home_city,
    currentCity: acc.current_city,
    balance: rentStatus.balance,
    creditScore: rentStatus.creditScore,
    loanPrincipal: acc.loan_principal,
    rentDueAmount: acc.rent_due_amount,
    rentPenaltyTier: rentStatus.penaltyTier,
    rentStatusLabel: rentStatus.status,
    hunger: needs.hunger,
    energy: needs.energy,
    avatar: JSON.parse(acc.avatar_json) as AvatarConfig,
    inventory: JSON.parse(acc.inventory_json) as InventoryEntry[],
    jobHistory: JSON.parse(acc.job_history_json) as JobHistoryEntry[],
    cityState: {
      city: cityState.city,
      assignedJobId: cityState.assigned_job_id,
      hasPaidHome: Boolean(cityState.has_paid_home),
      clockedInAt: cityState.clocked_in_at,
      x: cityState.x,
      z: cityState.z,
      interior: cityState.interior,
    },
  };
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k) out[k] = decodeURIComponent(rest.join('='));
  }
  return out;
}

function detectVisitorCity(req: express.Request): { city: CityId; source: 'cookie' | 'geo' | 'default'; country: string } {
  const cookies = parseCookies(req.headers.cookie);
  if (isCityId(cookies.lagoslife_city)) {
    return { city: cookies.lagoslife_city, source: 'cookie', country: CITY_CONFIGS[cookies.lagoslife_city].countryCode };
  }
  const cc = String(req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || req.headers['x-country-code'] || '').toUpperCase();
  if (cc === 'NG') return { city: 'lagos', source: 'geo', country: 'NG' };
  if (cc === 'GH') return { city: 'accra', source: 'geo', country: 'GH' };
  if (cc === 'KE') return { city: 'nairobi', source: 'geo', country: 'KE' };
  if (cc && cc !== 'XX') return { city: 'diaspora', source: 'geo', country: cc };
  return { city: 'lagos', source: 'default', country: 'NG' };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Latency tracking middleware
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        httpLatencySamples.push(Date.now() - start);
        if (httpLatencySamples.length > 300) httpLatencySamples.shift();
      }
    });
    next();
  });

  function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const playerId = verifyToken(token);
    if (!playerId) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    (req as express.Request & { playerId: string }).playerId = playerId;
    next();
  }

  // 1. Geo detection & manual city preference
  app.get('/api/geo', (req, res) => {
    const detected = detectVisitorCity(req);
    res.json({
      detectedCity: detected.city,
      source: detected.source,
      country: detected.country,
      cities: Object.values(CITY_CONFIGS).map((c) => ({
        id: c.id,
        name: c.name,
        country: c.country,
        route: c.route,
        currencySymbol: c.currencySymbol,
        tagline: c.tagline,
        online: cityManager.get(c.id).players.size,
      })),
    });
  });

  app.post('/api/geo/preference', (req, res) => {
    const { city } = req.body as { city?: string };
    if (!isCityId(city)) {
      res.status(400).json({ error: 'Invalid city.' });
      return;
    }
    res.setHeader(
      'Set-Cookie',
      `lagoslife_city=${encodeURIComponent(city)}; Path=/; Max-Age=${60 * 60 * 24 * 90}; SameSite=None; Secure; Partitioned`,
    );
    res.json({ ok: true, city });
  });

  // 2. Auth: Register / Login / Me
  app.post('/api/auth/register', (req, res) => {
    const { username, password, city, avatar } = req.body as {
      username?: string;
      password?: string;
      city?: string;
      avatar?: AvatarConfig;
    };
    const cleanName = String(username || '').trim();
    if (cleanName.length < 3 || cleanName.length > 20 || !/^[a-zA-Z0-9_]+$/.test(cleanName)) {
      res.status(400).json({ error: 'Username must be 3-20 alphanumeric/underscore characters.' });
      return;
    }
    if (!password || password.length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }
    const targetCity: CityId = isCityId(city) ? city : 'lagos';
    const existing = db.prepare('SELECT id FROM accounts WHERE lower(username) = lower(?)').get(cleanName);
    if (existing) {
      res.status(409).json({ error: 'Username already taken.' });
      return;
    }

    const allowedAccessories = new Set(['bag', 'chain', 'watch', 'earbuds', 'tattoo']);
    const safeHeight =
      typeof avatar?.heightScale === 'number' && Number.isFinite(avatar.heightScale)
        ? Math.max(0.94, Math.min(1.07, avatar.heightScale))
        : 1.0;
    const safeAvatar: AvatarConfig = {
      skinTone: avatar?.skinTone || '#6b3f28',
      hairStyle: avatar?.hairStyle || 'fade',
      hairColor: avatar?.hairColor || '#161414',
      shirtColor: avatar?.shirtColor || '#e8e5df',
      pantsColor: avatar?.pantsColor || '#24364a',
      shoeColor: avatar?.shoeColor || '#18181b',
      outfit: avatar?.outfit || 'street_bomber',
      outerColor: avatar?.outerColor || '#2d2f33',
      topStyle: avatar?.topStyle || 'bomber_hoodie',
      bottomStyle: avatar?.bottomStyle || 'distressed_jeans',
      footwearStyle: avatar?.footwearStyle || 'combat_boots',
      beardStyle: avatar?.beardStyle || 'boxed',
      facePreset: avatar?.facePreset || 'defined',
      build: avatar?.build || 'athletic',
      heightScale: safeHeight,
      accessories: Array.isArray(avatar?.accessories)
        ? avatar.accessories.filter((a): a is NonNullable<AvatarConfig['accessories']>[number] => allowedAccessories.has(a))
        : ['bag', 'chain', 'watch', 'earbuds', 'tattoo'],
    };

    const acc = createAccount({ username: cleanName, password, city: targetCity, avatar: safeAvatar });
    const token = signToken(acc.id);
    const snapshot = buildPlayerSnapshot(acc.id);
    res.json({ token, player: snapshot });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanName = String(username || '').trim();
    const row = db.prepare('SELECT * FROM accounts WHERE lower(username) = lower(?)').get(cleanName) as AccountRow | undefined;
    if (!row || !password || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    const token = signToken(row.id);
    const snapshot = buildPlayerSnapshot(row.id);
    res.json({ token, player: snapshot });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const snapshot = buildPlayerSnapshot(playerId);
    if (!snapshot) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ player: snapshot });
  });

  // 3. City Manifest (Progressive loading & travel prefetch)
  app.get('/api/city/:city/manifest', (req, res) => {
    const cityParam = req.params.city;
    if (!isCityId(cityParam)) {
      res.status(404).json({ error: 'Unknown city.' });
      return;
    }
    const inst = cityManager.get(cityParam);
    const loadCheck = inst.players.size >= 5000 ? { overloaded: true, queueSize: inst.waitingQueue.length } : { overloaded: false };
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({
      config: CITY_CONFIGS[cityParam],
      localTime: getCityLocalTime(cityParam),
      portals: CITY_PORTALS,
      npcs: CITY_NPCS[cityParam],
      jobs: CITY_JOBS[cityParam],
      shopItems: SHOP_ITEMS,
      activeEvent: inst.activeEvent,
      onlineCount: inst.players.size,
      ...loadCheck,
    });
  });

  // 4. Server-authoritative economy mutations (idempotent + append-only ledger)
  app.post('/api/economy/mutate', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    if (!checkGameActionLimit(playerId)) {
      res.status(429).json({ error: 'Action rate limit exceeded (30/min).' });
      return;
    }

    const { action, targetId, idempotencyKey } = req.body as {
      action?: string;
      targetId?: string;
      idempotencyKey?: string;
    };
    if (!action || !idempotencyKey || typeof idempotencyKey !== 'string') {
      res.status(400).json({ error: 'action and idempotencyKey are required.' });
      return;
    }

    const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(playerId) as AccountRow | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (action === 'buy_item') {
      const item = SHOP_ITEMS.find((i) => i.id === targetId);
      if (!item) {
        res.status(400).json({ error: 'Unknown item.' });
        return;
      }
      const mut = mutateBalance({
        playerId,
        idempotencyKey,
        action: 'buy_item',
        amount: -item.priceBase,
        targetId: item.id,
        city: acc.current_city,
        metadata: { itemName: item.name },
      });
      if (!mut.ok) {
        res.status(400).json({ error: mut.error });
        return;
      }
      if (!mut.duplicate) {
        const inv = JSON.parse(acc.inventory_json) as InventoryEntry[];
        const found = inv.find((e) => e.itemId === item.id);
        if (found) found.qty += 1;
        else inv.push({ itemId: item.id, name: item.name, qty: 1, acquiredAt: Date.now() });
        db.prepare('UPDATE accounts SET inventory_json = ? WHERE id = ?').run(JSON.stringify(inv), playerId);
      }
      res.json({ ok: true, player: buildPlayerSnapshot(playerId), ledgerId: mut.ledgerId });
      return;
    }

    if (action === 'use_item') {
      const inv = JSON.parse(acc.inventory_json) as InventoryEntry[];
      const entry = inv.find((e) => e.itemId === targetId && e.qty > 0);
      const item = SHOP_ITEMS.find((i) => i.id === targetId);
      if (!entry || !item || item.category !== 'food') {
        res.status(400).json({ error: 'Consumable item not in inventory.' });
        return;
      }
      entry.qty -= 1;
      const cleaned = inv.filter((e) => e.qty > 0);
      db.prepare('UPDATE accounts SET inventory_json = ? WHERE id = ?').run(JSON.stringify(cleaned), playerId);
      adjustNeeds(playerId, item.hungerRestore, item.energyRestore);
      res.json({ ok: true, player: buildPlayerSnapshot(playerId) });
      return;
    }

    if (action === 'sleep_home') {
      const cs = ensureCityState(playerId, acc.current_city);
      if (cs.interior !== 'home') {
        res.status(400).json({ error: 'Enter your Home interior to rest.' });
        return;
      }
      adjustNeeds(playerId, -5, 45);
      res.json({ ok: true, player: buildPlayerSnapshot(playerId) });
      return;
    }

    if (action === 'eat_home') {
      const cs = ensureCityState(playerId, acc.current_city);
      if (cs.interior !== 'home') {
        res.status(400).json({ error: 'Enter your Home interior to cook.' });
        return;
      }
      const mut = mutateBalance({
        playerId,
        idempotencyKey,
        action: 'home_groceries',
        amount: -600,
        city: acc.current_city,
      });
      if (!mut.ok) {
        res.status(400).json({ error: mut.error });
        return;
      }
      adjustNeeds(playerId, 40, 10);
      res.json({ ok: true, player: buildPlayerSnapshot(playerId) });
      return;
    }

    if (action === 'pay_loan') {
      if (acc.loan_principal <= 0) {
        res.status(400).json({ error: 'No active microloan.' });
        return;
      }
      const payAmt = Math.min(acc.loan_principal, 10_000);
      const mut = mutateBalance({
        playerId,
        idempotencyKey,
        action: 'microloan_repayment',
        amount: -payAmt,
        city: acc.current_city,
      });
      if (!mut.ok) {
        res.status(400).json({ error: mut.error });
        return;
      }
      if (!mut.duplicate) {
        const remaining = acc.loan_principal - payAmt;
        const creditBoost = Math.min(850, acc.credit_score + 15);
        db.prepare('UPDATE accounts SET loan_principal = ?, credit_score = ? WHERE id = ?').run(remaining, creditBoost, playerId);
      }
      res.json({ ok: true, player: buildPlayerSnapshot(playerId) });
      return;
    }

    if (action === 'pay_rent') {
      if (acc.rent_due_amount <= 0) {
        res.status(400).json({ error: 'No rent currently due.' });
        return;
      }
      const mut = mutateBalance({
        playerId,
        idempotencyKey,
        action: 'rent_settlement',
        amount: -acc.rent_due_amount,
        city: acc.current_city,
      });
      if (!mut.ok) {
        res.status(400).json({ error: mut.error });
        return;
      }
      if (!mut.duplicate) {
        db.prepare('UPDATE accounts SET rent_due_amount = 0, rent_penalty_tier = 0, credit_score = ? WHERE id = ?').run(
          Math.min(850, acc.credit_score + 12),
          playerId,
        );
      }
      res.json({ ok: true, player: buildPlayerSnapshot(playerId) });
      return;
    }

    if (action === 'trigger_rent_cycle') {
      const result = evaluateWeeklyRent(playerId, true);
      res.json({ ok: true, rentResult: result, player: buildPlayerSnapshot(playerId) });
      return;
    }

    logAnomaly(playerId, 'unknown_economy_action', { action });
    res.status(400).json({ error: 'Unsupported economy action.' });
  });

  app.get('/api/economy/ledger', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const rows = db
      .prepare('SELECT id, action, amount, balance_after, target_id, city, created_at FROM ledger WHERE player_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(playerId);
    res.json({ ledger: rows });
  });

  // 5. Jobs & AI 3-Question Interview + 5m Proximity Clock-In
  app.post('/api/jobs/interview/start', requireAuth, async (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const { jobId } = req.body as { jobId?: string };
    const acc = db.prepare('SELECT current_city FROM accounts WHERE id = ?').get(playerId) as { current_city: CityId } | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const job = CITY_JOBS[acc.current_city].find((j) => j.id === jobId);
    if (!job) {
      res.status(400).json({ error: 'Job not found in current city.' });
      return;
    }
    const questions = await generateInterviewQuestions(acc.current_city, job);
    const interviewId = crypto.randomUUID();
    pendingInterviews.set(playerId, { id: interviewId, city: acc.current_city, jobId: job.id, questions, createdAt: Date.now() });
    res.json({ interviewId, job, questions });
  });

  app.post('/api/jobs/interview/submit', requireAuth, async (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const { interviewId, answers, audioAnswers } = req.body as {
      interviewId?: string;
      answers?: string[];
      audioAnswers?: Array<{ base64: string; mimeType: string } | null>;
    };

    const session = pendingInterviews.get(playerId);
    if (!session || session.id !== interviewId) {
      res.status(400).json({ error: 'Interview session expired or not found.' });
      return;
    }
    pendingInterviews.delete(playerId);

    const job = CITY_JOBS[session.city].find((j) => j.id === session.jobId);
    if (!job) {
      res.status(400).json({ error: 'Job missing.' });
      return;
    }

    const finalAnswers: string[] = [];
    for (let i = 0; i < 3; i++) {
      let text = String(answers?.[i] || '').trim();
      const audio = audioAnswers?.[i];
      if (!text && audio?.base64) {
        const tx = await transcribeAndModerateVoiceNote(audio.base64, audio.mimeType || 'audio/webm');
        text = tx.transcript;
      }
      finalAnswers.push(text);
    }

    const result = await scoreInterviewAnswers({
      playerId,
      city: session.city,
      job,
      questions: session.questions,
      answers: finalAnswers,
    });

    if (result.hired) {
      ensureCityState(playerId, session.city);
      db.prepare('UPDATE city_player_state SET assigned_job_id = ?, clocked_in_at = NULL WHERE player_id = ? AND city = ?').run(
        job.id,
        playerId,
        session.city,
      );
      const acc = db.prepare('SELECT job_history_json FROM accounts WHERE id = ?').get(playerId) as { job_history_json: string };
      const history = JSON.parse(acc.job_history_json) as JobHistoryEntry[];
      history.unshift({ jobId: job.id, title: job.title, city: session.city, score: result.score, hiredAt: Date.now() });
      db.prepare('UPDATE accounts SET job_history_json = ? WHERE id = ?').run(JSON.stringify(history.slice(0, 20)), playerId);
    }

    res.json({ ...result, job, player: buildPlayerSnapshot(playerId) });
  });

  app.post('/api/jobs/clock-in', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const acc = db.prepare('SELECT current_city FROM accounts WHERE id = ?').get(playerId) as { current_city: CityId } | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const cs = ensureCityState(playerId, acc.current_city);
    if (!cs.assigned_job_id) {
      res.status(400).json({ error: 'Pass a job interview first before clocking in.' });
      return;
    }
    const job = CITY_JOBS[acc.current_city].find((j) => j.id === cs.assigned_job_id);
    if (!job) {
      res.status(400).json({ error: 'Assigned job not valid for this city.' });
      return;
    }

    // Read authoritative live position from CityInstance if connected, else DB
    const live = cityManager.get(acc.current_city).players.get(playerId);
    const px = live ? live.x : cs.x;
    const pz = live ? live.z : cs.z;
    const interior = live ? live.interior : cs.interior;
    const dist = Math.hypot(px - job.workplacePos.x, pz - job.workplacePos.z);

    if (interior !== 'workplace' || dist > 5.0) {
      res.status(400).json({
        error: `You must be inside the Workplace within 5m of the Shift Terminal to clock in (currently ${interior}, ${dist.toFixed(1)}m away).`,
      });
      return;
    }

    const now = Date.now();
    db.prepare('UPDATE city_player_state SET clocked_in_at = ? WHERE player_id = ? AND city = ?').run(now, playerId, acc.current_city);
    res.json({ ok: true, clockedInAt: now, shiftSeconds: job.shiftSeconds, player: buildPlayerSnapshot(playerId) });
  });

  app.post('/api/jobs/clock-out', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const { idempotencyKey } = req.body as { idempotencyKey?: string };
    const acc = db.prepare('SELECT current_city FROM accounts WHERE id = ?').get(playerId) as { current_city: CityId } | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const cs = ensureCityState(playerId, acc.current_city);
    if (!cs.assigned_job_id || !cs.clocked_in_at) {
      res.status(400).json({ error: 'You are not clocked in.' });
      return;
    }
    const job = CITY_JOBS[acc.current_city].find((j) => j.id === cs.assigned_job_id);
    if (!job) {
      res.status(400).json({ error: 'Job missing.' });
      return;
    }

    const elapsedSec = (Date.now() - cs.clocked_in_at) / 1000;
    if (elapsedSec < job.shiftSeconds) {
      res.status(400).json({
        error: `Shift in progress (${Math.ceil(job.shiftSeconds - elapsedSec)}s remaining).`,
      });
      return;
    }

    const inst = cityManager.get(acc.current_city);
    const ev = inst.activeEvent.expiresAt > Date.now() ? inst.activeEvent : null;
    const payMult = ev && (ev.zone === 'all' || ev.zone === 'workplace') ? ev.payBonusMultiplier : 1;
    const payout = Math.round(job.payBase * payMult);

    const mut = mutateBalance({
      playerId,
      idempotencyKey: idempotencyKey || `shift_${playerId}_${cs.clocked_in_at}`,
      action: 'job_shift_payout',
      amount: payout,
      targetId: job.id,
      city: acc.current_city,
      metadata: { payMult, elapsedSec: Math.round(elapsedSec) },
    });
    if (!mut.ok) {
      res.status(400).json({ error: mut.error });
      return;
    }

    db.prepare('UPDATE city_player_state SET clocked_in_at = NULL WHERE player_id = ? AND city = ?').run(playerId, acc.current_city);
    adjustNeeds(playerId, -8, -18);
    res.json({ ok: true, payout, player: buildPlayerSnapshot(playerId) });
  });

  // 6. AI NPC Dialogue (proximity verified + 1hr cache + 3-interaction memory)
  app.post('/api/npc/interact', requireAuth, async (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const { npcId, message } = req.body as { npcId?: string; message?: string };
    const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(playerId) as AccountRow | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const npc = CITY_NPCS[acc.current_city].find((n) => n.id === npcId);
    if (!npc) {
      res.status(404).json({ error: 'NPC not found.' });
      return;
    }

    const cs = ensureCityState(playerId, acc.current_city);
    const live = cityManager.get(acc.current_city).players.get(playerId);
    const px = live ? live.x : cs.x;
    const pz = live ? live.z : cs.z;
    const dist = Math.hypot(px - npc.x, pz - npc.z);
    if (dist > 7.5) {
      res.status(400).json({ error: `Move closer to ${npc.name} (${dist.toFixed(1)}m away).` });
      return;
    }

    const job = cs.assigned_job_id ? CITY_JOBS[acc.current_city].find((j) => j.id === cs.assigned_job_id)?.title || null : null;
    const bracket = acc.balance >= 200_000 ? 'Baller' : acc.balance >= 50_000 ? 'Hustler' : 'Grinding';

    const result = await generateNpcDialogue({
      playerId,
      username: acc.username,
      city: acc.current_city,
      npc,
      jobTitle: job,
      balanceBracket: bracket,
      userMessage: message,
    });

    res.json({ npc, ...result });
  });

  // 7. Cross-City Travel (Server-authoritative fare + state transfer)
  app.post('/api/travel', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    const { targetCity, idempotencyKey } = req.body as { targetCity?: string; idempotencyKey?: string };
    if (!isCityId(targetCity)) {
      res.status(400).json({ error: 'Invalid destination city.' });
      return;
    }

    const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(playerId) as AccountRow | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (acc.current_city === targetCity) {
      res.json({ ok: true, route: CITY_CONFIGS[targetCity].route, player: buildPlayerSnapshot(playerId) });
      return;
    }

    const fare = CITY_CONFIGS[targetCity].travelCostBase;
    const mut = mutateBalance({
      playerId,
      idempotencyKey: idempotencyKey || `travel_${playerId}_${targetCity}_${Date.now()}`,
      action: 'intercity_flight',
      amount: -fare,
      targetId: targetCity,
      city: acc.current_city,
      metadata: { from: acc.current_city, to: targetCity },
    });
    if (!mut.ok) {
      res.status(400).json({ error: mut.error });
      return;
    }

    // Remove from old city instance cleanly
    cityManager.get(acc.current_city).removePlayer(playerId);
    db.prepare('UPDATE accounts SET current_city = ? WHERE id = ?').run(targetCity, playerId);
    ensureCityState(playerId, targetCity);
    // Travel costs 1 game day of light hunger/energy
    adjustNeeds(playerId, -12, -15);

    res.setHeader(
      'Set-Cookie',
      `lagoslife_city=${encodeURIComponent(targetCity)}; Path=/; Max-Age=${60 * 60 * 24 * 90}; SameSite=None; Secure; Partitioned`,
    );

    res.json({
      ok: true,
      route: CITY_CONFIGS[targetCity].route,
      player: buildPlayerSnapshot(playerId),
    });
  });

  // 8. Voice Notes (Presigned upload + Server-side Gemini transcription & moderation + Streaming)
  app.post('/api/voice-notes/presign', requireAuth, (req, res) => {
    const playerId = (req as express.Request & { playerId: string }).playerId;
    if (!checkGameActionLimit(playerId)) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }
    const { durationSec, mimeType } = req.body as { durationSec?: number; mimeType?: string };
    const dur = Math.max(0.5, Math.min(30, Number(durationSec || 3)));
    const acc = db.prepare('SELECT username, current_city FROM accounts WHERE id = ?').get(playerId) as
      | { username: string; current_city: CityId }
      | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const id = crypto.randomUUID();
    pendingVoiceUploads.set(id, {
      id,
      playerId,
      username: acc.username,
      city: acc.current_city,
      durationSec: dur,
      mimeType: String(mimeType || 'audio/webm'),
      expiresAt: Date.now() + 120_000,
    });
    res.json({ id, uploadUrl: `/api/voice-notes/upload/${id}` });
  });

  app.put(
    '/api/voice-notes/upload/:id',
    requireAuth,
    express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '3mb' }),
    async (req, res) => {
      const playerId = (req as express.Request & { playerId: string }).playerId;
      const uploadId = req.params.id;
      const pending = pendingVoiceUploads.get(uploadId);
      if (!pending || pending.playerId !== playerId || pending.expiresAt < Date.now()) {
        res.status(403).json({ error: 'Invalid or expired presigned voice upload.' });
        return;
      }
      pendingVoiceUploads.delete(uploadId);

      const buf = req.body as Buffer;
      if (!Buffer.isBuffer(buf) || buf.length < 32) {
        res.status(400).json({ error: 'Empty audio payload.' });
        return;
      }

      // Path confinement check
      const safeName = `${uploadId.replace(/[^a-zA-Z0-9_-]/g, '')}.webm`;
      const resolvedPath = path.resolve(VOICE_DIR, safeName);
      if (!resolvedPath.startsWith(VOICE_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid storage path.' });
        return;
      }

      // Transcribe & moderate before broadcasting
      const mod = await transcribeAndModerateVoiceNote(buf.toString('base64'), pending.mimeType);
      if (!mod.approved) {
        logAnomaly(playerId, 'voice_note_moderated', { transcript: mod.transcript });
        res.status(422).json({ error: 'Voice note blocked by community moderation.', transcript: mod.transcript });
        return;
      }

      fs.writeFileSync(resolvedPath, buf);

      const inst = cityManager.get(pending.city);
      const live = inst.players.get(playerId);
      const zone = live ? live.zone : 'social_hub';
      const now = Date.now();

      db.prepare(
        `INSERT INTO voice_notes (id, player_id, username, city, zone, duration_sec, mime_type, file_path, transcript, moderation_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`,
      ).run(uploadId, playerId, pending.username, pending.city, zone, pending.durationSec, pending.mimeType, safeName, mod.transcript, now);

      const voiceMsg = {
        id: uploadId,
        playerId,
        username: pending.username,
        zone,
        durationSec: pending.durationSec,
        transcript: mod.transcript,
        streamUrl: `/api/voice-notes/stream/${uploadId}`,
        createdAt: now,
      };
      inst.broadcastVoiceNote(voiceMsg);

      res.json({ ok: true, voiceNote: voiceMsg });
    },
  );

  app.get('/api/voice-notes/stream/:id', (req, res) => {
    const id = req.params.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const row = db.prepare('SELECT file_path, mime_type FROM voice_notes WHERE id = ?').get(id) as
      | { file_path: string; mime_type: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Voice note not found.' });
      return;
    }
    const resolved = path.resolve(VOICE_DIR, row.file_path);
    if (!resolved.startsWith(VOICE_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Audio missing.' });
      return;
    }
    res.setHeader('Content-Type', row.mime_type.split(';')[0] || 'audio/webm');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    fs.createReadStream(resolved).pipe(res);
  });

  // 9. Monitoring & Telemetry Dashboard API
  app.get('/api/monitoring/metrics', (_req, res) => {
    const ledgerCount = (db.prepare('SELECT COUNT(*) as c FROM ledger').get() as { c: number }).c;
    const accountCount = (db.prepare('SELECT COUNT(*) as c FROM accounts').get() as { c: number }).c;
    const anomalies = db
      .prepare('SELECT id, player_id, type, details_json, created_at FROM anomaly_queue ORDER BY created_at DESC LIMIT 15')
      .all();

    res.json({
      timestamp: Date.now(),
      totalOnline: cityManager.getTotalOnline(),
      totalAccounts: accountCount,
      ledgerEntries: ledgerCount,
      latency: {
        httpP50Ms: percentile(httpLatencySamples, 50),
        httpP95Ms: percentile(httpLatencySamples, 95),
        wsP50Ms: percentile(wsLatencySamples, 50),
        wsP95Ms: percentile(wsLatencySamples, 95),
        aiP50Ms: percentile(aiLatencySamples, 50),
        aiP95Ms: percentile(aiLatencySamples, 95),
      },
      cities: cityManager.getStatusSummary(),
      anomalies,
    });
  });

  // Create HTTP server and attach WebSocket Server on /ws
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const token = url.searchParams.get('token') || '';
    const cityParam = url.searchParams.get('city') || '';

    const playerId = verifyToken(token);
    if (!playerId) {
      ws.send(JSON.stringify({ type: 'error', message: 'Unauthorized WebSocket token.' }));
      ws.close(4001, 'Unauthorized');
      return;
    }

    const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(playerId) as AccountRow | undefined;
    if (!acc) {
      ws.close(4004, 'Account not found');
      return;
    }

    const city: CityId = isCityId(cityParam) ? cityParam : acc.current_city;
    if (acc.current_city !== city) {
      db.prepare('UPDATE accounts SET current_city = ? WHERE id = ?').run(city, playerId);
    }

    const inst = cityManager.get(city);
    const loadCheck = inst.checkLoadShedding(playerId);
    if (!loadCheck.allowed) {
      ws.send(JSON.stringify({ type: 'queued', position: loadCheck.position, message: loadCheck.message }));
      ws.close(4008, 'City at capacity');
      return;
    }

    const cs = ensureCityState(playerId, city);
    const avatar = JSON.parse(acc.avatar_json) as AvatarConfig;

    inst.addPlayer({
      playerId,
      username: acc.username,
      avatar,
      x: cs.x,
      z: cs.z,
      yaw: 0,
      interior: cs.interior,
      zone: getZoneAt(cs.x, cs.z),
      emote: 'none',
      emoteUntil: 0,
      speed: 0,
      lastSeq: 0,
      lastMoveAt: Date.now(),
      aoiKey: '0,0',
      aoiCx: 0,
      aoiCz: 0,
      chatTimestamps: [],
      actionTimestamps: [],
      ws,
      pendingChats: [],
      pendingVoiceNotes: [],
    });

    ws.send(
      JSON.stringify({
        type: 'welcome',
        city,
        playerId,
        x: cs.x,
        z: cs.z,
        interior: cs.interior,
        activeEvent: inst.activeEvent,
      }),
    );

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as { type: string; [key: string]: unknown };
        const p = inst.players.get(playerId);
        if (!p) return;

        if (msg.type === 'move_intent') {
          inst.handleMoveIntent(playerId, {
            seq: Number(msg.seq || 0),
            dx: Number(msg.dx || 0),
            dz: Number(msg.dz || 0),
            sprint: Boolean(msg.sprint),
            interior: (['exterior', 'home', 'workplace', 'social_hub'].includes(String(msg.interior))
              ? msg.interior
              : p.interior) as InteriorId,
            yaw: Number(msg.yaw || 0),
            clientTs: Number(msg.clientTs || 0),
          });
        } else if (msg.type === 'emote') {
          const emote = (['none', 'wave', 'dance', 'cheer'].includes(String(msg.emote)) ? msg.emote : 'wave') as EmoteType;
          inst.handleEmote(playerId, emote);
        } else if (msg.type === 'chat') {
          const res = inst.handleZoneChat(playerId, String(msg.text || ''));
          if (!res.ok) {
            ws.send(JSON.stringify({ type: 'toast', level: 'warn', text: res.error }));
          }
        } else if (msg.type === 'ayo_join') {
          if (p.interior !== 'social_hub') {
            ws.send(JSON.stringify({ type: 'toast', level: 'warn', text: 'Enter the Social Hub to play Ayo!' }));
            return;
          }
          const match = inst.joinOrStartAyo(playerId, p.username);
          ws.send(JSON.stringify({ type: 'ayo_state', match }));
        } else if (msg.type === 'ayo_move') {
          const res = inst.playAyoMove(playerId, Number(msg.pitIndex));
          if (!res.ok) ws.send(JSON.stringify({ type: 'toast', level: 'warn', text: res.error }));
        } else if (msg.type === 'quiz_join') {
          if (p.interior !== 'social_hub') {
            ws.send(JSON.stringify({ type: 'toast', level: 'warn', text: 'Enter the Social Hub to play Culture Quiz!' }));
            return;
          }
          await inst.startOrJoinQuiz();
          ws.send(JSON.stringify({ type: 'quiz_state', quiz: inst.serializeQuiz() }));
        } else if (msg.type === 'quiz_answer') {
          const res = inst.answerQuiz(playerId, p.username, Number(msg.optionIndex));
          ws.send(JSON.stringify({ type: 'quiz_result', ...res }));
        } else if (msg.type === 'rhythm_start') {
          if (p.interior !== 'social_hub') {
            ws.send(JSON.stringify({ type: 'toast', level: 'warn', text: 'Enter the Social Hub to play Rhythm Tap!' }));
            return;
          }
          const session = inst.startRhythm(playerId);
          ws.send(JSON.stringify({ type: 'rhythm_session', session }));
        } else if (msg.type === 'rhythm_submit') {
          const res = inst.submitRhythm(playerId, String(msg.sessionId || ''), (msg.taps as number[]) || []);
          ws.send(JSON.stringify({ type: 'rhythm_result', ...res }));
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      inst.removePlayer(playerId);
    });
  });

  // Mount Vite middleware in development, or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Lagos Life: Continental server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
