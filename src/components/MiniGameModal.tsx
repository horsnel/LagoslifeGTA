import { useEffect, useRef, useState } from 'react';
import { X, Trophy, Music, HelpCircle } from 'lucide-react';
import { formatCurrency } from '../shared/world.ts';
import { useGameStore } from '../store/gameStore.ts';

export function MiniGameModal({
  sendWs,
  refreshPlayer,
}: {
  sendWs: (msg: Record<string, unknown>) => void;
  refreshPlayer: () => Promise<void>;
}) {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const miniGameTab = useGameStore((s) => s.miniGameTab);
  const setMiniGameTab = useGameStore((s) => s.setMiniGameTab);
  const interior = useGameStore((s) => s.interior);
  const activeCity = useGameStore((s) => s.activeCity);
  const player = useGameStore((s) => s.player);
  const ayoMatch = useGameStore((s) => s.ayoMatch);
  const quizState = useGameStore((s) => s.quizState);
  const rhythmSession = useGameStore((s) => s.rhythmSession);
  const setRhythmSession = useGameStore((s) => s.setRhythmSession);
  const showToast = useGameStore((s) => s.showToast);

  // Rhythm tap state
  const [rhythmActive, setRhythmActive] = useState(false);
  const [rhythmProgressMs, setRhythmProgressMs] = useState(0);
  const [taps, setTaps] = useState<number[]>([]);
  const [rhythmResult, setRhythmResult] = useState<{ hits: number; score: number; awarded: number } | null>(null);
  const rhythmTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playedBeatsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (!rhythmSession) return;
    setRhythmActive(true);
    setTaps([]);
    setRhythmResult(null);
    playedBeatsRef.current.clear();

    if (!audioCtxRef.current && typeof AudioContext !== 'undefined') {
      audioCtxRef.current = new AudioContext();
    }

    const playBeat = () => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(160, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    };

    const start = Date.now();
    rhythmTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - start;
      setRhythmProgressMs(elapsed);

      rhythmSession.beatTimestamps.forEach((bt, idx) => {
        if (!playedBeatsRef.current.has(idx) && elapsed >= bt) {
          playedBeatsRef.current.add(idx);
          playBeat();
        }
      });

      if (elapsed >= rhythmSession.durationMs) {
        if (rhythmTimerRef.current) clearInterval(rhythmTimerRef.current);
        setRhythmActive(false);
        setTaps((currentTaps) => {
          sendWs({ type: 'rhythm_submit', sessionId: rhythmSession.id, taps: currentTaps });
          setTimeout(() => void refreshPlayer(), 400);
          return currentTaps;
        });
        setRhythmSession(null);
      }
    }, 30);

    return () => {
      if (rhythmTimerRef.current) clearInterval(rhythmTimerRef.current);
    };
  }, [rhythmSession, sendWs, setRhythmSession, refreshPlayer]);

  if (activeModal !== 'minigame') return null;

  const isSocialHub = interior === 'social_hub';

  const handleTap = () => {
    if (!rhythmSession || !rhythmActive) return;
    setTaps((prev) => [...prev, rhythmProgressMs]);
  };

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/85 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-lg font-bold text-white">Social Hub Live Mini-Games</h2>
            <p className="text-xs text-zinc-400">Server-authoritative multiplayer matches · 2–8 players</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isSocialHub && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
            Walk into the Continental Social Hub doorway (south center plaza) to join live matches.
          </div>
        )}

        <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
          <button
            type="button"
            onClick={() => setMiniGameTab('ayo')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              miniGameTab === 'ayo' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" /> Ayo (Mancala)
          </button>
          <button
            type="button"
            onClick={() => setMiniGameTab('quiz')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              miniGameTab === 'quiz' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" /> Culture Draft Quiz
          </button>
          <button
            type="button"
            onClick={() => setMiniGameTab('rhythm')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              miniGameTab === 'rhythm' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Music className="w-3.5 h-3.5" /> Rhythm Tap
          </button>
        </div>

        {/* 1. AYO MANCALA */}
        {miniGameTab === 'ayo' && (
          <div className="space-y-4">
            {!ayoMatch ? (
              <div className="text-center py-6 space-y-3">
                <p className="text-sm text-zinc-300">
                  Sow seeds counter-clockwise and capture opponent pits with 2 or 3 seeds. Winner earns {formatCurrency(2500, activeCity)}.
                </p>
                <button
                  type="button"
                  disabled={!isSocialHub}
                  onClick={() => sendWs({ type: 'ayo_join' })}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-sm cursor-pointer"
                >
                  Seat at Ayo Table
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-between text-xs text-zinc-300">
                  <span>
                    Player 1: <strong className="text-amber-400">{ayoMatch.usernames[0]}</strong> ({ayoMatch.scores[0]})
                  </span>
                  <span>
                    Player 2: <strong className="text-emerald-400">{ayoMatch.usernames[1] || 'House Bot'}</strong> ({ayoMatch.scores[1]})
                  </span>
                </div>

                {/* Top row (pits 11 down to 6) */}
                <div className="grid grid-cols-6 gap-2 bg-amber-950/40 p-3 rounded-xl border border-amber-900/50">
                  {[11, 10, 9, 8, 7, 6].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendWs({ type: 'ayo_move', pitIndex: idx })}
                      className="h-14 rounded-lg bg-zinc-950 border border-zinc-700 hover:border-emerald-400 flex flex-col items-center justify-center cursor-pointer"
                    >
                      <span className="text-lg font-bold font-mono-tabular text-emerald-300">{ayoMatch.pits[idx]}</span>
                      <span className="text-[10px] text-zinc-500">P{idx + 1}</span>
                    </button>
                  ))}
                  {/* Bottom row (pits 0 to 5) */}
                  {[0, 1, 2, 3, 4, 5].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendWs({ type: 'ayo_move', pitIndex: idx })}
                      className="h-14 rounded-lg bg-zinc-950 border border-zinc-700 hover:border-amber-400 flex flex-col items-center justify-center cursor-pointer"
                    >
                      <span className="text-lg font-bold font-mono-tabular text-amber-300">{ayoMatch.pits[idx]}</span>
                      <span className="text-[10px] text-zinc-500">P{idx + 1}</span>
                    </button>
                  ))}
                </div>

                {ayoMatch.winner !== null && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-200">
                    <span>
                      Match complete · Winner:{' '}
                      {ayoMatch.winner === 'draw' ? 'Draw' : ayoMatch.usernames[ayoMatch.winner] || 'House Bot'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        sendWs({ type: 'ayo_join' });
                        void refreshPlayer();
                      }}
                      className="px-3 py-1 rounded-lg bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                    >
                      New Match
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. CULTURE DRAFT QUIZ */}
        {miniGameTab === 'quiz' && (
          <div className="space-y-4">
            {!quizState || quizState.finished ? (
              <div className="text-center py-6 space-y-3">
                <p className="text-sm text-zinc-300">
                  5 AI-generated city culture questions. First correct answer in the zone wins {formatCurrency(800, activeCity)} per question!
                </p>
                {quizState?.finished && (
                  <div className="text-xs text-emerald-300">
                    Final Scores: {quizState.scores.map((s) => `${s.username}: ${s.points}`).join(' · ') || 'Complete'}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!isSocialHub}
                  onClick={() => sendWs({ type: 'quiz_join' })}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-sm cursor-pointer"
                >
                  Start / Join Culture Quiz
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>
                    Question {quizState.currentIndex + 1} of {quizState.total}
                  </span>
                  <span>{quizState.scores.find((s) => s.playerId === player?.id)?.points || 0} pts</span>
                </div>
                {quizState.question && (
                  <>
                    <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-sm font-semibold text-white">
                      {quizState.question.prompt}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {quizState.question.options.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            sendWs({ type: 'quiz_answer', optionIndex: idx });
                            setTimeout(() => void refreshPlayer(), 350);
                          }}
                          className="p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 hover:border-amber-400 text-left text-xs text-zinc-100 cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. RHYTHM TAP */}
        {miniGameTab === 'rhythm' && (
          <div className="space-y-4">
            {!rhythmActive ? (
              <div className="text-center py-6 space-y-3">
                <p className="text-sm text-zinc-300">
                  Server sends 12 synchronized Afrobeats drum timestamps. Tap on the pulse — server validates your timing and pays{' '}
                  {formatCurrency(250, activeCity)} per hit!
                </p>
                {rhythmResult && (
                  <div className="text-xs text-emerald-300">
                    Last Run: {rhythmResult.hits} hits · Score {rhythmResult.score} · Earned {formatCurrency(rhythmResult.awarded, activeCity)}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!isSocialHub}
                  onClick={() => {
                    sendWs({ type: 'rhythm_start' });
                    showToast('Listening for server beat timestamps...', 'info');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-bold text-sm cursor-pointer"
                >
                  Start Rhythm Challenge
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative h-14 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden">
                  <div className="absolute left-12 top-0 bottom-0 w-1 bg-amber-400 z-10" />
                  {rhythmSession?.beatTimestamps.map((bt, idx) => {
                    const delta = bt - rhythmProgressMs;
                    const leftPx = 48 + delta * 0.22;
                    if (leftPx < -20 || leftPx > 650) return null;
                    return (
                      <div
                        key={idx}
                        style={{ transform: `translateX(${leftPx}px)` }}
                        className="absolute top-2.5 w-6 h-9 rounded-md bg-emerald-400"
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Taps recorded: {taps.length}</span>
                  <span>Time: {(rhythmProgressMs / 1000).toFixed(1)}s</span>
                </div>
                <button
                  type="button"
                  onClick={handleTap}
                  className="w-full py-5 rounded-xl bg-amber-500 active:bg-amber-300 text-zinc-950 font-extrabold text-base tracking-wide cursor-pointer"
                >
                  TAP ON THE BEAT
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
