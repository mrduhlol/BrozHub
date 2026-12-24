// BrozHub OBS-style YouTube Music Connector
(() => {
  let socket = null;
  let syncTimer = null;
  let lastTrackEndedSentFor = null;

  function getVideoId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('v') || '';
  }

  function readNowPlaying() {
    const video = document.querySelector('video');
    const meta = navigator.mediaSession?.metadata;

    const title =
      meta?.title ||
      document.querySelector('yt-formatted-string.title.style-scope.ytmusic-player-bar')
        ?.textContent?.trim() ||
      '';

    const artist =
      meta?.artist ||
      document.querySelector('.byline.style-scope.ytmusic-player-bar')?.textContent?.trim() ||
      'YouTube Music';

    const album = meta?.album || '';
    const artwork =
      meta?.artwork?.[meta.artwork.length - 1]?.src ||
      document.querySelector('img.image.style-scope.ytmusic-player-bar')?.src ||
      '';

    return {
      videoId: getVideoId(),
      title,
      artist,
      album,
      artwork,
      currentTime: video ? video.currentTime : 0,
      duration: video && Number.isFinite(video.duration) ? video.duration : 0,
      isPlaying: video ? !video.paused && !video.ended : false,
    };
  }

  function disconnect() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
    if (socket) {
      socket.disconnect();
      socket = null;
    }
  }

  function connect(serverUrl, roomCode) {
    disconnect();
    if (typeof io === 'undefined') {
      console.warn('[BrozHub] socket.io client not loaded');
      return;
    }

    socket = io(serverUrl, { transports: ['websocket', 'polling'] });

    socket.on('connect', () => {
      socket.emit('extension:connect', { roomId: roomCode }, (res) => {
        if (!res?.ok) {
          console.warn('[BrozHub] Failed to join room:', res?.error);
        } else {
          console.log('[BrozHub] Connected to room', roomCode);
        }
      });
    });

    // Server tells us to play the next queued song
    socket.on('extension:play-track', (track) => {
      if (track?.videoId) {
        window.location.href = `https://music.youtube.com/watch?v=${track.videoId}`;
      }
    });

    // Broadcast Now Playing + progress bar every 1 second
    syncTimer = setInterval(() => {
      if (!socket || !socket.connected) return;
      const payload = readNowPlaying();
      if (payload.title) {
        socket.emit('extension:now-playing', payload);
      }

      // Detect track end to trigger next queued song
      const video = document.querySelector('video');
      if (video && video.duration > 0 && video.currentTime >= video.duration - 0.8) {
        const key = `${payload.videoId}-${Math.floor(video.duration)}`;
        if (lastTrackEndedSentFor !== key) {
          lastTrackEndedSentFor = key;
          socket.emit('extension:track-ended');
        }
      }
    }, 1000);
  }

  // Auto-connect if previously enabled
  chrome.storage.local.get(['serverUrl', 'roomCode', 'connected'], (data) => {
    if (data.connected && data.roomCode) {
      connect(data.serverUrl || 'http://localhost:3001', data.roomCode);
    }
  });

  // React to popup Connect / Disconnect clicks
  chrome.storage.onChanged.addListener((changes) => {
    chrome.storage.local.get(['serverUrl', 'roomCode', 'connected'], (data) => {
      if (changes.connected || changes.roomCode || changes.serverUrl) {
        if (data.connected && data.roomCode) {
          connect(data.serverUrl || 'http://localhost:3001', data.roomCode);
        } else {
          disconnect();
        }
      }
    });
  });
})();
