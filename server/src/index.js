import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';

const PORT = process.env.PORT || 3001;
const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

/**
 * In-memory room store:
 * rooms.get(roomId) = {
 *   id: string,
 *   hostSocketId: string | null,
 *   extensionSocketId: string | null,
 *   isStreamingAudio: boolean,
 *   members: Map<socketId, { id, name, isHost }>,
 *   nowPlaying: {
 *     videoId, title, artist, album, artwork,
 *     currentTime, duration, isPlaying, updatedAt
 *   } | null,
 *   queue: Array<{ id, videoId, title, artist, thumbnail, duration, addedBy }>
 * }
 */
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function serializeRoom(room) {
  return {
    id: room.id,
    hostSocketId: room.hostSocketId,
    extensionConnected: Boolean(room.extensionSocketId),
    isStreamingAudio: room.isStreamingAudio,
    members: Array.from(room.members.values()),
    nowPlaying: room.nowPlaying,
    queue: room.queue,
  };
}

function broadcastRoom(room) {
  io.to(room.id).emit('room:state', serializeRoom(room));
}

function extractVideoId(input) {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      return url.pathname.slice(1, 12);
    }
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
  } catch {
    // Not a URL
  }
  return null;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// Returns the most recently active room code for extension auto-fetch
app.get('/api/latest-room', (_req, res) => {
  const keys = Array.from(rooms.keys());
  const latest = keys.length > 0 ? keys[keys.length - 1] : null;
  res.json({ roomId: latest });
});

// Search YouTube or resolve a YouTube / YouTube Music URL (no API key required)
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ results: [] });

  // 1. Check if it's a direct YouTube / YT Music link
  const directId = extractVideoId(q);
  if (directId) {
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${directId}&format=json`
      );
      if (oembedRes.ok) {
        const data = await oembedRes.json();
        return res.json({
          results: [
            {
              videoId: directId,
              title: data.title || 'Unknown Track',
              artist: data.author_name || 'YouTube Music',
              thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
              duration: '',
            },
          ],
        });
      }
    } catch {
      // Fallback below
    }
    return res.json({
      results: [
        {
          videoId: directId,
          title: `YouTube Track (${directId})`,
          artist: 'YouTube Music',
          thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
          duration: '',
        },
      ],
    });
  }

  // 2. Scrape YouTube search results page for ytInitialData
  try {
    const ytRes = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(q + ' song')}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      }
    );
    const html = await ytRes.text();
    const match = html.match(/var ytInitialData = ({.+?});<\/script>/);
    if (!match) return res.json({ results: [] });

    const data = JSON.parse(match[1]);
    const contents =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || [];

    const results = [];
    for (const section of contents) {
      const items = section?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const v = item?.videoRenderer;
        if (!v || !v.videoId) continue;
        results.push({
          videoId: v.videoId,
          title: v.title?.runs?.map((r) => r.text).join('') || 'Unknown',
          artist: v.ownerText?.runs?.map((r) => r.text).join('') || 'YouTube',
          thumbnail:
            v.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
            `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          duration: v.lengthText?.simpleText || '',
        });
        if (results.length >= 8) break;
      }
      if (results.length >= 8) break;
    }

    return res.json({ results });
  } catch (err) {
    console.error('Search error:', err.message);
    return res.status(500).json({ error: 'Search failed', results: [] });
  }
});

