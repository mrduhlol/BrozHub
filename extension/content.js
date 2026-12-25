// BrozHub Content Script on music.youtube.com
(() => {
  let lastTrackEndedKey = null;
  let audioCtx = null;
  let analyser = null;
  let attachedVideo = null;
  const freqData = new Uint8Array(64);

  function getVideoId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('v') || '';
  }

  function attachAnalyser(video) {
    if (!video || attachedVideo === video) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const source = audioCtx.createMediaElementSource(video);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      attachedVideo = video;
      audioCtx.resume().catch(() => {});
    } catch {
      // Already attached or restricted
    }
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

  // Send Now Playing + Track Ended every 1s
  setInterval(() => {
    const video = document.querySelector('video');
    if (video && !video.paused) {
      attachAnalyser(video);
      if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
    }

    const payload = readNowPlaying();
    if (payload.title) {
      chrome.runtime.sendMessage({ type: 'NOW_PLAYING', payload }).catch?.(() => {});
    }

    if (video && video.duration > 0 && video.currentTime >= video.duration - 0.8) {
      const key = `${payload.videoId}-${Math.floor(video.duration)}`;
      if (lastTrackEndedKey !== key) {
        lastTrackEndedKey = key;
        chrome.runtime.sendMessage({ type: 'TRACK_ENDED' }).catch?.(() => {});
      }
    }
  }, 1000);

  // Stream real live FFT spectrum bins at ~16fps when playing
  setInterval(() => {
    const video = document.querySelector('video');
    if (!analyser || !video || video.paused || video.ended) return;
    analyser.getByteFrequencyData(freqData);
    if (freqData.some((v) => v > 2)) {
      chrome.runtime
        .sendMessage({ type: 'SPECTRUM', bins: Array.from(freqData) })
        .catch?.(() => {});
    }
  }, 60);

  // Handle remote Previous / Play-Pause / Next commands from BrozHub room
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== 'CONTROL') return;
    const video = document.querySelector('video');

    if (msg.action === 'toggle') {
      if (video) {
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else {
        const btn =
          document.querySelector('#play-pause-button') ||
          document.querySelector('ytmusic-player-bar button[aria-label="Play"], ytmusic-player-bar button[aria-label="Pause"]');
        if (btn) btn.click();
      }
    } else if (msg.action === 'next') {
      const btn =
        document.querySelector('ytmusic-player-bar .next-button') ||
        document.querySelector('ytmusic-player-bar button[aria-label*="Next"]') ||
        document.querySelector('.next-button');
      if (btn) btn.click();
    } else if (msg.action === 'prev') {
      const btn =
        document.querySelector('ytmusic-player-bar .previous-button') ||
        document.querySelector('ytmusic-player-bar button[aria-label*="Previous"]') ||
        document.querySelector('.previous-button');
      if (btn) btn.click();
    }

    // Immediately broadcast updated state back to room
    setTimeout(() => {
      const payload = readNowPlaying();
      if (payload.title) {
        chrome.runtime.sendMessage({ type: 'NOW_PLAYING', payload }, () => {
          void chrome.runtime.lastError;
        });
      }
    }, 150);
  });
})();
