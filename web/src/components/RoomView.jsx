import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Headphones,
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

  // Room state listeners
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

  // Host: create WebRTC peer connection when a listener joins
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

  // Cleanup streams on unmount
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
        alert('No audio track captured! Make sure to check "Share tab audio" when picking your YT Music tab.');
        return;
      }

      // Stop video track — we only need audio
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
    <div className="min-h-screen bg-[#0b0b0d] text-zinc-100">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-[#101014]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <img
                src="/logo.png"
                alt="BrozHub"
                className="h-8 w-8 rounded-lg bg-white/95 p-0.5"
              />
              <div className="text-xl font-black tracking-tight">
                <span className="text-white">Broz</span>
                <span className="ml-0.5 rounded-md bg-orange-500 px-1.5 py-0.5 text-black">Hub</span>
              </div>
            </div>
            <div className="h-5 w-px bg-zinc-800" />
            <button
              onClick={copyInvite}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-mono font-semibold text-zinc-200 transition hover:border-orange-500/60"
            >
              <span>{room.id}</span>
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4 text-zinc-400" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                room.extensionConnected
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              <Plug className="h-3.5 w-3.5" />
              {room.extensionConnected ? 'YT Music Connected' : 'Extension Offline'}
            </span>
            <button
              onClick={() => {
                stopStreaming();
                onLeave();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-12">
        {/* Left: Now Playing + Audio Controls + Members */}
        <div className="space-y-6 lg:col-span-7">
          <NowPlayingCard nowPlaying={room.nowPlaying} isStreamingAudio={room.isStreamingAudio} />

          {/* Audio Controls */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-5">
            {isHost ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Host Audio Broadcast</h3>
                  <p className="text-xs text-zinc-400">
                    Select your <span className="text-zinc-200">music.youtube.com</span> tab and
                    check &ldquo;Share tab audio&rdquo;.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {streaming ? (
                    <button
                      onClick={stopStreaming}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-500/20 px-4 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/30"
                    >
                      <Radio className="h-4 w-4" />
                      Stop Stream
                    </button>
                  ) : (
                    <button
                      onClick={startStreaming}
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-orange-400"
                    >
                      <Radio className="h-4 w-4" />
                      Stream YT Music Audio
                    </button>
                  )}
                  <button
                    onClick={() => socket.emit('queue:skip')}
                    disabled={room.queue.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-600 disabled:opacity-40"
                    title="Play next song in queue"
                  >
                    <SkipForward className="h-4 w-4" />
                    Next
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                    <Headphones className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">Listener Audio</h3>
                    <p className="text-xs text-zinc-400">
                      {hasRemoteAudio
                        ? 'Receiving live audio from host'
                        : 'Waiting for host to start streaming audio...'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {hasRemoteAudio && !audioUnlocked && (
                    <button
                      onClick={unlockAudio}
                      className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400"
                    >
                      Click to Listen
                    </button>
                  )}
                  <button
                    onClick={toggleMute}
                    className="rounded-lg border border-zinc-800 p-2 text-zinc-300 hover:bg-zinc-800"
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
              </div>
            )}
          </div>

          {/* Members */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-5">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">
              <Users className="h-4 w-4" />
              Bros in Room ({room.members.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {room.members.map((m) => (
                <div
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200"
                >
                  {m.isHost && <Crown className="h-3.5 w-3.5 text-orange-400" />}
                  <span>{m.name}</span>
                  {m.id === socket.id && <span className="text-xs text-zinc-500">(you)</span>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Search & Shared Queue */}
        <div className="space-y-6 lg:col-span-5">
          {/* Search / Paste Link */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Add to Queue
            </h3>
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search a song or paste YT Music link..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-orange-400 disabled:opacity-50"
              >
                {searching ? '...' : 'Find'}
              </button>
            </form>

            {results.length > 0 && (
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                {results.map((track) => (
                  <div
                    key={track.videoId}
                    className="flex items-center gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-2"
                  >
                    <img
                      src={track.thumbnail}
                      alt={track.title}
                      className="h-10 w-10 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{track.title}</p>
                      <p className="truncate text-xs text-zinc-400">
                        {track.artist} {track.duration ? `• ${track.duration}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => addToQueue(track)}
                      className="inline-flex items-center gap-1 rounded-lg bg-orange-500/15 px-2.5 py-1.5 text-xs font-semibold text-orange-400 hover:bg-orange-500 hover:text-black"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Queue
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Shared Queue */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141418] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                Up Next ({room.queue.length})
              </h3>
            </div>

            {room.queue.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">
                Queue is empty. Search a track above to add one!
              </p>
            ) : (
              <div className="space-y-2.5">
                {room.queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-2.5"
                  >
                    <span className="w-5 text-center text-xs font-mono text-zinc-500">
                      {idx + 1}
                    </span>
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="h-11 w-11 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{item.title}</p>
                      <p className="truncate text-xs text-zinc-400">
                        {item.artist} • <span className="text-orange-400/90">by {item.addedBy}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => socket.emit('queue:remove', { itemId: item.id })}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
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
    </div>
  );
}
