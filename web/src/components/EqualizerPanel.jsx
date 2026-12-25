import React, { useRef, useState } from 'react';
import { Power, RotateCcw } from 'lucide-react';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

export const EQ_PRESETS = {
  Flat: { bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bass: 0, treble: 0 },
  Bass: { bands: [6, 5, 3, 1, 0, 0, 0, 1, 2, 2], bass: 5, treble: 0 },
  Vocal: { bands: [-2, -1, 0, 2, 4, 5, 4, 2, 0, -1], bass: -1, treble: 1 },
  Club: { bands: [5, 4, 2, 0, -1, 1, 2, 3, 4, 3], bass: 4, treble: 2 },
  Late: { bands: [3, 2, 0, -1, 0, 1, 2, 1, -1, -2], bass: 2, treble: -2 },
};

export const DEFAULT_EQ = {
  enabled: true,
  bands: Array(10).fill(0),
  bass: 0,
  treble: 0,
  limiter: true,
};

function buildSmoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function getActivePreset(eq) {
  for (const [name, p] of Object.entries(EQ_PRESETS)) {
    if (p.bands.every((v, i) => v === eq.bands[i]) && p.bass === eq.bass && p.treble === eq.treble) {
      return name;
    }
  }
  return null;
}

// Custom Hardware-Style Vertical Fader (works identically in every browser, never hides track)
function VerticalFader({ value, label, disabled, onChange, onReset }) {
  const railRef = useRef(null);

  const updateFromClientY = (clientY) => {
    if (disabled || !railRef.current) return;
    const rect = railRef.current.getBoundingClientRect();
    const ratio = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const db = Math.round(ratio * 24 - 12);
    onChange(db);
  };

  const onPointerDown = (e) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const onPointerMove = (e) => {
    if (e.buttons !== 1 || disabled) return;
    updateFromClientY(e.clientY);
  };

  const pct = ((value + 12) / 24) * 100; // 0% at -12dB, 50% at 0dB, 100% at +12dB
  const fillBottom = value >= 0 ? 50 : pct;
  const fillHeight = Math.abs(pct - 50);

  return (
    <div className="group flex flex-col items-center select-none">
      <output className="mb-2 font-mono text-[10px] tabular-nums text-zinc-500 transition group-hover:text-[#c4ff00]">
        {value > 0 ? `+${value}` : value}
      </output>

      <div
        ref={railRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onDoubleClick={onReset}
        title={`${label}Hz (drag or double-click to reset)`}
        className={`relative flex h-[156px] w-7 items-center justify-center ${
          disabled ? 'cursor-not-allowed opacity-40' : 'cursor-ns-resize'
        }`}
      >
        {/* Background Rail Track */}
        <div className="relative h-full w-[4px] rounded-full bg-[#1e1e22]">
          {/* Center 0dB Tick */}
          <span className="absolute left-1/2 top-1/2 h-[1px] w-3 -translate-x-1/2 -translate-y-1/2 bg-zinc-700" />
          {/* Active Gain Fill from 0dB center */}
          <div
            className="absolute left-0 w-full rounded-full bg-[#c4ff00]"
            style={{ bottom: `${fillBottom}%`, height: `${fillHeight}%` }}
          />
        </div>

        {/* Tactile Hardware Fader Cap */}
        <div
          className="pointer-events-none absolute left-1/2 h-[9px] w-[20px] -translate-x-1/2 translate-y-1/2 rounded-[2px] border border-zinc-400 bg-gradient-to-b from-white to-zinc-300 shadow-[0_2px_6px_rgba(0,0,0,0.95)] transition-colors group-hover:border-[#c4ff00] group-hover:from-[#d9ff5c] group-hover:to-[#c4ff00]"
          style={{ bottom: `${pct}%` }}
        >
          <span className="absolute left-1 right-1 top-1/2 h-[1px] -translate-y-1/2 bg-black/50" />
        </div>
      </div>

      <span className="mt-2 font-mono text-[10px] text-zinc-400">{label}</span>
    </div>
  );
}

export default function EqualizerPanel({ eq, onChange }) {
  const [tab, setTab] = useState('eq');
  const activePreset = getActivePreset(eq);

  const setBand = (index, value) => {
    const next = [...eq.bands];
    next[index] = value;
    onChange({ ...eq, bands: next });
  };

  const applyPreset = (name) => {
    const p = EQ_PRESETS[name];
    if (!p) return;
    onChange({ ...eq, bands: [...p.bands], bass: p.bass, treble: p.treble });
  };

  const width = 340;
  const height = 92;
  const padX = 12;
  const padY = 12;
  const pts = eq.bands.map((db, i) => ({
    x: padX + (i / (eq.bands.length - 1)) * (width - padX * 2),
    y: height / 2 - (db / 12) * (height / 2 - padY),
  }));

  const curvePath = buildSmoothPath(pts);
  const fillPath = `${curvePath} L ${pts[pts.length - 1].x.toFixed(1)} ${height} L ${pts[0].x.toFixed(1)} ${height} Z`;

  return (
    <div className="flex flex-col rounded-xl border border-[#1f1f23] bg-[#060608] p-4">
      {/* Top Bar */}
      <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-[#18181b] pb-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#0d0d10] p-1">
          <button
            type="button"
            onClick={() => setTab('eq')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
              tab === 'eq' ? 'bg-[#1c1c21] text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Equalizer
          </button>
          <button
            type="button"
            onClick={() => setTab('sound')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
              tab === 'sound' ? 'bg-[#1c1c21] text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Sound
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('Flat')}
            className="rounded-lg border border-[#242428] bg-[#101013] p-1.5 text-zinc-400 transition hover:border-zinc-600 hover:text-white"
            title="Reset all bands to 0 dB"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...eq, enabled: !eq.enabled })}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              eq.enabled
                ? 'border-[#c4ff00] bg-[#c4ff00] text-black'
                : 'border-[#242428] bg-[#101013] text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Power className="h-3 w-3" />
            {eq.enabled ? 'On' : 'Bypass'}
          </button>
        </div>
      </div>

      {tab === 'eq' ? (
        <div className={`flex flex-col transition-opacity ${eq.enabled ? 'opacity-100' : 'opacity-40'}`}>
          {/* Smooth EQ Curve */}
          <div className="relative mb-4 overflow-hidden rounded-lg border border-[#1a1a1e] bg-black">
            <svg viewBox={`0 0 ${width} ${height}`} className="block h-[92px] w-full">
              <defs>
                <linearGradient id="pulpEqGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c4ff00" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#c4ff00" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line x1="0" y1={padY} x2={width} y2={padY} stroke="#141417" strokeWidth="1" />
              <line
                x1="0"
                y1={height / 2}
                x2={width}
                y2={height / 2}
                stroke="#27272a"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <line x1="0" y1={height - padY} x2={width} y2={height - padY} stroke="#141417" strokeWidth="1" />
              <path d={fillPath} fill="url(#pulpEqGrad)" />
              <path d={curvePath} fill="none" stroke="#c4ff00" strokeWidth="2" strokeLinecap="round" />
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r="2.6" fill="#ffffff" stroke="#000000" strokeWidth="1" />
              ))}
            </svg>
            <div className="pointer-events-none absolute left-2 top-1 font-mono text-[9px] text-zinc-600">+12</div>
            <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[9px] text-zinc-600">0</div>
            <div className="pointer-events-none absolute bottom-1 left-2 font-mono text-[9px] text-zinc-600">-12</div>
          </div>

          {/* 10-Band Hardware Faders */}
          <div className="mb-3 grid grid-cols-10 gap-0.5">
            {eq.bands.map((db, i) => (
              <VerticalFader
                key={EQ_FREQUENCIES[i]}
                value={db}
                label={EQ_LABELS[i]}
                disabled={!eq.enabled}
                onChange={(val) => setBand(i, val)}
                onReset={() => setBand(i, 0)}
              />
            ))}
          </div>

          <div className="mb-3.5 flex justify-between text-[10px] text-zinc-500">
            <span>Sub · Bass</span>
            <span>Vocals · Mid</span>
            <span>Air · Treble</span>
          </div>

          {/* Preset Pills directly below (no empty gap!) */}
          <div className="grid grid-cols-5 gap-1.5">
            {Object.keys(EQ_PRESETS).map((preset) => {
              const isActive = activePreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => applyPreset(preset)}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                    isActive
                      ? 'border-[#c4ff00] bg-[#c4ff00] font-semibold text-black'
                      : 'border-[#242428] bg-[#111114] text-zinc-400 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={`flex flex-col gap-3.5 transition-opacity ${eq.enabled ? 'opacity-100' : 'opacity-40'}`}>
          <div className="rounded-lg border border-[#1a1a1e] bg-black p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Bass Shelf</span>
              <span className="font-mono text-xs text-[#c4ff00]">
                {eq.bass > 0 ? `+${eq.bass} dB` : `${eq.bass} dB`}
              </span>
            </div>
            <p className="mb-2.5 text-[11px] text-zinc-500">Low-end punch centered at 120 Hz</p>
            <input
              type="range"
              min="-12"
              max="12"
              step="1"
              value={eq.bass}
              disabled={!eq.enabled}
              onChange={(e) => onChange({ ...eq, bass: Number(e.target.value) })}
              onDoubleClick={() => onChange({ ...eq, bass: 0 })}
              className="pulp-slider w-full"
            />
          </div>

          <div className="rounded-lg border border-[#1a1a1e] bg-black p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Treble Shelf</span>
              <span className="font-mono text-xs text-[#c4ff00]">
                {eq.treble > 0 ? `+${eq.treble} dB` : `${eq.treble} dB`}
              </span>
            </div>
            <p className="mb-2.5 text-[11px] text-zinc-500">Clarity &amp; sparkle above 6 kHz</p>
            <input
              type="range"
              min="-12"
              max="12"
              step="1"
              value={eq.treble}
              disabled={!eq.enabled}
              onChange={(e) => onChange({ ...eq, treble: Number(e.target.value) })}
              onDoubleClick={() => onChange({ ...eq, treble: 0 })}
              className="pulp-slider w-full"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#1a1a1e] bg-black p-3.5">
            <div>
              <div className="text-xs font-semibold text-white">Auto-Headroom Limiter</div>
              <div className="text-[11px] text-zinc-500">Prevents clipping when boosting bass</div>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...eq, limiter: !eq.limiter })}
              className={`rounded-lg border px-3 py-1 font-mono text-[11px] font-bold transition ${
                eq.limiter
                  ? 'border-[#c4ff00] bg-[#c4ff00] text-black'
                  : 'border-[#242428] bg-[#111114] text-zinc-500'
              }`}
            >
              {eq.limiter ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
