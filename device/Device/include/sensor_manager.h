#ifndef SENSOR_MANAGER_H
#define SENSOR_MANAGER_H

#include <Arduino.h>
#include "DHT.h"
#include "config.h"
#include "state.h"
#include "pump_controller.h"
#include "oled_display.h"

extern DHT dht;
extern PubSubClient client;

inline void handleSensor() {
    unsigned long now = millis();
    if (now - lastSensorTime < sensorInterval) {
        return;
    }
    lastSensorTime = now;

    // Đọc cảm biến độ ẩm đất
    adcValue = analogRead(AOUT_PIN);
    soilMoisturePercent = convertSoilAdcToPercent(adcValue);

    if (controlMode == MODE_AUTO) {
        handleAutomaticPump();
    }

    // Đọc DHT11
    float newHumidity = dht.readHumidity();
    float newTemp = dht.readTemperature();

    if (isnan(newHumidity) || isnan(newTemp)) {
        dhtErrorCount++;
        Serial.print("DHT error count: ");
        Serial.println(dhtErrorCount);

        if (
            dhtErrorCount >= DHT_ERROR_LIMIT &&
            !dhtErrorEventActive &&
            client.connected()
        ) {
            publishEvent(
                "sensor_error",
                "critical",
                "dht11",
                NAN,
                "automatic"
            );
            dhtErrorEventActive = true;
            Serial.println("DHT error event sent");
        }
    } else {
        if (dhtErrorEventActive && client.connected()) {
            publishEvent(
                "sensor_recovered",
                "info",
                "dht11",
                NAN,
                "automatic"
            );
            dhtErrorEventActive = false;
            Serial.println("DHT recovered event sent");
        }

        dhtErrorCount = 0;
        humidity = newHumidity;
        temp = newTemp;
        heatIndex = dht.computeHeatIndex(temp, humidity, false);
    }

    Serial.println("========================");
    Serial.println("Sensor updated");

    if (!isnan(temp)) {
        Serial.print("Temperature: ");
        Serial.print(temp);
        Serial.println(" °C");
    }

    if (!isnan(humidity)) {
        Serial.print("Humidity: ");
        Serial.print(humidity);
        Serial.println(" %");
    }

    if (!isnan(heatIndex)) {
        Serial.print("Heat index: ");
        Serial.print(heatIndex);
        Serial.println(" °C");
    }

    Serial.print("Soil ADC: ");
    Serial.println(adcValue);
    Serial.print("Soil moisture: ");
    Serial.print(soilMoisturePercent);
    Serial.println(" %");
    Serial.print("Pump: ");
    Serial.println(pumpState ? "ON" : "OFF");

    updateOLED();
}

#endif
