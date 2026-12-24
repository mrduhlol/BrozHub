import React from 'react';
import { Power, RotateCcw, Sliders } from 'lucide-react';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'];

export const EQ_PRESETS = {
  Flat: { bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bass: 0, treble: 0 },
  'Bass Boost': { bands: [6, 5, 3, 1, 0, 0, 0, 1, 2, 2], bass: 5, treble: 0 },
  Vocal: { bands: [-2, -1, 0, 2, 4, 5, 4, 2, 0, -1], bass: -1, treble: 1 },
  Club: { bands: [5, 4, 2, 0, -1, 1, 2, 3, 4, 3], bass: 4, treble: 2 },
  'Late Night': { bands: [3, 2, 0, -1, 0, 1, 2, 1, -1, -2], bass: 2, treble: -2 },
};

export const DEFAULT_EQ = {
  enabled: true,
  bands: Array(10).fill(0),
  bass: 0,
  treble: 0,
  limiter: true,
};

export default function EqualizerPanel({ eq, onChange }) {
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

  // Build smooth SVG polyline/path for the 10-band EQ curve
  const width = 280;
  const height = 72;
  const points = eq.bands.map((db, i) => {
    const x = (i / (eq.bands.length - 1)) * width;
    const y = height / 2 - (db / 12) * (height / 2 - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPoints = `0,${height} ${points.join(' ')} ${width},${height}`;

  return (
    <div className="flex h-full flex-col border border-zinc-900 bg-black p-4">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between border-b border-zinc-900 pb-3">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[#c4ff00]" />
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-white">
            Equalizer
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('Flat')}
            className="rounded border border-zinc-800 p-1.5 text-zinc-400 transition hover:border-zinc-600 hover:text-white"
            title="Reset to Flat"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...eq, enabled: !eq.enabled })}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
              eq.enabled
                ? 'border-[#c4ff00]/60 bg-[#c4ff00]/10 text-[#c4ff00]'
                : 'border-zinc-800 bg-zinc-950 text-zinc-500'
            }`}
          >
            <Power className="h-3 w-3" />
            {eq.enabled ? 'ON' : 'BYPASS'}
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {Object.keys(EQ_PRESETS).map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => applyPreset(preset)}
            className="rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 transition hover:border-[#c4ff00]/60 hover:text-white"
          >
            {preset}
          </button>
        ))}
      </div>

      {/* Live EQ Curve Graph */}
      <div
        className={`relative mb-4 overflow-hidden border border-zinc-900 bg-[#050505] p-2 transition-opacity ${
          eq.enabled ? 'opacity-100' : 'opacity-35'
        }`}
      >
        <svg viewBox={`0 0 ${width} ${height}`} className="h-[72px] w-full">
          {/* 0dB Center Line */}
          <line
            x1="0"
            y1={height / 2}
            x2={width}
            y2={height / 2}
            stroke="#27272a"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <polygon points={areaPoints} fill="rgba(196, 255, 0, 0.08)" />
          <polyline
            fill="none"
            stroke="#c4ff00"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={points.join(' ')}
          />
          {eq.bands.map((db, i) => {
            const x = (i / (eq.bands.length - 1)) * width;
            const y = height / 2 - (db / 12) * (height / 2 - 8);
            return <circle key={i} cx={x} cy={y} r="2.5" fill="#ffffff" />;
          })}
        </svg>
        <div className="mt-1 flex justify-between font-mono text-[9px] text-zinc-600">
          <span>+12dB</span>
          <span>0dB</span>
          <span>-12dB</span>
        </div>
      </div>

      {/* 10-Band Vertical Faders */}
      <div
        className={`mb-4 grid grid-cols-10 gap-0.5 transition-opacity ${
          eq.enabled ? 'opacity-100' : 'opacity-40'
        }`}
      >
        {eq.bands.map((db, i) => (
          <div key={EQ_FREQUENCIES[i]} className="flex flex-col items-center">
            <span className="mb-1 font-mono text-[9px] text-zinc-400">
              {db > 0 ? `+${db}` : db}
            </span>
            <input
              type="range"
              min="-12"
              max="12"
              step="1"
              value={db}
              disabled={!eq.enabled}
              onChange={(e) => setBand(i, Number(e.target.value))}
              onDoubleClick={() => setBand(i, 0)}
              title={`${EQ_LABELS[i]}Hz (double-click to reset)`}
              className="eq-fader"
            />
            <span className="mt-1.5 font-mono text-[9px] text-zinc-500">{EQ_LABELS[i]}</span>
          </div>
        ))}
      </div>

      {/* Bass / Treble Shelves & Limiter */}
      <div className="mt-auto space-y-3 border-t border-zinc-900 pt-3">
        <div>
          <div className="mb-1 flex justify-between font-mono text-[10px]">
            <span className="uppercase tracking-wider text-zinc-400">Bass Shelf (120Hz)</span>
            <span className="text-[#c4ff00]">
              {eq.bass > 0 ? `+${eq.bass} dB` : `${eq.bass} dB`}
            </span>
          </div>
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

        <div>
          <div className="mb-1 flex justify-between font-mono text-[10px]">
            <span className="uppercase tracking-wider text-zinc-400">Treble Shelf (6kHz)</span>
            <span className="text-[#c4ff00]">
              {eq.treble > 0 ? `+${eq.treble} dB` : `${eq.treble} dB`}
            </span>
          </div>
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

        <div className="flex items-center justify-between pt-1">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            Auto-Headroom Limiter
          </span>
          <button
            type="button"
            onClick={() => onChange({ ...eq, limiter: !eq.limiter })}
            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
              eq.limiter
                ? 'border-[#c4ff00]/50 text-[#c4ff00]'
                : 'border-zinc-800 text-zinc-500'
            }`}
          >
            {eq.limiter ? 'ACTIVE' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  );
}
