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
    <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-6 shadow-xl">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
          Now Playing
        </span>
        {isStreamingAudio ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-400">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            LIVE AUDIO
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-400">
            Audio Offline
          </span>
        )}
      </div>

      {nowPlaying ? (
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-xl bg-zinc-900 shadow-lg">
            {nowPlaying.artwork ? (
              <img
                src={nowPlaying.artwork}
                alt={nowPlaying.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-zinc-600">
                <Disc3 className="h-14 w-14 animate-spin" style={{ animationDuration: '6s' }} />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {nowPlaying.isPlaying ? (
                <Play className="h-4 w-4 shrink-0 fill-orange-500 text-orange-500" />
              ) : (
                <Pause className="h-4 w-4 shrink-0 text-zinc-400" />
              )}
              <h2 className="truncate text-2xl font-bold text-white">{nowPlaying.title}</h2>
            </div>
            <p className="mt-1 truncate text-base text-zinc-400">{nowPlaying.artist}</p>
            {nowPlaying.album && (
              <p className="mt-0.5 truncate text-xs text-zinc-500">{nowPlaying.album}</p>
            )}

            {/* Live Progress Bar */}
            <div className="mt-6">
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs font-mono text-zinc-400">
                <span>{formatTime(displayTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Disc3 className="h-12 w-12 text-zinc-700" />
          <p className="mt-3 text-base font-medium text-zinc-300">Nothing playing yet</p>
          <p className="mt-1 max-w-sm text-sm text-zinc-500">
            Connect the BrozHub Chrome Extension on{' '}
            <span className="text-zinc-300">music.youtube.com</span> and hit play to light up the
            room.
          </p>
        </div>
      )}
    </div>
  );
}
