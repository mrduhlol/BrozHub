# BrozHub

Listen to YouTube Music together with your bros. One host connects their YouTube Music (via the Chrome Extension + live tab audio stream), and everyone in the room sees the live **Now Playing** card, progress bar, hears the live audio, and adds songs to the shared queue.

## Project Structure

- `server/` — Node.js + Express + Socket.IO server (rooms, shared queue, Now Playing sync, WebRTC signaling, YouTube search)
- `web/` — React + Vite + Tailwind CSS web app
- `extension/` — Chrome Extension (Manifest V3) that connects `music.youtube.com` to your BrozHub room

## Quick Start

### 1. Start the Server
```bash
cd server
npm install
npm run dev
```
Runs on `http://localhost:3001`.

### 2. Start the Web App
```bash
cd web
npm install
npm run dev
```
Runs on `http://localhost:5173`.

### 3. Load the Chrome Extension (Host Only)
1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select the `extension/` folder
4. Open [music.youtube.com](https://music.youtube.com)
5. Create a room on BrozHub, copy the Room Code, click the **BrozHub** extension icon, and click **Connect**
6. Click **Stream YT Music Audio** in the BrozHub room and select your `music.youtube.com` tab (make sure **Share tab audio** is checked)

Now share the room link with your bros!
