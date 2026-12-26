'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api';

interface AudioPlayerProps {
  audioUrl: string;
  label?: string;
  durationHintSeconds?: number;
  isDemoTone?: boolean;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function AudioPlayer({
  audioUrl,
  label = 'Play brief',
  durationHintSeconds,
  isDemoTone = false,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHintSeconds ?? 0);
  const [error, setError] = useState(false);

  const src = resolveMediaUrl(audioUrl);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(durationHintSeconds ?? 0);
    setError(false);
  }, [src, durationHintSeconds]);

  if (!src) return null;

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      setError(false);
      await el.play();
      setPlaying(true);
    } catch {
      setError(true);
      setPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    const el = audioRef.current;
    if (el && Number.isFinite(nextTime)) {
      el.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const maxDuration = duration > 0 ? duration : 1;

  return (
    <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setPlaying(false)}
        onError={() => {
          setError(true);
          setPlaying(false);
        }}
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? `Pause ${label}` : `Play ${label}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white transition-colors hover:bg-[var(--accent-primary-hover)]"
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-2 text-[12.5px] font-medium text-[var(--ink-primary)]">
          <span className="flex items-center gap-1.5 truncate">
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
            <span className="truncate">{error ? 'Audio unavailable — read brief below' : label}</span>
            {isDemoTone && !error && (
              <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-muted)]">
                Sample audio
              </span>
            )}
          </span>
          <span className="tabular-nums shrink-0 text-[12px] text-[var(--ink-muted)]">
            {formatSeconds(currentTime)} / {formatSeconds(duration)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={maxDuration}
          step={0.2}
          value={Math.min(currentTime, maxDuration)}
          onChange={handleSeek}
          aria-label={`${label} seek`}
          disabled={error}
          className="h-2 w-full cursor-pointer accent-[var(--accent-primary)]"
        />
      </div>
    </div>
  );
}
