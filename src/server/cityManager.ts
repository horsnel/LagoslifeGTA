import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import type {
  AvatarConfig,
  CityId,
  EmoteType,
  InteriorId,
  ZoneId,
} from '../shared/world.ts';
import {
  CITY_CONFIGS,
  get3x3AoiKeys,
  getAoiCell,
  getZoneAt,
  stepPlayerMovement,
} from '../shared/world.ts';
import { PRE_GENERATED_CITY_EVENTS, type CityEventTemplate } from '../shared/events.ts';
import { filterProfanity, generateCityQuiz, generateDynamicCityEvent, type QuizQuestion } from './aiService.ts';
import { db, logAnomaly, mutateBalance } from './db.ts';

export interface ActivePlayer {
  playerId: string;
  username: string;
  avatar: AvatarConfig;
  x: number;
  z: number;
  yaw: number;
  interior: InteriorId;
  zone: ZoneId;
  emote: EmoteType;
  emoteUntil: number;
  speed: number;
  lastSeq: number;
  lastMoveAt: number;
  aoiKey: string;
  aoiCx: number;
  aoiCz: number;
  chatTimestamps: number[];
  actionTimestamps: number[];
  ws: WebSocket;
  pendingChats: Array<{
    id: string;
    playerId: string;
    username: string;
    zone: ZoneId;
    text: string;
    createdAt: number;
  }>;
  pendingVoiceNotes: Array<{
    id: string;
    playerId: string;
    username: string;
    zone: ZoneId;
    durationSec: number;
    transcript: string;
    streamUrl: string;
    createdAt: number;
  }>;
}

export interface AyoMatch {
  id: string;
  zone: ZoneId;
  players: [string, string | null]; // playerIds
  usernames: [string, string | null];
  pits: number[]; // 12 pits: 0..5 player0, 6..11 player1
  scores: [number, number];
  turn: 0 | 1;
  winner: 0 | 1 | 'draw' | null;
  wagerBase: number;
  updatedAt: number;
}

export interface QuizMatch {
  id: string;
  questions: QuizQuestion[];
  currentIndex: number;
  scores: Record<string, { username: string; points: number }>;
  answeredThisRound: Set<string>;
  finished: boolean;
  roundStartedAt: number;
}

export interface RhythmSession {
  id: string;
  beatTimestamps: number[]; // relative ms from start: e.g. [1000, 1600, ...]
  startedAt: number;
  durationMs: number;
}

export const MAX_CONCURRENT_PER_CITY = 5000;
export const wsLatencySamples: number[] = [];

export class CityInstance {
  readonly city: CityId;
  players = new Map<string, ActivePlayer>();
  aoiGrid = new Map<string, Set<string>>(); // cellKey -> Set<playerId>
  waitingQueue: string[] = [];
  sleeping = true;
  activeEvent: CityEventTemplate & { startedAt: number; expiresAt: number };

  ayoMatch: AyoMatch | null = null;
  quizMatch: QuizMatch | null = null;
  rhythmSessions = new Map<string, RhythmSession>();

  private frameTimer: NodeJS.Timeout | null = null;
  private eventTimer: NodeJS.Timeout | null = null;
  private idleTimer: NodeJS.Timeout | null = null;

  constructor(city: CityId) {
    this.city = city;
    const initial = PRE_GENERATED_CITY_EVENTS[city][0];
    const now = Date.now();
    this.activeEvent = { ...initial, startedAt: now, expiresAt: now + initial.durationSec * 1000 };
  }

  wake(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (!this.sleeping) return;
    this.sleeping = false;
    // 50ms outgoing frame coalescing loop (20Hz coalesced frames)
    this.frameTimer = setInterval(() => this.flushFrames(), 50);
    // 10-minute dynamic city event trigger
    this.eventTimer = setInterval(() => {
      void this.triggerDynamicEvent();
    }, 10 * 60_000);
  }

