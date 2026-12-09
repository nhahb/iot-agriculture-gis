import { useEffect, useState } from "react";
import { CloudOff, LoaderCircle } from "lucide-react";
import { API_BASE_URL } from "@/config/constants";

export default function ConnectionBanner() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [isWakingServer, setIsWakingServer] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Kiểm tra nhẹ /health lúc khởi động để thông báo thân thiện khi Render Free đang cold-start
  useEffect(() => {
    if (isOffline) return;

    let cancelled = false;
    const controller = new AbortController();

    const slowTimer = setTimeout(() => {
      if (!cancelled) setIsWakingServer(true);
    }, 2500);

    fetch(`${API_BASE_URL}/health`, {
      method: "GET",
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => {
        clearTimeout(slowTimer);
        if (!cancelled) setIsWakingServer(false);
      });

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      controller.abort();
    };
  }, [isOffline]);

  if (!isOffline && !isWakingServer) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-2 z-[60] -translate-x-1/2 px-3"
    >
      {isOffline ? (
        <div className="flex items-center gap-2 rounded-pill border border-error-rule bg-error-soft px-3.5 py-1.5 text-xs font-medium text-error shadow-md">
          <CloudOff className="size-3.5 shrink-0" />
          <span>Mất kết nối Internet — đang chờ kết nối lại…</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-pill border border-warn-rule bg-warn-soft px-3.5 py-1.5 text-xs font-medium text-warn shadow-md">
          <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
          <span>
            Đang khởi động máy chủ API (có thể mất 15–30 giây lần đầu)…
          </span>
        </div>
      )}
    </div>
  );
}
