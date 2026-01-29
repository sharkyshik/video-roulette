const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Waiting queue: array of { socketId, interests }
let waitingQueue = [];

// Active pairs: Map<socketId, partnerSocketId>
const activePairs = new Map();

// User data: Map<socketId, { interests }>
const userData = new Map();

// Calculate matching score between two users
function getMatchScore(interests1, interests2) {
  if (!interests1 || !interests2) return { score: 0, common: [] };
  const set1 = new Set(interests1.map(i => i.toLowerCase().trim()));
  const set2 = new Set(interests2.map(i => i.toLowerCase().trim()));
  let score = 0;
  const common = [];
  for (const interest of set1) {
    if (set2.has(interest)) {
      score++;
      common.push(interest);
    }
  }
  return { score, common };
}

// Find best match for a user from waiting queue
function findBestMatch(socketId, interests) {
  if (waitingQueue.length === 0) return null;

  let bestMatch = null;
  let bestScore = -1;
  let bestIndex = -1;
  let bestCommon = [];

  for (let i = 0; i < waitingQueue.length; i++) {
    const waiting = waitingQueue[i];
    if (waiting.socketId === socketId) continue;

    const { score, common } = getMatchScore(interests, waiting.interests);

    if (score > bestScore) {
      bestScore = score;
      bestMatch = waiting;
      bestIndex = i;
      bestCommon = common;
    }
  }

  // If no interest match found, take the oldest waiting user (FIFO)
  if (bestMatch === null && waitingQueue.length > 0) {
    bestIndex = 0;
    bestMatch = waitingQueue[0];
    bestCommon = [];
  }

  if (bestMatch !== null) {
    waitingQueue.splice(bestIndex, 1);
    return { match: bestMatch, common: bestCommon };
  }

  return null;
}

// Remove user from waiting queue
function removeFromQueue(socketId) {
  waitingQueue = waitingQueue.filter(u => u.socketId !== socketId);
}

// Clean up user's connections
function cleanupUser(socketId) {
  const partnerId = activePairs.get(socketId);

  if (partnerId) {
    // Notify partner
    io.to(partnerId).emit('partner-disconnected');
    activePairs.delete(partnerId);
    activePairs.delete(socketId);
  }

  removeFromQueue(socketId);
  userData.delete(socketId);
}

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // User joins with interests
  socket.on('join', (interests) => {
    console.log(`User ${socket.id} joining with interests:`, interests);

    // Clean up any existing state
    cleanupUser(socket.id);

    // Store user data
    userData.set(socket.id, { interests });

    // Try to find a match
    const result = findBestMatch(socket.id, interests);

    if (result) {
      const { match, common } = result;

      // Pair the users
      activePairs.set(socket.id, match.socketId);
      activePairs.set(match.socketId, socket.id);

      // Notify both users - initiator creates offer
      socket.emit('matched', {
        isInitiator: true,
        commonInterests: common
      });
      io.to(match.socketId).emit('matched', {
        isInitiator: false,
        commonInterests: common
      });

      console.log(`Paired ${socket.id} with ${match.socketId}, common: ${common.join(', ')}`);
    } else {
      // Add to waiting queue
      waitingQueue.push({ socketId: socket.id, interests });
      socket.emit('waiting');
      console.log(`User ${socket.id} added to queue. Queue size: ${waitingQueue.length}`);
    }
  });

  // User wants to find a new partner
  socket.on('next', () => {
    console.log(`User ${socket.id} requested next partner`);

    const partnerId = activePairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('partner-disconnected');
      activePairs.delete(partnerId);
      activePairs.delete(socket.id);
    }

    removeFromQueue(socket.id);

    // Re-join with existing interests
    const data = userData.get(socket.id);
    const interests = data ? data.interests : [];

    const result = findBestMatch(socket.id, interests);

    if (result) {
      const { match, common } = result;

      activePairs.set(socket.id, match.socketId);
      activePairs.set(match.socketId, socket.id);

      socket.emit('matched', { isInitiator: true, commonInterests: common });
      io.to(match.socketId).emit('matched', { isInitiator: false, commonInterests: common });

      console.log(`Re-paired ${socket.id} with ${match.socketId}`);
    } else {
      waitingQueue.push({ socketId: socket.id, interests });
      socket.emit('waiting');
    }
  });

  // User stops chatting
  socket.on('stop', () => {
    console.log(`User ${socket.id} stopped`);
    cleanupUser(socket.id);
  });

  // WebRTC signaling: offer
  socket.on('offer', (offer) => {
    const partnerId = activePairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('offer', offer);
    }
  });

  // WebRTC signaling: answer
  socket.on('answer', (answer) => {
    const partnerId = activePairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('answer', answer);
    }
  });

  // WebRTC signaling: ICE candidate
  socket.on('ice-candidate', (candidate) => {
    const partnerId = activePairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('ice-candidate', candidate);
    }
  });

  // Text chat message
  socket.on('chat-message', (message) => {
    const partnerId = activePairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('chat-message', message);
    }
  });

  // User disconnected
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    cleanupUser(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Signaling server running on http://localhost:${PORT}`);
});
