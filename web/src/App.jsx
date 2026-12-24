import React, { useEffect, useState } from 'react';
import { ArrowRight, Headphones, PlusCircle, Radio, Sparkles, Users } from 'lucide-react';
import { socket } from './lib/socket';
import RoomView from './components/RoomView';

export default function App() {
  const [mode, setMode] = useState('join'); // 'join' | 'host'
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setRoomCode(code.toUpperCase());
      setMode('join');
    }
  }, []);

  const handleCreate = (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    socket.emit('room:create', { name: name || 'Host' }, (res) => {
      setLoading(false);
      if (res?.ok) {
        setRoom(res.room);
      } else {
        setError(res?.error || 'Could not create room');
      }
    });
  };

  const handleJoin = (e) => {
    e.preventDefault();
    setError('');
    if (!roomCode.trim()) {
      setError('Enter a room code first.');
      return;
    }
    setLoading(true);
    socket.emit('room:join', { roomId: roomCode.trim(), name: name || 'Bro' }, (res) => {
      setLoading(false);
      if (res?.ok) {
        setRoom(res.room);
      } else {
        setError(res?.error || 'Room not found');
      }
    });
  };

  if (room) {
    return (
      <RoomView
        initialRoom={room}
        onLeave={() => {
          socket.disconnect();
          socket.connect();
          setRoom(null);
        }}
      />
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#070709] px-4 py-12">
      {/* Ambient Background Glows */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-orange-500/15 blur-[140px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[350px] w-[350px] rounded-full bg-amber-500/10 blur-[120px]" />

      <div className="relative z-10 w-full max-w-[420px] space-y-7">
        {/* Hero Brand */}
        <div className="flex flex-col items-center text-center">
          <div className="animate-float relative mb-4">
            <div className="absolute -inset-2 rounded-3xl bg-gradient-to-tr from-orange-500/40 to-amber-300/20 blur-xl" />
            <img
              src="/logo.png"
              alt="BrozHub Mascot"
              className="relative h-24 w-24 rounded-3xl border border-white/15 bg-white p-1.5 shadow-2xl"
            />
          </div>

          <div className="inline-flex items-center text-4xl font-black tracking-tight">
            <span className="text-white">Broz</span>
            <span className="ml-1 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 px-2.5 py-0.5 text-black shadow-lg shadow-orange-500/25">
              Hub
            </span>
          </div>

          <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-400">
            One YouTube Music account. Whole squad listens live, sees the vibe &amp; controls the
            queue.
          </p>
        </div>

        {/* Glass Card */}
        <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 shadow-2xl backdrop-blur-xl">
          {/* Segmented Mode Toggle */}
          <div className="mb-6 grid grid-cols-2 rounded-2xl bg-black/50 p-1 ring-1 ring-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setError('');
              }}
              className={`rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                mode === 'join'
                  ? 'bg-orange-500 text-black shadow-md shadow-orange-500/20'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Join Room
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('host');
                setError('');
              }}
              className={`rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                mode === 'host'
                  ? 'bg-orange-500 text-black shadow-md shadow-orange-500/20'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Host Room
            </button>
          </div>

          <form onSubmit={mode === 'join' ? handleJoin : handleCreate} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                Your Nickname
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={mode === 'host' ? 'e.g. DJ Alex' : 'e.g. Sam'}
                maxLength={24}
                className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-orange-500/80 focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            {mode === 'join' && (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                  Room Code
                </label>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={8}
                  className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 font-mono text-base font-bold uppercase tracking-[0.25em] text-white placeholder-zinc-600 outline-none transition focus:border-orange-500/80 focus:ring-2 focus:ring-orange-500/20"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 py-3.5 text-sm font-bold text-black shadow-lg shadow-orange-500/20 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
            >
              {mode === 'join' ? (
                <>
                  Enter Listening Room
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  Launch Host Room
                </>
              )}
            </button>
          </form>
        </div>

        {/* Feature Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-zinc-400">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-3 py-1">
            <Radio className="h-3 w-3 text-orange-400" />
            Live WebRTC Audio
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-3 py-1">
            <Users className="h-3 w-3 text-orange-400" />
            Shared Queue
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.02] px-3 py-1">
            <Sparkles className="h-3 w-3 text-orange-400" />
            YT Music Extension
          </span>
        </div>
      </div>
    </div>
  );
}
