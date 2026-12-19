import { create } from 'zustand';
import type { AvatarConfig, BackgroundType, CityId, InteriorId, NpcDef, ZoneId } from '../shared/world.ts';
import type { CityEventTemplate } from '../shared/events.ts';
import type { EngineMetrics, PromptNearby } from '../game/CityEngine.ts';
import type { AyoMatch, RhythmSession } from '../server/cityManager.ts';

export interface PlayerSnapshot {
  id: string;
  username: string;
  background: BackgroundType;
  homeCity: CityId;
  currentCity: CityId;
  balance: number;
  creditScore: number;
  loanPrincipal: number;
  rentDueAmount: number;
  rentPenaltyTier: number;
  rentStatusLabel: string;
  hunger: number;
  energy: number;
  avatar: AvatarConfig;
  inventory: Array<{ itemId: string; name: string; qty: number; acquiredAt: number }>;
  jobHistory: Array<{ jobId: string; title: string; city: CityId; score: number; hiredAt: number }>;
  cityState: {
    city: CityId;
    assignedJobId: string | null;
    hasPaidHome: boolean;
    clockedInAt: number | null;
    x: number;
    z: number;
    interior: InteriorId;
  };
}

export interface ChatMessage {
  id: string;
  playerId: string;
  username: string;
  zone: ZoneId;
  text: string;
  createdAt: number;
}

export interface VoiceNoteMessage {
  id: string;
  playerId: string;
  username: string;
  zone: ZoneId;
  durationSec: number;
  transcript: string;
  streamUrl: string;
  createdAt: number;
}

export interface QuizPublicState {
  id: string;
  currentIndex: number;
  total: number;
  question: { prompt: string; options: string[]; correctIndex: number } | null;
  scores: Array<{ playerId: string; username: string; points: number }>;
  finished: boolean;
}

export type ActiveModal = 'none' | 'jobs' | 'npc' | 'shop' | 'travel' | 'minigame' | 'telemetry' | 'chat';
export type MiniGameTab = 'ayo' | 'quiz' | 'rhythm';

interface GameStore {
  token: string | null;
  player: PlayerSnapshot | null;
  activeCity: CityId;
  detectedCity: CityId;
  interior: InteriorId;
  zone: ZoneId;
  aoiCell: string;
  onlineCount: number;
  wsConnected: boolean;
  queueBanner: string | null;
  liteMode: boolean;
  dataSaver: boolean;
  dockCollapsed: boolean;
  timeOverrideHour: number | null;

  activeEvent: (CityEventTemplate & { startedAt: number; expiresAt: number }) | null;
  nearby: PromptNearby | null;
  activeNpc: NpcDef | null;
  metrics: EngineMetrics;

  chats: ChatMessage[];
  voiceNotes: VoiceNoteMessage[];
  ayoMatch: AyoMatch | null;
  quizState: QuizPublicState | null;
  rhythmSession: RhythmSession | null;
  miniGameTab: MiniGameTab;
  activeModal: ActiveModal;
  toast: { text: string; level: 'info' | 'warn' | 'ok' } | null;

  setAuth: (token: string | null, player: PlayerSnapshot | null) => void;
  setPlayer: (player: PlayerSnapshot) => void;
  setActiveCity: (city: CityId) => void;
  setDetectedCity: (city: CityId) => void;
  setInterior: (interior: InteriorId) => void;
  setZoneAndAoi: (zone: ZoneId, aoiCell: string, onlineCount: number) => void;
  setWsConnected: (connected: boolean) => void;
  setQueueBanner: (msg: string | null) => void;
  setLiteMode: (v: boolean) => void;
  setDataSaver: (v: boolean) => void;
  setDockCollapsed: (v: boolean) => void;
  setTimeOverrideHour: (h: number | null) => void;
  setActiveEvent: (ev: (CityEventTemplate & { startedAt: number; expiresAt: number }) | null) => void;
  setNearby: (n: PromptNearby | null) => void;
  setActiveNpc: (npc: NpcDef | null) => void;
  setMetrics: (m: EngineMetrics) => void;
  pushChats: (list: ChatMessage[]) => void;
  pushVoiceNotes: (list: VoiceNoteMessage[]) => void;
  setAyoMatch: (m: AyoMatch | null) => void;
  setQuizState: (q: QuizPublicState | null) => void;
  setRhythmSession: (r: RhythmSession | null) => void;
  setMiniGameTab: (t: MiniGameTab) => void;
  setActiveModal: (m: ActiveModal) => void;
  showToast: (text: string, level?: 'info' | 'warn' | 'ok') => void;
}

