import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Headphones,
  Link2,
  ListMusic,
  LogOut,
  Plus,
  Plug,
  Radio,
  Search,
  SkipForward,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SERVER_URL, socket } from '../lib/socket';
import NowPlayingCard from './NowPlayingCard';
import EqualizerPanel, { DEFAULT_EQ, EQ_FREQUENCIES } from './EqualizerPanel';
import VisualizerPanel from './VisualizerPanel';

const ICE_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export default function RoomView({ initialRoom, onLeave }) {
  const [room, setRoom] = useState(initialRoom);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Search state
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Host WebRTC state
  const [streaming, setStreaming] = useState(false);
  const localStreamRef = useRef(null);
  const hostPeersRef = useRef(new Map());

  // Listener WebRTC + Web Audio API EQ state
  const listenerPeerRef = useRef(null);
  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const eqNodesRef = useRef(null);
  const analyserRef = useRef(null);
  const remoteSpectrumRef = useRef({ bins: null, updatedAt: 0 });
  const [eq, setEq] = useState(DEFAULT_EQ);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [hasRemoteAudio, setHasRemoteAudio] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);

  const isHost = room.hostSocketId === socket.id;

  // Broadcast room code to the BrozHub extension so it auto-connects without manual entry
  useEffect(() => {
    if (!isHost || !room.id) return;
    const announce = () => {
      window.postMessage(
        { type: 'BROZHUB_ROOM', roomCode: room.id, serverUrl: SERVER_URL },
        '*'
      );
    };
    announce();
    const timer = setInterval(announce, 3000);
    return () => {
      clearInterval(timer);
      window.postMessage({ type: 'BROZHUB_LEAVE' }, '*');
    };
  }, [isHost, room.id]);

  // Apply EQ settings to live Web Audio DSP graph
  useEffect(() => {
    const nodes = eqNodesRef.current;
    const ctx = audioCtxRef.current;
    if (!nodes || !ctx) return;

    const on = eq.enabled;
    nodes.filters.forEach((f, i) => {
      f.gain.setTargetAtTime(on ? eq.bands[i] : 0, ctx.currentTime, 0.025);
    });
    nodes.bass.gain.setTargetAtTime(on ? eq.bass : 0, ctx.currentTime, 0.025);
    nodes.treble.gain.setTargetAtTime(on ? eq.treble : 0, ctx.currentTime, 0.025);
    nodes.compressor.threshold.value = on && eq.limiter ? -6 : 0;
    nodes.compressor.ratio.value = on && eq.limiter ? 12 : 1;
    nodes.gain.gain.value = muted ? 0 : volume;
  }, [eq, volume, muted]);

  const attachWebAudioEQ = (stream) => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const source = ctx.createMediaStreamSource(stream);
      const filters = EQ_FREQUENCIES.map(
        (frequency) => new BiquadFilterNode(ctx, { type: 'peaking', frequency, Q: 1.1 })
      );
      const bass = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 120 });
      const treble = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 6000 });
      const compressor = ctx.createDynamicsCompressor();
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;

      const chain = [source, ...filters, bass, treble, compressor, gain, analyser, ctx.destination];
      for (let i = 0; i < chain.length - 1; i++) {
        chain[i].connect(chain[i + 1]);
      }

      eqNodesRef.current = { filters, bass, treble, compressor, gain };
      ctx.resume().then(() => setAudioUnlocked(true)).catch(() => setAudioUnlocked(false));
    } catch (err) {
      console.warn('Web Audio EQ attach failed, falling back to audio element:', err);
    }
  };

  useEffect(() => {
    const onState = (nextRoom) => setRoom(nextRoom);
    const onNowPlaying = (nowPlaying) => {
      setRoom((prev) => ({ ...prev, nowPlaying }));
    };
    const onSpectrum = (bins) => {
      remoteSpectrumRef.current = { bins, updatedAt: Date.now() };
    };

    socket.on('room:state', onState);
    socket.on('room:now-playing', onNowPlaying);
    socket.on('room:spectrum', onSpectrum);

    return () => {
      socket.off('room:state', onState);
      socket.off('room:now-playing', onNowPlaying);
      socket.off('room:spectrum', onSpectrum);
    };
  }, []);

  useEffect(() => {
    const createOfferForListener = async ({ listenerId }) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      const pc = new RTCPeerConnection(ICE_CONFIG);
      hostPeersRef.current.set(listenerId, pc);

      stream.getAudioTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit('webrtc:ice-candidate', {
            targetId: listenerId,
            candidate: e.candidate,
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc:offer', { targetId: listenerId, sdp: offer });
    };

    const onAnswer = async ({ fromId, sdp }) => {
      const pc = hostPeersRef.current.get(fromId);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      }
    };

    const onIceCandidate = async ({ fromId, candidate }) => {
      const pc = hostPeersRef.current.get(fromId) || listenerPeerRef.current;
      if (pc && candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale candidates
        }
      }
    };

    const onOffer = async ({ fromId, sdp }) => {
      if (listenerPeerRef.current) {
        listenerPeerRef.current.close();
      }
      const pc = new RTCPeerConnection(ICE_CONFIG);
      listenerPeerRef.current = pc;

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream) {
          setHasRemoteAudio(true);
          // Keep muted audio element attached so Chrome keeps WebRTC audio flowing,
          // while Web Audio API outputs the EQ-processed sound.
          if (audioRef.current) {
            audioRef.current.srcObject = remoteStream;
            audioRef.current.muted = true;
            audioRef.current.play().catch(() => {});
          }
          attachWebAudioEQ(remoteStream);
        }
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit('webrtc:ice-candidate', {
            targetId: fromId,
            candidate: e.candidate,
          });
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc:answer', { targetId: fromId, sdp: answer });
    };

    const onStreamEnded = () => {
      if (listenerPeerRef.current) {
        listenerPeerRef.current.close();
        listenerPeerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.srcObject = null;
      }
      setHasRemoteAudio(false);
    };

    socket.on('webrtc:listener-joined', createOfferForListener);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:ice-candidate', onIceCandidate);
    socket.on('webrtc:stream-ended', onStreamEnded);

    return () => {
      socket.off('webrtc:listener-joined', createOfferForListener);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:ice-candidate', onIceCandidate);
      socket.off('webrtc:stream-ended', onStreamEnded);
    };
  }, []);

  useEffect(() => {
    return () => {
      stopStreaming();
      if (listenerPeerRef.current) listenerPeerRef.current.close();
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
    };
  }, []);

  const startStreaming = async () => {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const audioTracks = displayStream.getAudioTracks();
      if (audioTracks.length === 0) {
        displayStream.getTracks().forEach((t) => t.stop());
        alert(
          'No audio track captured! Make sure to check "Share tab audio" when picking your YT Music tab.'
        );
        return;
      }

      displayStream.getVideoTracks().forEach((t) => t.stop());
      const audioOnlyStream = new MediaStream(audioTracks);
      localStreamRef.current = audioOnlyStream;

      // Feed host's live audio into AnalyserNode (not destination, so no double audio)
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
        }
        const ctx = audioCtxRef.current;
        const src = ctx.createMediaStreamSource(audioOnlyStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.8;
        src.connect(analyser);
        analyserRef.current = analyser;
        ctx.resume().catch(() => {});
      } catch {
        // Ignore analyser error
      }

      audioTracks[0].onended = () => stopStreaming();

      setStreaming(true);
      socket.emit('host:stream-started');
    } catch (err) {
      console.error('Stream capture cancelled:', err);
    }
  };

  const stopStreaming = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    analyserRef.current = null;
    hostPeersRef.current.forEach((pc) => pc.close());
    hostPeersRef.current.clear();
    if (streaming) {
      setStreaming(false);
      socket.emit('host:stream-stopped');
    }
  };

  const unlockAudio = () => {
    if (audioCtxRef.current) {
      audioCtxRef.current.resume().then(() => setAudioUnlocked(true));
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(room.id);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyLink = () => {
    const url = `${window.location.origin}?room=${room.id}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`${SERVER_URL}/api/search?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      setResults(data.results || []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const addToQueue = (track) => {
    socket.emit('queue:add', { track });
    setResults([]);
    setQuery('');
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {/* Minimal Pitch-Black Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-900 bg-black/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <img src="./logo.png" alt="BrozHub" className="h-8 w-8 rounded-md bg-white p-0.5" />
            <span className="text-base font-bold tracking-[0.18em]">BROZHUB</span>
            <span className="text-zinc-800">/</span>
            <button
              onClick={copyCode}
              className="inline-flex items-center gap-2 border border-zinc-800 bg-[#050505] px-3 py-1 font-mono text-xs font-bold tracking-[0.2em] text-zinc-200 transition hover:border-[#c4ff00] hover:text-[#c4ff00]"
              title="Copy room code"
            >
              <span>{room.id}</span>
              {copiedCode ? <Check className="h-3.5 w-3.5 text-[#c4ff00]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 border border-zinc-800 bg-[#050505] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 transition hover:border-[#c4ff00] hover:text-[#c4ff00]"
              title="Copy full invite link"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-[#c4ff00]" /> : <Link2 className="h-3.5 w-3.5" />}
              <span>{copiedLink ? 'COPIED' : 'COPY LINK'}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                room.extensionConnected
                  ? 'border-[#c4ff00]/40 text-[#c4ff00]'
                  : 'border-zinc-800 text-zinc-500'
              }`}
            >
              <Plug className="h-3 w-3" />
              {room.extensionConnected ? 'YT MUSIC SYNCED' : 'EXT OFFLINE'}
            </span>
            <button
              onClick={() => {
                stopStreaming();
                onLeave();
              }}
              className="inline-flex items-center gap-1.5 border border-zinc-800 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 transition hover:border-red-500/50 hover:text-red-400"
            >
              <LogOut className="h-3 w-3" />
              LEAVE
            </button>
          </div>
        </div>
      </header>

      {/* 3-Column Studio HUD: LEFT = Equalizer | CENTER = Album Cover + Queue | RIGHT = Visualizer + Squad */}
      <main className="mx-auto grid max-w-[1440px] items-start gap-4 p-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Full Pulp-Style Equalizer */}
        <aside className="lg:col-span-4">
          <EqualizerPanel eq={eq} onChange={setEq} />
        </aside>

        {/* CENTER COLUMN: Album Cover + Progress Bar + Audio Controls + Queue */}
        <section className="space-y-4 lg:col-span-5">
          <NowPlayingCard
            nowPlaying={room.nowPlaying}
            isStreamingAudio={room.isStreamingAudio}
            extensionConnected={room.extensionConnected}
            onControl={(action) => socket.emit('room:control', { action })}
          />

          {/* Audio Control Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-zinc-900 bg-[#050505] px-4 py-3">
            {isHost ? (
              <>
                <div className="font-mono text-[11px] text-zinc-400">
                  {streaming ? (
                    <span className="text-[#c4ff00]">● BROADCASTING TAB AUDIO</span>
                  ) : (
                    'HOST AUDIO OFF'
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {streaming ? (
                    <button
                      onClick={stopStreaming}
                      className="border border-red-500/50 bg-red-500/10 px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-red-400 hover:bg-red-500/20"
                    >
                      STOP STREAM
                    </button>
                  ) : (
                    <button
                      onClick={startStreaming}
                      className="inline-flex items-center gap-2 bg-[#c4ff00] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-black hover:bg-white"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      STREAM YT AUDIO
                    </button>
                  )}
                  <button
                    onClick={() => socket.emit('queue:skip')}
                    disabled={room.queue.length === 0}
                    className="inline-flex items-center gap-1.5 border border-zinc-800 px-3 py-2 font-mono text-[11px] font-bold uppercase text-zinc-300 hover:border-zinc-600 disabled:opacity-30"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    NEXT
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
                  <Headphones className="h-4 w-4 text-[#c4ff00]" />
                  {hasRemoteAudio ? 'LIVE AUDIO + EQ ACTIVE' : 'WAITING FOR HOST STREAM'}
                </div>
                <div className="flex items-center gap-3">
                  {hasRemoteAudio && !audioUnlocked && (
                    <button
                      onClick={unlockAudio}
                      className="bg-[#c4ff00] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-black"
                    >
                      UNMUTE LIVE
                    </button>
                  )}
                  <button
                    onClick={() => setMuted(!muted)}
                    className="border border-zinc-800 p-1.5 text-zinc-300 hover:border-[#c4ff00]"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="pulp-slider w-24"
                  />
                </div>
              </>
            )}
          </div>

          {/* Search & Shared Queue */}
          <div className="border border-zinc-900 bg-black p-4">
            <form onSubmit={handleSearch} className="mb-4 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="SEARCH TRACK OR PASTE YT MUSIC LINK..."
                  className="w-full border border-zinc-800 bg-[#050505] py-2.5 pl-9 pr-3 font-mono text-xs text-white placeholder-zinc-600 outline-none focus:border-[#c4ff00]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="border border-zinc-700 bg-zinc-950 px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#c4ff00] hover:text-[#c4ff00] disabled:opacity-40"
              >
                {searching ? '...' : 'FIND'}
              </button>
            </form>

            {results.length > 0 && (
              <div className="mb-4 max-h-56 space-y-1.5 overflow-y-auto border-b border-zinc-900 pb-4">
                {results.map((track) => (
                  <div
                    key={track.videoId}
                    className="flex items-center gap-3 border border-zinc-900 bg-[#050505] p-2 hover:border-zinc-700"
                  >
                    <img src={track.thumbnail} alt={track.title} className="h-10 w-10 object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">{track.title}</p>
                      <p className="truncate font-mono text-[10px] text-zinc-500">
                        {track.artist} {track.duration ? `// ${track.duration}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => addToQueue(track)}
                      className="inline-flex items-center gap-1 border border-[#c4ff00]/50 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#c4ff00] hover:bg-[#c4ff00] hover:text-black"
                    >
                      <Plus className="h-3 w-3" />
                      QUEUE
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mb-2.5 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
              <ListMusic className="h-3.5 w-3.5 text-[#c4ff00]" />
              UP NEXT ({room.queue.length})
            </div>

            {room.queue.length === 0 ? (
              <div className="border border-dashed border-zinc-900 py-6 text-center font-mono text-xs text-zinc-600">
                QUEUE EMPTY // DROP A TRACK ABOVE
              </div>
            ) : (
              <div className="space-y-1.5">
                {room.queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 border border-zinc-900 bg-[#050505] p-2"
                  >
                    <span className="w-5 text-center font-mono text-[10px] text-zinc-600">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <img src={item.thumbnail} alt={item.title} className="h-9 w-9 object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                      <p className="truncate font-mono text-[10px] text-zinc-500">
                        {item.artist} // <span className="text-[#c4ff00]">{item.addedBy}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => socket.emit('queue:remove', { itemId: item.id })}
                      className="p-1.5 text-zinc-600 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Live Visualizer on Top + Compact Squad Box Below */}
        <aside className="space-y-4 lg:col-span-3">
          <VisualizerPanel analyserRef={analyserRef} remoteSpectrumRef={remoteSpectrumRef} />

          <div className="flex flex-col rounded-xl border border-[#1f1f23] bg-[#060608] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#18181b] pb-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#c4ff00]" />
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-white">
                  Squad
                </span>
              </div>
              <span className="font-mono text-xs text-zinc-500">
                {String(room.members.length).padStart(2, '0')}
              </span>
            </div>

            <div className="space-y-2">
              {room.members.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    m.isHost
                      ? 'border-[#c4ff00]/40 bg-black'
                      : 'border-[#1a1a1e] bg-black'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        m.isHost ? 'bg-[#c4ff00]' : 'bg-zinc-500'
                      }`}
                    />
                    <span className="truncate text-sm font-medium text-white">{m.name}</span>
                    {m.id === socket.id && (
                      <span className="font-mono text-[9px] uppercase text-zinc-500">(YOU)</span>
                    )}
                  </div>
                  {m.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-[#c4ff00]" />}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
