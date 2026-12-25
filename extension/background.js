// BrozHub Background Script — bypasses music.youtube.com CSP
if (typeof importScripts === 'function') {
  importScripts('socket.io.min.js');
}

let socket = null;

function disconnect() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

function connect(serverUrl, roomCode) {
  disconnect();
  if (!roomCode) return;

  socket = io(serverUrl || 'http://localhost:3001', {
    transports: ['polling', 'websocket'],
  });

  socket.on('connect', () => {
    socket.emit('extension:connect', { roomId: roomCode }, (res) => {
      if (res?.ok) {
        console.log('[BrozHub] Connected to room', roomCode);
      } else {
        console.warn('[BrozHub] Room join failed:', res?.error);
      }
    });
  });

  socket.on('extension:play-track', (track) => {
    if (!track?.videoId) return;
    chrome.tabs.query({ url: 'https://music.youtube.com/*' }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.update(tabs[0].id, {
          url: `https://music.youtube.com/watch?v=${track.videoId}`,
        });
      }
    });
  });

  socket.on('extension:control', ({ action }) => {
    chrome.tabs.query({ url: 'https://music.youtube.com/*' }, (tabs) => {
      (tabs || []).forEach((tab) => {
        if (!tab?.id) return;
        try {
          chrome.tabs.sendMessage(tab.id, { type: 'CONTROL', action }, () => {
            void chrome.runtime.lastError;
          });
        } catch {
          // Ignore tabs without content script
        }
      });
    });
  });
}

// Receive Now Playing, Track Ended, and Auto-Connect events
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'AUTO_CONNECT' && msg.roomCode) {
    const serverUrl = msg.serverUrl || 'http://localhost:3001';
    const roomCode = String(msg.roomCode).trim().toUpperCase();
    chrome.storage.local.set({ serverUrl, roomCode, connected: true });
    connect(serverUrl, roomCode);
    return;
  }
  if (msg.type === 'AUTO_DISCONNECT') {
    chrome.storage.local.set({ connected: false });
    disconnect();
    return;
  }

  if (!socket || !socket.connected) return;
  if (msg.type === 'NOW_PLAYING' && msg.payload) {
    socket.emit('extension:now-playing', msg.payload);
  } else if (msg.type === 'TRACK_ENDED') {
    socket.emit('extension:track-ended');
  } else if (msg.type === 'SPECTRUM' && msg.bins) {
    socket.emit('extension:spectrum', msg.bins);
  }
});

// Auto-connect on startup if previously connected
chrome.storage.local.get(['serverUrl', 'roomCode', 'connected'], (data) => {
  if (data.connected && data.roomCode) {
    connect(data.serverUrl, data.roomCode);
  }
});

// React to popup Connect / Disconnect
chrome.storage.onChanged.addListener((changes) => {
  if (changes.connected || changes.roomCode || changes.serverUrl) {
    chrome.storage.local.get(['serverUrl', 'roomCode', 'connected'], (data) => {
      if (data.connected && data.roomCode) {
        connect(data.serverUrl, data.roomCode);
      } else {
        disconnect();
      }
    });
  }
});
