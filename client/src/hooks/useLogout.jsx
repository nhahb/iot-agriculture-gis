import { axiosPrivate } from "../api/axios";
import socket from "../api/socket";
import { broadcastAuthChange } from "../context/AuthProvider";
import useAuth from "./useAuth";

const useLogout = () => {
  const { setAuth } = useAuth();

  const logout = async () => {
    try {
      await axiosPrivate.post("/logout");
    } catch (err) {
      console.error(err);
    } finally {
      socket.disconnect();
      setAuth({});
      broadcastAuthChange("LOGOUT");
    }
  };

  return logout;
};

export default useLogout;
