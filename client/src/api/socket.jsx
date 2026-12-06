import { io } from "socket.io-client";
import { API_BASE_URL } from "@/config/constants";

const socket = io(API_BASE_URL, {
  autoConnect: false,
  withCredentials: true,
});

export default socket;
