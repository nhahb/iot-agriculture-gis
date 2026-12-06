export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:3000"
).replace(/\/+$/, "");

export const SOIL_DRY_ADC = 3200;
export const SOIL_WET_ADC = 1300;
export const SOIL_HYSTERESIS = 5;
export const MAX_SOIL_THRESHOLD = 100 - SOIL_HYSTERESIS;

export const convertSoilAdcToPercent = (adc) => {
  if (adc === null || adc === undefined) {
    return null;
  }

  const adcValue = Number(adc);
  if (!Number.isFinite(adcValue)) {
    return null;
  }

  const percentage =
    ((SOIL_DRY_ADC - adcValue) / (SOIL_DRY_ADC - SOIL_WET_ADC)) * 100;

  return Math.round(Math.min(100, Math.max(0, percentage)));
};
