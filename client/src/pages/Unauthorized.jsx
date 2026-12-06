import { useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

const Unauthorized = () => {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 text-center text-ink">
      <div className="furrow-sheet max-w-md p-8">
        <div className="mx-auto flex size-12 items-center justify-center rounded-pill border border-error-rule bg-error-soft text-error">
          <ShieldAlert className="size-6" />
        </div>

        <h1 className="mt-4 font-display text-2xl font-semibold text-ink">
          Không có quyền truy cập
        </h1>

        <p className="mt-2 text-sm text-ink-muted">
          Tài khoản của bạn không có quyền truy cập vào trang này.
        </p>

        <div className="mt-6 flex justify-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            className="furrow-key h-10 px-4 text-sm font-medium hover:bg-paper-3"
          >
            Quay lại
          </Button>

          <Button
            type="button"
            onClick={() => navigate("/dashboard", { replace: true })}
            className="furrow-key-primary h-10 px-4 text-sm font-medium"
          >
            Về trang chủ
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Unauthorized;
