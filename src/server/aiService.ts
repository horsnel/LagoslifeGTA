import { GoogleGenAI } from '@google/genai';
import type { CityId, JobDef, NpcDef } from '../shared/world.ts';
import { CITY_CONFIGS, getCityLocalTime } from '../shared/world.ts';
import { PRE_GENERATED_CITY_EVENTS, type CityEventTemplate } from '../shared/events.ts';
import { db } from './db.ts';

const apiKey = process.env.GEMINI_API_KEY || '';
const hasAiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');

const ai = hasAiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const audioAi = hasAiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Per-player AI rate limit: 10 calls/min
const playerAiTimestamps = new Map<string, number[]>();
// 1-hour prompt cache per city/NPC/player
const aiCache = new Map<string, { value: string; expiresAt: number }>();

export const aiLatencySamples: number[] = [];
function recordAiLatency(ms: number) {
  aiLatencySamples.push(ms);
  if (aiLatencySamples.length > 200) aiLatencySamples.shift();
}

export function checkPlayerAiRateLimit(playerId: string): boolean {
  const now = Date.now();
  const list = (playerAiTimestamps.get(playerId) || []).filter((ts) => now - ts < 60_000);
  if (list.length >= 10) {
    playerAiTimestamps.set(playerId, list);
    return false;
  }
  list.push(now);
  playerAiTimestamps.set(playerId, list);
  return true;
}

const PROFANITY_LIST = ['scam', 'idiot', 'stupid', 'trash', 'kill', 'hate', 'slur', 'fraud'];

export function filterProfanity(text: string): { clean: string; flagged: boolean } {
  let clean = text;
  let flagged = false;
  for (const word of PROFANITY_LIST) {
    const re = new RegExp(`\\b${word}\\b`, 'gi');
    if (re.test(clean)) {
      flagged = true;
      clean = clean.replace(re, '***');
    }
  }
  return { clean, flagged };
}

function getNpcMemory(playerId: string, city: CityId, npcId: string): string[] {
  const row = db
    .prepare('SELECT interactions_json FROM npc_memories WHERE player_id = ? AND city = ? AND npc_id = ?')
    .get(playerId, city, npcId) as { interactions_json: string } | undefined;
  if (!row) return [];
  try {
    return JSON.parse(row.interactions_json) as string[];
  } catch {
    return [];
  }
}

function saveNpcMemory(playerId: string, city: CityId, npcId: string, summary: string): void {
  const prev = getNpcMemory(playerId, city, npcId);
  const next = [...prev, summary].slice(-3);
  db.prepare(
    `INSERT INTO npc_memories (player_id, city, npc_id, interactions_json)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(player_id, city, npc_id) DO UPDATE SET interactions_json = excluded.interactions_json`,
  ).run(playerId, city, npcId, JSON.stringify(next));
}

function fallbackNpcReply(city: CityId, npc: NpcDef, username: string, prompt?: string): string {
  const slang: Record<CityId, string[]> = {
    lagos: [
      `How far ${username}! As ${npc.role}, I dey tell you say Lagos hustle no dey sleep—keep your eye on the bag!`,
      `Omo ${username}, ${npc.name} salute you! Check ${npc.zone} well-well before Saturday rent land.`,
    ],
    accra: [
      `Chale ${username}, you dey vibe well for ${npc.zone}! Grab some kelewele and push the grind.`,
      `Charley ${username}, ${npc.name} here—Accra breeze sweet today, make sure you clock shift!`,
    ],
    nairobi: [
      `Sasa ${username}! Hapa ${npc.zone} kazi ni safi, weka bidii kama pro!`,
      `Niaje ${username}! Mimi ni ${npc.name}, KICC vibes ziko high leo, chunga energy yako.`,
    ],
    diaspora: [
      `Wagwan ${username}! From Little Lagos to the world, ${npc.name} dey rep steady—keep building!`,
      `Yo ${username}, ${npc.role} checking in—don't miss the Cultural Hub games tonight!`,
    ],
  };
  const pool = slang[city];
  const idx = (prompt ? prompt.length : username.length) % pool.length;
  return pool[idx];
}

