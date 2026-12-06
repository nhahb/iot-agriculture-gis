#ifndef OLED_DISPLAY_H
#define OLED_DISPLAY_H

#include <Wire.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "config.h"
#include "state.h"

extern Adafruit_SSD1306 display;
extern PubSubClient client;

inline void initOLED() {
    Wire.begin(OLED_SDA, OLED_SCL);

    if (display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS)) {
        oledReady = true;

        display.clearDisplay();
        display.setTextColor(SSD1306_WHITE);
        display.setTextSize(1);
        display.setCursor(20, 20);
        display.println("SYSTEM STARTING");
        display.setCursor(30, 34);
        display.println(device_id);
        display.display();

        Serial.println("OLED initialized");
    } else {
        Serial.println("OLED initialization failed");
    }
}

inline void updateOLED() {
    if (!oledReady) {
        return;
    }

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);
    display.setTextWrap(false);

    display.setCursor(16, 0);
    display.print("SMART IRRIGATION");
    display.drawFastHLine(0, 9, SCREEN_WIDTH, SSD1306_WHITE);

    display.setCursor(0, 13);
    display.print("T:");
    if (isnan(temp)) {
        display.print("--.-");
    } else {
        display.print(temp, 1);
    }

    display.print("C H:");
    if (isnan(humidity)) {
        display.print("--.-");
    } else {
        display.print(humidity, 1);
    }
    display.print("%");

    display.setCursor(0, 23);
    display.print("Soil:");
    display.print(soilMoisturePercent, 1);
    display.print("% M:");
    display.print(controlMode == MODE_AUTO ? "AUTO" : "MANUAL");

    display.setCursor(0, 33);
    display.print("Pump:");
    display.print(pumpState ? "ON " : "OFF");
    display.print(" Th:");
    display.print(soilPumpThreshold, 1);
    display.print("%");

    display.setCursor(0, 43);
    display.print("WiFi:");
    if (WiFi.status() == WL_CONNECTED) {
        display.print("OK ");
        display.print(WiFi.RSSI());
        display.print("dBm");
    } else {
        display.print("DISCONNECTED");
    }

    display.setCursor(0, 53);
    display.print("MQTT:");
    display.print(client.connected() ? "ONLINE" : "OFFLINE");

    display.display();
}

inline void handleOLED() {
    unsigned long now = millis();
    if (now - lastOLEDTime < oledInterval) {
        return;
    }
    lastOLEDTime = now;
    updateOLED();
}

#endif
