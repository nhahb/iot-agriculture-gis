import { z } from "zod";
import { MAX_SOIL_THRESHOLD } from "@/config/constants";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email")
    .email("Địa chỉ email không hợp lệ"),
  pwd: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

export const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập email")
      .email("Địa chỉ email không hợp lệ"),
    name: z
      .string()
      .trim()
      .min(3, "Tên người dùng phải từ 3 đến 24 ký tự")
      .max(24, "Tên người dùng phải từ 3 đến 24 ký tự")
      .regex(
        /^[A-Za-z][A-Za-z0-9-_ ]{2,23}$/,
        "Tên bắt đầu bằng chữ cái và không chứa ký tự đặc biệt"
      ),
    pwd: z
      .string()
      .min(8, "Mật khẩu phải từ 8 đến 24 ký tự")
      .max(24, "Mật khẩu phải từ 8 đến 24 ký tự")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%]).{8,24}$/,
        "Cần có chữ hoa, chữ thường, số và ký tự đặc biệt (!@#$%)"
      ),
    matchPwd: z.string().min(1, "Vui lòng xác nhận mật khẩu"),
  })
  .refine((data) => data.pwd === data.matchPwd, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["matchPwd"],
  });

export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Họ và tên phải có ít nhất 2 ký tự")
    .max(60, "Họ và tên tối đa 60 ký tự"),
  email: z
    .string()
    .trim()
    .min(1, "Email không được để trống")
    .email("Địa chỉ email không hợp lệ"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[0-9+\-\s()]{8,15}$/.test(val), {
      message: "Số điện thoại không hợp lệ (8–15 chữ số)",
    }),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    newPassword: z
      .string()
      .min(6, "Mật khẩu mới phải có ít nhất 6 ký tự")
      .max(32, "Mật khẩu mới tối đa 32 ký tự"),
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

export const fieldSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên khu vực phải có ít nhất 2 ký tự")
    .max(80, "Tên khu vực tối đa 80 ký tự"),
  address: z
    .string()
    .trim()
    .max(200, "Địa chỉ tối đa 200 ký tự")
    .optional(),
});

export const deviceCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên thiết bị phải có ít nhất 2 ký tự")
    .max(60, "Tên thiết bị tối đa 60 ký tự"),
  deviceCode: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[a-zA-Z0-9_-]+$/.test(val), {
      message: "Mã MQTT chỉ được chứa chữ, số, dấu gạch ngang (-) hoặc (_)",
    }),
  type: z.enum(["sensor", "pump", "valve", "gateway"]),
});

export const deviceEditSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên thiết bị phải có ít nhất 2 ký tự")
    .max(60, "Tên thiết bị tối đa 60 ký tự"),
  deviceCode: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[a-zA-Z0-9_-]+$/.test(val), {
      message: "Mã MQTT chỉ được chứa chữ, số, dấu (-) hoặc (_)",
    }),
  threshold: z.preprocess(
    (val) => Number(val),
    z
      .number({ invalid_type_error: "Ngưỡng phải là số" })
      .min(0, "Ngưỡng tối thiểu là 0%")
      .max(MAX_SOIL_THRESHOLD, `Ngưỡng tối đa là ${MAX_SOIL_THRESHOLD}%`)
  ),
});

export const validateWithSchema = (schema, data) => {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, errors: {} };
  }

  const errors = {};
  const issues = result.error?.issues || [];
  for (const issue of issues) {
    const key = issue.path?.[0] || "form";
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }

  return { success: false, data: null, errors };
};
