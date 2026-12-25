const serverUrlInput = document.getElementById('serverUrl');
const roomCodeInput = document.getElementById('roomCode');
const pasteBtn = document.getElementById('pasteBtn');
const connectBtn = document.getElementById('connectBtn');
const disconnectBtn = document.getElementById('disconnectBtn');
const statusEl = document.getElementById('status');

async function autoFetchLatestRoom(serverUrl) {
  try {
    const res = await fetch(`${serverUrl.replace(/\/$/, '')}/api/latest-room`, {
      cache: 'no-store',
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.roomId) {
      roomCodeInput.value = data.roomId;
      chrome.storage.local.set({ serverUrl, roomCode: data.roomId, connected: true });
      statusEl.textContent = `AUTO-CONNECTED TO ${data.roomId}`;
      statusEl.className = 'status ok';
      disconnectBtn.style.display = 'block';
    }
  } catch {
    // Server offline or unreachable
  }
}

chrome.storage.local.get(['serverUrl', 'roomCode', 'connected'], (data) => {
  const url = data.serverUrl || 'http://localhost:3001';
  serverUrlInput.value = url;
  if (data.roomCode) roomCodeInput.value = data.roomCode;
  if (data.connected && data.roomCode) {
    statusEl.textContent = `CONNECTED TO ${data.roomCode}`;
    statusEl.className = 'status ok';
    disconnectBtn.style.display = 'block';
  }
  // Always check server for the latest active room
  autoFetchLatestRoom(url);
});

pasteBtn.addEventListener('click', async () => {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    const match = text.match(/room=([A-Za-z0-9]{4,8})/i);
    const code = (match ? match[1] : text).replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
    if (code) {
      roomCodeInput.value = code;
      statusEl.textContent = `PASTED ${code}`;
      statusEl.className = 'status ok';
    }
  } catch {
    statusEl.textContent = 'CLIPBOARD BLOCKED — PRESS CTRL+V';
    statusEl.className = 'status err';
    roomCodeInput.focus();
  }
});

connectBtn.addEventListener('click', () => {
  const serverUrl = serverUrlInput.value.trim() || 'http://localhost:3001';
  const roomCode = roomCodeInput.value.trim().toUpperCase();

  if (!roomCode) {
    statusEl.textContent = 'ENTER A ROOM CODE FIRST';
    statusEl.className = 'status err';
    return;
  }

  chrome.storage.local.set({ serverUrl, roomCode, connected: true }, () => {
    statusEl.textContent = `CONNECTED TO ${roomCode}`;
    statusEl.className = 'status ok';
    disconnectBtn.style.display = 'block';
  });
});

disconnectBtn.addEventListener('click', () => {
  chrome.storage.local.set({ connected: false }, () => {
    statusEl.textContent = 'DISCONNECTED';
    statusEl.className = 'status';
    disconnectBtn.style.display = 'none';
  });
});