  scheduleSleepIfIdle(): void {
    if (this.players.size > 0) return;
    if (this.idleTimer) return;
    this.idleTimer = setTimeout(() => {
      if (this.players.size === 0) {
        this.sleeping = true;
        if (this.frameTimer) clearInterval(this.frameTimer);
        if (this.eventTimer) clearInterval(this.eventTimer);
        this.frameTimer = null;
        this.eventTimer = null;
      }
      this.idleTimer = null;
    }, 15_000);
  }

  async triggerDynamicEvent(): Promise<void> {
    if (this.sleeping) return;
    const ev = await generateDynamicCityEvent(this.city);
    const now = Date.now();
    this.activeEvent = { ...ev, startedAt: now, expiresAt: now + ev.durationSec * 1000 };
  }

  checkLoadShedding(playerId: string): { allowed: true } | { allowed: false; position: number; message: string } {
    if (this.players.has(playerId) || this.players.size < MAX_CONCURRENT_PER_CITY) {
      return { allowed: true };
    }
    if (!this.waitingQueue.includes(playerId)) {
      this.waitingQueue.push(playerId);
    }
    const pos = this.waitingQueue.indexOf(playerId) + 1;
    return {
      allowed: false,
      position: pos,
      message: `${CITY_CONFIGS[this.city].name} is on go-slow, you're #${pos} in line`,
    };
  }

  addPlayer(player: ActivePlayer): void {
    this.wake();
    const existing = this.players.get(player.playerId);
    if (existing) {
      this.removePlayer(player.playerId);
    }
    const cell = getAoiCell(player.x, player.z);
    player.aoiCx = cell.cx;
    player.aoiCz = cell.cz;
    player.aoiKey = cell.key;
    this.players.set(player.playerId, player);
    if (!this.aoiGrid.has(cell.key)) this.aoiGrid.set(cell.key, new Set());
    this.aoiGrid.get(cell.key)!.add(player.playerId);
  }

  removePlayer(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    this.aoiGrid.get(p.aoiKey)?.delete(playerId);
    if (this.aoiGrid.get(p.aoiKey)?.size === 0) {
      this.aoiGrid.delete(p.aoiKey);
    }
    // Persist last position in city_player_state
    db.prepare(
      'UPDATE city_player_state SET x = ?, z = ?, interior = ?, updated_at = ? WHERE player_id = ? AND city = ?',
    ).run(p.x, p.z, p.interior, Date.now(), playerId, this.city);

    this.players.delete(playerId);
    this.scheduleSleepIfIdle();
  }

  private movePlayerAoiCell(player: ActivePlayer): void {
    const cell = getAoiCell(player.x, player.z);
    if (cell.key === player.aoiKey) return;
    this.aoiGrid.get(player.aoiKey)?.delete(player.playerId);
    if (this.aoiGrid.get(player.aoiKey)?.size === 0) {
      this.aoiGrid.delete(player.aoiKey);
    }
    player.aoiCx = cell.cx;
    player.aoiCz = cell.cz;
    player.aoiKey = cell.key;
    if (!this.aoiGrid.has(cell.key)) this.aoiGrid.set(cell.key, new Set());
    this.aoiGrid.get(cell.key)!.add(player.playerId);
  }

  checkActionRateLimit(player: ActivePlayer): boolean {
    const now = Date.now();
    player.actionTimestamps = player.actionTimestamps.filter((t) => now - t < 60_000);
    if (player.actionTimestamps.length >= 180) {
      return false;
    }
    player.actionTimestamps.push(now);
    return true;
  }

