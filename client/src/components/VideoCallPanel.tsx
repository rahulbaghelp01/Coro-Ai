
import { useCallback, useEffect, useRef, useState } from 'react'
import { socket } from '../lib/socket'
import {
  createPeerConnection,
  getLocalStream,
  addLocalTracks,
} from '../lib/peerConnection'
import { useUserId } from '../hooks/useUserId'

type VideoPanelProps = {
  chatId: string | null
}

type Participant = {
  userId: string
  name: string
  micOn: boolean
  cameraOn: boolean
}

type Ack = {
  ok: boolean
  participants?: Participant[]
  error?: string
}

type Signal = {
  type: 'offer' | 'answer' | 'ice-candidate'
  sdp?: RTCSessionDescriptionInit
  candidate?: RTCIceCandidateInit
}

type RemoteStream = {
  userId: string
  stream: MediaStream
}

export default function VideoPanel({ chatId }: VideoPanelProps) {
  const userId = useUserId()

  const localVideoRef = useRef<HTMLVideoElement>(null)
  const localStreamRef = useRef<MediaStream | null>(null)

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const joinedRef = useRef(false)

  const [participants, setParticipants] = useState<Participant[]>([])
  const [remoteStreams, setRemoteStreams] = useState<RemoteStream[]>([])

  const [joined, setJoined] = useState(false)
  const [micOn, setMicOn] = useState(true)
  const [cameraOn, setCameraOn] = useState(true)
  const [error, setError] = useState('')

  // Display local camera
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current
    }
  }, [joined])

  // Create a peer connection for one participant
  const getPeer = useCallback(
    (targetUserId: string) => {
      if (!chatId) throw new Error('No chat selected')

      const existing = peersRef.current.get(targetUserId)
      if (existing) return existing

      const peer = createPeerConnection(chatId, targetUserId)

      const localStream = localStreamRef.current

      if (localStream) {
        addLocalTracks(peer, localStream)
      }

      peer.ontrack = (event) => {
        const stream = event.streams[0]
        if (!stream) return

        setRemoteStreams((prev) => {
          const existingStream = prev.find(
            (item) => item.userId === targetUserId,
          )

          if (existingStream) {
            return prev.map((item) =>
              item.userId === targetUserId
                ? { ...item, stream }
                : item,
            )
          }

          return [...prev, { userId: targetUserId, stream }]
        })
      }

      peer.onconnectionstatechange = () => {
        if (
          peer.connectionState === 'failed' ||
          peer.connectionState === 'closed'
        ) {
          setRemoteStreams((prev) =>
            prev.filter((item) => item.userId !== targetUserId),
          )
        }
      }

      peersRef.current.set(targetUserId, peer)

      return peer
    },
    [chatId],
  )

  // Create and send an offer
  const createOffer = useCallback(
    async (targetUserId: string) => {
      const peer = getPeer(targetUserId)

      if (peer.signalingState !== 'stable') return

      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)

      socket.emit('call:signal', {
        chatId,
        to: targetUserId,
        signal: {
          type: 'offer',
          sdp: peer.localDescription,
        },
      })
    },
    [chatId, getPeer],
  )

  // Start the call
  async function joinCall() {
    if (!chatId || joinedRef.current) return

    try {
      setError('')

      const stream = await getLocalStream()

      localStreamRef.current = stream

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream
      }

      socket.emit(
        'call:join',
        {
          chatId,
          micOn: true,
          cameraOn: true,
        },
        async (res: Ack) => {
          if (!res.ok) {
            stream.getTracks().forEach((track) => track.stop())
            localStreamRef.current = null
            setError(res.error ?? 'Could not join call')
            return
          }

          joinedRef.current = true
          setJoined(true)

          const existingParticipants = res.participants ?? []

          setParticipants(existingParticipants)

          // Create connections with existing participants
          for (const participant of existingParticipants) {
            getPeer(participant.userId)

            // Only one participant creates the offer
            if (
              userId &&
              userId.localeCompare(participant.userId) < 0
            ) {
              await createOffer(participant.userId)
            }
          }
        },
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not access camera or microphone',
      )
    }
  }

  // Handle incoming WebRTC signals
  useEffect(() => {
    if (!chatId || !userId) return

    async function onSignal(payload: {
      from: string
      signal: Signal
    }) {
      try {
        const { from, signal } = payload

        const peer = getPeer(from)

        if (signal.type === 'offer' && signal.sdp) {
          await peer.setRemoteDescription(signal.sdp)

          const answer = await peer.createAnswer()
          await peer.setLocalDescription(answer)

          socket.emit('call:signal', {
            chatId,
            to: from,
            signal: {
              type: 'answer',
              sdp: peer.localDescription,
            },
          })
        }

        if (signal.type === 'answer' && signal.sdp) {
          await peer.setRemoteDescription(signal.sdp)
        }

        if (signal.type === 'ice-candidate' && signal.candidate) {
          await peer.addIceCandidate(signal.candidate)
        }
      } catch (err) {
        console.error('WebRTC signaling error:', err)
      }
    }

    function onUserJoined(payload: {
      chatId: string
      participant: Participant
    }) {
      if (payload.chatId !== chatId) return

      const participant = payload.participant

      setParticipants((prev) =>
        prev.some((p) => p.userId === participant.userId)
          ? prev
          : [...prev, participant],
      )

      if (
        joinedRef.current &&
        userId &&
        userId.localeCompare(participant.userId) < 0
      ) {
        createOffer(participant.userId).catch(console.error)
      }
    }

    function onUserLeft(payload: {
      chatId: string
      userId: string
    }) {
      if (payload.chatId !== chatId) return

      const peer = peersRef.current.get(payload.userId)

      peer?.close()
      peersRef.current.delete(payload.userId)

      setParticipants((prev) =>
        prev.filter((p) => p.userId !== payload.userId),
      )

      setRemoteStreams((prev) =>
        prev.filter((item) => item.userId !== payload.userId),
      )
    }

    function onMediaState(payload: {
      userId: string
      micOn: boolean
      cameraOn: boolean
    }) {
      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === payload.userId
            ? {
                ...p,
                micOn: payload.micOn,
                cameraOn: payload.cameraOn,
              }
            : p,
        ),
      )
    }

    socket.on('call:signal', onSignal)
    socket.on('call:user-joined', onUserJoined)
    socket.on('call:user-left', onUserLeft)
    socket.on('call:media-state', onMediaState)

    return () => {
      socket.off('call:signal', onSignal)
      socket.off('call:user-joined', onUserJoined)
      socket.off('call:user-left', onUserLeft)
      socket.off('call:media-state', onMediaState)
    }
  }, [chatId, userId, getPeer, createOffer])

  // Leave the call
  function leaveCall() {
    if (!joinedRef.current || !chatId) return

    joinedRef.current = false
    setJoined(false)

    socket.emit('call:leave', chatId)

    peersRef.current.forEach((peer) => peer.close())
    peersRef.current.clear()

    localStreamRef.current?.getTracks().forEach((track) => {
      track.stop()
    })

    localStreamRef.current = null

    setRemoteStreams([])
    setParticipants([])
  }

  // Toggle microphone
  function toggleMic() {
    const next = !micOn
    setMicOn(next)

    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next
    })

    if (chatId) {
      socket.emit('call:media-state', {
        chatId,
        micOn: next,
        cameraOn,
      })
    }
  }

  // Toggle camera
  function toggleCamera() {
    const next = !cameraOn
    setCameraOn(next)

    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next
    })

    if (chatId) {
      socket.emit('call:media-state', {
        chatId,
        micOn,
        cameraOn: next,
      })
    }
  }

  // Cleanup when changing chats or unmounting
  useEffect(() => {
    return () => {
      if (joinedRef.current && chatId) {
        socket.emit('call:leave', chatId)
      }

      joinedRef.current = false

      peersRef.current.forEach((peer) => peer.close())
      peersRef.current.clear()

      localStreamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })

      localStreamRef.current = null
    }
  }, [chatId])

  if (!chatId) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl bg-gray-950 text-gray-400">
        Select a chat to start a call
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl bg-gray-950 p-3 text-white">
      {/* Video grid */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2">
        {/* Local video */}
        <div className="relative min-h-40 overflow-hidden rounded-xl bg-gray-900">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="h-full w-full object-cover"
          />

          <span className="absolute bottom-3 left-3 rounded-lg bg-black/50 px-3 py-1 text-sm">
            You
          </span>
        </div>

        {/* Remote videos */}
        {remoteStreams.map(({ userId: remoteUserId, stream }) => (
          <RemoteVideo
            key={remoteUserId}
            userId={remoteUserId}
            stream={stream}
            name={
              participants.find((p) => p.userId === remoteUserId)?.name ??
              'Participant'
            }
          />
        ))}
      </div>

      {error && (
        <p role="alert" className="py-2 text-sm text-red-400">
          {error}
        </p>
      )}

      {/* Call controls */}
      <div className="flex shrink-0 items-center justify-center gap-3 py-3">
        {!joined ? (
          <button
            onClick={joinCall}
            className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold hover:bg-indigo-500"
          >
            Join call
          </button>
        ) : (
          <>
            <button
              onClick={toggleMic}
              className="rounded-xl bg-gray-800 px-4 py-3 hover:bg-gray-700"
            >
              {micOn ? 'Mute' : 'Unmute'}
            </button>

            <button
              onClick={toggleCamera}
              className="rounded-xl bg-gray-800 px-4 py-3 hover:bg-gray-700"
            >
              {cameraOn ? 'Camera off' : 'Camera on'}
            </button>

            <button
              onClick={leaveCall}
              className="rounded-xl bg-red-600 px-5 py-3 font-semibold hover:bg-red-500"
            >
              Leave
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function RemoteVideo({
  stream,
  name,
}: {
  userId: string
  stream: MediaStream
  name: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream
    }
  }, [stream])

  return (
    <div className="relative min-h-40 overflow-hidden rounded-xl bg-gray-900">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className="h-full w-full object-cover"
      />

      <span className="absolute bottom-3 left-3 rounded-lg bg-black/50 px-3 py-1 text-sm">
        {name}
      </span>
    </div>
  )
}
