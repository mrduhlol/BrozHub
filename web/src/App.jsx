import React, { useEffect, useState } from 'react';
import { Headphones, PlusCircle, ArrowRight } from 'lucide-react';
import { socket } from './lib/socket';
import RoomView from './components/RoomView';

export default function App() {
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) setRoomCode(code.toUpperCase());
  }, []);

  const handleCreate = (e) => {
    e.preventDefault();
    setError('');
    socket.emit('room:create', { name: name || 'Host' }, (res) => {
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
    socket.emit('room:join', { roomId: roomCode.trim(), name: name || 'Bro' }, (res) => {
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b0b0d] px-4 py-12">
      <div className="w-full max-w-md space-y-8">
        {/* Brand */}
        <div className="flex flex-col items-center text-center">
          <img
            src="/logo.png"
            alt="BrozHub Mascot"
            className="mb-3 h-24 w-24 rounded-2xl bg-white/95 p-1.5 shadow-lg shadow-orange-500/10"
          />
          <div className="inline-flex items-center text-4xl font-black tracking-tight">
            <span className="text-white">Broz</span>
            <span className="ml-1 rounded-lg bg-orange-500 px-2.5 py-0.5 text-black">Hub</span>
          </div>
          <p className="mt-3 text-sm text-zinc-400">
            One YouTube Music account. Whole squad listens live &amp; controls the queue.
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-6 shadow-2xl space-y-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Your Nickname
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
              maxLength={24}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
              {error}
            </div>
          )}

          {/* Join existing room */}
          <form onSubmit={handleJoin} className="space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Join a Room
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                maxLength={8}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm uppercase tracking-widest text-white placeholder-zinc-600 outline-none focus:border-orange-500"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-orange-400"
              >
                Join
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-zinc-800" />
            <span className="text-xs text-zinc-500">OR</span>
            <div className="h-px flex-1 bg-zinc-800" />
          </div>

          {/* Create new room */}
          <button
            onClick={handleCreate}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-3 text-sm font-semibold text-white transition hover:border-orange-500/60 hover:bg-zinc-800"
          >
            <PlusCircle className="h-4 w-4 text-orange-400" />
            Create a New Room (Host)
          </button>
        </div>

        <p className="flex items-center justify-center gap-2 text-xs text-zinc-500">
          <Headphones className="h-3.5 w-3.5 text-orange-500" />
          Live WebRTC Audio + OBS-style YT Music Sync
        </p>
      </div>
    </div>
  );
}
