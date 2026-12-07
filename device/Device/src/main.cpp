#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "DHT.h"

#include "config.h"
#include "state.h"
#include "oled_display.h"
#include "pump_controller.h"
#include "schedule_manager.h"
#include "sensor_manager.h"
#include "mqtt_manager.h"

// ================== HARDWARE & NETWORK OBJECTS ==================
WiFiClientSecure espClient;
PubSubClient client(espClient);
DHT dht(DHTPIN, DHTTYPE);
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);

// ================== SETUP ==================
void setup() {
    Serial.begin(115200);

    // Khôi phục threshold, mode và lịch tưới cục bộ từ bộ nhớ NVS
    loadSettingsFromNVS();
    loadSchedulesFromNVS();

    // Khởi tạo màn hình OLED
    initOLED();

    // Cấu hình Wi-Fi & TLS MQTT với chứng chỉ ISRG Root X1 CA
    WiFi.mode(WIFI_STA);
    espClient.setCACert(HIVEMQ_ROOT_CA);

    client.setServer(mqtt_server, mqtt_port);
    client.setCallback(callback);
    client.setBufferSize(1024);

    // Khởi tạo cảm biến & relay
    dht.begin();
    analogSetPinAttenuation(AOUT_PIN, ADC_11db);

    pinMode(RELAY_PIN, OUTPUT);
    digitalWrite(RELAY_PIN, RELAY_OFF);
    pumpState = false;

    Serial.println("System initialized");
    Serial.println("Pump default state: OFF");
    Serial.print("Loaded control mode: ");
    Serial.println(controlMode == MODE_AUTO ? "AUTO" : "MANUAL");
    Serial.print("Loaded soil threshold: ");
    Serial.print(soilPumpThreshold);
    Serial.println(" %");

    updateOLED();
}

// ================== LOOP ==================
void loop() {
    handleWiFi();
    handleMQTT();
    handleLocalSchedules();
    handleSensor();
    handlePublish();
    handleOLED();
}
