import { useEffect, useState } from 'react';
import { X, Briefcase, ShoppingBag, Plane, Activity, MessageSquare, Clock, ShieldCheck } from 'lucide-react';
import {
  CITY_CONFIGS,
  CITY_JOBS,
  SHOP_ITEMS,
  formatCurrency,
  type CityId,
} from '../shared/world.ts';
import { useGameStore, type PlayerSnapshot } from '../store/gameStore.ts';
import { VoiceNotePlayer, VoiceRecorder } from './VoiceRecorder.tsx';

export function GameModals({
  sendWs,
  refreshPlayer,
  onNavigateCity,
  onEnterInterior,
}: {
  sendWs: (msg: Record<string, unknown>) => void;
  refreshPlayer: () => Promise<void>;
  onNavigateCity: (city: CityId) => void;
  onEnterInterior: (interior: 'exterior' | 'home' | 'workplace' | 'social_hub') => void;
}) {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const token = useGameStore((s) => s.token);
  const player = useGameStore((s) => s.player);
  const setPlayer = useGameStore((s) => s.setPlayer);
  const activeCity = useGameStore((s) => s.activeCity);
  const activeNpc = useGameStore((s) => s.activeNpc);
  const chats = useGameStore((s) => s.chats);
  const voiceNotes = useGameStore((s) => s.voiceNotes);
  const liteMode = useGameStore((s) => s.liteMode);
  const setLiteMode = useGameStore((s) => s.setLiteMode);
  const dataSaver = useGameStore((s) => s.dataSaver);
  const setDataSaver = useGameStore((s) => s.setDataSaver);
  const timeOverrideHour = useGameStore((s) => s.timeOverrideHour);
  const setTimeOverrideHour = useGameStore((s) => s.setTimeOverrideHour);
  const metrics = useGameStore((s) => s.metrics);
  const aoiCell = useGameStore((s) => s.aoiCell);
  const onlineCount = useGameStore((s) => s.onlineCount);
  const showToast = useGameStore((s) => s.showToast);

  // NPC chat state
  const [npcInput, setNpcInput] = useState('');
  const [npcReplies, setNpcReplies] = useState<Array<{ who: string; text: string }>>([]);
  const [npcLoading, setNpcLoading] = useState(false);

  // Job Interview state
  const [interview, setInterview] = useState<{ id: string; jobId: string; title: string; questions: string[] } | null>(null);
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [interviewResult, setInterviewResult] = useState<{ score: number; reasoning: string; hired: boolean } | null>(null);
  const [busyJob, setBusyJob] = useState(false);

  // Shop / Ledger state
  const [ledger, setLedger] = useState<Array<{ id: string; action: string; amount: number; balance_after: number; city: string; created_at: number }>>([]);

  // Zone Chat input
  const [chatText, setChatText] = useState('');

  // Monitoring Metrics
  const [serverMetrics, setServerMetrics] = useState<{
    totalOnline: number;
    totalAccounts: number;
    ledgerEntries: number;
    latency: { httpP50Ms: number; httpP95Ms: number; wsP50Ms: number; wsP95Ms: number; aiP50Ms: number; aiP95Ms: number };
    cities: Array<{ city: string; concurrent: number; sleeping: boolean; aoiCells: number; activeEvent: string }>;
    anomalies: Array<{ id: string; player_id: string; type: string; created_at: number }>;
  } | null>(null);

  // Travel background manifest prefetch when Data Saver is OFF
  useEffect(() => {
    if (activeModal === 'travel' && !dataSaver) {
      (['lagos', 'accra', 'nairobi', 'diaspora'] as CityId[])
        .filter((c) => c !== activeCity)
        .forEach((c) => {
          void fetch(`/api/city/${c}/manifest`).catch(() => {});
        });
    }
  }, [activeModal, activeCity, dataSaver]);

  useEffect(() => {
    if (activeModal === 'shop' && token) {
      void fetch('/api/economy/ledger', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d: { ledger?: typeof ledger }) => {
          if (d.ledger) setLedger(d.ledger);
        })
        .catch(() => {});
    }
    if (activeModal === 'telemetry') {
      void fetch('/api/monitoring/metrics')
        .then((r) => r.json())
        .then((d) => setServerMetrics(d))
        .catch(() => {});
    }
  }, [activeModal, token]);

  useEffect(() => {
    if (activeModal === 'npc' && activeNpc && token) {
      setNpcReplies([]);
      setNpcLoading(true);
      void fetch('/api/npc/interact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ npcId: activeNpc.id }),
      })
        .then((r) => r.json())
        .then((d: { reply?: string; error?: string }) => {
          if (d.reply) setNpcReplies([{ who: activeNpc.name, text: d.reply }]);
          else if (d.error) setNpcReplies([{ who: 'System', text: d.error }]);
        })
        .finally(() => setNpcLoading(false));
    }
  }, [activeModal, activeNpc, token]);

  if (activeModal === 'none' || activeModal === 'minigame') return null;

  const mutateEconomy = async (action: string, targetId?: string) => {
    if (!token) return;
    const res = await fetch('/api/economy/mutate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, targetId, idempotencyKey: `${action}_${targetId || 'x'}_${Date.now()}_${Math.random()}` }),
    });
    const d = (await res.json()) as { ok?: boolean; player?: PlayerSnapshot; error?: string; rentResult?: { status: string } };
    if (!res.ok) {
      showToast(d.error || 'Action failed.', 'warn');
      return;
    }
    if (d.player) setPlayer(d.player);
    if (d.rentResult) showToast(`Saturday Rent Check: ${d.rentResult.status}`, 'info');
    else showToast('Transaction committed to ledger.', 'ok');
    if (activeModal === 'shop') {
      const lr = await fetch('/api/economy/ledger', { headers: { Authorization: `Bearer ${token}` } });
      const ld = (await lr.json()) as { ledger?: typeof ledger };
      if (ld.ledger) setLedger(ld.ledger);
    }
  };

  const startInterview = async (jobId: string, title: string) => {
    if (!token) return;
    setBusyJob(true);
    setInterviewResult(null);
    try {
      const res = await fetch('/api/jobs/interview/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ jobId }),
      });
      const d = (await res.json()) as { interviewId: string; questions: string[]; error?: string };
      if (!res.ok) {
        showToast(d.error || 'Could not start interview.', 'warn');
        return;
      }
      setInterview({ id: d.interviewId, jobId, title, questions: d.questions });
      setAnswers(['', '', '']);
    } finally {
      setBusyJob(false);
    }
  };

  const submitInterview = async () => {
    if (!token || !interview) return;
    setBusyJob(true);
    try {
      const res = await fetch('/api/jobs/interview/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ interviewId: interview.id, answers }),
      });
      const d = (await res.json()) as { score: number; reasoning: string; hired: boolean; player?: PlayerSnapshot; error?: string };
      if (!res.ok) {
        showToast(d.error || 'Interview submission failed.', 'warn');
        return;
      }
      setInterviewResult({ score: d.score, reasoning: d.reasoning, hired: d.hired });
      if (d.player) setPlayer(d.player);
    } finally {
      setBusyJob(false);
    }
  };

  const clockIn = async () => {
    if (!token) return;
    const res = await fetch('/api/jobs/clock-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
    const d = (await res.json()) as { error?: string; player?: PlayerSnapshot; shiftSeconds?: number };
    if (!res.ok) {
      showToast(d.error || 'Clock-in failed.', 'warn');
      return;
    }
    if (d.player) setPlayer(d.player);
    showToast(`Clocked in! Complete shift in ${d.shiftSeconds}s.`, 'ok');
  };

  const clockOut = async () => {
    if (!token) return;
    const res = await fetch('/api/jobs/clock-out', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ idempotencyKey: `clockout_${Date.now()}` }),
    });
    const d = (await res.json()) as { error?: string; payout?: number; player?: PlayerSnapshot };
    if (!res.ok) {
      showToast(d.error || 'Clock-out failed.', 'warn');
      return;
    }
    if (d.player) setPlayer(d.player);
    showToast(`Shift complete! Paid ${formatCurrency(d.payout || 0, activeCity)}`, 'ok');
  };

  const travelTo = async (targetCity: CityId) => {
    if (!token) return;
    const res = await fetch('/api/travel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ targetCity, idempotencyKey: `travel_${targetCity}_${Date.now()}` }),
    });
    const d = (await res.json()) as { error?: string; player?: PlayerSnapshot };
    if (!res.ok || !d.player) {
      showToast(d.error || 'Travel failed.', 'warn');
      return;
    }
    setPlayer(d.player);
    onNavigateCity(targetCity);
    setActiveModal('none');
    showToast(`Landed in ${CITY_CONFIGS[targetCity].name}!`, 'ok');
  };

  const assignedJob = CITY_JOBS[activeCity].find((j) => j.id === player?.cityState.assignedJobId);

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/85 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[86vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2 text-white font-bold text-base">
            {activeModal === 'npc' && <MessageSquare className="w-4 h-4 text-amber-400" />}
            {activeModal === 'jobs' && <Briefcase className="w-4 h-4 text-amber-400" />}
            {activeModal === 'shop' && <ShoppingBag className="w-4 h-4 text-amber-400" />}
            {activeModal === 'travel' && <Plane className="w-4 h-4 text-amber-400" />}
            {activeModal === 'telemetry' && <Activity className="w-4 h-4 text-amber-400" />}
            {activeModal === 'chat' && <MessageSquare className="w-4 h-4 text-amber-400" />}
            <span>
              {activeModal === 'npc' && `${activeNpc?.name} · ${activeNpc?.role}`}
              {activeModal === 'jobs' && `${CITY_CONFIGS[activeCity].name} Job Board & Interviews`}
              {activeModal === 'shop' && 'Market, Inventory & Rent Ledger'}
              {activeModal === 'travel' && 'Continental Flight Desk'}
              {activeModal === 'telemetry' && 'Performance, Graphics & Server Telemetry'}
              {activeModal === 'chat' && 'Zone Chat & Voice Notes'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* NPC DIALOGUE MODAL */}
        {activeModal === 'npc' && activeNpc && (
          <div className="space-y-4">
            <div className="text-xs text-zinc-400">{activeNpc.persona}</div>
            <div className="space-y-2 max-h-60 overflow-y-auto p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              {npcLoading && <div className="text-xs text-zinc-400">Listening...</div>}
              {npcReplies.map((r, i) => (
                <div key={i} className="text-xs leading-relaxed">
                  <span className="font-semibold text-amber-400">{r.who}: </span>
                  <span className="text-zinc-200">{r.text}</span>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!npcInput.trim() || !token) return;
                const msg = npcInput.trim();
                setNpcInput('');
                setNpcReplies((p) => [...p, { who: player?.username || 'You', text: msg }]);
                setNpcLoading(true);
                const r = await fetch('/api/npc/interact', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({ npcId: activeNpc.id, message: msg }),
                });
                const d = (await r.json()) as { reply?: string; error?: string };
                setNpcReplies((p) => [...p, { who: activeNpc.name, text: d.reply || d.error || '...' }]);
                setNpcLoading(false);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={npcInput}
                onChange={(e) => setNpcInput(e.target.value)}
                placeholder={`Speak with ${activeNpc.name}...`}
                className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-white"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-xs cursor-pointer">
                Send
              </button>
            </form>
          </div>
        )}

        {/* JOBS & INTERVIEWS MODAL */}
        {activeModal === 'jobs' && (
          <div className="space-y-4">
            {assignedJob && (
              <div className="p-4 rounded-xl bg-zinc-950 border border-emerald-800/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-emerald-400 font-semibold">Current Employment</div>
                    <div className="text-sm font-bold text-white">
                      {assignedJob.title} · {assignedJob.company}
                    </div>
                  </div>
                  <div className="text-xs font-mono-tabular text-amber-400">
                    {formatCurrency(assignedJob.payBase, activeCity)} / shift ({assignedJob.shiftSeconds}s)
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {player?.cityState.interior !== 'workplace' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onEnterInterior('workplace');
                        setActiveModal('none');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white cursor-pointer"
                    >
                      Go Inside Office Tower to Clock In
                    </button>
                  ) : !player?.cityState.clockedInAt ? (
                    <button
                      type="button"
                      onClick={clockIn}
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold cursor-pointer"
                    >
                      Clock In (Requires &le;5m from Terminal)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={clockOut}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" /> Complete Shift &amp; Collect Pay
                    </button>
                  )}
                </div>
              </div>
            )}

            {interview ? (
              <div className="space-y-4 p-4 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-white">3-Question AI Interview: {interview.title}</div>
                  <button
                    type="button"
                    onClick={() => setInterview(null)}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                {interview.questions.map((q, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <label className="block text-xs text-zinc-300 font-medium">
                      {idx + 1}. {q}
                    </label>
                    <input
                      type="text"
                      value={answers[idx]}
                      onChange={(e) => setAnswers((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                      placeholder="Type a thoughtful answer..."
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white"
                    />
                  </div>
                ))}

                {interviewResult && (
                  <div
                    className={`p-3 rounded-lg border text-xs ${
                      interviewResult.hired
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                        : 'bg-red-950/60 border-red-800 text-red-200'
                    }`}
                  >
                    Score: {interviewResult.score}/5 — {interviewResult.reasoning}
                  </div>
                )}

                <button
                  type="button"
                  disabled={busyJob}
                  onClick={submitInterview}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {busyJob ? 'Evaluating with AI...' : 'Submit Interview Answers'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CITY_JOBS[activeCity].map((job) => (
                  <div key={job.id} className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="text-sm font-bold text-white">{job.title}</div>
                      <div className="text-xs text-zinc-400">
                        {job.company} · {formatCurrency(job.payBase, activeCity)} / shift
                      </div>
                      <p className="text-xs text-zinc-300 mt-2">{job.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busyJob}
                      onClick={() => startInterview(job.id, job.title)}
                      className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-xs font-semibold text-zinc-100 transition-colors cursor-pointer"
                    >
                      Take AI Interview
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SHOP, INVENTORY & RENT LEDGER MODAL */}
        {activeModal === 'shop' && player && (
          <div className="space-y-5">
            {/* Rent & Credit Summary */}
            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">
                  Origin: <strong className="uppercase text-amber-400">{player.background}</strong> · Credit Score:{' '}
                  <strong className="font-mono-tabular text-white">{player.creditScore}</strong> · Status:{' '}
                  <strong className="text-emerald-400">{player.rentStatusLabel}</strong>
                </span>
                <span className="font-mono-tabular text-zinc-300">
                  Rent Due: {formatCurrency(player.rentDueAmount, activeCity)} · Loan: {formatCurrency(player.loanPrincipal, activeCity)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {player.rentDueAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => mutateEconomy('pay_rent')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-bold cursor-pointer"
                  >
                    Pay Rent ({formatCurrency(player.rentDueAmount, activeCity)})
                  </button>
                )}
                {player.loanPrincipal > 0 && (
                  <button
                    type="button"
                    onClick={() => mutateEconomy('pay_loan')}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-bold cursor-pointer"
                  >
                    Pay Microloan ({formatCurrency(Math.min(player.loanPrincipal, 10000), activeCity)})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => mutateEconomy('trigger_rent_cycle')}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs cursor-pointer"
                >
                  Run Saturday 00:00 Rent Cycle
                </button>
              </div>
            </div>

            {/* Market Items */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SHOP_ITEMS.map((item) => (
                <div key={item.id} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex justify-between text-xs font-bold text-white">
                      <span>{item.name}</span>
                      <span className="font-mono-tabular text-amber-400">{formatCurrency(item.priceBase, activeCity)}</span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => mutateEconomy('buy_item', item.id)}
                    className="py-1.5 rounded-lg bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-xs font-semibold text-white cursor-pointer"
                  >
                    Buy
                  </button>
                </div>
              ))}
            </div>

            {/* Inventory */}
            {player.inventory.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-400">Your Bag</div>
                <div className="flex flex-wrap gap-2">
                  {player.inventory.map((entry) => (
                    <button
                      key={entry.itemId}
                      type="button"
                      onClick={() => mutateEconomy('use_item', entry.itemId)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 hover:border-amber-400 text-xs text-zinc-200 cursor-pointer"
                    >
                      {entry.name} × {entry.qty} (Consume)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Append-Only Ledger */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Append-Only Server Ledger
              </div>
              <div className="max-h-40 overflow-y-auto rounded-xl bg-zinc-950 border border-zinc-800 divide-y divide-zinc-900 text-xs">
                {ledger.map((row) => (
                  <div key={row.id} className="px-3 py-2 flex items-center justify-between font-mono-tabular">
                    <span className="text-zinc-300">
                      {row.action} · {row.city}
                    </span>
                    <span className={row.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {row.amount >= 0 ? '+' : ''}
                      {formatCurrency(row.amount, activeCity)} (Bal: {formatCurrency(row.balance_after, activeCity)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TRAVEL MODAL */}
        {activeModal === 'travel' && (
          <div className="space-y-4">
            <p className="text-xs text-zinc-400">
              Fly seamlessly between city instances without losing your global account, balance, or inventory. Costs airfare + 1 game day.{' '}
              {!dataSaver && 'Background manifest prefetch active.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['lagos', 'accra', 'nairobi', 'diaspora'] as CityId[]).map((cid) => {
                const cfg = CITY_CONFIGS[cid];
                const isHere = cid === activeCity;
                return (
                  <div key={cid} className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{cfg.name}</span>
                        <span className="text-xs text-zinc-400">{cfg.country}</span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{cfg.tagline}</p>
                      <div className="text-xs text-amber-400 font-mono-tabular mt-2">
                        Fare: {formatCurrency(cfg.travelCostBase, activeCity)} · {cfg.currencyCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isHere}
                      onClick={() => travelTo(cid)}
                      className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold text-xs cursor-pointer"
                    >
                      {isHere ? 'Current City' : `Fly to ${cfg.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CHAT & VOICE NOTES MODAL */}
        {activeModal === 'chat' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-400">Zone-scoped chat (max 5 msgs / 10s) &amp; 16kHz Opus voice notes</span>
              <VoiceRecorder />
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              {chats.length === 0 && voiceNotes.length === 0 && (
                <div className="text-xs text-zinc-500 text-center py-6">No messages in this zone yet. Say hello or drop a voice note!</div>
              )}
              {chats.map((c) => (
                <div key={c.id} className="text-xs">
                  <span className="font-semibold text-amber-400">{c.username}: </span>
                  <span className="text-zinc-200">{c.text}</span>
                </div>
              ))}
              {voiceNotes.map((v) => (
                <VoiceNotePlayer key={v.id} username={v.username} durationSec={v.durationSec} transcript={v.transcript} streamUrl={v.streamUrl} />
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                sendWs({ type: 'chat', text: chatText.trim() });
                setChatText('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Message nearby citizens in this zone..."
                className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-white"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-xs cursor-pointer">
                Send
              </button>
            </form>
          </div>
        )}

        {/* TELEMETRY, PERFORMANCE & GRAPHICS SETTINGS */}
        {activeModal === 'telemetry' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-400">Frame Rate</div>
                <div className="text-base font-bold font-mono-tabular text-emerald-400">{metrics.fps} fps</div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-400">Draw Calls</div>
                <div className="text-base font-bold font-mono-tabular text-white">{metrics.drawCalls} / 150</div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-400">AOI Grid Cell</div>
                <div className="text-base font-bold font-mono-tabular text-amber-400">[{aoiCell}]</div>
              </div>
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-400">City Online</div>
                <div className="text-base font-bold font-mono-tabular text-sky-400">{onlineCount}</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-white">Lite 3D Mode (0.75× Render Scale, No Shadows)</div>
                  <div className="text-xs text-zinc-400">Auto-activates below 25fps while keeping full 3D cityscape</div>
                </div>
                <button
                  type="button"
                  onClick={() => setLiteMode(!liteMode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    liteMode ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {liteMode ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                <div>
                  <div className="text-xs font-semibold text-white">Data Saver Mode</div>
                  <div className="text-xs text-zinc-400">Disables background city manifest prefetching</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDataSaver(!dataSaver)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    dataSaver ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {dataSaver ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="pt-2 border-t border-zinc-800 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-white font-semibold">Day/Night Time Preview</span>
                  <span className="text-zinc-400 font-mono-tabular">
                    {timeOverrideHour === null ? `Synced (${metrics.localTimeFormatted})` : `${timeOverrideHour}:00`}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={23}
                    value={timeOverrideHour ?? metrics.localHour}
                    onChange={(e) => setTimeOverrideHour(Number(e.target.value))}
                    className="flex-1 accent-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setTimeOverrideHour(null)}
                    className="px-2.5 py-1 rounded bg-zinc-800 text-xs text-zinc-200 cursor-pointer"
                  >
                    Sync Real TZ
                  </button>
                </div>
              </div>
            </div>

            {serverMetrics && (
              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
                <div className="font-semibold text-zinc-200">Server Telemetry &amp; Ledger Volume</div>
                <div className="grid grid-cols-3 gap-2 font-mono-tabular text-zinc-300">
                  <div>HTTP p50/p95: {serverMetrics.latency.httpP50Ms}/{serverMetrics.latency.httpP95Ms}ms</div>
                  <div>WS p50/p95: {serverMetrics.latency.wsP50Ms}/{serverMetrics.latency.wsP95Ms}ms</div>
                  <div>AI p50/p95: {serverMetrics.latency.aiP50Ms}/{serverMetrics.latency.aiP95Ms}ms</div>
                  <div>Accounts: {serverMetrics.totalAccounts}</div>
                  <div>Ledger Txns: {serverMetrics.ledgerEntries}</div>
                  <div>Anomalies: {serverMetrics.anomalies.length}</div>
                </div>
                <div className="pt-2 border-t border-zinc-900 grid grid-cols-2 sm:grid-cols-4 gap-2 text-zinc-400">
                  {serverMetrics.cities.map((c) => (
                    <div key={c.city}>
                      <span className="capitalize text-white font-semibold">{c.city}</span>: {c.concurrent} online ({c.sleeping ? 'sleep' : 'awake'})
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
