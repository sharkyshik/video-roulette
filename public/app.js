// DOM Elements
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const remotePlaceholder = document.getElementById('remotePlaceholder');
const statusEl = document.getElementById('status');
const commonInterestsEl = document.getElementById('commonInterests');
const chatMessages = document.getElementById('chatMessages');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const interestsInput = document.getElementById('interests');
const startBtn = document.getElementById('startBtn');
const nextBtn = document.getElementById('nextBtn');
const stopBtn = document.getElementById('stopBtn');

// WebRTC configuration
const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ]
};

// State
let socket = null;
let peerConnection = null;
let localStream = null;
let isConnected = false;

// Initialize Socket.io connection
function initSocket() {
  socket = io();

  socket.on('connect', () => {
    console.log('Connected to signaling server');
  });

  socket.on('waiting', () => {
    updateStatus('waiting', 'Waiting for partner...');
    addSystemMessage('Looking for someone to chat with...');
  });

  socket.on('matched', async ({ isInitiator, commonInterests }) => {
    console.log('Matched! Initiator:', isInitiator, 'Common:', commonInterests);
    updateStatus('connected', 'Connected!');

    if (commonInterests && commonInterests.length > 0) {
      commonInterestsEl.textContent = `Common: ${commonInterests.join(', ')}`;
      addSystemMessage(`You both like: ${commonInterests.join(', ')}`);
    } else {
      commonInterestsEl.textContent = '';
      addSystemMessage('Connected with a stranger!');
    }

    enableChat(true);

    // Create peer connection and start WebRTC
    await createPeerConnection();

    if (isInitiator) {
      await createOffer();
    }
  });

  socket.on('offer', async (offer) => {
    console.log('Received offer');
    if (!peerConnection) {
      await createPeerConnection();
    }
    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    await createAnswer();
  });

  socket.on('answer', async (answer) => {
    console.log('Received answer');
    await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  });

  socket.on('ice-candidate', async (candidate) => {
    console.log('Received ICE candidate');
    if (peerConnection && candidate) {
      try {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.error('Error adding ICE candidate:', e);
      }
    }
  });

  socket.on('chat-message', (message) => {
    addMessage(message, 'received');
  });

  socket.on('partner-disconnected', () => {
    console.log('Partner disconnected');
    addSystemMessage('Partner disconnected');
    cleanupConnection();
    updateStatus('disconnected', 'Partner left');
    enableChat(false);
    remotePlaceholder.classList.remove('hidden');
  });

  socket.on('disconnect', () => {
    console.log('Disconnected from server');
    updateStatus('disconnected', 'Disconnected');
    cleanupConnection();
    enableChat(false);
  });
}

// Get user media (camera + microphone)
async function getLocalStream() {
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });
    localVideo.srcObject = localStream;
    return true;
  } catch (err) {
    console.error('Error accessing media devices:', err);
    addSystemMessage('Error: Could not access camera/microphone');
    return false;
  }
}

// Create WebRTC peer connection
async function createPeerConnection() {
  peerConnection = new RTCPeerConnection(rtcConfig);

  // Add local tracks to connection
  if (localStream) {
    localStream.getTracks().forEach(track => {
      peerConnection.addTrack(track, localStream);
    });
  }

  // Handle incoming tracks
  peerConnection.ontrack = (event) => {
    console.log('Received remote track');
    remoteVideo.srcObject = event.streams[0];
    remotePlaceholder.classList.add('hidden');
  };

  // Handle ICE candidates
  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('ice-candidate', event.candidate);
    }
  };

  // Handle connection state changes
  peerConnection.onconnectionstatechange = () => {
    console.log('Connection state:', peerConnection.connectionState);
    if (peerConnection.connectionState === 'connected') {
      isConnected = true;
    } else if (peerConnection.connectionState === 'disconnected' ||
               peerConnection.connectionState === 'failed') {
      isConnected = false;
    }
  };

  peerConnection.oniceconnectionstatechange = () => {
    console.log('ICE connection state:', peerConnection.iceConnectionState);
  };
}

// Create and send SDP offer
async function createOffer() {
  try {
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    socket.emit('offer', offer);
    console.log('Sent offer');
  } catch (err) {
    console.error('Error creating offer:', err);
  }
}

// Create and send SDP answer
async function createAnswer() {
  try {
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);
    socket.emit('answer', answer);
    console.log('Sent answer');
  } catch (err) {
    console.error('Error creating answer:', err);
  }
}

// Cleanup peer connection
function cleanupConnection() {
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  remoteVideo.srcObject = null;
  isConnected = false;
  commonInterestsEl.textContent = '';
}

// Update status display
function updateStatus(type, text) {
  statusEl.textContent = text;
  statusEl.className = `status ${type}`;
}

// Enable/disable chat
function enableChat(enabled) {
  chatInput.disabled = !enabled;
  sendBtn.disabled = !enabled;
  nextBtn.disabled = !enabled;
}

// Add message to chat
function addMessage(text, type) {
  const msgEl = document.createElement('div');
  msgEl.className = `message ${type}`;
  msgEl.textContent = text;
  chatMessages.appendChild(msgEl);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Add system message
function addSystemMessage(text) {
  addMessage(text, 'system');
}

// Clear chat
function clearChat() {
  chatMessages.innerHTML = '';
}

// Parse interests from input
function getInterests() {
  const value = interestsInput.value.trim();
  if (!value) return [];
  return value.split(',').map(i => i.trim()).filter(i => i.length > 0);
}

// Event Listeners

startBtn.addEventListener('click', async () => {
  // Get camera/mic access first
  const hasMedia = await getLocalStream();
  if (!hasMedia) return;

  // Initialize socket if not already
  if (!socket) {
    initSocket();
  }

  // Clear previous chat
  clearChat();

  // Get interests and join
  const interests = getInterests();
  socket.emit('join', interests);

  // Update UI
  startBtn.disabled = true;
  stopBtn.disabled = false;
  interestsInput.disabled = true;
});

nextBtn.addEventListener('click', () => {
  clearChat();
  cleanupConnection();
  remotePlaceholder.classList.remove('hidden');
  enableChat(false);
  updateStatus('waiting', 'Finding new partner...');
  socket.emit('next');
});

stopBtn.addEventListener('click', () => {
  socket.emit('stop');
  cleanupConnection();

  // Stop local media
  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;
    localVideo.srcObject = null;
  }

  // Reset UI
  clearChat();
  remotePlaceholder.classList.remove('hidden');
  updateStatus('disconnected', 'Disconnected');
  enableChat(false);
  startBtn.disabled = false;
  stopBtn.disabled = true;
  nextBtn.disabled = true;
  interestsInput.disabled = false;
});

// Send chat message
function sendMessage() {
  const text = chatInput.value.trim();
  if (!text) return;

  socket.emit('chat-message', text);
  addMessage(text, 'sent');
  chatInput.value = '';
}

sendBtn.addEventListener('click', sendMessage);

chatInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    sendMessage();
  }
});

// Initial state
updateStatus('disconnected', 'Click Start to begin');
