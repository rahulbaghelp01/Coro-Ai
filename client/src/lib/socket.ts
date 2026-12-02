
import { io } from 'socket.io-client'

const SOCKET_URL = import.meta.env.DEV
  ? 'http://localhost:3000'
  : window.location.origin

export const socket = io(SOCKET_URL, {
  withCredentials: true,
  autoConnect: false,
})
