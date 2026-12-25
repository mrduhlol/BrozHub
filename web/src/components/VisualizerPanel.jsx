import React, { useEffect, useRef, useState } from 'react';
import { Activity, Settings, X } from 'lucide-react';

const MODES = [
  { id: 'led', label: 'LED Bars' },
  { id: 'radial', label: 'Radial Halo' },
  { id: 'mirror', label: 'Mirrored' },
  { id: 'area', label: 'Smooth Area' },
  { id: 'scope', label: 'Oscilloscope' },
];

function drawVisualizerFrame(ctx, W, H, mode, bins, wave, t, isPlaying) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  if (mode === 'led') {
    const count = 20;
    const bw = (W - 16) / count;
    for (let i = 0; i < count; i++) {
      const v = bins[Math.floor((i / count) * 48)] / 255;
      const segs = Math.floor(v * (H / 8));
      const x = 8 + i * bw;
      for (let s = 0; s < segs; s++) {
        const y = H - 8 - s * 7;
        ctx.fillStyle = s > segs * 0.72 ? '#ffffff' : '#c4ff00';
        ctx.fillRect(x, y, Math.max(2, bw - 3), 4.5);
      }
    }
  } else if (mode === 'radial') {
    const cx = W / 2;
    const cy = H / 2;
    const r0 = Math.min(W, H) * 0.18;
    const maxLen = Math.min(W, H) * 0.28;
    const count = 40;
    for (let i = 0; i < count; i++) {
      const v = bins[Math.floor((i / count) * 56)] / 255;
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      const len = v * maxLen;
      ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : '#c4ff00';
      ctx.lineWidth = Math.max(1.5, W / 140);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, r0 - 3), 0, Math.PI * 2);
    ctx.fillStyle = '#09090b';
    ctx.fill();
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (mode === 'mirror') {
    const count = 28;
    const bw = (W - 16) / count;
    for (let i = 0; i < count; i++) {
      const v = bins[Math.floor((i / count) * 52)] / 255;
      const h = v * (H * 0.42);
      const x = 8 + i * bw;
      ctx.fillStyle = '#c4ff00';
      ctx.fillRect(x, H / 2 - h, Math.max(1.5, bw - 2), h);
      ctx.fillStyle = 'rgba(196, 255, 0, 0.25)';
      ctx.fillRect(x, H / 2 + 1.5, Math.max(1.5, bw - 2), h * 0.72);
    }
    ctx.fillStyle = '#27272a';
    ctx.fillRect(8, H / 2, W - 16, 1);
  } else if (mode === 'area') {
    const count = 36;
    const grad = ctx.createLinearGradient(0, 10, 0, H);
    grad.addColorStop(0, 'rgba(196, 255, 0, 0.42)');
    grad.addColorStop(1, 'rgba(196, 255, 0, 0.0)');
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let i = 0; i < count; i++) {
      const v = bins[Math.floor((i / count) * 52)] / 255;
      const x = (i / (count - 1)) * W;
      const y = H - 8 - v * (H - 20);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const v = bins[Math.floor((i / count) * 52)] / 255;
      const x = (i / (count - 1)) * W;
      const y = H - 8 - v * (H - 20);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#c4ff00';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (mode === 'scope') {
    ctx.strokeStyle = '#141417';
    ctx.lineWidth = 1;
    for (let y = H / 4; y < H; y += H / 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.beginPath();
    if (wave) {
      for (let i = 0; i < wave.length; i++) {
        const x = (i / (wave.length - 1)) * W;
        const y = (wave[i] / 255) * H;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    } else {
      for (let x = 0; x < W; x += 2) {
        const nx = x / W;
        const amp = isPlaying ? H * 0.24 : H * 0.16;
        const y =
          H / 2 +
          Math.sin(nx * 16 + t * 4.5) * amp * Math.sin(nx * Math.PI) +
          Math.sin(nx * 40 - t * 7) * (amp * 0.35);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = '#c4ff00';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

function getSimulatedFreq(n, time, active) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const bass = Math.exp(-f * 4) * (0.45 + 0.35 * Math.sin(time * 3.8));
    const mid = Math.exp(-Math.pow((f - 0.35) * 4, 2)) * (0.3 + 0.25 * Math.sin(time * 5.2 + i * 0.4));
    const high = Math.exp(-Math.pow((f - 0.78) * 5, 2)) * (0.18 + 0.15 * Math.cos(time * 6.8 + i * 0.6));
    const scale = active ? 235 : 85;
    out[i] = Math.min(255, Math.max(10, Math.floor((bass + mid + high) * scale)));
  }
  return out;
}

function MiniPreview({ modeId }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const bins = getSimulatedFreq(128, 2.1, true);
    drawVisualizerFrame(ctx, canvas.width, canvas.height, modeId, bins, null, 2.1, true);
  }, [modeId]);

  return (
    <canvas
      ref={ref}
      width={120}
      height={64}
      className="block h-14 w-full rounded border border-[#1f1f23] bg-black"
    />
  );
}

export default function VisualizerPanel({ analyserRef, isPlaying }) {
  const [mode, setMode] = useState('led');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (settingsOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let t = 0;

    const freqData = new Uint8Array(128);
    const timeData = new Uint8Array(256);

    const draw = () => {
      t += 0.035;
      const analyser = analyserRef?.current;
      let bins;
      let wave = null;

      if (analyser) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
        const hasSignal = freqData.some((v) => v > 4);
        bins = hasSignal ? freqData : getSimulatedFreq(freqData.length, t, isPlaying);
        wave = hasSignal ? timeData : null;
      } else {
        bins = getSimulatedFreq(freqData.length, t, isPlaying);
      }

      drawVisualizerFrame(ctx, canvas.width, canvas.height, mode, bins, wave, t, isPlaying);
      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animId);
  }, [analyserRef, isPlaying, mode, settingsOpen]);

  const activeLabel = MODES.find((m) => m.id === mode)?.label || 'Visualizer';

  return (
    <div className="rounded-xl border border-[#1f1f23] bg-[#060608] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#c4ff00]" />
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-white">
            {settingsOpen ? 'Choose Visualizer' : activeLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          className={`rounded-lg border p-1.5 transition ${
            settingsOpen
              ? 'border-[#c4ff00] bg-[#c4ff00] text-black'
              : 'border-[#242428] bg-[#101013] text-zinc-400 hover:border-zinc-500 hover:text-white'
          }`}
          title="Visualizer Settings"
        >
          {settingsOpen ? <X className="h-3.5 w-3.5" /> : <Settings className="h-3.5 w-3.5" />}
        </button>
      </div>

      {settingsOpen ? (
        <div className="grid grid-cols-2 gap-2">
          {MODES.map((m) => {
            const selected = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  setSettingsOpen(false);
                }}
                className={`flex flex-col items-center rounded-lg border p-2 text-center transition ${
                  selected
                    ? 'border-[#c4ff00] bg-[#c4ff00]/10'
                    : 'border-[#1e1e22] bg-black hover:border-zinc-600'
                }`}
              >
                <MiniPreview modeId={m.id} />
                <span
                  className={`mt-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                    selected ? 'text-[#c4ff00]' : 'text-zinc-300'
                  }`}
                >
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          width={320}
          height={186}
          className="block h-[186px] w-full rounded-lg border border-[#1a1a1e] bg-black"
        />
      )}
    </div>
  );
}
