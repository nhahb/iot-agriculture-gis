import { useNavigate } from "react-router-dom";
import { Compass, Home, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import useAuth from "@/hooks/useAuth";

const NotFound = () => {
  const navigate = useNavigate();
  const { auth } = useAuth();

  const handleGoHome = () => {
    if (auth?.accessToken) {
      navigate(auth.role === "admin" ? "/admin" : "/dashboard", {
        replace: true,
      });
    } else {
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-8 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-800/80 text-emerald-400">
          <Compass className="h-7 w-7" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
          Lỗi 404
        </p>
        <h1 className="mt-2 text-2xl font-bold text-zinc-100">
          Không tìm thấy trang
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Đường dẫn bạn truy cập không tồn tại hoặc đã bị di chuyển.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button
            variant="outline"
            onClick={() => navigate(-1)}
            className="border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Quay lại
          </Button>
          <Button
            onClick={handleGoHome}
            className="bg-emerald-600 text-white hover:bg-emerald-500"
          >
            <Home className="mr-2 h-4 w-4" />
            Về trang chính
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
