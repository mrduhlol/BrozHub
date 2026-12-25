import React, { useEffect, useRef, useState } from 'react';
import { Activity, Settings, X } from 'lucide-react';

const MODES = [
  { id: 'led', label: 'LED Bars' },
  { id: 'radial', label: 'Radial Halo' },
  { id: 'mirror', label: 'Mirrored' },
  { id: 'area', label: 'Smooth Area' },
  { id: 'scope', label: 'Oscilloscope' },
];

function drawVisualizerFrame(ctx, W, H, mode, bins, wave) {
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
      if (len > 0.5) {
        ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : '#c4ff00';
        ctx.lineWidth = Math.max(1.5, W / 140);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
        ctx.stroke();
      }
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
      if (h > 0.5) {
        ctx.fillStyle = '#c4ff00';
        ctx.fillRect(x, H / 2 - h, Math.max(1.5, bw - 2), h);
        ctx.fillStyle = 'rgba(196, 255, 0, 0.25)';
        ctx.fillRect(x, H / 2 + 1.5, Math.max(1.5, bw - 2), h * 0.72);
      }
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
    for (let i = 0; i < wave.length; i++) {
      const x = (i / (wave.length - 1)) * W;
      const y = (wave[i] / 255) * H;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#c4ff00';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

// Static thumbnail preview for the Settings picker only
function getStaticThumbData() {
  const bins = new Uint8Array(128);
  const wave = new Uint8Array(128);
  for (let i = 0; i < 128; i++) {
    const f = i / 128;
    const v = Math.exp(-f * 3.5) * 0.85 + Math.exp(-Math.pow((f - 0.35) * 4, 2)) * 0.55;
    bins[i] = Math.min(255, Math.floor(v * 230));
    wave[i] = Math.floor(128 + Math.sin(f * Math.PI * 6) * 55 * Math.sin(f * Math.PI));
  }
  return { bins, wave };
}

function MiniPreview({ modeId }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { bins, wave } = getStaticThumbData();
    drawVisualizerFrame(ctx, canvas.width, canvas.height, modeId, bins, wave);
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

export default function VisualizerPanel({ analyserRef, remoteSpectrumRef }) {
  const [mode, setMode] = useState('led');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasSignal, setHasSignal] = useState(false);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (settingsOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;

    const freqData = new Uint8Array(128);
    const timeData = new Uint8Array(256).fill(128);
    const zeroFreq = new Uint8Array(128);
    const flatWave = new Uint8Array(256).fill(128);

    const draw = () => {
      const analyser = analyserRef?.current;
      let active = false;

      if (analyser) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
        active = freqData.some((v) => v > 3);
      }

      // Fallback to live FFT bins streamed from YT Music extension
      if (!active && remoteSpectrumRef?.current?.bins && Date.now() - remoteSpectrumRef.current.updatedAt < 500) {
        const src = remoteSpectrumRef.current.bins;
        for (let i = 0; i < freqData.length; i++) {
          freqData[i] = src[Math.min(src.length - 1, Math.floor((i / freqData.length) * src.length))] || 0;
        }
        // Derive a real-time waveform from the live FFT energy for Scope mode
        for (let i = 0; i < timeData.length; i++) {
          const b = freqData[Math.floor((i / timeData.length) * 32)] / 255;
          const phase = (i / timeData.length) * Math.PI * 12 + Date.now() * 0.012;
          timeData[i] = Math.max(0, Math.min(255, Math.floor(128 + Math.sin(phase) * b * 95)));
        }
        active = freqData.some((v) => v > 3);
      }

      setHasSignal((prev) => (prev === active ? prev : active));

      drawVisualizerFrame(
        ctx,
        canvas.width,
        canvas.height,
        mode,
        active ? freqData : zeroFreq,
        active ? timeData : flatWave
      );
      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animId);
  }, [analyserRef, mode, settingsOpen]);

  const activeLabel = MODES.find((m) => m.id === mode)?.label || 'Visualizer';

  return (
    <div className="rounded-xl border border-[#1f1f23] bg-[#060608] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className={`h-4 w-4 ${hasSignal ? 'text-[#c4ff00]' : 'text-zinc-600'}`} />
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
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={320}
            height={186}
            className="block h-[186px] w-full rounded-lg border border-[#1a1a1e] bg-black"
          />
          {!hasSignal && (
            <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-3">
              <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-500">
                START AUDIO STREAM FOR LIVE FFT
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
