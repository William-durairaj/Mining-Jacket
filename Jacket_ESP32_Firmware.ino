/*
  ==================================================================================
  AegisMine | Smart Safety Jacket Hardware Telemetry Client (ESP32 Firmware)
  ==================================================================================
  This sketch connects an ESP32 microcontroller to Wi-Fi and publishes real-time 
  physiological and environmental telemetry to the AegisMine Command Dashboard 
  via a public MQTT broker (broker.hivemq.com).

  Prerequisites (Arduino IDE Library Manager):
  1. PubSubClient by Nick O'Leary
  
  Wiring Guide for Optional Real Sensors:
  - Pulse Heart Rate Sensor (e.g., MAX30102): Connected via I2C (SDA/SCL pins)
  - Temperature/Humidity (e.g., DHT22): Data pin connected to GPIO 15
  - Toxic Gas Sensor (e.g., MQ-135): Analog output connected to ADC pin (GPIO 34)
*/

#include <WiFi.h>
#include <PubSubClient.h>

// ---------------------- Wi-Fi Configuration ----------------------
const char* ssid     = "YOUR_WIFI_SSID";         // Replace with your WiFi SSID
const char* password = "YOUR_WIFI_PASSWORD";     // Replace with your WiFi Password

// ---------------------- MQTT Broker Configuration ----------------
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port     = 1883;                  // Standard non-secure MQTT port

// ---------------------- Jacket Client Config ---------------------
// Change this unique ID for each safety jacket deployed!
const char* jacket_id = "MW-888";
const char* miner_name = "Frank Stone";
const char* miner_role = "Rescue Specialist";
const char* starting_drift = "Level 2 Drift";   // Map assignment path

// Topic name to publish telemetry
const char* telemetry_topic = "aegismine/jackets/MW-888/telemetry";

// ---------------------- Global Variables -------------------------
WiFiClient espClient;
PubSubClient client(espClient);
unsigned long lastMsgTime = 0;
const long interval = 2000;                      // Telemetry frequency (2 seconds)
float battery_level = 100.0;

// DHT / Sensor mocks
int mock_heart_rate = 72;
float mock_temperature = 36.8;
int mock_gas_ppm = 12;

void setup() {
  Serial.begin(115200);
  delay(10);
  
  Serial.println();
  Serial.print("Initializing AegisMine Smart Jacket: ");
  Serial.println(jacket_id);

  setup_wifi();
  client.setServer(mqtt_server, mqtt_port);
}

void setup_wifi() {
  delay(10);
  Serial.println();
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);

  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.println("WiFi Connected successfully!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());
}

// Reconnect to MQTT broker if connection drops
void reconnect_mqtt() {
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection to broker...");
    
    // Generate a unique client ID based on MAC address
    String clientId = "AegisMineJacket-";
    clientId += String(random(0xffff), HEX);

    // Attempt to connect
    if (client.connect(clientId.c_str())) {
      Serial.println("CONNECTED to MQTT broker!");
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.println(" trying again in 5 seconds");
      delay(5000);
    }
  }
}

void loop() {
  // Ensure we are connected to WiFi and MQTT
  if (WiFi.status() != WL_CONNECTED) {
    setup_wifi();
  }
  if (!client.connected()) {
    reconnect_mqtt();
  }
  client.loop();

  unsigned long now = millis();
  if (now - lastMsgTime > interval) {
    lastMsgTime = now;

    // -----------------------------------------------------------
    // Read Jacket Sensors (Simulated Walks / Real IO pins)
    // -----------------------------------------------------------
    // Replace these sections with real digital/analog reads:
    // e.g. mock_heart_rate = readHeartRateSensor();
    
    mock_heart_rate += random(-3, 4); // Random walk delta -3 to +3
    mock_heart_rate = constrain(mock_heart_rate, 60, 130);

    mock_temperature += random(-1, 2) * 0.1; // Delta -0.1 or +0.1
    mock_temperature = constrain(mock_temperature, 35.5, 39.2);

    mock_gas_ppm += random(-2, 3); // Delta -2 to +2
    mock_gas_ppm = constrain(mock_gas_ppm, 5, 65);

    battery_level -= 0.02; // Drain battery slightly
    if (battery_level < 5.0) battery_level = 100.0; // Recharge reset mock

    // -----------------------------------------------------------
    // Construct JSON Telemetry Payload
    // -----------------------------------------------------------
    String payload = "{";
    payload += "\"name\":\"" + String(miner_name) + "\",";
    payload += "\"role\":\"" + String(miner_role) + "\",";
    payload += "\"heartRate\":" + String(mock_heart_rate) + ",";
    payload += "\"temperature\":" + String(mock_temperature, 1) + ",";
    payload += "\"humidity\":" + String(random(55, 75)) + ",";
    payload += "\"gas\":" + String(mock_gas_ppm) + ",";
    payload += "\"battery\":" + String(battery_level, 2) + ",";
    payload += "\"level\":\"" + String(starting_drift) + "\",";
    payload += "\"isHardware\":true";
    payload += "}";

    Serial.print("Publishing Telemetry packet: ");
    Serial.println(payload);

    // Publish to broker
    if (client.publish(telemetry_topic, payload.c_str())) {
      Serial.println("Packet sent successfully!");
    } else {
      Serial.println("Publish failed. Check broker connection.");
    }
  }
}
