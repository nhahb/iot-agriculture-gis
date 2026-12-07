#ifndef SCHEDULE_MANAGER_H
#define SCHEDULE_MANAGER_H

#include <Arduino.h>
#include <ArduinoJson.h>
#include <time.h>
#include "config.h"
#include "state.h"
#include "pump_controller.h"

// Múi giờ Việt Nam: UTC+7 (25200 giây), không DST
static const long GMT_OFFSET_SEC = 7L * 3600L;
static const int DAYLIGHT_OFFSET_SEC = 0;

inline void ensureNTPConfigured() {
    if (ntpConfigured) {
        return;
    }
    configTime(
        GMT_OFFSET_SEC,
        DAYLIGHT_OFFSET_SEC,
        "pool.ntp.org",
        "time.google.com",
        "time.nist.gov"
    );
    ntpConfigured = true;
    Serial.println("[NTP] Configured UTC+7 (Asia/Ho_Chi_Minh)");
}

inline void saveSchedulesToNVS() {
    if (!preferences.begin(NVS_NAMESPACE, false)) {
        Serial.println("[Schedule] Failed to open NVS for write");
        return;
    }

    preferences.putUChar("sched_cnt", localScheduleCount);
    if (localScheduleCount > 0) {
        preferences.putBytes(
            "sched_blob",
            localSchedules,
            sizeof(LocalSchedule) * localScheduleCount
        );
    } else {
        preferences.remove("sched_blob");
    }

    preferences.end();
}

inline void loadSchedulesFromNVS() {
    localScheduleCount = 0;

    if (!preferences.begin(NVS_NAMESPACE, true)) {
        return;
    }

    uint8_t count = preferences.getUChar("sched_cnt", 0);
    if (count > MAX_LOCAL_SCHEDULES) {
        count = 0;
    }

    if (count > 0) {
        size_t expectedBytes = sizeof(LocalSchedule) * count;
        size_t readBytes = preferences.getBytes(
            "sched_blob",
            localSchedules,
            expectedBytes
        );
        if (readBytes == expectedBytes) {
            localScheduleCount = count;
        } else {
            localScheduleCount = 0;
        }
    }

    preferences.end();

    Serial.print("[Schedule] Loaded from NVS: ");
    Serial.print(localScheduleCount);
    Serial.println(" schedule(s)");
}

inline bool applySyncedSchedules(JsonVariantConst schedulesVariant) {
    if (!schedulesVariant.is<JsonArrayConst>()) {
        Serial.println("[Schedule] sync_schedules must be an array");
        return false;
    }

    JsonArrayConst arr = schedulesVariant.as<JsonArrayConst>();
    uint8_t count = 0;

    for (JsonVariantConst item : arr) {
        if (count >= MAX_LOCAL_SCHEDULES) {
            break;
        }
        if (!item.is<JsonObjectConst>()) {
            continue;
        }

        int h = item["h"] | -1;
        int m = item["m"] | -1;
        int d = item["d"] | 0;
        int days = item["days"] | 0;
        int id = item["id"] | 0;

        if (h < 0 || h > 23 || m < 0 || m > 59 || d < 1 || d > 180 || days <= 0) {
            continue;
        }

        localSchedules[count].id = static_cast<uint16_t>(id);
        localSchedules[count].hour = static_cast<uint8_t>(h);
        localSchedules[count].minute = static_cast<uint8_t>(m);
        localSchedules[count].durationMin = static_cast<uint16_t>(d);
        localSchedules[count].daysMask = static_cast<uint8_t>(days & 0x7F);
        count++;
    }

    localScheduleCount = count;
    saveSchedulesToNVS();

    Serial.print("[Schedule] Synced & saved to NVS: ");
    Serial.print(localScheduleCount);
    Serial.println(" schedule(s)");
    return true;
}

inline void handleLocalSchedules() {
    unsigned long nowMs = millis();

    // 1. Tự động tắt bơm khi hết thời lượng hẹn giờ (an toàn khi tràn millis)
    if (scheduleActive && (long)(nowMs - scheduleEndMs) >= 0) {
        scheduleActive = false;
        Serial.println("[Schedule] Duration completed -> stopping pump");
        setPumpState(false, "schedule");
    }

    // 2. Kiểm tra đồng hồ mỗi 1 giây
    if (nowMs - lastScheduleCheckMs < 1000UL) {
        return;
    }
    lastScheduleCheckMs = nowMs;

    struct tm timeinfo;
    if (!getLocalTime(&timeinfo, 10)) {
        return;
    }

    // Chỉ tin cậy khi năm >= 2020 (đã đồng bộ NTP)
    if (timeinfo.tm_year + 1900 < 2020) {
        return;
    }

    if (!ntpTimeSynced) {
        ntpTimeSynced = true;
        char timeBuf[32];
        strftime(timeBuf, sizeof(timeBuf), "%Y-%m-%d %H:%M:%S", &timeinfo);
        Serial.print("[NTP] Time synced (UTC+7): ");
        Serial.println(timeBuf);
    }

    if (localScheduleCount == 0) {
        return;
    }

    int32_t minuteKey =
        ((timeinfo.tm_yday * 24) + timeinfo.tm_hour) * 60 + timeinfo.tm_min;
    if (minuteKey == lastScheduleMinuteKey) {
        return;
    }
    lastScheduleMinuteKey = minuteKey;

    // tm_wday: 0=Sun, 1=Mon..6=Sat -> ISO bit: Mon=bit0 .. Sun=bit6
    uint8_t isoDay = (timeinfo.tm_wday == 0) ? 7 : static_cast<uint8_t>(timeinfo.tm_wday);
    uint8_t dayBit = static_cast<uint8_t>(1U << (isoDay - 1));

    for (uint8_t i = 0; i < localScheduleCount; i++) {
        const LocalSchedule& sc = localSchedules[i];
        if (
            sc.hour == timeinfo.tm_hour &&
            sc.minute == timeinfo.tm_min &&
            (sc.daysMask & dayBit) != 0
        ) {
            scheduleActive = true;
            scheduleEndMs = nowMs + static_cast<unsigned long>(sc.durationMin) * 60000UL;

            Serial.print("[Schedule] Triggered local schedule #");
            Serial.print(sc.id);
            Serial.print(" for ");
            Serial.print(sc.durationMin);
            Serial.println(" minute(s)");

            setPumpState(true, "schedule");
            break;
        }
    }
}

#endif
