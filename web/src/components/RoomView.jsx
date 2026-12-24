import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Headphones,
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

const ICE_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export default function RoomView({ initialRoom, onLeave }) {
  const [room, setRoom] = useState(initialRoom);
  const [copied, setCopied] = useState(false);

  // Search state
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Host WebRTC state
  const [streaming, setStreaming] = useState(false);
  const localStreamRef = useRef(null);
  const hostPeersRef = useRef(new Map());

  // Listener WebRTC state
  const listenerPeerRef = useRef(null);
  const audioRef = useRef(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [hasRemoteAudio, setHasRemoteAudio] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);

  const isHost = room.hostSocketId === socket.id;

  useEffect(() => {
    const onState = (nextRoom) => setRoom(nextRoom);
    const onNowPlaying = (nowPlaying) => {
      setRoom((prev) => ({ ...prev, nowPlaying }));
    };

    socket.on('room:state', onState);
    socket.on('room:now-playing', onNowPlaying);

    return () => {
      socket.off('room:state', onState);
      socket.off('room:now-playing', onNowPlaying);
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
        if (audioRef.current && remoteStream) {
          audioRef.current.srcObject = remoteStream;
          audioRef.current.volume = volume;
          audioRef.current.muted = muted;
          setHasRemoteAudio(true);
          audioRef.current
            .play()
            .then(() => setAudioUnlocked(true))
            .catch(() => setAudioUnlocked(false));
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
  }, [muted, volume]);

  useEffect(() => {
    return () => {
      stopStreaming();
      if (listenerPeerRef.current) {
        listenerPeerRef.current.close();
      }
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
    hostPeersRef.current.forEach((pc) => pc.close());
    hostPeersRef.current.clear();
    if (streaming) {
      setStreaming(false);
      socket.emit('host:stream-stopped');
    }
  };

  const unlockAudio = () => {
    if (audioRef.current) {
      audioRef.current.muted = false;
      setMuted(false);
      audioRef.current
        .play()
        .then(() => setAudioUnlocked(true))
        .catch(() => {});
    }
  };

  const handleVolumeChange = (val) => {
    setVolume(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  };

  const copyInvite = () => {
    const url = `${window.location.origin}?room=${room.id}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
    <div className="relative min-h-screen bg-[#070709] pb-28 text-zinc-100">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#070709]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="BrozHub"
                className="h-9 w-9 rounded-xl border border-white/15 bg-white p-0.5 shadow-md"
              />
              <div className="text-xl font-black tracking-tight">
                <span className="text-white">Broz</span>
                <span className="ml-0.5 rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 px-1.5 py-0.5 text-black">
                  Hub
                </span>
              </div>
            </div>

            <div className="h-5 w-px bg-white/10" />

            <button
              onClick={copyInvite}
              className="group inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-xs font-bold tracking-widest text-zinc-200 transition hover:border-orange-500/60 hover:bg-orange-500/10"
              title="Copy room invite link"
            >
              <span>{room.id}</span>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400 group-hover:text-orange-400" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                room.extensionConnected
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400'
              }`}
            >
              <Plug className="h-3.5 w-3.5" />
              {room.extensionConnected ? 'YT Music Synced' : 'Extension Offline'}
            </span>
            <button
              onClick={() => {
                stopStreaming();
                onLeave();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-7 lg:grid-cols-12">
        {/* Left: Hero Stage + Squad */}
        <div className="space-y-6 lg:col-span-7">
          <NowPlayingCard nowPlaying={room.nowPlaying} isStreamingAudio={room.isStreamingAudio} />

          {/* Squad / Members */}
          <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-xl">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                <Users className="h-4 w-4 text-orange-400" />
                In The Room ({room.members.length})
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {room.members.map((m) => (
                <div
                  key={m.id}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                    m.isHost
                      ? 'border-orange-500/30 bg-orange-500/10 text-orange-200'
                      : 'border-white/10 bg-white/[0.04] text-zinc-200'
                  }`}
                >
                  {m.isHost && <Crown className="h-3.5 w-3.5 text-orange-400" />}
                  <span>{m.name}</span>
                  {m.id === socket.id && <span className="text-[10px] text-zinc-400">(you)</span>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Search + Shared Queue */}
        <div className="space-y-6 lg:col-span-5">
          {/* Search / Paste Link */}
          <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-xl">
            <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              Drop a Track
            </h3>
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search song or paste YT Music URL..."
                  className="w-full rounded-2xl border border-white/10 bg-black/40 py-2.5 pl-10 pr-3 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-orange-500/80"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:brightness-110 disabled:opacity-50"
              >
                {searching ? '...' : 'Find'}
              </button>
            </form>

            {results.length > 0 && (
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                {results.map((track) => (
                  <div
                    key={track.videoId}
                    className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-black/40 p-2 transition hover:border-orange-500/30"
                  >
                    <img
                      src={track.thumbnail}
                      alt={track.title}
                      className="h-11 w-11 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{track.title}</p>
                      <p className="truncate text-xs text-zinc-400">
                        {track.artist} {track.duration ? `• ${track.duration}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => addToQueue(track)}
                      className="inline-flex items-center gap-1 rounded-xl bg-orange-500/15 px-3 py-1.5 text-xs font-bold text-orange-400 transition hover:bg-orange-500 hover:text-black"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Shared Queue */}
          <div className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-xl">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                <ListMusic className="h-4 w-4 text-orange-400" />
                Up Next ({room.queue.length})
              </div>
            </div>

            {room.queue.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 py-10 text-center">
                <p className="text-sm font-medium text-zinc-400">Queue is empty</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Search any song above to pass the aux.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {room.queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-black/35 p-2.5 transition hover:border-white/15"
                  >
                    <span className="w-5 text-center font-mono text-xs font-bold text-zinc-500">
                      {idx + 1}
                    </span>
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="h-11 w-11 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                      <p className="truncate text-xs text-zinc-400">
                        {item.artist} • <span className="text-orange-400">by {item.addedBy}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => socket.emit('queue:remove', { itemId: item.id })}
                      className="rounded-xl p-2 text-zinc-500 opacity-70 transition hover:bg-red-500/15 hover:text-red-400 group-hover:opacity-100"
                      title="Remove from queue"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Floating Audio Dock */}
      <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/15 bg-[#121217]/90 px-5 py-3.5 shadow-2xl shadow-black/80 backdrop-blur-2xl">
          {isHost ? (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                  <Radio className={`h-5 w-5 ${streaming ? 'animate-pulse' : ''}`} />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">
                    {streaming ? 'Broadcasting Live Audio' : 'Host Audio Deck'}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {streaming
                      ? 'Your squad hears your YT Music tab in real time'
                      : 'Pick your music.youtube.com tab & check "Share tab audio"'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {streaming ? (
                  <button
                    onClick={stopStreaming}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-500/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-red-300 transition hover:bg-red-500/30"
                  >
                    Stop Stream
                  </button>
                ) : (
                  <button
                    onClick={startStreaming}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black shadow-lg shadow-orange-500/20 transition hover:brightness-110"
                  >
                    <Radio className="h-4 w-4" />
                    Stream YT Music Audio
                  </button>
                )}
                <button
                  onClick={() => socket.emit('queue:skip')}
                  disabled={room.queue.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-xs font-bold text-zinc-200 transition hover:bg-white/10 disabled:opacity-35"
                >
                  <SkipForward className="h-4 w-4" />
                  Next
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                  <Headphones className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">Listener Audio</p>
                  <p className="text-xs text-zinc-400">
                    {hasRemoteAudio
                      ? 'Connected to host live stream'
                      : 'Waiting for host to start streaming...'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {hasRemoteAudio && !audioUnlocked && (
                  <button
                    onClick={unlockAudio}
                    className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold uppercase tracking-wider text-black shadow-lg shadow-orange-500/20"
                  >
                    Click to Listen
                  </button>
                )}
                <button
                  onClick={toggleMute}
                  className="rounded-xl border border-white/10 bg-white/[0.05] p-2 text-zinc-300 transition hover:bg-white/10"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  className="w-24 accent-orange-500"
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
