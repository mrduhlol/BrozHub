import React, { useEffect, useState } from 'react';
import { Disc3, Pause, Play, Radio } from 'lucide-react';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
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
    <div className="flex flex-col items-center border border-zinc-900 bg-black p-6 text-center sm:p-8">
      {/* Status Strip */}
      <div className="mb-6 flex w-full items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em]">
        <span className="text-zinc-500">
          {nowPlaying?.isPlaying ? 'DECK // PLAYING' : nowPlaying ? 'DECK // PAUSED' : 'DECK // IDLE'}
        </span>
        {isStreamingAudio ? (
          <span className="inline-flex items-center gap-1.5 text-[#c4ff00]">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            LIVE STREAM
          </span>
        ) : (
          <span className="text-zinc-600">STREAM OFFLINE</span>
        )}
      </div>

      {/* Centerpiece Album Cover */}
      <div className="relative mb-6 h-60 w-60 overflow-hidden border border-zinc-800 bg-[#050505] sm:h-72 sm:w-72">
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

        {nowPlaying && (
          <div className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center border border-zinc-700 bg-black/85 text-[#c4ff00]">
            {nowPlaying.isPlaying ? (
              <Play className="h-4 w-4 fill-[#c4ff00]" />
            ) : (
              <Pause className="h-4 w-4 text-white" />
            )}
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

      {/* Live Progress Bar Below Album Cover */}
      <div className="mt-7 w-full max-w-md">
        <div className="relative h-1.5 w-full bg-zinc-900">
          <div
            className="relative h-full bg-[#c4ff00] transition-all duration-200"
            style={{ width: `${progress}%` }}
          >
            <span className="absolute -right-1 top-1/2 h-3 w-2 -translate-y-1/2 bg-white" />
          </div>
        </div>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-zinc-500">
          <span>{formatTime(displayTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}
