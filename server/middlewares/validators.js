const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_REGEX = /^[A-Za-z][A-Za-z0-9-_ ]{2,23}$/;
const STRONG_PWD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%]).{8,24}$/;
const DEVICE_CODE_REGEX = /^[a-zA-Z0-9_-]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{8,15}$/;

const isValidEmail = (email) =>
  typeof email === "string" &&
  email.trim().length <= 120 &&
  EMAIL_REGEX.test(email.trim());

const isValidUsername = (name) =>
  typeof name === "string" && USER_REGEX.test(name.trim());

const isStrongPassword = (pwd) =>
  typeof pwd === "string" && STRONG_PWD_REGEX.test(pwd);

const isValidDeviceCode = (code) =>
  typeof code === "string" &&
  code.trim().length > 0 &&
  code.trim().length <= 64 &&
  DEVICE_CODE_REGEX.test(code.trim());

const isValidPhone = (phone) =>
  typeof phone === "string" && PHONE_REGEX.test(phone.trim());

const isValidGeoJSONGeometry = (geometry, expectedType = null) => {
  if (!geometry || typeof geometry !== "object" || Array.isArray(geometry)) {
    return false;
  }

  if (typeof geometry.type !== "string") {
    return false;
  }

  if (expectedType && geometry.type !== expectedType) {
    return false;
  }

  if (!Array.isArray(geometry.coordinates)) {
    return false;
  }

  if (geometry.type === "Point") {
    return (
      geometry.coordinates.length === 2 &&
      Number.isFinite(Number(geometry.coordinates[0])) &&
      Number.isFinite(Number(geometry.coordinates[1]))
    );
  }

  if (geometry.type === "Polygon") {
    return (
      geometry.coordinates.length > 0 &&
      Array.isArray(geometry.coordinates[0]) &&
      geometry.coordinates[0].length >= 4
    );
  }

  return true;
};

module.exports = {
  isValidEmail,
  isValidUsername,
  isStrongPassword,
  isValidDeviceCode,
  isValidPhone,
  isValidGeoJSONGeometry,
};
