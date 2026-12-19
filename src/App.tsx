import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Gamepad2,
  Home,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Plane,
  Settings,
  ShoppingBag,
  Sparkles,
  Hand,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import {
  CITY_CONFIGS,
  CITY_NPCS,
  DEFAULT_HERO_AVATAR,
  formatCurrency,
  routeToCityId,
  type CityId,
  type EmoteType,
  type InteriorId,
  type ZoneId,
} from './shared/world.ts';
import { CityEngine, type RemotePlayerState } from './game/CityEngine.ts';
import { useGameStore, type PlayerSnapshot } from './store/gameStore.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { GameModals } from './components/GameModals.tsx';
import { MiniGameModal } from './components/MiniGameModal.tsx';
import { TouchJoystick } from './components/TouchJoystick.tsx';
import { Minimap } from './components/Minimap.tsx';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CityEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const seqRef = useRef(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const token = useGameStore((s) => s.token);
  const player = useGameStore((s) => s.player);
  const setPlayer = useGameStore((s) => s.setPlayer);
  const activeCity = useGameStore((s) => s.activeCity);
  const setActiveCity = useGameStore((s) => s.setActiveCity);
  const setDetectedCity = useGameStore((s) => s.setDetectedCity);
  const interior = useGameStore((s) => s.interior);
  const setInterior = useGameStore((s) => s.setInterior);
  const zone = useGameStore((s) => s.zone);
  const setZoneAndAoi = useGameStore((s) => s.setZoneAndAoi);
  const setWsConnected = useGameStore((s) => s.setWsConnected);
  const queueBanner = useGameStore((s) => s.queueBanner);
  const setQueueBanner = useGameStore((s) => s.setQueueBanner);
  const liteMode = useGameStore((s) => s.liteMode);
  const setLiteMode = useGameStore((s) => s.setLiteMode);
  const dockCollapsed = useGameStore((s) => s.dockCollapsed);
  const setDockCollapsed = useGameStore((s) => s.setDockCollapsed);
  const timeOverrideHour = useGameStore((s) => s.timeOverrideHour);
  const activeEvent = useGameStore((s) => s.activeEvent);
  const setActiveEvent = useGameStore((s) => s.setActiveEvent);
  const nearby = useGameStore((s) => s.nearby);
  const setNearby = useGameStore((s) => s.setNearby);
  const setActiveNpc = useGameStore((s) => s.setActiveNpc);
  const metrics = useGameStore((s) => s.metrics);
  const setMetrics = useGameStore((s) => s.setMetrics);
  const pushChats = useGameStore((s) => s.pushChats);
  const chats = useGameStore((s) => s.chats);
  const pushVoiceNotes = useGameStore((s) => s.pushVoiceNotes);
  const setAyoMatch = useGameStore((s) => s.setAyoMatch);
  const setQuizState = useGameStore((s) => s.setQuizState);
  const setRhythmSession = useGameStore((s) => s.setRhythmSession);
  const setMiniGameTab = useGameStore((s) => s.setMiniGameTab);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const toast = useGameStore((s) => s.toast);
  const showToast = useGameStore((s) => s.showToast);

  // Sync URL route <-> activeCity without page reload
  const navigateToCity = useCallback(
    (city: CityId) => {
      const targetRoute = CITY_CONFIGS[city].route;
      if (window.location.pathname !== targetRoute) {
        try {
          window.history.pushState({ city }, '', targetRoute);
        } catch {
          // Safe fallback for sandboxed preview iframes
        }
      }
      setActiveCity(city);
    },
    [setActiveCity],
  );

  // Initial geo detection & route resolution
  useEffect(() => {
    const routeCity = routeToCityId(window.location.pathname);
    void fetch('/api/geo')
      .then((r) => r.json())
      .then((d: { detectedCity?: CityId }) => {
        if (d.detectedCity) setDetectedCity(d.detectedCity);
        const chosen = routeCity || d.detectedCity || 'lagos';
        navigateToCity(chosen);
      })
      .catch(() => {
        if (routeCity) setActiveCity(routeCity);
      });

    const onPop = () => {
      const rc = routeToCityId(window.location.pathname);
      if (rc) setActiveCity(rc);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [navigateToCity, setActiveCity, setDetectedCity]);

  const refreshPlayer = useCallback(async () => {
    if (!token) return;
    const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const d = (await res.json()) as { player?: PlayerSnapshot };
      if (d.player) setPlayer(d.player);
    }
  }, [token, setPlayer]);

  const sendWs = useCallback((msg: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  // Initialize Three.js CityEngine once (and switch city cleanly on activeCity change)
  useEffect(() => {
    const el = mountRef.current;
    if (!el || engineRef.current) return;

    let engine: CityEngine | null = null;
    try {
      engine = new CityEngine(el, {
        city: activeCity,
        avatar: player?.avatar || DEFAULT_HERO_AVATAR,
        initialX: player?.cityState.x ?? -10.8,
        initialZ: player?.cityState.z ?? 20,
        initialInterior: player?.cityState.interior ?? 'exterior',
        liteMode,
        onMoveIntent: (intent) => {
          seqRef.current += 1;
          sendWs({
            type: 'move_intent',
            seq: seqRef.current,
            clientTs: Date.now(),
            ...intent,
          });
        },
        onNearbyChange: (n) => setNearby(n),
        onMetrics: (m) => {
          setMetrics(m);
          if (m.autoLiteTriggered) {
            setLiteMode(true);
          }
        },
        onInteriorChange: (intId) => setInterior(intId),
      });
      engineRef.current = engine;
      setEngineError(null);
    } catch (err) {
      console.error('CityEngine initialization failed:', err);
      setEngineError(err instanceof Error ? err.message : '3D WebGL viewport unavailable.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // Mount WebGL canvas once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync city / avatar switches into running Three.js engine
  useEffect(() => {
    if (!engineRef.current || !player) return;
    engineRef.current.switchCity(
      activeCity,
      player.avatar,
      player.cityState.x,
      player.cityState.z,
      player.cityState.interior,
    );
    setInterior(player.cityState.interior);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCity, player?.id]);

  useEffect(() => {
    engineRef.current?.setLiteMode(liteMode);
  }, [liteMode]);

  useEffect(() => {
    engineRef.current?.setTimeOverride(timeOverrideHour);
  }, [timeOverrideHour]);

  // Persistent Real-Time WebSocket Connection per City Instance
  useEffect(() => {
    if (!token || !player) return;
    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}&city=${encodeURIComponent(activeCity)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setQueueBanner(null);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type: string;
            [key: string]: unknown;
          };
          if (msg.type === 'queued') {
            setQueueBanner(String(msg.message));
          } else if (msg.type === 'frame') {
            const self = msg.self as { x: number; z: number; interior: InteriorId; zone: ZoneId };
            engineRef.current?.reconcileLocalPosition(self.x, self.z, self.interior);
            engineRef.current?.syncRemotePlayers((msg.players as RemotePlayerState[]) || []);
            setZoneAndAoi(self.zone, String(msg.aoiCell || '0,0'), Number(msg.onlineCount || 1));
            if (msg.activeEvent) setActiveEvent(msg.activeEvent as typeof activeEvent);
            if (Array.isArray(msg.chats) && msg.chats.length > 0) pushChats(msg.chats);
            if (Array.isArray(msg.voiceNotes) && msg.voiceNotes.length > 0) pushVoiceNotes(msg.voiceNotes);
            if (msg.ayo !== undefined) setAyoMatch(msg.ayo as never);
            if (msg.quiz !== undefined) setQuizState(msg.quiz as never);
          } else if (msg.type === 'ayo_state') {
            setAyoMatch(msg.match as never);
          } else if (msg.type === 'quiz_state') {
            setQuizState(msg.quiz as never);
          } else if (msg.type === 'quiz_result') {
            const r = msg as unknown as { ok: boolean; correct: boolean; awarded: number; quiz?: never };
            if (r.quiz) setQuizState(r.quiz);
            showToast(r.correct ? `Correct! +${formatCurrency(r.awarded, activeCity)}` : 'Incorrect answer for this round.', r.correct ? 'ok' : 'warn');
          } else if (msg.type === 'rhythm_session') {
            setRhythmSession(msg.session as never);
          } else if (msg.type === 'rhythm_result') {
            const rr = msg as unknown as { ok: boolean; hits: number; score: number; awarded: number; error?: string };
            if (rr.ok) {
              showToast(`Rhythm complete: ${rr.hits}/12 hits · +${formatCurrency(rr.awarded, activeCity)}`, 'ok');
              void refreshPlayer();
            } else {
              showToast(rr.error || 'Rhythm validation error.', 'warn');
            }
          } else if (msg.type === 'toast') {
            showToast(String(msg.text), (msg.level as 'info' | 'warn' | 'ok') || 'info');
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [
    token,
    player?.id,
    activeCity,
    pushChats,
    pushVoiceNotes,
    refreshPlayer,
    setActiveEvent,
    setAyoMatch,
    setQueueBanner,
    setQuizState,
    setRhythmSession,
    setWsConnected,
    setZoneAndAoi,
    showToast,
  ]);

  // Handle Context Interact ([E] or button tap)
  const handleInteract = useCallback(async () => {
    if (!nearby || !token) return;
    if (nearby.kind === 'portal') {
      engineRef.current?.enterInterior(nearby.id as InteriorId);
    } else if (nearby.kind === 'station') {
      if (nearby.id === 'exit') {
        engineRef.current?.enterInterior('exterior');
      } else if (nearby.id === 'bed') {
        const res = await fetch('/api/economy/mutate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'sleep_home', idempotencyKey: `sleep_${Date.now()}` }),
        });
        const d = (await res.json()) as { player?: PlayerSnapshot; error?: string };
        if (d.player) {
          setPlayer(d.player);
          showToast('Rested in apartment (+45 Energy)', 'ok');
        } else showToast(d.error || 'Cannot rest.', 'warn');
      } else if (nearby.id === 'kitchen') {
        const res = await fetch('/api/economy/mutate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'eat_home', idempotencyKey: `cook_${Date.now()}` }),
        });
        const d = (await res.json()) as { player?: PlayerSnapshot; error?: string };
        if (d.player) {
          setPlayer(d.player);
          showToast('Cooked hot meal (+40 Hunger)', 'ok');
        } else showToast(d.error || 'Cannot cook.', 'warn');
      } else if (nearby.id === 'clock_in') {
        setActiveModal('jobs');
      } else if (nearby.id === 'ayo' || nearby.id === 'quiz' || nearby.id === 'rhythm') {
        setMiniGameTab(nearby.id);
        setActiveModal('minigame');
      } else if (nearby.id === 'shop_bar') {
        setActiveModal('shop');
      }
    } else if (nearby.kind === 'npc') {
      const found = CITY_NPCS[activeCity].find((n) => n.id === nearby.id) || null;
      if (found) {
        setActiveNpc(found);
        setActiveModal('npc');
      }
    }
  }, [nearby, token, activeCity, setPlayer, showToast, setActiveModal, setMiniGameTab, setActiveNpc]);

  const triggerEmote = useCallback(
    (emote: EmoteType) => {
      engineRef.current?.triggerEmote(emote);
      sendWs({ type: 'emote', emote });
    },
    [sendWs],
  );

  // Keyboard shortcuts (E = Interact, Space = Jump, H = Toggle HUD dock)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyE') {
        void handleInteract();
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerEmote('jump');
      } else if (e.code === 'KeyH') {
        setDockCollapsed(!dockCollapsed);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleInteract, triggerEmote, dockCollapsed, setDockCollapsed]);

  const cityCfg = CITY_CONFIGS[activeCity];

  return (
    <div className="relative w-full h-full overflow-hidden bg-zinc-950">
      {/* Isolated 3D WebGL Viewport */}
      <div ref={mountRef} className="w-full h-full" />

      {engineError && player && (
        <div className="fixed inset-x-4 top-24 z-30 mx-auto max-w-md bg-zinc-900/95 border border-amber-500/40 rounded-xl px-4 py-3 text-xs text-amber-200 shadow-lg">
          3D graphics unavailable in this browser: {engineError}
        </div>
      )}

      {/* Onboarding / Character Creation Gate */}
      {!player && <AuthGate onNavigateCity={navigateToCity} />}

      {/* Load-Shedding Queue Screen (>5000 concurrent players) */}
      {queueBanner && (
        <div className="fixed inset-0 z-50 bg-zinc-950/95 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center space-y-3">
            <h2 className="text-xl font-bold text-white">City Traffic Advisory</h2>
            <p className="text-sm text-amber-400">{queueBanner}</p>
            <p className="text-xs text-zinc-400">Your slot is held automatically. Reconnecting...</p>
          </div>
        </div>
      )}

      {/* Top HUD Overlay: Live Circular Minimap + N Badge + Player Card + Daily Quest + Currency & Quick Rail (Zero backdrop-blur) */}
      {player && (
        <header className="fixed top-3 left-3 right-3 z-20 pointer-events-none flex items-start justify-between gap-2">
          <div className="flex flex-col items-start gap-2">
            <div className="flex items-start gap-2.5">
              <Minimap getSnapshot={() => engineRef.current?.getMinimapState() || null} />
              <div className="pointer-events-auto bg-zinc-950/88 border border-white/15 rounded-2xl px-3 py-2 shadow-lg min-w-[148px]">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-amber-500 text-zinc-950 font-bold text-xs flex items-center justify-center shrink-0">
                    {player.username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate max-w-[110px] leading-tight">
                      {player.username}
                    </div>
                    <div className="text-[10px] text-zinc-300 font-mono-tabular leading-tight truncate">
                      {cityCfg.name} · {metrics.localTimeFormatted}
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <div className="space-y-0.5">
                    <div className="h-1 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full bg-emerald-400" style={{ width: `${Math.round(player.hunger)}%` }} />
                    </div>
                    <span className="text-[9px] text-zinc-400 block leading-none">Hunger {Math.round(player.hunger)}%</span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="h-1 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${Math.round(player.energy)}%` }} />
                    </div>
                    <span className="text-[9px] text-zinc-400 block leading-none">Energy {Math.round(player.energy)}%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Real-State Daily Quest Tracker */}
            <button
              type="button"
              onClick={() => setActiveModal(player.cityState.assignedJobId ? 'minigame' : 'jobs')}
              className="pointer-events-auto hidden sm:flex items-center gap-2 bg-zinc-950/82 hover:bg-zinc-900 border border-white/15 rounded-xl px-3 py-1.5 shadow-lg text-left cursor-pointer max-w-[235px]"
            >
              <span className="w-5 h-5 rounded-full bg-violet-600 text-amber-200 flex items-center justify-center shrink-0">
                <Star className="w-3 h-3" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold text-amber-300 leading-tight">Daily Quest</span>
                <span className="block text-[11px] text-zinc-100 truncate leading-tight">
                  {!player.cityState.assignedJobId
                    ? 'Get a job at the tech hub'
                    : !player.cityState.clockedInAt
                      ? 'Clock in for your shift'
                      : 'Visit the Social Hub'}
                </span>
              </span>
              <span className="text-[10px] font-mono-tabular text-zinc-300 shrink-0">
                {!player.cityState.assignedJobId ? '0/1' : !player.cityState.clockedInAt ? '1/2' : 'Done'}
              </span>
            </button>
          </div>

          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            <div className="flex items-center gap-2">
              <div className="bg-zinc-950/88 border border-white/15 rounded-full px-3.5 py-1.5 shadow-lg flex items-center gap-2 text-xs font-mono-tabular">
                <span className="font-bold text-emerald-400 whitespace-nowrap">
                  {formatCurrency(player.balance, activeCity)}
                </span>
                <span className="text-zinc-600 hidden sm:inline">|</span>
                <span className="text-amber-300 hidden sm:inline whitespace-nowrap">Cr {player.creditScore}</span>
              </div>
              <button
                type="button"
                aria-label="Graphics and settings"
                onClick={() => setActiveModal('telemetry')}
                className="w-9 h-9 rounded-full bg-zinc-950/88 hover:bg-zinc-800 border border-white/15 text-zinc-100 flex items-center justify-center shadow-lg cursor-pointer shrink-0"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Right-Side Quick Action Rail (Mini-Games / Travel / Chat) */}
            <div className="hidden sm:flex flex-col gap-2">
              <button
                type="button"
                title="Mini-Games"
                aria-label="Open Mini-Games"
                onClick={() => setActiveModal('minigame')}
                className="w-9 h-9 rounded-full bg-zinc-950/82 hover:bg-zinc-800 border border-white/15 text-amber-300 flex items-center justify-center shadow-lg cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Travel Cities"
                aria-label="Open Travel"
                onClick={() => setActiveModal('travel')}
                className="w-9 h-9 rounded-full bg-zinc-950/82 hover:bg-zinc-800 border border-white/15 text-sky-300 flex items-center justify-center shadow-lg cursor-pointer"
              >
                <Plane className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Zone Chat & Voice"
                aria-label="Open Chat and Voice"
                onClick={() => setActiveModal('chat')}
                className="w-9 h-9 rounded-full bg-zinc-950/82 hover:bg-zinc-800 border border-white/15 text-emerald-300 flex items-center justify-center shadow-lg cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Subtle Dynamic City Event Ticker */}
      {player && activeEvent && (
        <div className="fixed top-[98px] sm:top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none max-w-md w-[88vw] text-center hidden md:block">
          <div className="inline-block bg-zinc-950/80 border border-white/10 rounded-full px-3.5 py-1 text-[11px] text-zinc-200 truncate max-w-full">
            <strong className="text-amber-400">{activeEvent.title}:</strong> {activeEvent.description}
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div
            className={`px-4 py-2 rounded-xl text-xs font-semibold border shadow-lg ${
              toast.level === 'ok'
                ? 'bg-emerald-950 border-emerald-700 text-emerald-200'
                : toast.level === 'warn'
                  ? 'bg-red-950 border-red-800 text-red-200'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-100'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Context Interact Prompt */}
      {player && nearby && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => void handleInteract()}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs shadow-xl flex items-center gap-2 cursor-pointer"
          >
            <span>[E] {nearby.label}</span>
            {nearby.subLabel && <span className="font-normal opacity-80">· {nearby.subLabel}</span>}
          </button>
        </div>
      )}

      {/* Mobile Touch Controls */}
      {player && (
        <TouchJoystick
          onMove={(x, z) => engineRef.current?.setJoystick(x, z)}
          onSprint={(s) => engineRef.current?.setSprint(s)}
        />
      )}

      {/* Quick Voice Note Button (bottom-right above Run, Reference 4 layout) */}
      {player && (
        <button
          type="button"
          title="Record Voice Note"
          aria-label="Open Voice Notes"
          onClick={() => setActiveModal('chat')}
          className="fixed bottom-40 md:bottom-6 right-5 z-20 w-12 h-12 rounded-full bg-zinc-950/78 hover:bg-zinc-800 border-2 border-white/30 text-white flex items-center justify-center shadow-lg cursor-pointer"
        >
          <Mic className="w-5 h-5" />
        </button>
      )}

      {/* Live Latest Zone Chat Ticker (bottom-left desktop, real messages only) */}
      {player && chats.length > 0 && (
        <button
          type="button"
          onClick={() => setActiveModal('chat')}
          className="hidden md:flex fixed bottom-5 left-4 z-20 items-center gap-2 bg-zinc-950/82 hover:bg-zinc-900 border border-white/15 rounded-full px-3.5 py-1.5 text-xs text-zinc-100 max-w-[280px] shadow-lg cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 text-violet-300 shrink-0" />
          <span className="truncate">
            <strong className="text-amber-300">{chats[chats.length - 1].username}:</strong>{' '}
            {chats[chats.length - 1].text}
          </span>
        </button>
      )}

      {/* Compact 5-Icon Bottom Dock (Matching Reference Layout) */}
      {player && (
        <div
          className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-20 transition-transform duration-200 ${
            dockCollapsed ? 'translate-y-[calc(100%+16px)]' : 'translate-y-0'
          }`}
        >
          {moreOpen && (
            <div className="mb-2 mx-auto w-max bg-zinc-950/92 border border-white/15 rounded-2xl p-2 flex items-center gap-1.5 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setActiveModal('minigame');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-emerald-400" /> Mini-Games
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setActiveModal('travel');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plane className="w-3.5 h-3.5 text-sky-400" /> Travel
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  triggerEmote('dance');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Dance
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  triggerEmote('wave');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Hand className="w-3.5 h-3.5 text-zinc-300" /> Wave
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  triggerEmote('greet');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-100 cursor-pointer whitespace-nowrap"
              >
                Greet
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  triggerEmote('sit');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-100 cursor-pointer whitespace-nowrap"
              >
                Sit
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  triggerEmote('jump');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-100 cursor-pointer whitespace-nowrap"
              >
                Jump
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setActiveModal('telemetry');
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-mono-tabular text-zinc-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
                {liteMode ? 'Lite' : `${metrics.fps}fps`}
              </button>
            </div>
          )}

          <nav className="bg-zinc-950/88 border border-white/15 rounded-2xl px-2 py-1.5 flex items-center gap-1 shadow-2xl">
            <button
              type="button"
              onClick={() => engineRef.current?.enterInterior(interior === 'home' ? 'exterior' : 'home')}
              className="flex flex-col items-center justify-center w-14 py-1.5 rounded-xl hover:bg-white/10 text-zinc-100 transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4 mb-0.5 text-amber-300" />
              <span className="text-[10px] font-medium leading-none">{interior === 'home' ? 'Street' : 'Home'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('jobs')}
              className="flex flex-col items-center justify-center w-14 py-1.5 rounded-xl hover:bg-white/10 text-zinc-100 transition-colors cursor-pointer"
            >
              <Briefcase className="w-4 h-4 mb-0.5 text-zinc-200" />
              <span className="text-[10px] font-medium leading-none">Jobs</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('shop')}
              className="flex flex-col items-center justify-center w-14 py-1.5 rounded-xl hover:bg-white/10 text-zinc-100 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 mb-0.5 text-zinc-200" />
              <span className="text-[10px] font-medium leading-none">Market</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('chat')}
              className="flex flex-col items-center justify-center w-14 py-1.5 rounded-xl hover:bg-white/10 text-zinc-100 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 mb-0.5 text-zinc-200" />
              <span className="text-[10px] font-medium leading-none">Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={`flex flex-col items-center justify-center w-14 py-1.5 rounded-xl transition-colors cursor-pointer ${
                moreOpen ? 'bg-white/15 text-amber-300' : 'hover:bg-white/10 text-zinc-100'
              }`}
            >
              <MoreHorizontal className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] font-medium leading-none">More</span>
            </button>
          </nav>
        </div>
      )}

      {/* Modals */}
      <GameModals
        sendWs={sendWs}
        refreshPlayer={refreshPlayer}
        onNavigateCity={navigateToCity}
        onEnterInterior={(intId) => engineRef.current?.enterInterior(intId)}
      />
      <MiniGameModal sendWs={sendWs} refreshPlayer={refreshPlayer} />
    </div>
  );
}
