import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Plug } from 'lucide-react';
import { socket } from './lib/socket';
import RoomView from './components/RoomView';

export default function App() {
  const [tab, setTab] = useState('host'); // 'host' | 'join' | 'extension'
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
      setTab('join');
    }
  }, []);

  const handleCreate = (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    socket.emit('room:create', { name: name || 'Host' }, (res) => {
      setLoading(false);
      if (res?.ok) setRoom(res.room);
      else setError(res?.error || 'Could not create room');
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
      if (res?.ok) setRoom(res.room);
      else setError(res?.error || 'Room not found');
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

  const navItems = [
    { id: 'host', label: 'Host Session' },
    { id: 'join', label: 'Join Room' },
    { id: 'extension', label: 'YT Extension' },
  ];

  return (
    <div className="relative flex min-h-screen overflow-hidden bg-black text-white">
      {/* Left Content Column */}
      <div className="relative z-10 flex w-full flex-col justify-between px-8 py-10 sm:px-14 lg:w-[54%] lg:px-20 lg:py-14">
        {/* Top Wordmark */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="./logo.png" alt="BrozHub" className="h-9 w-9 rounded-lg bg-white p-0.5" />
            <span className="text-xl font-bold tracking-tight text-white">BrozHub</span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-600">
            LIVE AUDIO ROOMS
          </span>
        </header>

        {/* Middle: Hero + Vertical Navigation + Active Form */}
        <main className="my-auto max-w-md py-12">
          <h1 className="text-5xl font-bold tracking-[-0.04em] text-white sm:text-6xl">
            Pass the aux.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            One YouTube Music account. Whole squad listens live, tunes their own 10-band EQ, and
            stacks the queue together.
          </p>

          {/* Clean Vertical Menu */}
          <nav className="mt-9 flex flex-col gap-1 border-l border-zinc-900">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError('');
                  }}
                  className={`flex items-center gap-3 border-l-2 py-2 pl-4 text-left text-lg font-semibold transition ${
                    active
                      ? '-ml-[1px] border-[#c4ff00] text-white'
                      : '-ml-[1px] border-transparent text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <ArrowRight className="h-4 w-4 text-[#c4ff00]" />}
                </button>
              );
            })}
          </nav>

          {/* Inline Action Panel */}
          <div className="mt-8 border-t border-zinc-900 pt-7">
            {tab === 'host' && (
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex"
                    maxLength={24}
                    className="w-full border border-zinc-800 bg-[#050505] px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-white"
                  />
                </div>
                {error && <p className="font-mono text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-between bg-white px-5 py-3.5 text-sm font-bold text-black transition hover:bg-[#c4ff00] disabled:opacity-50"
                >
                  <span>{loading ? 'Creating room...' : 'Start Hosting Room'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {tab === 'join' && (
              <form onSubmit={handleJoin} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Sam"
                      maxLength={24}
                      className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                      Room Code
                    </label>
                    <input
                      type="text"
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="ABC123"
                      maxLength={8}
                      className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-sm font-bold uppercase tracking-[0.22em] text-white placeholder-zinc-600 outline-none transition focus:border-white"
                    />
                  </div>
                </div>
                {error && <p className="font-mono text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-between bg-white px-5 py-3.5 text-sm font-bold text-black transition hover:bg-[#c4ff00] disabled:opacity-50"
                >
                  <span>{loading ? 'Joining...' : 'Join Listening Room'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {tab === 'extension' && (
              <div className="space-y-3 text-sm text-zinc-400">
                <div className="flex items-center gap-2 font-mono text-xs text-[#c4ff00]">
                  <Plug className="h-3.5 w-3.5" />
                  CHROME EXTENSION (HOST ONLY)
                </div>
                <ul className="space-y-2 text-xs leading-relaxed">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span>
                      Open <strong className="text-white">chrome://extensions</strong> and enable
                      Developer Mode.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span>
                      Click <strong className="text-white">Load unpacked</strong> and choose the{' '}
                      <code className="text-zinc-200">extension/</code> folder.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span>
                      Open <strong className="text-white">music.youtube.com</strong>, click the
                      BrozHub Alpaca icon, and paste your Room Code.
                    </span>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </main>

        {/* Bottom Minimal Footer */}
        <footer className="flex items-center gap-6 font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-600">
          <span>WEBRTC LIVE AUDIO</span>
          <span>10-BAND PULP EQ</span>
          <span>YT MUSIC SYNC</span>
        </footer>
      </div>

      {/* Right Half: Giant Spinning Vinyl Turntable with Grumpy Alpaca Label */}
      <div className="pointer-events-none fixed inset-y-0 right-0 hidden w-[52%] items-center justify-end overflow-hidden lg:flex">
        {/* Soft ambient rim light behind the vinyl */}
        <div
          className="absolute right-[-18%] h-[760px] w-[760px] rounded-full opacity-25 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(255,255,255,0.18) 0%, transparent 65%)',
          }}
        />

        {/* Giant Vinyl Record */}
        <div
          className="animate-vinyl-spin relative -mr-[260px] flex h-[740px] w-[740px] items-center justify-center rounded-full border border-zinc-800 shadow-[-30px_0_90px_rgba(0,0,0,0.95)]"
          style={{
            background:
              'repeating-radial-gradient(circle at center, #08080a 0px, #08080a 4px, #121216 5px, #08080a 7px)',
          }}
        >
          {/* Subtle Vinyl Light Sheen */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.06) 35deg, transparent 70deg, transparent 180deg, rgba(255,255,255,0.05) 215deg, transparent 250deg)',
            }}
          />

          {/* Inner Groove Ring */}
          <div className="flex h-[270px] w-[270px] items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 p-3 shadow-inner">
            {/* Center Record Label with Grumpy Alpaca */}
            <div className="relative flex h-full w-full items-center justify-center rounded-full border-4 border-zinc-900 bg-white p-6 shadow-2xl">
              <img
                src="./logo.png"
                alt="BrozHub Vinyl Label"
                className="h-full w-full object-contain"
              />
              {/* Center Spindle Hole */}
              <span className="absolute h-4 w-4 rounded-full border border-zinc-700 bg-black" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
