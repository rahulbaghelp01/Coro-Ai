
import { socket } from './socket'

export function createPeerConnection(
  chatId: string,
  targetUserId: string,
) {
  const peer = new RTCPeerConnection({
    iceServers: [
      {
        urls: 'stun:stun.l.google.com:19302',
      },
    ],
  })

  peer.onicecandidate = (event) => {
    if (!event.candidate) return

    socket.emit('call:signal', {
      chatId,
      to: targetUserId,
      signal: {
        type: 'ice-candidate',
        candidate: event.candidate,
      },
    })
  }

  return peer
}

export async function getLocalStream() {
  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: true,
  })
}

export function addLocalTracks(
  peer: RTCPeerConnection,
  stream: MediaStream,
) {
  stream.getTracks().forEach((track) => {
    peer.addTrack(track, stream)
  })
}
