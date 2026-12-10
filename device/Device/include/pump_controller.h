#ifndef PUMP_CONTROLLER_H
#define PUMP_CONTROLLER_H

#include <Arduino.h>
#include <WiFi.h>
#include <ArduinoJson.h>
#include <PubSubClient.h>
#include "config.h"
#include "state.h"
#include "oled_display.h"

extern PubSubClient client;

inline void publishEvent(
    const char* type,
    const char* severity,
    const char* value,
    float threshold,
    const char* source
) {
    if (!client.connected()) {
        Serial.println("Cannot publish event: MQTT disconnected");
        return;
    }

    JsonDocument doc;
    doc["type"] = type;
    doc["severity"] = severity;
    doc["value"] = value;

    if (!isnan(threshold)) {
        doc["threshold"] = threshold;
    }

    if (source != nullptr && strlen(source) > 0) {
        doc["source"] = source;
    }

    char buffer[256];
    size_t jsonSize = serializeJson(doc, buffer, sizeof(buffer));

    if (jsonSize == 0) {
        Serial.println("Event JSON serialization failed");
        return;
    }

    bool published = client.publish(topic_event, buffer, false);
    if (published) {
        Serial.print("Event published: ");
        Serial.println(buffer);
    } else {
        Serial.println("Event publish failed");
    }
}

inline void publishStatus(bool isBoot = false) {
    if (!client.connected()) {
        return;
    }

    JsonDocument doc;
    doc["device"] = "online";
    doc["pump"] = pumpState ? "on" : "off";
    doc["mode"] = controlMode == MODE_AUTO ? "auto" : "manual";
    doc["threshold"] = soilPumpThreshold;
    doc["off_threshold"] = soilPumpThreshold + SOIL_HYSTERESIS;
    doc["schedule_count"] = localScheduleCount;
    doc["time_synced"] = ntpTimeSynced;
    doc["firmware"] = FIRMWARE_VERSION;
    doc["rssi"] = WiFi.RSSI();
    if (isBoot) {
        doc["boot"] = true;
    }

    char buffer[384];
    size_t jsonSize = serializeJson(doc, buffer, sizeof(buffer));

    if (jsonSize == 0) {
        Serial.println("Status JSON serialization failed");
        return;
    }

    bool published = client.publish(topic_status, buffer, true);
    if (published) {
        Serial.print("Status published: ");
        Serial.println(buffer);
    } else {
        Serial.println("Status publish failed");
    }
}

inline void setPumpState(bool turnOn, const char* source = "automatic") {
    if (pumpState == turnOn) {
        return;
    }

    pumpState = turnOn;
    digitalWrite(RELAY_PIN, turnOn ? RELAY_ON : RELAY_OFF);

    Serial.print("Pump changed to: ");
    Serial.println(turnOn ? "ON" : "OFF");

    if (turnOn) {
        publishEvent(
            "pump_started",
            "info",
            "on",
            soilPumpThreshold,
            source
        );
    } else {
        publishEvent(
            "pump_stopped",
            "info",
            "off",
            soilPumpThreshold + SOIL_HYSTERESIS,
            source
        );
    }

    publishStatus();
    updateOLED();
}

inline void handleAutomaticPump() {
    if (scheduleActive) {
        return;
    }

    const float pumpOffThreshold = soilPumpThreshold + SOIL_HYSTERESIS;

    char moistureValue[16];
    snprintf(
        moistureValue,
        sizeof(moistureValue),
        "%.1f",
        soilMoisturePercent
    );

    if (soilMoisturePercent < soilPumpThreshold) {
        if (!soilLowEventActive) {
            publishEvent(
                "soil_moisture_low",
                "warning",
                moistureValue,
                soilPumpThreshold,
                "automatic"
            );
            soilLowEventActive = true;
        }

        if (!pumpState) {
            Serial.println("Soil is dry -> Pump ON");
            setPumpState(true, "automatic");
        }
        return;
    }

    if (soilMoisturePercent >= pumpOffThreshold) {
        if (soilLowEventActive) {
            publishEvent(
                "soil_moisture_recovered",
                "info",
                moistureValue,
                pumpOffThreshold,
                "automatic"
            );
            soilLowEventActive = false;
        }

        if (pumpState) {
            Serial.println("Soil is wet -> Pump OFF");
            setPumpState(false, "automatic");
        }
        return;
    }

    Serial.println("Soil moisture in hysteresis range");
}

#endif
