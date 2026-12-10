import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertCircle,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Sprout,
} from "lucide-react";
import { toast } from "sonner";
import useAuth from "../hooks/useAuth";
import { broadcastAuthChange } from "../context/AuthProvider";
import useInput from "../hooks/useInput";
import useToggle from "../hooks/useToggle";
import axios from "../api/axios";
import { loginSchema, validateWithSchema } from "@/lib/validations";
import ThemeToggle from "@/components/layout/ThemeToggle";
import FurrowSurveyCanvas from "@/components/layout/FurrowSurveyCanvas";

const Login = () => {
  const { setAuth } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from?.pathname || "/dashboard";

  const emailRef = useRef(null);

  const [email, resetEmail, emailAttribs] = useInput("email", "");
  const [pwd, setPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [check, toggleCheck] = useToggle("persist", false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  useEffect(() => {
    setServerError("");
  }, [email, pwd]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validation = validateWithSchema(loginSchema, { email, pwd });
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setServerError("");

    try {
      setIsSubmitting(true);
      const response = await axios.post(
        "/login",
        JSON.stringify({
          email: validation.data.email,
          pwd: validation.data.pwd,
        }),
        {
          headers: { "Content-Type": "application/json" },
          withCredentials: true,
        }
      );

      const accessToken = response?.data?.accessToken;
      const role = response?.data?.role;
      setAuth({ email: validation.data.email, role, accessToken });
      broadcastAuthChange("LOGIN", {
        email: validation.data.email,
        role,
      });
      resetEmail();
      setPwd("");
      toast.success("Đăng nhập thành công");

      if (role === "admin") {
        navigate("/admin", { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      let msg = "Đăng nhập thất bại, vui lòng thử lại";
      if (!err?.response) {
        msg = "Không thể kết nối tới máy chủ";
      } else if (err.response?.status === 400) {
        msg = "Vui lòng nhập đầy đủ email và mật khẩu";
      } else if (err.response?.status === 401) {
        msg = "Email hoặc mật khẩu không chính xác";
      }
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen w-full bg-paper text-ink lg:grid-cols-[1.15fr_minmax(0,480px)]">
      {/* Left Survey Map Field Plate */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-rule lg:flex">
        <div className="absolute inset-0">
          <FurrowSurveyCanvas />
        </div>

        <header className="relative z-10 flex items-center gap-3 p-8">
          <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
            <Sprout className="size-5" />
          </div>
          <span className="font-display text-lg font-semibold text-ink">
            AgriMonitor
          </span>
        </header>

        <div className="relative z-10 max-w-xl p-8">
          <div className="furrow-entry p-6">
            <h1 className="font-display text-2xl font-semibold text-ink">
              Sổ thực địa và điều khiển tưới tiêu cho từng lô canh tác.
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-ink-muted">
              Theo dõi nhiệt độ, độ ẩm không khí, độ ẩm đất và vận hành máy bơm
              tự động theo ngưỡng đo ngay trên bản đồ khu vực.
            </p>

            <dl className="furrow-ruled mt-5 grid grid-cols-3 gap-4 pt-4 text-xs">
              <div>
                <dt className="text-ink-muted">Bản đồ lô</dt>
                <dd className="mt-0.5 font-medium text-ink">Vẽ & đo diện tích</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Nội suy đất</dt>
                <dd className="mt-0.5 font-medium text-ink">Kriging & IDW</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Tưới tự động</dt>
                <dd className="mt-0.5 font-medium text-ink">Theo ngưỡng ẩm</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Right Fieldbook Form Column */}
      <main className="relative flex flex-col justify-between bg-paper-2 px-6 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex size-9 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <Sprout className="size-4.5" />
            </div>
            <span className="font-display text-base font-semibold text-ink">
              AgriMonitor
            </span>
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto my-8 w-full max-w-sm">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-semibold text-ink">
              Đăng nhập hệ thống
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Quản lý khu vực canh tác và các trạm cảm biến IoT của bạn.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-pill border border-error-rule bg-error-soft p-3 text-xs text-error"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium text-ink-2">
                Email
              </Label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type="email"
                  id="email"
                  ref={emailRef}
                  value={email}
                  onChange={(e) => {
                    emailAttribs.onChange(e);
                    if (errors.email) {
                      setErrors((prev) => ({ ...prev, email: "" }));
                    }
                  }}
                  placeholder="name@example.com"
                  autoComplete="email"
                  className={`h-11 rounded-pill bg-paper pl-10 text-sm text-ink placeholder:text-ink-muted ${
                    errors.email
                      ? "border-error"
                      : "border-rule-strong focus-visible:border-ink"
                  }`}
                />
              </div>

              {errors.email && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle className="size-3.5 shrink-0" />
                  {errors.email}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pwd" className="text-xs font-medium text-ink-2">
                Mật khẩu
              </Label>

              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type={showPwd ? "text" : "password"}
                  id="pwd"
                  value={pwd}
                  onChange={(e) => {
                    setPwd(e.target.value);
                    if (errors.pwd) {
                      setErrors((prev) => ({ ...prev, pwd: "" }));
                    }
                  }}
                  placeholder="Nhập mật khẩu của bạn"
                  autoComplete="current-password"
                  className={`h-11 rounded-pill bg-paper pl-10 pr-10 text-sm text-ink placeholder:text-ink-muted ${
                    errors.pwd
                      ? "border-error"
                      : "border-rule-strong focus-visible:border-ink"
                  }`}
                />

                <button
                  type="button"
                  onClick={() => setShowPwd((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-pill p-1 text-ink-muted transition-colors hover:text-ink"
                  aria-label={showPwd ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPwd ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>

              {errors.pwd && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle className="size-3.5 shrink-0" />
                  {errors.pwd}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <input
                type="checkbox"
                id="persist"
                onChange={toggleCheck}
                checked={check}
                className="size-4 cursor-pointer rounded border-rule-strong bg-paper accent-signal"
              />
              <Label
                htmlFor="persist"
                className="cursor-pointer text-sm font-normal text-ink-2"
              >
                Ghi nhớ đăng nhập trên thiết bị này
              </Label>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="furrow-key-primary h-11 w-full text-sm font-medium transition-colors"
            >
              {isSubmitting ? (
                <>
                  <LoaderCircle className="mr-2 size-4 motion-safe:animate-spin" />
                  Đang đăng nhập…
                </>
              ) : (
                "Đăng nhập"
              )}
            </Button>

            <p className="pt-1 text-center text-sm text-ink-muted">
              Chưa có tài khoản?{" "}
              <Link
                to="/register"
                className="font-medium text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-ink"
              >
                Đăng ký ngay
              </Link>
            </p>
          </form>
        </div>

        <footer className="border-t border-rule pt-4 text-xs text-ink-muted">
          AgriMonitor: Hệ thống giám sát và tưới tiêu nông nghiệp IoT
        </footer>
      </main>
    </div>
  );
};

export default Login;
