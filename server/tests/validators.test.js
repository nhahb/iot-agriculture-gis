const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  isValidEmail,
  isValidUsername,
  isStrongPassword,
  isValidDeviceCode,
  isValidPhone,
  isValidGeoJSONGeometry,
} = require("../middlewares/validators");

describe("Backend Input Validators", () => {
  it("validates email addresses properly", () => {
    assert.equal(isValidEmail("farmer@example.com"), true);
    assert.equal(isValidEmail("  user.name+1@agri.vn  "), true);
    assert.equal(isValidEmail("not-an-email"), false);
    assert.equal(isValidEmail("missing@domain"), false);
    assert.equal(isValidEmail(""), false);
    assert.equal(isValidEmail(null), false);
  });

  it("validates usernames properly", () => {
    assert.equal(isValidUsername("Farmer01"), true);
    assert.equal(isValidUsername("Nguyen Van A"), true);
    assert.equal(isValidUsername("ab"), false); // too short
    assert.equal(isValidUsername("123start"), false); // must start with letter
    assert.equal(isValidUsername("user@invalid"), false);
  });

  it("enforces strong passwords (8-24 chars, upper, lower, digit, special)", () => {
    assert.equal(isStrongPassword("Agri@2026"), true);
    assert.equal(isStrongPassword("weakpass"), false);
    assert.equal(isStrongPassword("NoSpecial123"), false);
    assert.equal(isStrongPassword("NOLOWER1!"), false);
    assert.equal(isStrongPassword("Short1!"), false);
  });

  it("validates MQTT device_code format", () => {
    assert.equal(isValidDeviceCode("unit01"), true);
    assert.equal(isValidDeviceCode("ESP32_Pro-02"), true);
    assert.equal(isValidDeviceCode("esp32/unit01"), false); // slash disallowed
    assert.equal(isValidDeviceCode("unit 01"), false);
    assert.equal(isValidDeviceCode(""), false);
  });

  it("validates phone numbers", () => {
    assert.equal(isValidPhone("0912345678"), true);
    assert.equal(isValidPhone("+84 912-345-678"), true);
    assert.equal(isValidPhone("123"), false);
    assert.equal(isValidPhone("0912abc678"), false);
  });

  it("validates GeoJSON Point and Polygon geometries", () => {
    const validPoint = { type: "Point", coordinates: [105.874, 20.973] };
    const invalidPoint = { type: "Point", coordinates: [105.874] };
    const validPolygon = {
      type: "Polygon",
      coordinates: [
        [
          [105.87, 20.97],
          [105.88, 20.97],
          [105.88, 20.98],
          [105.87, 20.97],
        ],
      ],
    };

    assert.equal(isValidGeoJSONGeometry(validPoint, "Point"), true);
    assert.equal(isValidGeoJSONGeometry(invalidPoint, "Point"), false);
    assert.equal(isValidGeoJSONGeometry(validPoint, "Polygon"), false);
    assert.equal(isValidGeoJSONGeometry(validPolygon, "Polygon"), true);
    assert.equal(isValidGeoJSONGeometry(null, "Polygon"), false);
  });
});