export const useGameStore = create<GameStore>((set) => ({
  token: null,
  player: null,
  activeCity: 'lagos',
  detectedCity: 'lagos',
  interior: 'exterior',
  zone: 'residential',
  aoiCell: '0,0',
  onlineCount: 1,
  wsConnected: false,
  queueBanner: null,
  liteMode: false,
  dataSaver: false,
  dockCollapsed: false,
  timeOverrideHour: null,

  activeEvent: null,
  nearby: null,
  activeNpc: null,
  metrics: {
    fps: 60,
    drawCalls: 0,
    triangles: 0,
    localHour: 12,
    localTimeFormatted: 'Mon 12:00',
    autoLiteTriggered: false,
  },

  chats: [],
  voiceNotes: [],
  ayoMatch: null,
  quizState: null,
  rhythmSession: null,
  miniGameTab: 'ayo',
  activeModal: 'none',
  toast: null,

  setAuth: (token, player) => set({ token, player }),
  setPlayer: (player) => set({ player }),
  setActiveCity: (activeCity) => set({ activeCity, chats: [], voiceNotes: [] }),
  setDetectedCity: (detectedCity) => set({ detectedCity }),
  setInterior: (interior) => set({ interior }),
  setZoneAndAoi: (zone, aoiCell, onlineCount) => set({ zone, aoiCell, onlineCount }),
  setWsConnected: (wsConnected) => set({ wsConnected }),
  setQueueBanner: (queueBanner) => set({ queueBanner }),
  setLiteMode: (liteMode) => set({ liteMode }),
  setDataSaver: (dataSaver) => set({ dataSaver }),
  setDockCollapsed: (dockCollapsed) => set({ dockCollapsed }),
  setTimeOverrideHour: (timeOverrideHour) => set({ timeOverrideHour }),
  setActiveEvent: (activeEvent) => set({ activeEvent }),
  setNearby: (nearby) => set({ nearby }),
  setActiveNpc: (activeNpc) => set({ activeNpc }),
  setMetrics: (metrics) => set({ metrics }),
  pushChats: (list) =>
    set((s) => {
      if (list.length === 0) return s;
      const seen = new Set(s.chats.map((c) => c.id));
      const merged = [...s.chats, ...list.filter((c) => !seen.has(c.id))].slice(-50);
      return { chats: merged };
    }),
  pushVoiceNotes: (list) =>
    set((s) => {
      if (list.length === 0) return s;
      const seen = new Set(s.voiceNotes.map((v) => v.id));
      const merged = [...s.voiceNotes, ...list.filter((v) => !seen.has(v.id))].slice(-25);
      return { voiceNotes: merged };
    }),
  setAyoMatch: (ayoMatch) => set({ ayoMatch }),
  setQuizState: (quizState) => set({ quizState }),
  setRhythmSession: (rhythmSession) => set({ rhythmSession }),
  setMiniGameTab: (miniGameTab) => set({ miniGameTab }),
  setActiveModal: (activeModal) => set({ activeModal }),
  showToast: (text, level = 'info') => {
    set({ toast: { text, level } });
    setTimeout(() => {
      set((s) => (s.toast?.text === text ? { toast: null } : s));
    }, 4000);
  },
}));