// Socket.IO realtime room & WebRTC signaling
io.on('connection', (socket) => {
  let currentRoomId = null;
  let isExtension = false;

  socket.on('room:create', ({ name }, cb) => {
    let code = generateRoomCode();
    while (rooms.has(code)) code = generateRoomCode();

    const room = {
      id: code,
      hostSocketId: socket.id,
      extensionSocketId: null,
      isStreamingAudio: false,
      members: new Map(),
      nowPlaying: null,
      queue: [],
    };
    room.members.set(socket.id, {
      id: socket.id,
      name: (name || 'Host').trim().slice(0, 24),
      isHost: true,
    });

    rooms.set(code, room);
    currentRoomId = code;
    socket.join(code);

    cb?.({ ok: true, room: serializeRoom(room) });
    broadcastRoom(room);
  });

  socket.on('room:join', ({ roomId, name }, cb) => {
    const code = String(roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      return cb?.({ ok: false, error: 'Room not found. Check the code and try again.' });
    }

    currentRoomId = code;
    socket.join(code);
    room.members.set(socket.id, {
      id: socket.id,
      name: (name || 'Bro').trim().slice(0, 24),
      isHost: room.hostSocketId === socket.id,
    });

    cb?.({ ok: true, room: serializeRoom(room) });
    broadcastRoom(room);

    // If host is already streaming audio, tell host to initiate WebRTC offer to this new listener
    if (room.isStreamingAudio && room.hostSocketId && room.hostSocketId !== socket.id) {
      io.to(room.hostSocketId).emit('webrtc:listener-joined', { listenerId: socket.id });
    }
  });

  // Chrome Extension connects to a room
  socket.on('extension:connect', ({ roomId }, cb) => {
    const code = String(roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      return cb?.({ ok: false, error: 'Room not found' });
    }

    isExtension = true;
    currentRoomId = code;
    room.extensionSocketId = socket.id;
    socket.join(code);

    cb?.({ ok: true, roomId: code });
    broadcastRoom(room);
  });

  // Extension sends Now Playing + progress bar updates
  socket.on('extension:now-playing', (payload) => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    room.nowPlaying = {
      videoId: payload.videoId || '',
      title: payload.title || 'Unknown Track',
      artist: payload.artist || 'YouTube Music',
      album: payload.album || '',
      artwork: payload.artwork || '',
      currentTime: Number(payload.currentTime) || 0,
      duration: Number(payload.duration) || 0,
      isPlaying: Boolean(payload.isPlaying),
      updatedAt: Date.now(),
    };

    io.to(room.id).emit('room:now-playing', room.nowPlaying);
  });

  // Extension streams real FFT spectrum bins for the room visualizer
  socket.on('extension:spectrum', (bins) => {
    if (!currentRoomId || !Array.isArray(bins)) return;
    io.to(currentRoomId).emit('room:spectrum', bins);
  });

  // Extension notifies that the current track finished -> pop next from queue
  socket.on('extension:track-ended', () => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room || room.queue.length === 0) return;

    const nextTrack = room.queue.shift();
    broadcastRoom(room);
    if (room.extensionSocketId) {
      io.to(room.extensionSocketId).emit('extension:play-track', nextTrack);
    }
  });

  // Shared Queue actions
  socket.on('queue:add', ({ track }) => {
    if (!currentRoomId || !track?.videoId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    const member = room.members.get(socket.id);
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      videoId: track.videoId,
      title: track.title || 'Unknown Track',
      artist: track.artist || 'YouTube Music',
      thumbnail: track.thumbnail || `https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`,
      duration: track.duration || '',
      addedBy: member?.name || 'Bro',
    };

    room.queue.push(item);
    broadcastRoom(room);
  });

  socket.on('queue:remove', ({ itemId }) => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    room.queue = room.queue.filter((item) => item.id !== itemId);
    broadcastRoom(room);
  });

  socket.on('queue:skip', () => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room || room.queue.length === 0) return;

    const nextTrack = room.queue.shift();
    broadcastRoom(room);
    if (room.extensionSocketId) {
      io.to(room.extensionSocketId).emit('extension:play-track', nextTrack);
    }
  });

  // Remote playback controls (Previous / Play-Pause / Next) -> forwarded to YT Music extension
  socket.on('room:control', ({ action }) => {
    if (!currentRoomId || !action) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    if (action === 'next' && room.queue.length > 0) {
      const nextTrack = room.queue.shift();
      broadcastRoom(room);
      if (room.extensionSocketId) {
        io.to(room.extensionSocketId).emit('extension:play-track', nextTrack);
      }
      return;
    }

    if (room.extensionSocketId) {
      io.to(room.extensionSocketId).emit('extension:control', { action });
    }
  });

  // Host toggles live audio stream
  socket.on('host:stream-started', () => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room || room.hostSocketId !== socket.id) return;

    room.isStreamingAudio = true;
    broadcastRoom(room);

    // Ask host to send WebRTC offers to all existing listeners
    for (const memberId of room.members.keys()) {
      if (memberId !== socket.id) {
        io.to(socket.id).emit('webrtc:listener-joined', { listenerId: memberId });
      }
    }
  });

  socket.on('host:stream-stopped', () => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room || room.hostSocketId !== socket.id) return;

    room.isStreamingAudio = false;
    broadcastRoom(room);
    io.to(room.id).emit('webrtc:stream-ended');
  });

  // WebRTC Signaling (Host <-> Listeners)
  socket.on('webrtc:offer', ({ targetId, sdp }) => {
    io.to(targetId).emit('webrtc:offer', { fromId: socket.id, sdp });
  });

  socket.on('webrtc:answer', ({ targetId, sdp }) => {
    io.to(targetId).emit('webrtc:answer', { fromId: socket.id, sdp });
  });

  socket.on('webrtc:ice-candidate', ({ targetId, candidate }) => {
    io.to(targetId).emit('webrtc:ice-candidate', { fromId: socket.id, candidate });
  });

  socket.on('disconnect', () => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    if (isExtension && room.extensionSocketId === socket.id) {
      room.extensionSocketId = null;
      broadcastRoom(room);
      return;
    }

    room.members.delete(socket.id);

    if (room.hostSocketId === socket.id) {
      room.isStreamingAudio = false;
      io.to(room.id).emit('webrtc:stream-ended');
      // Promote next member to host if anyone remains
      const nextMember = room.members.values().next().value;
      if (nextMember) {
        room.hostSocketId = nextMember.id;
        nextMember.isHost = true;
      } else {
        rooms.delete(room.id);
        return;
      }
    }

    if (room.members.size === 0) {
      rooms.delete(room.id);
    } else {
      broadcastRoom(room);
    }
  });
});

server.listen(PORT, () => {
  console.log(`BrozHub server running on http://localhost:${PORT}`);
});
