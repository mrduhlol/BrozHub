// Auto-detects the active BrozHub room on the web app and connects the extension automatically
window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data) return;

  if (event.data.type === 'BROZHUB_ROOM' && event.data.roomCode) {
    chrome.runtime
      .sendMessage({
        type: 'AUTO_CONNECT',
        roomCode: event.data.roomCode,
        serverUrl: event.data.serverUrl || 'http://localhost:3001',
      })
      .catch?.(() => {});
  } else if (event.data.type === 'BROZHUB_LEAVE') {
    chrome.runtime.sendMessage({ type: 'AUTO_DISCONNECT' }).catch?.(() => {});
  }
});
