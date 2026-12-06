import { Outlet } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";
import useRefreshToken from "../hooks/useRefreshToken";
import useAuth from "../hooks/useAuth";
import useLocalStorage from "../hooks/useLocalStorage";

const PersistLogin = () => {
  const [isLoading, setIsLoading] = useState(true);
  const refresh = useRefreshToken();
  const { auth } = useAuth();
  const [persist] = useLocalStorage("persist", false);
  const effectRan = useRef(false);

  useEffect(() => {
    let isMounted = true;
    if (effectRan.current === true || process.env.NODE_ENV !== "development") {
      const verifyRefreshToken = async () => {
        try {
          await refresh();
        } catch (err) {
          console.error(err);
        } finally {
          if (isMounted) setIsLoading(false);
        }
      };

      if (!auth?.accessToken && persist) {
        verifyRefreshToken();
      } else {
        setIsLoading(false);
      }
    }

    return () => {
      isMounted = false;
      effectRan.current = true;
    };
  }, []);

  return (
    <>
      {!persist ? (
        <Outlet />
      ) : isLoading ? (
        <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-muted">
          <LoaderCircle className="mr-2 size-4 motion-safe:animate-spin" />
          Đang khôi phục phiên đăng nhập…
        </div>
      ) : (
        <Outlet />
      )}
    </>
  );
};

export default PersistLogin;
