# Video Roulette

A random video chat application where users can connect with strangers for audio/video communication, similar to Omegle.

## Features

- **Random Video Chat**: Connect with random strangers via WebRTC peer-to-peer video/audio
- **Interest-Based Matching**: Enter interests to be matched with users who share similar interests
- **Text Chat**: Send text messages alongside video chat
- **Next Button**: Skip current partner and find someone new
- **Modern UI**: Dark theme with responsive design

## Architecture

```
┌─────────────┐     WebSocket      ┌─────────────────┐
│   User A    │◄──────────────────►│  Signaling      │
│  (Browser)  │                    │  Server         │
└─────────────┘                    │  (Node.js +     │
       ▲                           │   Socket.io)    │
       │                           └─────────────────┘
       │ WebRTC (P2P)                      ▲
       │ Video/Audio                       │
       ▼                                   │
┌─────────────┐     WebSocket             │
│   User B    │◄──────────────────────────┘
│  (Browser)  │
└─────────────┘
```

## Setup

1. Install dependencies:
   ```bash
   cd server
   npm install
   ```

2. Start the server:
   ```bash
   npm start
   ```

3. Open `http://localhost:3000` in your browser

4. To test locally, open two browser tabs/windows to the same URL

## Usage

1. Enter your interests (optional, comma-separated) - e.g., "gaming, music, coding"
2. Click **Start** to begin searching for a partner
3. Once matched, you'll see your partner's video and can text chat
4. Click **Next** to skip and find a new partner
5. Click **Stop** to end the session

## Technology Stack

- **Backend**: Node.js + Express + Socket.io
- **Frontend**: Vanilla HTML/CSS/JavaScript
- **WebRTC**: Native browser APIs for peer-to-peer video/audio
- **STUN**: Google's public STUN servers for NAT traversal

## How Interest Matching Works

1. Users join with an array of interests
2. Server checks waiting queue for users with matching interests
3. Each potential match is scored: +1 for each common interest
4. If matches found: pair with highest scoring user
5. If no matches: pair with oldest waiting user (FIFO)
6. Both users are notified of their common interests

## File Structure

```
roulette/
├── server/
│   ├── index.js          # Express + Socket.io signaling server
│   └── package.json      # Node.js dependencies
├── public/
│   ├── index.html        # Main page UI
│   ├── style.css         # Dark theme styling
│   └── app.js            # WebRTC + Socket.io client
└── README.md
```

## Notes

- WebRTC requires HTTPS in production (localhost works for testing)
- For production, consider adding TURN servers for better NAT traversal
- Camera and microphone permissions are required
