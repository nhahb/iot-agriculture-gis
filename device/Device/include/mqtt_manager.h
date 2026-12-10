#ifndef MQTT_MANAGER_H
#define MQTT_MANAGER_H

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"
#include "state.h"
#include "pump_controller.h"
#include "schedule_manager.h"
#include "oled_display.h"
#include "../secrets.h"

extern PubSubClient client;

inline void handleWiFi() {
    if (WiFi.status() == WL_CONNECTED) {
        ensureNTPConfigured();
        return;
    }

    unsigned long now = millis();
    if (lastWiFiAttempt != 0 && (now - lastWiFiAttempt < wifiReconnectInterval)) {
        return;
    }

    lastWiFiAttempt = now;
    Serial.println("Connecting WiFi...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

inline void callback(char* topic, byte* payload, unsigned int length) {
    Serial.print("Received topic: ");
    Serial.println(topic);

    if (strcmp(topic, topic_command) != 0) {
        return;
    }

    JsonDocument doc;
    DeserializationError error = deserializeJson(doc, payload, length);

    if (error) {
        Serial.print("Invalid command JSON: ");
        Serial.println(error.c_str());
        return;
    }

    bool commandHandled = false;
    bool statusNeedsPublish = false;

    if (!doc["mode"].isNull()) {
        const char* modeCommand = doc["mode"] | "";

        if (
            strcmp(modeCommand, "auto") == 0 ||
            strcmp(modeCommand, "AUTO") == 0
        ) {
            controlMode = MODE_AUTO;
            saveModeToNVS(controlMode);
            commandHandled = true;
            statusNeedsPublish = true;

            Serial.println("Control mode set to AUTO");
            handleAutomaticPump();
        } else if (
            strcmp(modeCommand, "manual") == 0 ||
            strcmp(modeCommand, "MANUAL") == 0
        ) {
            controlMode = MODE_MANUAL;
            saveModeToNVS(controlMode);
            commandHandled = true;
            statusNeedsPublish = true;

            Serial.println("Control mode set to MANUAL");
        } else {
            Serial.println("Invalid mode. Use auto or manual");
        }
    }

    if (!doc["threshold"].isNull()) {
        if (!doc["threshold"].is<float>() && !doc["threshold"].is<int>()) {
            Serial.println("Threshold must be a number");
        } else {
            float newThreshold = doc["threshold"].as<float>();

            if (
                newThreshold >= 0.0 &&
                newThreshold <= 100.0 - SOIL_HYSTERESIS
            ) {
                soilPumpThreshold = newThreshold;
                saveThresholdToNVS(soilPumpThreshold);

                Serial.print("New soil threshold: ");
                Serial.print(soilPumpThreshold);
                Serial.println(" %");

                commandHandled = true;
                statusNeedsPublish = true;

                if (controlMode == MODE_AUTO) {
                    handleAutomaticPump();
                }
            } else {
                Serial.print("Threshold must be from 0 to ");
                Serial.println(100.0 - SOIL_HYSTERESIS);
            }
        }
    }

    if (!doc["pump"].isNull()) {
        const char* pumpCommand = doc["pump"] | "";

        if (controlMode != MODE_MANUAL) {
            Serial.println("Pump command ignored: switch to manual mode first");
        } else if (
            strcmp(pumpCommand, "on") == 0 ||
            strcmp(pumpCommand, "ON") == 0
        ) {
            setPumpState(true, "manual");
            commandHandled = true;
            statusNeedsPublish = true;
        } else if (
            strcmp(pumpCommand, "off") == 0 ||
            strcmp(pumpCommand, "OFF") == 0
        ) {
            scheduleActive = false;
            setPumpState(false, "manual");
            commandHandled = true;
            statusNeedsPublish = true;
        } else {
            Serial.println("Invalid pump command. Use on or off");
        }
    }

    if (!doc["sync_schedules"].isNull()) {
        if (applySyncedSchedules(doc["sync_schedules"])) {
            commandHandled = true;
            statusNeedsPublish = true;
        }
    }

    if (!commandHandled) {
        Serial.println("No valid command found");
        return;
    }

    if (statusNeedsPublish) {
        publishStatus();
    }

    updateOLED();
}

inline void handleMQTT() {
    if (WiFi.status() != WL_CONNECTED) {
        return;
    }

    if (!client.connected()) {
        unsigned long now = millis();
        if (now - lastReconnectAttempt < reconnectInterval) {
            return;
        }

        lastReconnectAttempt = now;
        Serial.println("Connecting MQTT...");

        const char* lastWillMessage =
            "{\"device\":\"offline\",\"pump\":\"unknown\"}";

        bool connected = client.connect(
            device_id,
            MQTT_USER,
            MQTT_PASS,
            topic_status,
            0,
            true,
            lastWillMessage
        );

        if (connected) {
            Serial.println("MQTT connected");

            if (client.subscribe(topic_command)) {
                Serial.print("Subscribed: ");
                Serial.println(topic_command);
            } else {
                Serial.println("Subscribe command failed");
            }

            publishStatus(!bootStatusSent);
            bootStatusSent = true;
        } else {
            Serial.print("MQTT connection failed, state: ");
            Serial.println(client.state());
        }

        return;
    }

    client.loop();
}

inline void handlePublish() {
    if (!client.connected()) {
        return;
    }

    unsigned long now = millis();
    if (now - lastPublishTime < publishInterval) {
        return;
    }
    lastPublishTime = now;

    JsonDocument doc;
    doc["device"] = device_id;

    if (!isnan(temp)) {
        doc["temp"] = temp;
    } else {
        doc["temp"] = nullptr;
    }

    if (!isnan(humidity)) {
        doc["humidity"] = humidity;
    } else {
        doc["humidity"] = nullptr;
    }

    if (!isnan(heatIndex)) {
        doc["heat_index"] = heatIndex;
    } else {
        doc["heat_index"] = nullptr;
    }

    doc["adc"] = adcValue;
    doc["soil_moisture"] = soilMoisturePercent;
    doc["threshold"] = soilPumpThreshold;
    doc["off_threshold"] = soilPumpThreshold + SOIL_HYSTERESIS;
    doc["uptime"] = millis() / 1000;
    doc["rssi"] = WiFi.RSSI();
    doc["firmware"] = FIRMWARE_VERSION;
    doc["pump"] = pumpState ? "on" : "off";
    doc["mode"] = controlMode == MODE_AUTO ? "auto" : "manual";

    char buffer[448];
    size_t jsonSize = serializeJson(doc, buffer, sizeof(buffer));

    if (jsonSize == 0) {
        Serial.println("JSON serialization failed");
        return;
    }

    bool published = client.publish(topic_telemetry, buffer);
    if (published) {
        Serial.println("------------------------");
        Serial.println("Published MQTT:");
        Serial.println(buffer);
    } else {
        Serial.println("MQTT publish failed");
    }
}

#endif
