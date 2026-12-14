import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Mic, MicOff, Video, VideoOff, PhoneOff } from 'lucide-react'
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
      <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl bg-gray-950 p-4 text-center text-gray-400">
        <span className="flex size-12 items-center justify-center rounded-full bg-gray-900">
          <Video size={22} aria-hidden="true" />
        </span>
        <p className="text-sm">Select a chat to start a call</p>
      </div>
    )
  }

  // Layout depends on how many tiles are on screen (remote people + you)
  const total = remoteStreams.length + 1
  const isPip = total === 2

  const gridClass =
    total === 1
      ? 'grid grid-cols-1 grid-rows-1'
      : isPip
        ? 'relative'
        : 'grid grid-cols-2 auto-rows-fr'

  const remoteTileClass = isPip ? 'h-full w-full' : ''

  const localTileClass =
    total === 1
      ? ''
      : isPip
        ? 'absolute bottom-3 right-3 z-10 h-36 w-24 shadow-lg ring-1 ring-white/20 sm:h-28 sm:w-40'
        : total === 3
          ? 'col-span-2'
          : ''

  const controlBase =
    'flex size-12 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400'

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl bg-gray-950 p-2 text-white sm:p-3">
      {!joined ? (
        // Before joining: a calm card instead of an empty black tile
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-indigo-600/20 text-indigo-300">
            <Video size={28} aria-hidden="true" />
          </span>

          <div>
            <h3 className="text-base font-semibold">Ready to join?</h3>
            <p className="mt-1 max-w-xs text-sm text-gray-400">
              Your camera and microphone turn on when you join the call.
            </p>
          </div>

          <button
            type="button"
            onClick={joinCall}
            className="flex items-center gap-2 rounded-full bg-indigo-600 px-6 py-3 text-sm font-semibold transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
          >
            <Video size={18} aria-hidden="true" />
            Join call
          </button>

          {error && (
            <p role="alert" className="max-w-xs text-sm text-red-400">
              {error}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Video area */}
          <div className={`min-h-0 flex-1 gap-2 ${gridClass}`}>
            {remoteStreams.map(({ userId: remoteUserId, stream }) => {
              const info = participants.find((p) => p.userId === remoteUserId)

              return (
                <RemoteVideo
                  key={remoteUserId}
                  stream={stream}
                  name={info?.name ?? 'Participant'}
                  micOn={info?.micOn ?? true}
                  cameraOn={info?.cameraOn ?? true}
                  className={remoteTileClass}
                />
              )
            })}

            <VideoTile
              name="You"
              videoRef={localVideoRef}
              muted
              mirrored
              micOn={micOn}
              cameraOn={cameraOn}
              className={localTileClass}
            />
          </div>

          {error && (
            <p role="alert" className="py-2 text-center text-sm text-red-400">
              {error}
            </p>
          )}

          {/* Call controls */}
          <div className="flex shrink-0 items-center justify-center gap-3 pt-3 pb-1">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
              title={micOn ? 'Mute' : 'Unmute'}
              className={`${controlBase} ${
                micOn
                  ? 'bg-gray-800 hover:bg-gray-700'
                  : 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
              }`}
            >
              {micOn ? <Mic size={20} aria-hidden="true" /> : <MicOff size={20} aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'}
              title={cameraOn ? 'Camera off' : 'Camera on'}
              className={`${controlBase} ${
                cameraOn
                  ? 'bg-gray-800 hover:bg-gray-700'
                  : 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
              }`}
            >
              {cameraOn ? <Video size={20} aria-hidden="true" /> : <VideoOff size={20} aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={leaveCall}
              aria-label="Leave call"
              title="Leave call"
              className={`${controlBase} bg-red-600 hover:bg-red-500`}
            >
              <PhoneOff size={20} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  )
}

type VideoTileProps = {
  name: string
  videoRef: RefObject<HTMLVideoElement | null>
  muted?: boolean
  mirrored?: boolean
  micOn: boolean
  cameraOn: boolean
  className?: string
}

// One tile: the video, an avatar when the camera is off, and a name badge
function VideoTile({
  name,
  videoRef,
  muted = false,
  mirrored = false,
  micOn,
  cameraOn,
  className = '',
}: VideoTileProps) {
  return (
    <div
      className={`relative min-h-0 min-w-0 overflow-hidden rounded-2xl bg-gray-900 ${className}`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''}`}
      />

      {!cameraOn && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
          <span className="flex size-14 items-center justify-center rounded-full bg-indigo-600/30 text-xl font-semibold text-indigo-200 sm:size-16 sm:text-2xl">
            {name.charAt(0).toUpperCase()}
          </span>
        </div>
      )}

      <div className="absolute bottom-2 left-2 flex max-w-[80%] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium">
        {!micOn && (
          <MicOff size={12} className="shrink-0 text-red-400" aria-label="Muted" />
        )}
        <span className="truncate">{name}</span>
      </div>
    </div>
  )
}

function RemoteVideo({
  stream,
  name,
  micOn,
  cameraOn,
  className,
}: {
  stream: MediaStream
  name: string
  micOn: boolean
  cameraOn: boolean
  className?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream
    }
  }, [stream])

  return (
    <VideoTile
      name={name}
      videoRef={videoRef}
      micOn={micOn}
      cameraOn={cameraOn}
      className={className}
    />
  )
}