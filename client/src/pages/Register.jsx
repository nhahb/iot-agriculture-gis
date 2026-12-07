import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Sprout,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import axios from "../api/axios";
import { registerSchema, validateWithSchema } from "@/lib/validations";
import ThemeToggle from "@/components/layout/ThemeToggle";
import FurrowSurveyCanvas from "@/components/layout/FurrowSurveyCanvas";

function Register() {
  const navigate = useNavigate();
  const emailRef = useRef(null);

  const [formData, setFormData] = useState({
    email: "",
    name: "",
    pwd: "",
    matchPwd: "",
    inviteCode: "",
  });
  const [inviteCodeRequired, setInviteCodeRequired] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [errors, setErrors] = useState({});
  const [errMsg, setErrMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    emailRef.current?.focus();

    let isMounted = true;
    axios
      .get("/register-config")
      .then((res) => {
        if (isMounted && typeof res.data?.inviteCodeRequired === "boolean") {
          setInviteCodeRequired(res.data.inviteCodeRequired);
        }
      })
      .catch(() => {
        // Bỏ qua nếu server chưa kịp thức dậy
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
    if (errMsg) {
      setErrMsg("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validation = validateWithSchema(registerSchema, formData);
    const nextErrors = validation.success ? {} : { ...validation.errors };

    if (inviteCodeRequired && !formData.inviteCode.trim()) {
      nextErrors.inviteCode = "Vui lòng nhập mã mời đăng ký";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setErrMsg("");

    try {
      setIsSubmitting(true);
      await axios.post(
        "/register",
        JSON.stringify({
          email: validation.data.email,
          name: validation.data.name,
          pwd: validation.data.pwd,
          inviteCode: formData.inviteCode.trim() || undefined,
        }),
        {
          headers: { "Content-Type": "application/json" },
          withCredentials: true,
        }
      );

      toast.success("Đăng ký tài khoản thành công! Vui lòng đăng nhập.");
      navigate("/login");
    } catch (err) {
      let msg = "Đăng ký thất bại, vui lòng thử lại";
      if (!err?.response) {
        msg = "Không thể kết nối tới máy chủ";
      } else if (err.response?.status === 409) {
        msg = "Email này đã được sử dụng";
      } else if (err.response?.status === 403) {
        setInviteCodeRequired(true);
        msg =
          err.response?.data?.message ||
          "Mã mời đăng ký không hợp lệ hoặc đã hết hạn";
      } else if (err.response?.status === 429) {
        msg =
          err.response?.data?.message ||
          "Bạn thử đăng ký quá nhiều lần, vui lòng chờ ít phút";
      } else if (err.response?.data?.message) {
        msg = err.response.data.message;
      }
      setErrMsg(msg);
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
              Khởi tạo sổ canh tác và kết nối thiết bị cảm biến ngoài đồng.
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-ink-muted">
              Khoanh vùng đa giác khu vực, gắn trạm đo MQTT và theo dõi biểu đồ
              biến thiên nhiệt độ, độ ẩm theo từng giờ hoặc từng ngày.
            </p>
          </div>
        </div>
      </section>

      {/* Right Registration Column */}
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

        <div className="mx-auto my-6 w-full max-w-sm">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-semibold text-ink">
              Tạo tài khoản mới
            </h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Đăng ký để bắt đầu giám sát khu vực canh tác và thiết bị IoT.
            </p>
          </div>

          {errMsg && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-pill border border-error-rule bg-error-soft p-3 text-xs text-error"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{errMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Email */}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium text-ink-2">
                Email
              </Label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  ref={emailRef}
                  type="email"
                  id="email"
                  value={formData.email}
                  placeholder="name@example.com"
                  autoComplete="email"
                  onChange={(e) => handleChange("email", e.target.value)}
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

            {/* Username */}
            <div className="space-y-1.5">
              <Label
                htmlFor="username"
                className="text-xs font-medium text-ink-2"
              >
                Tên người dùng
              </Label>

              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type="text"
                  id="username"
                  value={formData.name}
                  placeholder="Ví dụ: NguyenVanA"
                  autoComplete="username"
                  onChange={(e) => handleChange("name", e.target.value)}
                  className={`h-11 rounded-pill bg-paper pl-10 text-sm text-ink placeholder:text-ink-muted ${
                    errors.name
                      ? "border-error"
                      : "border-rule-strong focus-visible:border-ink"
                  }`}
                />
              </div>

              {errors.name && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle className="size-3.5 shrink-0" />
                  {errors.name}
                </p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <Label
                htmlFor="password"
                className="text-xs font-medium text-ink-2"
              >
                Mật khẩu
              </Label>

              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type={showPwd ? "text" : "password"}
                  id="password"
                  value={formData.pwd}
                  placeholder="8 đến 24 ký tự (chữ hoa, thường, số, !@#$%)"
                  autoComplete="new-password"
                  onChange={(e) => handleChange("pwd", e.target.value)}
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

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <Label
                htmlFor="confirmPassword"
                className="text-xs font-medium text-ink-2"
              >
                Xác nhận mật khẩu
              </Label>

              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  type={showPwd ? "text" : "password"}
                  id="confirmPassword"
                  value={formData.matchPwd}
                  placeholder="Nhập lại mật khẩu"
                  autoComplete="new-password"
                  onChange={(e) => handleChange("matchPwd", e.target.value)}
                  className={`h-11 rounded-pill bg-paper pl-10 text-sm text-ink placeholder:text-ink-muted ${
                    errors.matchPwd
                      ? "border-error"
                      : "border-rule-strong focus-visible:border-ink"
                  }`}
                />
              </div>

              {errors.matchPwd && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle className="size-3.5 shrink-0" />
                  {errors.matchPwd}
                </p>
              )}
            </div>

            {/* Invite Code (shown when REGISTER_INVITE_CODE is enabled on server) */}
            {inviteCodeRequired && (
              <div className="space-y-1.5">
                <Label
                  htmlFor="inviteCode"
                  className="text-xs font-medium text-ink-2"
                >
                  Mã mời đăng ký
                </Label>

                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    type="text"
                    id="inviteCode"
                    value={formData.inviteCode}
                    placeholder="Nhập mã mời do quản trị viên cấp"
                    autoComplete="off"
                    onChange={(e) => handleChange("inviteCode", e.target.value)}
                    className={`h-11 rounded-pill bg-paper pl-10 text-sm text-ink placeholder:text-ink-muted ${
                      errors.inviteCode
                        ? "border-error"
                        : "border-rule-strong focus-visible:border-ink"
                    }`}
                  />
                </div>

                {errors.inviteCode && (
                  <p className="flex items-center gap-1 text-xs text-error">
                    <AlertCircle className="size-3.5 shrink-0" />
                    {errors.inviteCode}
                  </p>
                )}
              </div>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="furrow-key-primary mt-2 h-11 w-full text-sm font-medium transition-colors"
            >
              {isSubmitting ? (
                <>
                  <LoaderCircle className="mr-2 size-4 motion-safe:animate-spin" />
                  Đang tạo tài khoản…
                </>
              ) : (
                "Đăng ký tài khoản"
              )}
            </Button>

            <p className="pt-1 text-center text-sm text-ink-muted">
              Đã có tài khoản?{" "}
              <Link
                to="/login"
                className="font-medium text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-ink"
              >
                Đăng nhập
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
}

export default Register;
