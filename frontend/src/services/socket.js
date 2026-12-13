import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

const connectSocket = (token) => {
  return io(SOCKET_URL, {
    auth: {
      token,
    },
    autoConnect: false,
    forceNew: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });
};

export default connectSocket;
