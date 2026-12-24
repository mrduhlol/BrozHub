import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight, Plug, Radio, Terminal } from 'lucide-react';
import { socket } from './lib/socket';
import RoomView from './components/RoomView';

function AmbientDeckCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let t = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      t += 0.015;
      const { width, height } = canvas;
      const cx = width / 2;
      const cy = height / 2;

      ctx.clearRect(0, 0, width, height);

      // Subtle concentric radar rings
      [130, 210, 300].forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = idx === 0 ? 'rgba(196, 255, 0, 0.14)' : 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // Rotating radar sweep line
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.45);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(300, 0);
      ctx.strokeStyle = 'rgba(196, 255, 0, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Horizontal live audio waveform across the center
      ctx.beginPath();
      const bars = 64;
      const span = Math.min(width * 0.56, 620);
      const startX = cx - span / 2;
      for (let i = 0; i <= bars; i++) {
        const x = startX + (i / bars) * span;
        const env = Math.sin((i / bars) * Math.PI);
        const amp =
          (Math.sin(i * 0.45 + t * 2.4) * 26 + Math.cos(i * 0.22 - t * 1.6) * 18) * env;
        const y = cy + amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(196, 255, 0, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0" />;
}

export default function App() {
  const [menu, setMenu] = useState('host'); // 'host' | 'join' | 'extension'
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
      setMenu('join');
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

  const menuItems = [
    { id: 'host', num: '01', label: 'HOST SESSION', sub: 'Start a live YT Music deck' },
    { id: 'join', num: '02', label: 'JOIN ROOM', sub: 'Enter a squad room code' },
    { id: 'extension', num: '03', label: 'YT EXTENSION', sub: 'Connect music.youtube.com' },
  ];

  return (
    <div className="bg-tactical-grid relative flex min-h-screen flex-col justify-between overflow-hidden bg-black text-white">
      <AmbientDeckCanvas />

      {/* Center Mascot Emblem */}
      <div className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center">
        <div className="relative flex flex-col items-center">
          <img
            src="/logo.png"
            alt="BrozHub"
            className="h-32 w-32 rounded-2xl border border-zinc-800 bg-white p-2 opacity-90 shadow-[0_0_60px_rgba(0,0,0,0.95)]"
          />
          <span className="mt-4 font-mono text-[10px] uppercase tracking-[0.35em] text-zinc-500">
            AUDIO SYNC // READY
          </span>
        </div>
      </div>

      {/* Top HUD Bar */}
      <header className="relative z-10 flex items-center justify-between border-b border-zinc-900/90 bg-black/70 px-6 py-4 backdrop-blur-sm sm:px-10">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="BrozHub" className="h-8 w-8 rounded-md bg-white p-0.5" />
          <div>
            <div className="text-lg font-bold tracking-[0.18em] text-white">BROZHUB</div>
            <div className="font-mono text-[10px] tracking-[0.2em] text-zinc-500">
              SQUAD AUDIO DECK // V1.0
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-6 font-mono text-[11px] text-zinc-400 sm:flex">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#c4ff00]" />
            SERVER ONLINE
          </span>
          <span>WEBRTC 48KHZ</span>
          <span>10-BAND DSP EQ</span>
        </div>
      </header>

      {/* Bottom Game Menu + Right Action Panel */}
      <main className="relative z-10 mt-auto grid gap-8 px-6 pb-10 pt-24 sm:px-10 lg:grid-cols-12 lg:items-end">
        {/* Bottom-Left Vertical Game Menu */}
        <nav className="space-y-2 lg:col-span-5">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
            SELECT OPERATION
          </div>
          {menuItems.map((item) => {
            const active = menu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMenu(item.id);
                  setError('');
                }}
                className={`group flex w-full items-center justify-between border-l-2 px-5 py-4 text-left transition ${
                  active
                    ? 'border-[#c4ff00] bg-zinc-950/90 text-white'
                    : 'border-zinc-800 bg-black/60 text-zinc-400 hover:border-zinc-500 hover:bg-zinc-950/60 hover:text-white'
                }`}
              >
                <div className="flex items-baseline gap-4">
                  <span
                    className={`font-mono text-xs ${
                      active ? 'text-[#c4ff00]' : 'text-zinc-600 group-hover:text-zinc-400'
                    }`}
                  >
                    {item.num}
                  </span>
                  <div>
                    <div className="text-lg font-bold tracking-[0.12em]">{item.label}</div>
                    <div className="font-mono text-[11px] text-zinc-500">{item.sub}</div>
                  </div>
                </div>
                <ChevronRight
                  className={`h-5 w-5 transition-transform ${
                    active
                      ? 'translate-x-1 text-[#c4ff00]'
                      : 'text-zinc-700 group-hover:translate-x-0.5 group-hover:text-zinc-400'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Right Side Tactical Panel */}
        <section className="lg:col-span-5 lg:col-start-8">
          <div className="border border-zinc-800 bg-black/90 p-6 backdrop-blur-md">
            {menu === 'host' && (
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#c4ff00]">
                    01 // HOST SESSION
                  </span>
                  <Radio className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Create a room, connect your YouTube Music extension, and broadcast live audio to
                  your squad.
                </p>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    CALLSIGN / NICKNAME
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="DJ ALEX"
                    maxLength={24}
                    className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-sm text-white placeholder-zinc-600 outline-none focus:border-[#c4ff00]"
                  />
                </div>
                {error && <p className="font-mono text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-between bg-[#c4ff00] px-4 py-3.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-black transition hover:bg-white disabled:opacity-50"
                >
                  <span>{loading ? 'INITIALIZING...' : 'LAUNCH HOST DECK'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {menu === 'join' && (
              <form onSubmit={handleJoin} className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#c4ff00]">
                    02 // JOIN ROOM
                  </span>
                  <Terminal className="h-4 w-4 text-zinc-500" />
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    CALLSIGN / NICKNAME
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="BRO"
                    maxLength={24}
                    className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-sm text-white placeholder-zinc-600 outline-none focus:border-[#c4ff00]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    ROOM CODE
                  </label>
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="ABC123"
                    maxLength={8}
                    className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-base font-bold uppercase tracking-[0.3em] text-white placeholder-zinc-600 outline-none focus:border-[#c4ff00]"
                  />
                </div>
                {error && <p className="font-mono text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-between bg-[#c4ff00] px-4 py-3.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-black transition hover:bg-white disabled:opacity-50"
                >
                  <span>{loading ? 'CONNECTING...' : 'ENTER ROOM'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {menu === 'extension' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#c4ff00]">
                    03 // YT MUSIC EXTENSION
                  </span>
                  <Plug className="h-4 w-4 text-zinc-500" />
                </div>
                <ol className="space-y-2.5 font-mono text-xs text-zinc-400">
                  <li>
                    <span className="text-white">1.</span> Open{' '}
                    <span className="text-[#c4ff00]">chrome://extensions</span> and enable Developer
                    Mode.
                  </li>
                  <li>
                    <span className="text-white">2.</span> Click{' '}
                    <span className="text-white">Load unpacked</span> and select the{' '}
                    <span className="text-white">extension/</span> folder.
                  </li>
                  <li>
                    <span className="text-white">3.</span> Open{' '}
                    <span className="text-white">music.youtube.com</span>, click the BrozHub icon,
                    and enter your Room Code.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