export async function generateNpcDialogue(params: {
  playerId: string;
  username: string;
  city: CityId;
  npc: NpcDef;
  jobTitle: string | null;
  balanceBracket: string;
  userMessage?: string;
}): Promise<{ reply: string; cached: boolean; source: 'ai' | 'fallback' }> {
  const { playerId, username, city, npc, jobTitle, balanceBracket, userMessage } = params;
  const cacheKey = `npc:${city}:${npc.id}:${playerId}:${(userMessage || 'greet').toLowerCase().trim()}`;
  const now = Date.now();
  const cached = aiCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { reply: cached.value, cached: true, source: 'ai' };
  }

  if (!ai || !checkPlayerAiRateLimit(playerId)) {
    const reply = fallbackNpcReply(city, npc, username, userMessage);
    saveNpcMemory(playerId, city, npc.id, userMessage ? `Asked: ${userMessage}` : 'Greeted');
    return { reply, cached: false, source: 'fallback' };
  }

  const cfg = CITY_CONFIGS[city];
  const memory = getNpcMemory(playerId, city, npc.id);
  const start = Date.now();
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are ${npc.name}, a ${npc.role} in ${cfg.name} (${cfg.country}). Persona: ${npc.persona}. Reply in 1-2 punchy sentences using authentic ${cfg.slangName}. Never break character.`,
        input: `Player ${username} (job: ${jobTitle || 'unemployed'}, bracket: ${balanceBracket}, zone: ${npc.zone}). Past 3 memories: ${memory.join(' | ') || 'first meeting'}. Player says: "${userMessage || 'Hey, how is the city today?'}"`,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('AI timeout')), 5500)),
    ]);
    recordAiLatency(Date.now() - start);
    const reply = (interaction.output_text || '').trim() || fallbackNpcReply(city, npc, username, userMessage);
    aiCache.set(cacheKey, { value: reply, expiresAt: now + 3600_000 });
    saveNpcMemory(playerId, city, npc.id, `${userMessage || 'Greet'} -> ${reply.slice(0, 60)}`);
    return { reply, cached: false, source: 'ai' };
  } catch {
    recordAiLatency(Date.now() - start);
    const reply = fallbackNpcReply(city, npc, username, userMessage);
    saveNpcMemory(playerId, city, npc.id, userMessage || 'Greeted');
    return { reply, cached: false, source: 'fallback' };
  }
}

export async function generateInterviewQuestions(city: CityId, job: JobDef): Promise<string[]> {
  const cacheKey = `interview_q:${city}:${job.id}`;
  const cached = aiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return JSON.parse(cached.value) as string[];
  }

  const fallback = [
    `Why do you want to work as ${job.title} at ${job.company} in ${CITY_CONFIGS[city].name}?`,
    `Describe a time you handled sudden city pressure—like traffic or deadlines—and still delivered.`,
    `What single improvement would you bring to ${job.company}'s ${job.zone} operations in week one?`,
  ];

  if (!ai) return fallback;
  const start = Date.now();
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Generate 3 concise, practical job interview questions for "${job.title}" at "${job.company}" in ${CITY_CONFIGS[city].name}. Description: ${job.description}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: { type: 'array', items: { type: 'string' } },
            },
            required: ['questions'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('AI timeout')), 5500)),
    ]);
    recordAiLatency(Date.now() - start);
    const parsed = JSON.parse(interaction.output_text || '{}') as { questions?: string[] };
    if (Array.isArray(parsed.questions) && parsed.questions.length >= 3) {
      const qs = parsed.questions.slice(0, 3);
      aiCache.set(cacheKey, { value: JSON.stringify(qs), expiresAt: Date.now() + 3600_000 });
      return qs;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function scoreInterviewAnswers(params: {
  playerId: string;
  city: CityId;
  job: JobDef;
  questions: string[];
  answers: string[];
}): Promise<{ score: number; reasoning: string; hired: boolean }> {
  const { playerId, city, job, questions, answers } = params;
  const combinedLength = answers.map((a) => a.trim()).join(' ').length;

  const heuristicScore = () => {
    const nonEmpty = answers.filter((a) => a.trim().length >= 8).length;
    const score = nonEmpty === 3 && combinedLength > 60 ? 4 : nonEmpty >= 2 ? 3 : 2;
    return {
      score,
      reasoning:
        score >= 3
          ? `Strong practical readiness for ${job.title} in ${CITY_CONFIGS[city].name}. Welcome aboard ${job.company}!`
          : 'Responses were too brief to demonstrate readiness for this role.',
      hired: score >= 3,
    };
  };

  if (!ai || !checkPlayerAiRateLimit(playerId)) return heuristicScore();
  const start = Date.now();
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Evaluate this job interview for "${job.title}" at ${job.company} (${CITY_CONFIGS[city].name}).\n${questions.map((q, i) => `Q${i + 1}: ${q}\nA${i + 1}: ${answers[i] || ''}`).join('\n')}\nScore 1 to 5 (3+ passes) and give 1-2 sentences reasoning.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'integer' },
              reasoning: { type: 'string' },
            },
            required: ['score', 'reasoning'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('AI timeout')), 5500)),
    ]);
    recordAiLatency(Date.now() - start);
    const parsed = JSON.parse(interaction.output_text || '{}') as { score?: number; reasoning?: string };
    const score = Math.max(1, Math.min(5, Math.round(Number(parsed.score || 3))));
    const reasoning = parsed.reasoning || 'Interview evaluated.';
    return { score, reasoning, hired: score >= 3 };
  } catch {
    return heuristicScore();
  }
}

