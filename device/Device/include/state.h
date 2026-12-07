#ifndef STATE_H
#define STATE_H

#include <Arduino.h>
#include <Preferences.h>
#include "config.h"

enum ControlMode {
    MODE_AUTO = 0,
    MODE_MANUAL = 1
};

// ================== TIMERS ==================
unsigned long lastSensorTime = 0;
unsigned long lastPublishTime = 0;
unsigned long lastReconnectAttempt = 0;
unsigned long lastWiFiAttempt = 0;
unsigned long lastOLEDTime = 0;

// ================== SENSOR & SYSTEM STATE ==================
float temp = NAN;
float humidity = NAN;
float heatIndex = NAN;
int adcValue = 0;
float soilMoisturePercent = 0.0;

bool pumpState = false;
ControlMode controlMode = MODE_AUTO;
float soilPumpThreshold = DEFAULT_SOIL_THRESHOLD;

bool soilLowEventActive = false;
int dhtErrorCount = 0;
bool dhtErrorEventActive = false;
bool oledReady = false;

// ================== LOCAL SCHEDULE & NTP STATE (LCU-STYLE) ==================
#define MAX_LOCAL_SCHEDULES 12

struct LocalSchedule {
    uint16_t id;
    uint8_t hour;
    uint8_t minute;
    uint16_t durationMin;
    uint8_t daysMask; // bit 0 = Mon (1) ... bit 6 = Sun (7)
};

LocalSchedule localSchedules[MAX_LOCAL_SCHEDULES];
uint8_t localScheduleCount = 0;

bool scheduleActive = false;
unsigned long scheduleEndMs = 0;
int32_t lastScheduleMinuteKey = -1;
unsigned long lastScheduleCheckMs = 0;

bool ntpConfigured = false;
bool ntpTimeSynced = false;
bool bootStatusSent = false;

// ================== NVS PERSISTENCE ==================
Preferences preferences;
const char* NVS_NAMESPACE = "irrigation";

inline void loadSettingsFromNVS() {
    if (!preferences.begin(NVS_NAMESPACE, true)) {
        return;
    }

    soilPumpThreshold = preferences.getFloat(
        "threshold",
        DEFAULT_SOIL_THRESHOLD
    );

    if (
        isnan(soilPumpThreshold) ||
        soilPumpThreshold < 0.0 ||
        soilPumpThreshold > (100.0 - SOIL_HYSTERESIS)
    ) {
        soilPumpThreshold = DEFAULT_SOIL_THRESHOLD;
    }

    uint8_t savedMode = preferences.getUChar("mode", MODE_AUTO);
    controlMode = (savedMode == MODE_MANUAL) ? MODE_MANUAL : MODE_AUTO;

    preferences.end();
}

inline void saveThresholdToNVS(float threshold) {
    if (!preferences.begin(NVS_NAMESPACE, false)) {
        return;
    }
    preferences.putFloat("threshold", threshold);
    preferences.end();
}

inline void saveModeToNVS(ControlMode mode) {
    if (!preferences.begin(NVS_NAMESPACE, false)) {
        return;
    }
    preferences.putUChar("mode", static_cast<uint8_t>(mode));
    preferences.end();
}

inline float convertSoilAdcToPercent(int adc) {
    float percentage =
        ((SOIL_DRY_ADC - adc) * 100.0f) /
        (SOIL_DRY_ADC - SOIL_WET_ADC);

    return constrain(percentage, 0.0f, 100.0f);
}

#endif
