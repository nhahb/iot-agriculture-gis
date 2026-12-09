import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useAxiosPrivate from "@/hooks/useAxiosPrivate";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  User,
  Mail,
  Phone,
  Shield,
  MapPin,
  Leaf,
  Cpu,
  Bell,
  Lock,
  Droplets,
  Ruler,
  Check,
  Pencil,
  X,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  profileSchema,
  changePasswordSchema,
  validateWithSchema,
} from "@/lib/validations";

const formatArea = (areaM2) => {
  const numeric = Number(areaM2);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return "0 m²";
  }
  if (numeric >= 10000) {
    return `${(numeric / 10000).toFixed(2)} ha`;
  }
  return `${Math.round(numeric).toLocaleString("vi-VN")} m²`;
};

const Users = () => {
  const axiosPrivate = useAxiosPrivate();

  const [user, setUser] = useState({
    name: "",
    email: "",
    phone: "",
    role: "user",
  });

  const [summary, setSummary] = useState({
    farm: {
      totalFields: 0,
      totalAreaM2: 0,
      primaryFieldName: "Chưa có khu vực",
      primaryFieldAddress: "Chưa cập nhật vị trí",
    },
    devices: {
      total: 0,
      online: 0,
      offline: 0,
    },
    notifications: {
      unreadCount: 0,
      alertsToday: 0,
    },
    waterUsage: {
      pumpRunsToday: 0,
      estimatedLitersToday: 0,
    },
  });

  const [isLoading, setIsLoading] = useState(true);
  const [quota, setQuota] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileErrors, setProfileErrors] = useState({});

  // Change password state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState({});
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const fetchAccountData = async () => {
      try {
        setIsLoading(true);
        const [response, quotaRes] = await Promise.all([
          axiosPrivate.get("/user/account"),
          axiosPrivate.get("/user/quota").catch(() => null),
        ]);

        if (!isMounted) return;

        if (quotaRes?.data) {
          setQuota(quotaRes.data);
        }

        if (response.data?.user) {
          setUser({
            name: response.data.user.name || "",
            email: response.data.user.email || "",
            phone: response.data.user.phone || "",
            role: response.data.user.role || "user",
          });
        }

        if (response.data?.summary) {
          setSummary(response.data.summary);
        }
      } catch (error) {
        if (isMounted) {
          toast.error("Không thể tải thông tin tài khoản");
        }
        console.error("Error fetching account:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchAccountData();

    return () => {
      isMounted = false;
    };
  }, [axiosPrivate]);

  const handleSaveProfile = async () => {
    const validation = validateWithSchema(profileSchema, {
      name: user.name,
      email: user.email,
      phone: user.phone || "",
    });

    if (!validation.success) {
      setProfileErrors(validation.errors);
      return;
    }

    try {
      setIsSavingProfile(true);
      setProfileErrors({});
      const response = await axiosPrivate.post("/user/account", {
        name: validation.data.name,
        email: validation.data.email,
        phone: validation.data.phone || undefined,
      });

      if (response.data?.user) {
        setUser((prev) => ({
          ...prev,
          ...response.data.user,
        }));
      }

      toast.success("Cập nhật thông tin tài khoản thành công");
      setIsEditing(false);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Cập nhật thông tin thất bại"
      );
      console.error("Error updating profile:", error);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();

    const validation = validateWithSchema(changePasswordSchema, {
      currentPassword,
      newPassword,
      confirmPassword,
    });

    if (!validation.success) {
      setPasswordErrors(validation.errors);
      return;
    }

    try {
      setIsSavingPassword(true);
      setPasswordErrors({});
      await axiosPrivate.patch("/user/password", {
        currentPassword: validation.data.currentPassword,
        newPassword: validation.data.newPassword,
      });

      toast.success("Đổi mật khẩu thành công");
      setShowPasswordForm(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Không thể đổi mật khẩu"
      );
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <main className="min-h-screen bg-paper p-4 text-ink md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-pill bg-signal text-signal-ink">
              <User className="size-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink">
                Hồ sơ và cài đặt tài khoản
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Quản lý thông tin cá nhân, sổ thống kê nông trại và bảo mật
              </p>
            </div>
          </div>

          <Badge
            variant="outline"
            className="w-fit border-green-rule bg-green-soft px-3 py-1 text-xs font-medium capitalize text-green"
          >
            {user.role || "user"}
          </Badge>
        </header>

        {isLoading ? (
          <div className="furrow-sheet flex min-h-64 items-center justify-center">
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              <LoaderCircle className="size-4 motion-safe:animate-spin" />
              Đang tải thông tin tài khoản…
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* SaaS Account Quota Bar */}
            {quota && (
              <Card className="furrow-sheet text-ink shadow-none">
                <CardContent className="p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="size-4 text-signal" />
                      <span className="font-display text-sm font-semibold text-ink">
                        Hạn mức tài khoản
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-signal/40 bg-paper text-xs font-medium uppercase text-signal"
                    >
                      Gói {quota.plan || "free"}
                    </Badge>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted">Khu vực canh tác</span>
                        <span className="num font-semibold text-ink">
                          {quota.fields?.used ?? 0} / {quota.fields?.max ?? 10}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-paper-3">
                        <div
                          className="h-full rounded-full bg-green transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((quota.fields?.used ?? 0) /
                                  Math.max(1, quota.fields?.max ?? 10)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-muted">Thiết bị IoT</span>
                        <span className="num font-semibold text-ink">
                          {quota.devices?.used ?? 0} / {quota.devices?.max ?? 20}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-paper-3">
                        <div
                          className="h-full rounded-full bg-signal transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((quota.devices?.used ?? 0) /
                                  Math.max(1, quota.devices?.max ?? 20)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_1fr]">
            {/* Left Column: Account & Security Forms */}
            <div className="space-y-6">
              {/* Personal Info */}
              <Card className="furrow-sheet text-ink shadow-none">
                <CardHeader className="border-b border-rule pb-4">
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle className="flex items-center gap-2 font-display text-base text-ink">
                      <User className="size-4 text-green" />
                      Thông tin cá nhân
                    </CardTitle>

                    {!isEditing && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setIsEditing(true)}
                        className="furrow-key h-8 gap-1.5 px-3 text-xs font-medium hover:bg-paper-3"
                      >
                        <Pencil className="size-3.5" />
                        Chỉnh sửa
                      </Button>
                    )}
                  </div>
                  <CardDescription className="text-xs text-ink-muted">
                    Thông tin định danh tài khoản của bạn
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  <div className="space-y-1">
                    <p className="text-xs text-ink-muted">Họ và tên</p>
                    {isEditing ? (
                      <>
                        <Input
                          value={user.name}
                          onChange={(e) => {
                            setUser({ ...user, name: e.target.value });
                            if (profileErrors.name)
                              setProfileErrors((prev) => ({ ...prev, name: "" }));
                          }}
                          className={`h-10 rounded-pill bg-paper text-ink ${
                            profileErrors.name
                              ? "border-error"
                              : "border-rule-strong"
                          }`}
                        />
                        {profileErrors.name && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {profileErrors.name}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm font-medium text-ink">
                        {user.name || "--"}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-ink-muted">Email</p>
                    {isEditing ? (
                      <>
                        <Input
                          type="email"
                          value={user.email}
                          onChange={(e) => {
                            setUser({ ...user, email: e.target.value });
                            if (profileErrors.email)
                              setProfileErrors((prev) => ({
                                ...prev,
                                email: "",
                              }));
                          }}
                          className={`h-10 rounded-pill bg-paper text-ink ${
                            profileErrors.email
                              ? "border-error"
                              : "border-rule-strong"
                          }`}
                        />
                        {profileErrors.email && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {profileErrors.email}
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-ink-2">
                        <Mail className="size-4 text-ink-muted" />
                        <span>{user.email || "--"}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-ink-muted">Số điện thoại</p>
                    {isEditing ? (
                      <>
                        <Input
                          value={user.phone}
                          placeholder="Nhập số điện thoại"
                          onChange={(e) => {
                            setUser({ ...user, phone: e.target.value });
                            if (profileErrors.phone)
                              setProfileErrors((prev) => ({
                                ...prev,
                                phone: "",
                              }));
                          }}
                          className={`num h-10 rounded-pill bg-paper text-ink ${
                            profileErrors.phone
                              ? "border-error"
                              : "border-rule-strong"
                          }`}
                        />
                        {profileErrors.phone && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {profileErrors.phone}
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-ink-2">
                        <Phone className="size-4 text-ink-muted" />
                        <span className="num">
                          {user.phone || "Chưa cập nhật"}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 border-t border-rule pt-3">
                    <p className="text-xs text-ink-muted">Vai trò hệ thống</p>
                    <div className="flex items-center gap-2 text-sm text-ink-2">
                      <Shield className="size-4 text-green" />
                      <span className="capitalize">{user.role}</span>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="flex gap-2 pt-2">
                      <Button
                        type="button"
                        disabled={isSavingProfile}
                        onClick={handleSaveProfile}
                        className="furrow-key-primary h-10 flex-1 text-sm font-medium"
                      >
                        {isSavingProfile ? (
                          <LoaderCircle className="mr-1.5 size-4 motion-safe:animate-spin" />
                        ) : (
                          <Check className="mr-1.5 size-4" />
                        )}
                        Lưu thay đổi
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSavingProfile}
                        onClick={() => setIsEditing(false)}
                        className="furrow-key h-10 px-4 text-sm font-medium hover:bg-paper-3"
                      >
                        <X className="mr-1 size-4" />
                        Hủy
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Security */}
              <Card className="furrow-sheet text-ink shadow-none">
                <CardHeader className="border-b border-rule pb-4">
                  <CardTitle className="flex items-center gap-2 font-display text-base text-ink">
                    <Lock className="size-4 text-green" />
                    Bảo mật tài khoản
                  </CardTitle>
                  <CardDescription className="text-xs text-ink-muted">
                    Đổi mật khẩu định kỳ để bảo vệ hệ thống điều khiển
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  {!showPasswordForm ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowPasswordForm(true)}
                      className="furrow-key h-10 w-full text-sm font-medium hover:bg-paper-3"
                    >
                      Đổi mật khẩu
                    </Button>
                  ) : (
                    <form
                      onSubmit={handleChangePassword}
                      noValidate
                      className="space-y-3"
                    >
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-ink-2">
                          Mật khẩu hiện tại
                        </label>
                        <Input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => {
                            setCurrentPassword(e.target.value);
                            if (passwordErrors.currentPassword)
                              setPasswordErrors((prev) => ({
                                ...prev,
                                currentPassword: "",
                              }));
                          }}
                          placeholder="Nhập mật khẩu hiện tại"
                          className={`h-10 rounded-pill bg-paper text-ink ${
                            passwordErrors.currentPassword
                              ? "border-error"
                              : "border-rule-strong"
                          }`}
                        />
                        {passwordErrors.currentPassword && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {passwordErrors.currentPassword}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-ink-2">
                          Mật khẩu mới
                        </label>
                        <Input
                          type="password"
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            if (passwordErrors.newPassword)
                              setPasswordErrors((prev) => ({
                                ...prev,
                                newPassword: "",
                              }));
                          }}
                          placeholder="Ít nhất 6 ký tự"
                          className={`h-10 rounded-pill bg-paper text-ink ${
                            passwordErrors.newPassword
                              ? "border-error"
                              : "border-rule-strong"
                          }`}
                        />
                        {passwordErrors.newPassword && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {passwordErrors.newPassword}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-ink-2">
                          Nhập lại mật khẩu mới
                        </label>
                        <Input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (passwordErrors.confirmPassword)
                              setPasswordErrors((prev) => ({
                                ...prev,
                                confirmPassword: "",
                              }));
                          }}
                          placeholder="Nhập lại mật khẩu mới"
                          className={`h-10 rounded-pill bg-paper text-ink ${
                            passwordErrors.confirmPassword
                              ? "border-error"
                              : "border-rule-strong"
                          }`}
                        />
                        {passwordErrors.confirmPassword && (
                          <p className="flex items-center gap-1 text-xs text-error">
                            <AlertCircle className="size-3" />
                            {passwordErrors.confirmPassword}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-2 pt-1">
                        <Button
                          type="submit"
                          disabled={isSavingPassword}
                          className="furrow-key-primary h-10 flex-1 text-sm font-medium"
                        >
                          {isSavingPassword ? "Đang lưu…" : "Cập nhật"}
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          disabled={isSavingPassword}
                          onClick={() => {
                            setShowPasswordForm(false);
                            setCurrentPassword("");
                            setNewPassword("");
                            setConfirmPassword("");
                          }}
                          className="furrow-key h-10 px-4 text-sm font-medium hover:bg-paper-3"
                        >
                          Hủy
                        </Button>
                      </div>
                    </form>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Furrow Fieldbook Farm & Operations Ledger */}
            <div className="space-y-6">
              {/* Farm & Water Ledger */}
              <Card className="furrow-sheet overflow-hidden text-ink shadow-none">
                <CardHeader className="border-b border-rule pb-4">
                  <CardTitle className="flex items-center gap-2 font-display text-base text-ink">
                    <Leaf className="size-4 text-green" />
                    Sổ tổng quan nông trại
                  </CardTitle>
                  <CardDescription className="text-xs text-ink-muted">
                    Quy mô khu vực canh tác và ước tính lượng nước tưới hôm nay
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  <div className="grid grid-cols-3 divide-x divide-rule overflow-hidden rounded-pill border border-rule bg-paper">
                    <div className="p-3">
                      <p className="text-xs text-ink-muted">Số khu vực</p>
                      <p className="num mt-1 text-xl font-semibold text-green">
                        {summary.farm.totalFields}
                      </p>
                    </div>

                    <div className="p-3">
                      <div className="flex items-center gap-1 text-xs text-ink-muted">
                        <Ruler className="size-3" />
                        Diện tích
                      </div>
                      <p className="num mt-1 text-base font-semibold text-ink">
                        {formatArea(summary.farm.totalAreaM2)}
                      </p>
                    </div>

                    <div className="p-3">
                      <div className="flex items-center gap-1 text-xs text-ink-muted">
                        <Droplets className="size-3 text-water" />
                        Nước hôm nay
                      </div>
                      <p className="num mt-1 text-base font-semibold text-water">
                        {summary.waterUsage.estimatedLitersToday} L
                      </p>
                    </div>
                  </div>

                  <dl className="furrow-ruled divide-y divide-rule text-sm">
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Khu vực gần nhất</dt>
                      <dd className="font-medium text-ink">
                        {summary.farm.primaryFieldName}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="flex items-center gap-1.5 text-ink-muted">
                        <MapPin className="size-3.5 text-green" />
                        Vị trí
                      </dt>
                      <dd className="truncate text-ink-2">
                        {summary.farm.primaryFieldAddress}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Chu kỳ bật bơm hôm nay</dt>
                      <dd className="num font-medium text-ink">
                        {summary.waterUsage.pumpRunsToday} lần
                      </dd>
                    </div>
                  </dl>

                  <Button
                    asChild
                    variant="outline"
                    className="furrow-key h-9 w-full text-xs font-medium hover:bg-paper-3"
                  >
                    <Link to="/dashboard">Mở bản đồ nông trại</Link>
                  </Button>
                </CardContent>
              </Card>

              {/* Devices & Notifications Ledger */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card className="furrow-sheet text-ink shadow-none">
                  <CardHeader className="border-b border-rule pb-3">
                    <CardTitle className="flex items-center gap-2 font-display text-sm text-ink">
                      <Cpu className="size-4 text-green" />
                      Thiết bị IoT
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-3">
                    <dl className="divide-y divide-rule text-sm">
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-ink-muted">Tổng thiết bị</dt>
                        <dd className="num font-semibold text-ink">
                          {summary.devices.total}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-ink-muted">Đang trực tuyến</dt>
                        <dd className="num font-semibold text-green">
                          {summary.devices.online}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-ink-muted">Ngoại tuyến</dt>
                        <dd className="num font-semibold text-ink-muted">
                          {summary.devices.offline}
                        </dd>
                      </div>
                    </dl>

                    <Button
                      asChild
                      variant="outline"
                      className="furrow-key h-9 w-full text-xs font-medium hover:bg-paper-3"
                    >
                      <Link to="/user/devices">Quản lý danh sách thiết bị</Link>
                    </Button>
                  </CardContent>
                </Card>

                <Card className="furrow-sheet text-ink shadow-none">
                  <CardHeader className="border-b border-rule pb-3">
                    <CardTitle className="flex items-center gap-2 font-display text-sm text-ink">
                      <Bell className="size-4 text-warn" />
                      Cảnh báo và thông báo
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-3">
                    <dl className="divide-y divide-rule text-sm">
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-ink-muted">Sự kiện hôm nay</dt>
                        <dd className="num rounded-pill border border-warn-rule bg-warn-soft px-2.5 py-0.5 text-xs font-medium text-warn">
                          {summary.notifications.alertsToday}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-ink-muted">Chưa đọc</dt>
                        <dd className="num rounded-pill border border-error-rule bg-error-soft px-2.5 py-0.5 text-xs font-medium text-error">
                          {summary.notifications.unreadCount}
                        </dd>
                      </div>
                    </dl>

                    <Button
                      asChild
                      variant="outline"
                      className="furrow-key h-9 w-full text-xs font-medium hover:bg-paper-3"
                    >
                      <Link to="/user/notifications">Xem tất cả thông báo</Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default Users;