export async function generateDynamicCityEvent(city: CityId): Promise<CityEventTemplate> {
  const pool = PRE_GENERATED_CITY_EVENTS[city];
  const fallback = pool[Math.floor(Math.random() * pool.length)];
  if (!ai) return fallback;

  const local = getCityLocalTime(city);
  const start = Date.now();
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Generate a 1-sentence lively street event for ${CITY_CONFIGS[city].name} at local time ${local.formatted} affecting one zone (residential, market, workplace, social_hub, or waterfront).`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              zone: { type: 'string' },
              speedMultiplier: { type: 'number' },
              energyDrainMultiplier: { type: 'number' },
              payBonusMultiplier: { type: 'number' },
            },
            required: ['title', 'description', 'zone'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('AI timeout')), 5000)),
    ]);
    recordAiLatency(Date.now() - start);
    const parsed = JSON.parse(interaction.output_text || '{}') as Partial<CityEventTemplate>;
    const validZones = ['residential', 'market', 'workplace', 'social_hub', 'waterfront'];
    const zone = validZones.includes(String(parsed.zone)) ? (parsed.zone as CityEventTemplate['zone']) : fallback.zone;
    return {
      id: `ai_${city}_${Date.now()}`,
      title: String(parsed.title || fallback.title).slice(0, 48),
      description: String(parsed.description || fallback.description).slice(0, 160),
      zone,
      speedMultiplier: Math.max(0.65, Math.min(1.25, Number(parsed.speedMultiplier || 1))),
      energyDrainMultiplier: Math.max(0.7, Math.min(1.3, Number(parsed.energyDrainMultiplier || 1))),
      payBonusMultiplier: Math.max(1.0, Math.min(1.35, Number(parsed.payBonusMultiplier || 1))),
      durationSec: 300,
    };
  } catch {
    return fallback;
  }
}

export interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
}

const FALLBACK_QUIZZES: Record<CityId, QuizQuestion[]> = {
  lagos: [
    { prompt: 'Which iconic bridge links Lagos Mainland to Lagos Island across the lagoon?', options: ['Third Mainland Bridge', 'Eko Atlantic Pier', 'Carter Flyover', 'Lekki Toll Arch'], correctIndex: 0 },
    { prompt: 'What color are Lagos iconic commercial danfo buses?', options: ['Green & White', 'Yellow with black stripes', 'Royal Blue', 'Crimson Red'], correctIndex: 1 },
    { prompt: 'Which bustling Lagos Island hub is famous for textiles and wholesale trade?', options: ['Balogun Market', 'Ikoyi Golf Club', 'Apapa Pier', 'Tarkwa Bay'], correctIndex: 0 },
    { prompt: 'What spice blend gives Lagos street suya its signature kick?', options: ['Yaji', 'Berbere', 'Harissa', 'Garam Masala'], correctIndex: 0 },
    { prompt: 'Which neighborhood is known for modern coastal high-rises and tech hubs?', options: ['Lekki / Victoria Island', 'Badagry Creek', 'Epe Woods', 'Ikorodu Dock'], correctIndex: 0 },
  ],
  accra: [
    { prompt: 'Which monument in Accra honors Ghana’s 1957 independence?', options: ['Independence Arch', 'Kakum Canopy', 'Mole Gate', 'Elmina Spire'], correctIndex: 0 },
    { prompt: 'Which historic open-air market in central Accra is famous for fabrics and spices?', options: ['Makola Market', 'Aburi Gardens', 'Labadi Strip', 'Tema Dock'], correctIndex: 0 },
    { prompt: 'What are Accra’s popular shared passenger minibuses called?', options: ['Trotro', 'Matatu', 'Danfo', 'Boda'], correctIndex: 0 },
    { prompt: 'Which fried spicy plantain dish is a beloved Accra evening street staple?', options: ['Kelewele', 'Injera', 'Suya', 'Mandazi'], correctIndex: 0 },
    { prompt: 'Which vibrant Accra boulevard is known as Oxford Street?', options: ['Osu Cantonments Road', 'Legon Lane', 'Spintex Loop', 'Airport Bypass'], correctIndex: 0 },
  ],
  nairobi: [
    { prompt: 'Which cylindrical skyscraper with a rooftop helipad defines Nairobi’s skyline?', options: ['KICC Tower', 'Mombasa Pier', 'Nakuru Spire', 'Eldoret Dome'], correctIndex: 0 },
    { prompt: 'What lush urban forest borders northern Nairobi?', options: ['Karura Forest', 'Tsavo Basin', 'Amboseli Marsh', 'Kakamega Ridge'], correctIndex: 0 },
    { prompt: 'What are Nairobi’s famously vibrant, art-covered commuter minibuses called?', options: ['Matatus', 'Trotros', 'Danfos', 'Rickshaws'], correctIndex: 0 },
    { prompt: 'Which street slang mixes Swahili, English, and local languages in Nairobi?', options: ['Sheng', 'Pidgin', 'Lingala', 'Amharic'], correctIndex: 0 },
    { prompt: 'What grilled meat delicacy is paired with kachumbari at Nairobi social hubs?', options: ['Nyama Choma', 'Banku', 'Amala', 'Thieboudienne'], correctIndex: 0 },
  ],
  diaspora: [
    { prompt: 'What traditional West African board game of sowing seeds is played at social hubs?', options: ['Ayo / Oware', 'Mahjong', 'Dominoes', 'Backgammon'], correctIndex: 0 },
    { prompt: 'Which celebratory rice dish fuels friendly West African Diaspora rivalries?', options: ['Jollof Rice', 'Risotto', 'Paella', 'Biryani'], correctIndex: 0 },
    { prompt: 'Which Nigerian financial term describes starting life with family wealth vs. microloans?', options: ['Nepo vs. Lapo', 'Oga vs. Boy', 'Eko vs. Abuja', 'Cash vs. Swap'], correctIndex: 0 },
    { prompt: 'What vibrant Nigerian music genre fused highlife, percussion, and global pop?', options: ['Afrobeats', 'Bossa Nova', 'Ska', 'Flamenco'], correctIndex: 0 },
    { prompt: 'What does a Diaspora remittance corridor connect?', options: ['Abroad earners & hometown families', 'Only domestic ferries', 'Subway lines', 'Rail freight'], correctIndex: 0 },
  ],
};

export async function generateCityQuiz(city: CityId): Promise<QuizQuestion[]> {
  const cacheKey = `quiz:${city}`;
  const cached = aiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return JSON.parse(cached.value) as QuizQuestion[];
  }
  const fallback = FALLBACK_QUIZZES[city];
  if (!ai) return fallback;

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Create 5 fun multiple-choice trivia questions about ${CITY_CONFIGS[city].name} (${CITY_CONFIGS[city].country}) culture, landmarks, music, food, and transit.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    prompt: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                  },
                  required: ['prompt', 'options', 'correctIndex'],
                },
              },
            },
            required: ['questions'],
          },
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('AI timeout')), 5000)),
    ]);
    const parsed = JSON.parse(interaction.output_text || '{}') as { questions?: QuizQuestion[] };
    if (Array.isArray(parsed.questions) && parsed.questions.length >= 5) {
      const qs = parsed.questions.slice(0, 5).map((q) => ({
        prompt: String(q.prompt),
        options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : ['A', 'B', 'C', 'D'],
        correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex || 0))),
      }));
      aiCache.set(cacheKey, { value: JSON.stringify(qs), expiresAt: Date.now() + 3600_000 });
      return qs;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function transcribeAndModerateVoiceNote(audioBase64: string, mimeType: string): Promise<{
  transcript: string;
  approved: boolean;
  reason?: string;
}> {
  if (!audioAi) {
    return { transcript: '[Voice note audio]', approved: true };
  }

  const start = Date.now();
  try {
    const cleanMime = mimeType.split(';')[0] || 'audio/webm';
    const tx = await Promise.race([
      audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          { type: 'audio', data: audioBase64, mime_type: cleanMime },
          { type: 'text', text: 'Transcribe this short voice message accurately.' },
        ],
        store: false,
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Transcribe timeout')), 7000)),
    ]);
    recordAiLatency(Date.now() - start);
    const transcript = (tx.output_text || '').trim() || '[Voice note]';
    const profanity = filterProfanity(transcript);
    if (profanity.flagged) {
      return { transcript: profanity.clean, approved: false, reason: 'Flagged by moderation filter' };
    }
    return { transcript, approved: true };
  } catch {
    return { transcript: '[Voice note]', approved: true };
  }
}