  handleMoveIntent(
    playerId: string,
    payload: { seq: number; dx: number; dz: number; sprint: boolean; interior: InteriorId; yaw: number; clientTs?: number },
  ): void {
    const p = this.players.get(playerId);
    if (!p) return;

    const now = Date.now();
    if (payload.clientTs && Number.isFinite(payload.clientTs)) {
      const rtt = Math.max(0, Math.min(2000, now - payload.clientTs));
      wsLatencySamples.push(rtt);
      if (wsLatencySamples.length > 300) wsLatencySamples.shift();
    }

    const dt = Math.min(0.25, Math.max(0.02, (now - p.lastMoveAt) / 1000));
    p.lastMoveAt = now;

    // Validate interior switch against known portals/stations
    if (payload.interior !== p.interior) {
      p.interior = payload.interior;
      if (payload.interior === 'home') {
        p.x = 0;
        p.z = 5.5;
      } else if (payload.interior === 'workplace') {
        p.x = 0;
        p.z = 7;
      } else if (payload.interior === 'social_hub') {
        p.x = 0;
        p.z = 8.5;
      } else {
        p.x = 0;
        p.z = 38;
      }
      p.lastSeq = payload.seq;
      p.zone = getZoneAt(p.x, p.z);
      this.movePlayerAoiCell(p);
      return;
    }

    const ev = this.activeEvent.expiresAt > now ? this.activeEvent : null;
    const speedMult = ev && (ev.zone === 'all' || ev.zone === p.zone) ? ev.speedMultiplier : 1;

    const result = stepPlayerMovement({
      x: p.x,
      z: p.z,
      dx: Number(payload.dx) || 0,
      dz: Number(payload.dz) || 0,
      dt,
      sprint: Boolean(payload.sprint),
      interior: p.interior,
      city: this.city,
      speedMultiplier: speedMult,
    });

    // Anti-cheat teleport check
    const jumpDist = Math.hypot(result.x - p.x, result.z - p.z);
    if (jumpDist > 4.0) {
      logAnomaly(playerId, 'teleport_attempt', { jumpDist, city: this.city });
      return;
    }

    p.x = result.x;
    p.z = result.z;
    p.yaw = Number.isFinite(payload.yaw) ? payload.yaw : p.yaw;
    p.speed = result.speed;
    p.lastSeq = payload.seq;
    p.zone = getZoneAt(p.x, p.z);
    this.movePlayerAoiCell(p);
  }

