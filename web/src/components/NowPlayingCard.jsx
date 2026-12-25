import React, { useEffect, useState } from 'react';
import { Disc3, Pause, Play, Radio, SkipBack, SkipForward } from 'lucide-react';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export default function NowPlayingCard({
  nowPlaying,
  isStreamingAudio,
  extensionConnected,
  onControl,
}) {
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
    <div className="flex flex-col items-center rounded-xl border border-[#1f1f23] bg-[#060608] p-6 text-center sm:p-7">
      {/* Status Strip */}
      <div className="mb-5 flex w-full items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em]">
        <span className="text-zinc-500">
          {nowPlaying?.isPlaying ? 'DECK // PLAYING' : nowPlaying ? 'DECK // PAUSED' : 'DECK // IDLE'}
        </span>
        {isStreamingAudio ? (
          <span className="inline-flex items-center gap-1.5 text-[#c4ff00]">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            AUDIO LIVE
          </span>
        ) : extensionConnected ? (
          <span className="text-[#c4ff00]/80">YT MUSIC SYNCED</span>
        ) : (
          <span className="text-zinc-600">EXTENSION OFFLINE</span>
        )}
      </div>

      {/* Centerpiece Album Cover */}
      <div className="relative mb-5 h-56 w-56 overflow-hidden rounded-lg border border-zinc-800 bg-black sm:h-68 sm:w-68">
        {nowPlaying?.artwork ? (
          <img
            src={nowPlaying.artwork}
            alt={nowPlaying.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-zinc-700">
            <Disc3 className="h-16 w-16" />
            <span className="mt-3 font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-600">
              NO SIGNAL
            </span>
          </div>
        )}
      </div>

      {/* Track Title & Artist */}
      <div className="w-full max-w-md">
        <h2 className="truncate text-2xl font-bold tracking-tight text-white">
          {nowPlaying ? nowPlaying.title : 'Waiting for YouTube Music'}
        </h2>
        <p className="mt-1 truncate font-mono text-xs uppercase tracking-[0.15em] text-zinc-400">
          {nowPlaying
            ? nowPlaying.artist
            : 'Connect the BrozHub extension on music.youtube.com'}
        </p>
      </div>

      {/* Live Progress Bar */}
      <div className="mt-6 w-full max-w-md">
        <div className="relative h-1.5 w-full rounded-full bg-zinc-900">
          <div
            className="relative h-full rounded-full bg-[#c4ff00] transition-all duration-200"
            style={{ width: `${progress}%` }}
          >
            <span className="absolute -right-1 top-1/2 h-3 w-2 -translate-y-1/2 rounded-sm bg-white" />
          </div>
        </div>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-zinc-500">
          <span>{formatTime(displayTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Previous / Play-Pause / Next Controls Below Progress Bar */}
      <div className="mt-5 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => onControl?.('prev')}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#242428] bg-[#101013] text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          title="Previous track"
        >
          <SkipBack className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onControl?.('toggle')}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#c4ff00] text-black shadow-lg transition hover:bg-white"
          title={nowPlaying?.isPlaying ? 'Pause' : 'Play'}
        >
          {nowPlaying?.isPlaying ? (
            <Pause className="h-5 w-5 fill-black" />
          ) : (
            <Play className="ml-0.5 h-5 w-5 fill-black" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onControl?.('next')}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#242428] bg-[#101013] text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          title="Next track"
        >
          <SkipForward className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
