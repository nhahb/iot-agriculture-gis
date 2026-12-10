import { createContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import socket from "@/api/socket";

const AuthContext = createContext({});

const AUTH_CHANNEL_NAME = "agrimonitor_auth_sync";
const AUTH_STORAGE_KEY = "agrimonitor_auth_event";
const TAB_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const broadcastAuthChange = (type, payload = {}) => {
  const message = {
    type,
    payload,
    tabId: TAB_ID,
    timestamp: Date.now(),
  };

  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(AUTH_CHANNEL_NAME);
      ch.postMessage(message);
      ch.close();
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(message));
  } catch {
    // Ignore storage quota / private mode errors
  }
};

const AuthProvider = ({ children }) => {
  const [auth, setAuth] = useState({});
  const authRef = useRef(auth);

  useEffect(() => {
    authRef.current = auth;
  }, [auth]);

  useEffect(() => {
    const handleSyncMessage = (message) => {
      if (!message || message.tabId === TAB_ID) return;

      const currentAuth = authRef.current;

      if (message.type === "LOGOUT") {
        if (currentAuth?.accessToken) {
          socket.disconnect();
          setAuth({});
          toast.info("Bạn đã đăng xuất ở một tab khác");
        }
        return;
      }

      if (message.type === "LOGIN") {
        const nextEmail = message.payload?.email || "";
        const nextRole = message.payload?.role || "user";

        // Nếu tab hiện tại đang mở 1 phiên khác -> ngắt Socket cũ và tải lại đúng phiên mới
        if (currentAuth?.accessToken) {
          socket.disconnect();
          setAuth({});
          toast.warning(
            nextEmail
              ? `Phiên đăng nhập đã chuyển sang ${nextEmail} ở tab khác`
              : "Phiên đăng nhập đã thay đổi ở tab khác"
          );
          const target = nextRole === "admin" ? "/admin" : "/dashboard";
          setTimeout(() => {
            window.location.replace(target);
          }, 600);
        }
      }
    };

    let channel = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event) => handleSyncMessage(event.data);
      }
    } catch {
      channel = null;
    }

    const handleStorage = (event) => {
      if (event.key !== AUTH_STORAGE_KEY || !event.newValue) return;
      try {
        handleSyncMessage(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed JSON
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      if (channel) channel.close();
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  return (
    <AuthContext.Provider value={{ auth, setAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export { AuthContext, AuthProvider, broadcastAuthChange };