  handleEmote(playerId: string, emote: EmoteType): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.emote = emote;
    p.emoteUntil = Date.now() + 3000;
  }

  handleZoneChat(playerId: string, rawText: string): { ok: boolean; error?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, error: 'Not connected.' };

    const now = Date.now();
    p.chatTimestamps = p.chatTimestamps.filter((t) => now - t < 10_000);
    if (p.chatTimestamps.length >= 5) {
      return { ok: false, error: 'Chat rate limit: max 5 messages per 10s.' };
    }
    p.chatTimestamps.push(now);

    const trimmed = rawText.trim().slice(0, 220);
    if (!trimmed) return { ok: false, error: 'Empty message.' };

    const { clean } = filterProfanity(trimmed);
    const msg = {
      id: crypto.randomUUID(),
      playerId: p.playerId,
      username: p.username,
      zone: p.zone,
      text: clean,
      createdAt: now,
    };

    // Deliver to players in same zone within AOI
    const neighborKeys = get3x3AoiKeys(p.aoiCx, p.aoiCz);
    for (const key of neighborKeys) {
      const ids = this.aoiGrid.get(key);
      if (!ids) continue;
      for (const targetId of ids) {
        const target = this.players.get(targetId);
        if (target && target.zone === p.zone) {
          target.pendingChats.push(msg);
        }
      }
    }
    return { ok: true };
  }

  broadcastVoiceNote(voiceNote: {
    id: string;
    playerId: string;
    username: string;
    zone: ZoneId;
    durationSec: number;
    transcript: string;
    streamUrl: string;
    createdAt: number;
  }): void {
    const sender = this.players.get(voiceNote.playerId);
    const keys = sender ? get3x3AoiKeys(sender.aoiCx, sender.aoiCz) : Array.from(this.aoiGrid.keys());
    for (const key of keys) {
      const ids = this.aoiGrid.get(key);
      if (!ids) continue;
      for (const targetId of ids) {
        const target = this.players.get(targetId);
        if (target && target.zone === voiceNote.zone) {
          target.pendingVoiceNotes.push(voiceNote);
        }
      }
    }
  }

  // Mini-Game 1: Ayo (Mancala)
  joinOrStartAyo(playerId: string, username: string): AyoMatch {
    if (!this.ayoMatch || this.ayoMatch.winner !== null) {
      this.ayoMatch = {
        id: crypto.randomUUID(),
        zone: 'social_hub',
        players: [playerId, null],
        usernames: [username, null],
        pits: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
        scores: [0, 0],
        turn: 0,
        winner: null,
        wagerBase: 1000,
        updatedAt: Date.now(),
      };
      return this.ayoMatch;
    }
    if (this.ayoMatch.players[0] !== playerId && this.ayoMatch.players[1] === null) {
      this.ayoMatch.players[1] = playerId;
      this.ayoMatch.usernames[1] = username;
      this.ayoMatch.updatedAt = Date.now();
    }
    return this.ayoMatch;
  }

  playAyoMove(playerId: string, pitIndex: number): { ok: boolean; match?: AyoMatch; error?: string } {
    const m = this.ayoMatch;
    if (!m || m.winner !== null) return { ok: false, error: 'No active Ayo match.' };
    const slot = m.players[0] === playerId ? 0 : m.players[1] === playerId ? 1 : -1;
    // Allow solo practice vs house bot if slot 1 is still empty
    const effectiveTurn = m.players[1] === null && slot === 0 ? 0 : m.turn;
    if (slot === -1) return { ok: false, error: 'You are not seated at this Ayo table.' };
    if (effectiveTurn !== slot && m.players[1] !== null) return { ok: false, error: 'Wait for your turn.' };

    const validStart = slot === 0 ? 0 : 6;
    if (pitIndex < validStart || pitIndex >= validStart + 6 || m.pits[pitIndex] === 0) {
      return { ok: false, error: 'Choose a non-empty pit on your side.' };
    }

    const sow = (side: 0 | 1, startPit: number) => {
      let seeds = m.pits[startPit];
      m.pits[startPit] = 0;
      let idx = startPit;
      while (seeds > 0) {
        idx = (idx + 1) % 12;
        if (idx === startPit) continue;
        m.pits[idx] += 1;
        seeds -= 1;
      }
      // Capture opponent pits of 2 or 3 seeds backwards
      const oppStart = side === 0 ? 6 : 0;
      const oppEnd = oppStart + 5;
      while (idx >= oppStart && idx <= oppEnd && (m.pits[idx] === 2 || m.pits[idx] === 3)) {
        m.scores[side] += m.pits[idx];
        m.pits[idx] = 0;
        idx = (idx - 1 + 12) % 12;
      }
    };

    sow(slot, pitIndex);

    // If solo vs Lagos AI opponent, bot plays immediately from side 1
    if (m.players[1] === null) {
      const botPit = [6, 7, 8, 9, 10, 11].find((i) => m.pits[i] > 0);
      if (botPit !== undefined) {
        sow(1, botPit);
      }
      m.turn = 0;
    } else {
      m.turn = slot === 0 ? 1 : 0;
    }

    // Check game end
    const side0Sum = m.pits.slice(0, 6).reduce((a, b) => a + b, 0);
    const side1Sum = m.pits.slice(6, 12).reduce((a, b) => a + b, 0);
    if (side0Sum === 0 || side1Sum === 0 || m.scores[0] >= 25 || m.scores[1] >= 25) {
      m.scores[0] += side0Sum;
      m.scores[1] += side1Sum;
      m.pits.fill(0);
      m.winner = m.scores[0] > m.scores[1] ? 0 : m.scores[1] > m.scores[0] ? 1 : 'draw';
      if (m.winner === 0 || m.winner === 1) {
        const winId = m.players[m.winner];
        if (winId) {
          mutateBalance({
            playerId: winId,
            idempotencyKey: `ayo_win_${m.id}`,
            action: 'minigame_ayo_win',
            amount: 2500,
            city: this.city,
          });
        }
      }
    }

    m.updatedAt = Date.now();
    return { ok: true, match: m };
  }

  // Mini-Game 2: Culture Draft Quiz
  async startOrJoinQuiz(): Promise<QuizMatch> {
    if (!this.quizMatch || this.quizMatch.finished) {
      const questions = await generateCityQuiz(this.city);
      this.quizMatch = {
        id: crypto.randomUUID(),
        questions,
        currentIndex: 0,
        scores: {},
        answeredThisRound: new Set(),
        finished: false,
        roundStartedAt: Date.now(),
      };
    }
    return this.quizMatch;
  }

  answerQuiz(playerId: string, username: string, optionIndex: number): {
    ok: boolean;
    correct: boolean;
    awarded: number;
    quiz?: {
      id: string;
      currentIndex: number;
      total: number;
      question: QuizQuestion | null;
      scores: Array<{ playerId: string; username: string; points: number }>;
      finished: boolean;
    };
  } {
    const qm = this.quizMatch;
    if (!qm || qm.finished) return { ok: false, correct: false, awarded: 0 };
    if (qm.answeredThisRound.has(playerId)) {
      return { ok: false, correct: false, awarded: 0 };
    }
    if (!qm.scores[playerId]) {
      qm.scores[playerId] = { username, points: 0 };
    }
    const q = qm.questions[qm.currentIndex];
    const correct = q && optionIndex === q.correctIndex;
    qm.answeredThisRound.add(playerId);

    let awarded = 0;
    if (correct) {
      qm.scores[playerId].points += 100;
      awarded = 800;
      mutateBalance({
        playerId,
        idempotencyKey: `quiz_${qm.id}_q${qm.currentIndex}_${playerId}`,
        action: 'minigame_quiz_win',
        amount: awarded,
        city: this.city,
      });
      // Advance to next question on first correct answer
      if (qm.currentIndex + 1 >= qm.questions.length) {
        qm.finished = true;
      } else {
        qm.currentIndex += 1;
        qm.answeredThisRound.clear();
        qm.roundStartedAt = Date.now();
      }
    }

    return {
      ok: true,
      correct,
      awarded,
      quiz: this.serializeQuiz() ?? undefined,
    };
  }

  serializeQuiz() {
    const qm = this.quizMatch;
    if (!qm) return null;
    return {
      id: qm.id,
      currentIndex: qm.currentIndex,
      total: qm.questions.length,
      question: qm.finished ? null : qm.questions[qm.currentIndex] || null,
      scores: Object.entries(qm.scores).map(([playerId, v]) => ({ playerId, ...v })),
      finished: qm.finished,
    };
  }

  // Mini-Game 3: Rhythm Tap (server broadcasts beat timestamps; validates tap timestamps)
  startRhythm(playerId: string): RhythmSession {
    const beatTimestamps: number[] = [];
    for (let i = 0; i < 12; i++) {
      beatTimestamps.push(1000 + i * 650);
    }
    const session: RhythmSession = {
      id: crypto.randomUUID(),
      beatTimestamps,
      startedAt: Date.now(),
      durationMs: 1000 + 12 * 650 + 1500,
    };
    this.rhythmSessions.set(playerId, session);
    return session;
  }

  submitRhythm(playerId: string, sessionId: string, tapTimestamps: number[]): {
    ok: boolean;
    hits: number;
    score: number;
    awarded: number;
    error?: string;
  } {
    const session = this.rhythmSessions.get(playerId);
    if (!session || session.id !== sessionId) {
      return { ok: false, hits: 0, score: 0, awarded: 0, error: 'Invalid rhythm session.' };
    }
    this.rhythmSessions.delete(playerId);

    if (!Array.isArray(tapTimestamps) || tapTimestamps.length > 24) {
      logAnomaly(playerId, 'impossible_minigame_score', { game: 'rhythm', taps: tapTimestamps?.length });
      return { ok: false, hits: 0, score: 0, awarded: 0, error: 'Invalid tap sequence.' };
    }

    const elapsed = Date.now() - session.startedAt;
    if (elapsed < 3000) {
      logAnomaly(playerId, 'rhythm_speed_hack', { elapsed });
      return { ok: false, hits: 0, score: 0, awarded: 0, error: 'Submitted too fast.' };
    }

    let hits = 0;
    const usedBeats = new Set<number>();
    for (const tap of tapTimestamps) {
      if (!Number.isFinite(tap)) continue;
      for (let i = 0; i < session.beatTimestamps.length; i++) {
        if (usedBeats.has(i)) continue;
        if (Math.abs(tap - session.beatTimestamps[i]) <= 220) {
          usedBeats.add(i);
          hits += 1;
          break;
        }
      }
    }
    const score = hits * 100;
    const awarded = hits * 250;
    if (awarded > 0) {
      mutateBalance({
        playerId,
        idempotencyKey: `rhythm_${sessionId}`,
        action: 'minigame_rhythm_win',
        amount: awarded,
        city: this.city,
        metadata: { hits, score },
      });
    }
    return { ok: true, hits, score, awarded };
  }

  private flushFrames(): void {
    const now = Date.now();
    for (const p of this.players.values()) {
      if (p.ws.readyState !== 1) continue;
      if (p.emoteUntil > 0 && now > p.emoteUntil) {
        p.emote = 'none';
        p.emoteUntil = 0;
      }

      // 3x3 AOI query: only players in adjacent cells
      const neighborKeys = get3x3AoiKeys(p.aoiCx, p.aoiCz);
      const nearbyPlayers: Array<{
        playerId: string;
        username: string;
        x: number;
        z: number;
        yaw: number;
        interior: InteriorId;
        speed: number;
        emote: EmoteType;
        avatar: AvatarConfig;
      }> = [];

      for (const key of neighborKeys) {
        const ids = this.aoiGrid.get(key);
        if (!ids) continue;
        for (const id of ids) {
          if (id === p.playerId) continue;
          const other = this.players.get(id);
          if (!other) continue;
          nearbyPlayers.push({
            playerId: other.playerId,
            username: other.username,
            x: other.x,
            z: other.z,
            yaw: other.yaw,
            interior: other.interior,
            speed: other.speed,
            emote: other.emote,
            avatar: other.avatar,
          });
        }
      }

      const frame = {
        type: 'frame',
        serverTime: now,
        city: this.city,
        onlineCount: this.players.size,
        aoiCell: p.aoiKey,
        self: {
          x: p.x,
          z: p.z,
          yaw: p.yaw,
          interior: p.interior,
          zone: p.zone,
          ackSeq: p.lastSeq,
        },
        players: nearbyPlayers,
        activeEvent: this.activeEvent.expiresAt > now ? this.activeEvent : null,
        chats: p.pendingChats.splice(0, p.pendingChats.length),
        voiceNotes: p.pendingVoiceNotes.splice(0, p.pendingVoiceNotes.length),
        ayo: this.ayoMatch,
        quiz: this.serializeQuiz(),
      };

      p.ws.send(JSON.stringify(frame));
    }
  }
}

class CityManager {
  instances: Record<CityId, CityInstance> = {
    lagos: new CityInstance('lagos'),
    accra: new CityInstance('accra'),
    nairobi: new CityInstance('nairobi'),
    diaspora: new CityInstance('diaspora'),
  };

  get(city: CityId): CityInstance {
    return this.instances[city];
  }

  getTotalOnline(): number {
    return Object.values(this.instances).reduce((sum, c) => sum + c.players.size, 0);
  }

  getStatusSummary() {
    return (Object.keys(this.instances) as CityId[]).map((id) => ({
      city: id,
      concurrent: this.instances[id].players.size,
      sleeping: this.instances[id].sleeping,
      aoiCells: this.instances[id].aoiGrid.size,
      activeEvent: this.instances[id].activeEvent.title,
    }));
  }
}

export const cityManager = new CityManager();
