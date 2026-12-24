import React, { useEffect, useState } from 'react';
import { Disc3, Pause, Play, Radio } from 'lucide-react';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function EqualizerBars({ active }) {
  return (
    <div className="flex h-3.5 items-end gap-[2px]">
      <span
        className={`w-[3px] rounded-full bg-orange-400 origin-bottom ${
          active ? 'animate-eq-1 h-full' : 'h-1 opacity-40'
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-orange-400 origin-bottom ${
          active ? 'animate-eq-2 h-full' : 'h-1.5 opacity-40'
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-orange-400 origin-bottom ${
          active ? 'animate-eq-3 h-full' : 'h-1 opacity-40'
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-orange-400 origin-bottom ${
          active ? 'animate-eq-4 h-full' : 'h-2 opacity-40'
        }`}
      />
    </div>
  );
}

export default function NowPlayingCard({ nowPlaying, isStreamingAudio }) {
  const [displayTime, setDisplayTime] = useState(0);

  useEffect(() => {
    if (!nowPlaying) {
      setDisplayTime(0);
      return;
    }

    const computeTime = () => {
      if (!nowPlaying.isPlaying) return nowPlaying.currentTime || 0;
      const elapsed = (Date.now() - (nowPlaying.updatedAt || Date.now())) / 1000;
      const next = (nowPlaying.currentTime || 0) + elapsed;
      return nowPlaying.duration ? Math.min(next, nowPlaying.duration) : next;
    };

    setDisplayTime(computeTime());
    if (!nowPlaying.isPlaying) return;

    const timer = setInterval(() => {
      setDisplayTime(computeTime());
    }, 200);

    return () => clearInterval(timer);
  }, [nowPlaying]);

  const duration = nowPlaying?.duration || 0;
  const progress = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 shadow-2xl backdrop-blur-xl sm:p-8">
      {/* Dynamic blurred album art ambient backdrop */}
      {nowPlaying?.artwork ? (
        <div
          className="pointer-events-none absolute -inset-10 scale-110 bg-cover bg-center opacity-25 blur-3xl transition-all duration-1000"
          style={{ backgroundImage: `url(${nowPlaying.artwork})` }}
        />
      ) : (
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-orange-500/10 blur-3xl" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0b0f]/95 via-[#0b0b0f]/60 to-transparent" />

      <div className="relative z-10">
        {/* Top Status Row */}
        <div className="mb-6 flex items-center justify-between">
          <div className="inline-flex items-center gap-2.5">
            <EqualizerBars active={Boolean(nowPlaying?.isPlaying)} />
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-300">
              {nowPlaying?.isPlaying ? 'Now Playing' : nowPlaying ? 'Paused' : 'Standby'}
            </span>
          </div>

          {isStreamingAudio ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/15 px-3 py-1 text-[11px] font-bold tracking-wider text-orange-300 shadow-sm shadow-orange-500/20">
              <Radio className="h-3.5 w-3.5 animate-pulse text-orange-400" />
              LIVE AUDIO
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[11px] font-medium text-zinc-400">
              Audio Offline
            </span>
          )}
        </div>

        {nowPlaying ? (
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
            {/* Album Art */}
            <div className="group relative h-44 w-44 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900 shadow-2xl shadow-black/60 sm:h-48 sm:w-48">
              {nowPlaying.artwork ? (
                <img
                  src={nowPlaying.artwork}
                  alt={nowPlaying.title}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-600">
                  <Disc3 className="h-16 w-16 animate-spin" style={{ animationDuration: '6s' }} />
                </div>
              )}
              <div className="absolute bottom-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-orange-400 backdrop-blur-md ring-1 ring-white/15">
                {nowPlaying.isPlaying ? (
                  <Play className="h-4 w-4 fill-orange-400" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
              </div>
            </div>

            {/* Track Meta + Progress */}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-2xl font-black tracking-tight text-white sm:text-3xl">
                {nowPlaying.title}
              </h2>
              <p className="mt-1.5 truncate text-base font-medium text-zinc-300">
                {nowPlaying.artist}
              </p>
              {nowPlaying.album && (
                <p className="mt-0.5 truncate text-xs text-zinc-400">{nowPlaying.album}</p>
              )}

              {/* Glowing Live Progress Bar */}
              <div className="mt-7">
                <div className="relative h-2 w-full rounded-full bg-white/10">
                  <div
                    className="relative h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  >
                    <span className="absolute -right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(249,115,22,0.9)]" />
                  </div>
                </div>
                <div className="mt-2.5 flex justify-between font-mono text-xs text-zinc-400">
                  <span>{formatTime(displayTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="relative mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-white/[0.03]">
              <Disc3 className="h-10 w-10 text-zinc-600" />
            </div>
            <p className="text-lg font-bold text-white">Deck is quiet</p>
            <p className="mt-1.5 max-w-sm text-sm text-zinc-400">
              Connect the <span className="font-semibold text-orange-400">BrozHub Extension</span>{' '}
              on <span className="text-zinc-200">music.youtube.com</span> and hit play to light up
              the room.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
