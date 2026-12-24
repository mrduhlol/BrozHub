const serverUrlInput = document.getElementById('serverUrl');
const roomCodeInput = document.getElementById('roomCode');
const connectBtn = document.getElementById('connectBtn');
const disconnectBtn = document.getElementById('disconnectBtn');
const statusEl = document.getElementById('status');

chrome.storage.local.get(['serverUrl', 'roomCode', 'connected'], (data) => {
  if (data.serverUrl) serverUrlInput.value = data.serverUrl;
  if (data.roomCode) roomCodeInput.value = data.roomCode;
  if (data.connected) {
    statusEl.textContent = `Connected to room ${data.roomCode}`;
    statusEl.className = 'status ok';
    disconnectBtn.style.display = 'block';
  }
});

connectBtn.addEventListener('click', () => {
  const serverUrl = serverUrlInput.value.trim() || 'http://localhost:3001';
  const roomCode = roomCodeInput.value.trim().toUpperCase();

  if (!roomCode) {
    statusEl.textContent = 'Enter a room code first';
    statusEl.className = 'status err';
    return;
  }

  chrome.storage.local.set({ serverUrl, roomCode, connected: true }, () => {
    statusEl.textContent = `Connecting to ${roomCode}...`;
    statusEl.className = 'status ok';
    disconnectBtn.style.display = 'block';
  });
});

disconnectBtn.addEventListener('click', () => {
  chrome.storage.local.set({ connected: false }, () => {
    statusEl.textContent = 'Disconnected';
    statusEl.className = 'status';
    disconnectBtn.style.display = 'none';
  });
});
