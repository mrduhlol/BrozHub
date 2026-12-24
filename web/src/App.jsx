import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Cpu, Plug, Radio, Terminal } from 'lucide-react';
import { socket } from './lib/socket';
import RoomView from './components/RoomView';

function CinematicAudioField() {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let t = 0;

    const onMove = (e) => {
      mouseRef.current = {
        x: (e.clientX / window.innerWidth - 0.5) * 2,
        y: (e.clientY / window.innerHeight - 0.5) * 2,
      };
    };
    window.addEventListener('mousemove', onMove);

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Generate 3D sphere points + ambient particles
    const latSteps = 14;
    const lonSteps = 22;
    const particles = Array.from({ length: 70 }, () => ({
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random(),
      speed: 0.0008 + Math.random() * 0.002,
    }));

    const draw = () => {
      t += 0.012;
      const { width, height } = canvas;
      const cx = width * 0.52 + mouseRef.current.x * 22;
      const cy = height * 0.48 + mouseRef.current.y * 16;
      const baseRadius = Math.min(width, height) * 0.27;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      // Subtle drifting dust particles
      particles.forEach((p) => {
        p.y -= p.speed;
        if (p.y < -1) p.y = 1;
        const px = width * 0.5 + p.x * width * 0.55;
        const py = height * 0.5 + p.y * height * 0.55;
        ctx.fillStyle = `rgba(196, 255, 0, ${0.08 + p.z * 0.22})`;
        ctx.fillRect(px, py, 1.5, 1.5);
      });

      // 3D-projected audio-reactive wireframe sphere
      const rotY = t * 0.35 + mouseRef.current.x * 0.4;
      const rotX = 0.32 + mouseRef.current.y * 0.25;

      for (let i = 1; i < latSteps; i++) {
        const theta = (i / latSteps) * Math.PI;
        ctx.beginPath();
        for (let j = 0; j <= lonSteps; j++) {
          const phi = (j / lonSteps) * Math.PI * 2;
          const pulse =
            1 +
            0.09 * Math.sin(theta * 5 + t * 2.5) * Math.cos(phi * 3 - t * 1.8);
          const r = baseRadius * pulse;

          let x = r * Math.sin(theta) * Math.cos(phi);
          let y = r * Math.cos(theta);
          let z = r * Math.sin(theta) * Math.sin(phi);

          // Rotate Y
          const x1 = x * Math.cos(rotY) - z * Math.sin(rotY);
          const z1 = x * Math.sin(rotY) + z * Math.cos(rotY);
          // Rotate X
          const y2 = y * Math.cos(rotX) - z1 * Math.sin(rotX);
          const z2 = y * Math.sin(rotX) + z1 * Math.cos(rotX);

          const scale = 650 / (650 + z2);
          const sx = cx + x1 * scale;
          const sy = cy + y2 * scale;

          if (j === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        const highlight = i === Math.floor(latSteps / 2);
        ctx.strokeStyle = highlight
          ? 'rgba(196, 255, 0, 0.38)'
          : 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = highlight ? 1.4 : 0.8;
        ctx.stroke();
      }

      // Outer tactical HUD ring + ticks
      const outerR = baseRadius * 1.28;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Rotating arc segment
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, t * 0.6, t * 0.6 + 0.9);
      ctx.strokeStyle = 'rgba(196, 255, 0, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Live frequency bars around bottom horizon
      const barCount = 48;
      const barSpan = Math.min(width * 0.42, 460);
      const startX = cx - barSpan / 2;
      const baseY = cy + outerR + 34;
      for (let i = 0; i < barCount; i++) {
        const env = Math.sin((i / (barCount - 1)) * Math.PI);
        const h =
          (6 +
            Math.abs(Math.sin(i * 0.38 + t * 3.2)) * 22 +
            Math.abs(Math.cos(i * 0.19 - t * 2.1)) * 12) *
          env;
        const bx = startX + (i / barCount) * barSpan;
        ctx.fillStyle =
          i % 4 === 0 ? 'rgba(196, 255, 0, 0.7)' : 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(bx, baseY - h / 2, 3, h);
      }

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0" />;
}

const MENU_ITEMS = [
  { id: 'host', num: '01', label: 'HOST SESSION', desc: 'Initialize live YT Music deck & WebRTC broadcast' },
  { id: 'join', num: '02', label: 'JOIN ROOM', desc: 'Connect to an active squad frequency' },
  { id: 'extension', num: '03', label: 'YT EXTENSION', desc: 'Link music.youtube.com OBS-style telemetry' },
  { id: 'engine', num: '04', label: 'AUDIO ENGINE', desc: '10-band Pulp DSP equalizer & auto-headroom' },
];

export default function App() {
  const [menu, setMenu] = useState('host');
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString([], { hour12: false }));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setRoomCode(code.toUpperCase());
      setMenu('join');
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour12: false }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Desktop game keyboard navigation (ArrowUp / ArrowDown)
  useEffect(() => {
    if (room) return;
    const onKeyDown = (e) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      const idx = MENU_ITEMS.findIndex((m) => m.id === menu);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMenu(MENU_ITEMS[(idx + 1) % MENU_ITEMS.length].id);
        setError('');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMenu(MENU_ITEMS[(idx - 1 + MENU_ITEMS.length) % MENU_ITEMS.length].id);
        setError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menu, room]);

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
      setError('ROOM CODE REQUIRED');
      return;
    }
    setLoading(true);
    socket.emit('room:join', { roomId: roomCode.trim(), name: name || 'Bro' }, (res) => {
      setLoading(false);
      if (res?.ok) setRoom(res.room);
      else setError(res?.error || 'ROOM NOT FOUND');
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
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-black text-white select-none">
      <CinematicAudioField />

      {/* Vignette overlay for depth */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 52% 48%, transparent 22%, rgba(0,0,0,0.88) 85%)',
        }}
      />

      {/* Center Mascot HUD Core */}
      <div className="pointer-events-none fixed inset-0 z-0 hidden items-center justify-center lg:flex">
        <div className="relative flex flex-col items-center translate-x-[2%]">
          <div className="relative p-3">
            <span className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#c4ff00]" />
            <span className="absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-[#c4ff00]" />
            <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#c4ff00]" />
            <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#c4ff00]" />
            <img
              src="/logo.png"
              alt="BrozHub"
              className="h-28 w-28 rounded-sm bg-white p-1.5 shadow-[0_0_50px_rgba(0,0,0,1)]"
            />
          </div>
          <span className="mt-3 font-mono text-[10px] tracking-[0.4em] text-zinc-500">
            CORE // ACTIVE
          </span>
        </div>
      </div>

      {/* Top HUD Bar */}
      <header className="relative z-10 flex items-start justify-between px-6 pt-6 sm:px-12 sm:pt-9">
        <div>
          <div className="flex items-center gap-3">
            <span className="inline-block h-2 w-2 bg-[#c4ff00]" />
            <span className="font-mono text-[11px] uppercase tracking-[0.35em] text-zinc-400">
              SQUAD AUDIO DECK // VER 1.0
            </span>
          </div>
          <h1 className="mt-2 text-5xl font-bold tracking-[0.08em] text-white sm:text-7xl">
            BROZHUB
          </h1>
        </div>

        <div className="hidden text-right font-mono text-[11px] text-zinc-500 sm:block">
          <div className="flex items-center justify-end gap-2 text-[#c4ff00]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#c4ff00]" />
            LINK READY
          </div>
          <div className="mt-1">DSP // 10-BAND PULP EQ</div>
          <div className="mt-0.5 text-zinc-600">{clock} LOCAL</div>
        </div>
      </header>

      {/* Main Lower Area: Bottom-Left AAA Game Menu + Right Tactical Briefing Panel */}
      <main className="relative z-10 mt-auto grid gap-8 px-6 pb-8 pt-12 sm:px-12 lg:grid-cols-12 lg:items-end">
        {/* Bottom-Left Game Menu */}
        <nav className="space-y-1.5 lg:col-span-4">
          {MENU_ITEMS.map((item) => {
            const active = menu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMenu(item.id);
                  setError('');
                }}
                className={`group relative flex w-full items-center gap-4 px-4 py-3.5 text-left transition-all duration-150 ${
                  active
                    ? 'translate-x-2 bg-white/[0.06] text-white'
                    : 'text-zinc-500 hover:translate-x-1 hover:bg-white/[0.02] hover:text-zinc-200'
                }`}
              >
                <span
                  className={`absolute bottom-0 left-0 top-0 w-[3px] transition-all ${
                    active ? 'bg-[#c4ff00]' : 'bg-transparent group-hover:bg-zinc-700'
                  }`}
                />
                <span
                  className={`font-mono text-xs font-bold ${
                    active ? 'text-[#c4ff00]' : 'text-zinc-700'
                  }`}
                >
                  {item.num}
                </span>
                <span className="text-xl font-bold tracking-[0.14em] sm:text-2xl">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right Side Tactical Panel with Corner Brackets */}
        <section className="lg:col-span-4 lg:col-start-9">
          <div className="relative border border-zinc-800/90 bg-black/85 p-6 backdrop-blur-md">
            {/* Corner brackets */}
            <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l-2 border-t-2 border-[#c4ff00]" />
            <span className="pointer-events-none absolute -right-px -top-px h-3 w-3 border-r-2 border-t-2 border-[#c4ff00]" />
            <span className="pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-[#c4ff00]" />
            <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-[#c4ff00]" />

            {menu === 'host' && (
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-[#c4ff00]">
                    // HOST SESSION
                  </span>
                  <Radio className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Spin up a private room, connect your YT Music extension, and broadcast lossless
                  tab audio to your squad.
                </p>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
                    CALLSIGN
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="HOST"
                    maxLength={24}
                    className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-sm text-white placeholder-zinc-700 outline-none focus:border-[#c4ff00]"
                  />
                </div>
                {error && <p className="font-mono text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-between bg-[#c4ff00] px-4 py-3.5 font-mono text-xs font-bold uppercase tracking-[0.22em] text-black transition hover:bg-white disabled:opacity-50"
                >
                  <span>{loading ? 'DEPLOYING...' : 'DEPLOY ROOM'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {menu === 'join' && (
              <form onSubmit={handleJoin} className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-[#c4ff00]">
                    // JOIN ROOM
                  </span>
                  <Terminal className="h-4 w-4 text-zinc-500" />
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
                    CALLSIGN
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="BRO"
                    maxLength={24}
                    className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-sm text-white placeholder-zinc-700 outline-none focus:border-[#c4ff00]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
                    FREQUENCY CODE
                  </label>
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="ABC123"
                    maxLength={8}
                    className="w-full border border-zinc-800 bg-[#050505] px-3.5 py-3 font-mono text-base font-bold uppercase tracking-[0.3em] text-white placeholder-zinc-700 outline-none focus:border-[#c4ff00]"
                  />
                </div>
                {error && <p className="font-mono text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-between bg-[#c4ff00] px-4 py-3.5 font-mono text-xs font-bold uppercase tracking-[0.22em] text-black transition hover:bg-white disabled:opacity-50"
                >
                  <span>{loading ? 'CONNECTING...' : 'JOIN FREQUENCY'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {menu === 'extension' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-[#c4ff00]">
                    // YT EXTENSION
                  </span>
                  <Plug className="h-4 w-4 text-zinc-500" />
                </div>
                <ol className="space-y-2.5 font-mono text-xs text-zinc-400">
                  <li>
                    <span className="text-white">01.</span> Open{' '}
                    <span className="text-[#c4ff00]">chrome://extensions</span> &amp; toggle
                    Developer Mode.
                  </li>
                  <li>
                    <span className="text-white">02.</span> Load unpacked → select{' '}
                    <span className="text-white">extension/</span> folder.
                  </li>
                  <li>
                    <span className="text-white">03.</span> Open{' '}
                    <span className="text-white">music.youtube.com</span>, click the Grumpy Alpaca
                    icon &amp; enter your Room Code.
                  </li>
                </ol>
              </div>
            )}

            {menu === 'engine' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-[#c4ff00]">
                    // AUDIO ENGINE
                  </span>
                  <Cpu className="h-4 w-4 text-zinc-500" />
                </div>
                <div className="space-y-2 font-mono text-xs text-zinc-400">
                  <div className="flex justify-between">
                    <span>BANDS</span>
                    <span className="text-white">10-BAND (32Hz – 16kHz)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>SHELVES</span>
                    <span className="text-white">BASS 120Hz / TREBLE 6kHz</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DYNAMICS</span>
                    <span className="text-[#c4ff00]">AUTO-HEADROOM LIMITER</span>
                  </div>
                  <div className="flex justify-between">
                    <span>TRANSPORT</span>
                    <span className="text-white">WEBRTC P2P STREAM</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Bottom Game Keybind Footer */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-900/80 bg-black/80 px-6 py-3 font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500 sm:px-12">
        <div className="flex items-center gap-5">
          <span>
            <strong className="text-zinc-300">[↑ / ↓]</strong> NAVIGATE
          </span>
          <span>
            <strong className="text-zinc-300">[ENTER]</strong> CONFIRM
          </span>
        </div>
        <div>BROZHUB AUDIO SYSTEMS // NO SLOP</div>
      </footer>
    </div>
  );
}
