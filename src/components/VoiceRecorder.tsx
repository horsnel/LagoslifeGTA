import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import { useGameStore } from '../store/gameStore.ts';

export function VoiceRecorder({ onUploaded }: { onUploaded?: () => void }) {
  const token = useGameStore((s) => s.token);
  const showToast = useGameStore((s) => s.showToast);

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [uploading, setUploading] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startMsRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone API unavailable in this browser.', 'warn');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true },
      });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const mr = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
      chunksRef.current = [];
      startMsRef.current = Date.now();
      setElapsed(0);

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        setRecording(false);
        const durationSec = Math.max(0.5, Math.min(30, (Date.now() - startMsRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: mimeType });
        await uploadVoiceNote(blob, durationSec, mimeType);
      };

      mr.start(250);
      recorderRef.current = mr;
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        const sec = (Date.now() - startMsRef.current) / 1000;
        setElapsed(sec);
        if (sec >= 30) {
          mr.stop();
        }
      }, 200);
    } catch {
      showToast('Microphone permission denied.', 'warn');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const uploadVoiceNote = async (blob: Blob, durationSec: number, mimeType: string) => {
    if (!token) return;
    setUploading(true);
    try {
      const presign = await fetch('/api/voice-notes/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ durationSec, mimeType }),
      });
      const preData = (await presign.json()) as { id?: string; uploadUrl?: string; error?: string };
      if (!presign.ok || !preData.uploadUrl) {
        showToast(preData.error || 'Voice presign failed.', 'warn');
        return;
      }

      const up = await fetch(preData.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType, Authorization: `Bearer ${token}` },
        body: blob,
      });
      const upData = (await up.json()) as { error?: string };
      if (!up.ok) {
        showToast(upData.error || 'Voice note rejected by moderation.', 'warn');
      } else {
        showToast('Voice note broadcast to zone.', 'ok');
        onUploaded?.();
      }
    } catch {
      showToast('Voice upload failed.', 'warn');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {!recording ? (
        <button
          type="button"
          disabled={uploading}
          onClick={startRecording}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Mic className="w-3.5 h-3.5 text-amber-400" />
          {uploading ? 'Moderating...' : 'Record Voice (30s)'}
        </button>
      ) : (
        <button
          type="button"
          onClick={stopRecording}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <Square className="w-3 h-3 fill-current" />
          Stop ({elapsed.toFixed(1)}s / 30s)
        </button>
      )}
    </div>
  );
}

export function VoiceNotePlayer({
  username,
  durationSec,
  transcript,
  streamUrl,
}: {
  username: string;
  durationSec: number;
  transcript: string;
  streamUrl: string;
}) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const toggle = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(streamUrl);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      void audioRef.current.play();
      setPlaying(true);
    }
  };

  return (
    <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-amber-400">{username}</span>
        <button
          type="button"
          onClick={toggle}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-100 cursor-pointer"
        >
          <Volume2 className="w-3 h-3" />
          {playing ? 'Pause' : `Play (${durationSec.toFixed(1)}s)`}
        </button>
      </div>
      <p className="text-xs text-zinc-300 italic">"{transcript}"</p>
    </div>
  );
}
