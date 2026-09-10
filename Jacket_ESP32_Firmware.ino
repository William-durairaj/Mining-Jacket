// ================================================================
// AegisMine Smart Mining Jacket - ESP32 Firmware
// Sensors : DHT11 (Temp + Humidity) | Pulse | MQ Gas
// Output  : Serial Monitor (115200) + WiFi HTTP JSON Server
// ================================================================

#include <WiFi.h>
#include <WebServer.h>
#include <DHT.h>

// ================================================================
// *** CONFIGURE YOUR WIFI HERE ***
// ================================================================

const char* WIFI_SSID     = "YOUR_WIFI_NAME";     // <-- Replace with your WiFi SSID
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD"; // <-- Replace with your WiFi Password

// *** OPTIONAL: Set a Static IP so the address never changes ***
// Comment out all four lines below to use dynamic DHCP IP instead
IPAddress STATIC_IP(192, 168, 1, 200);   // Desired static IP for the ESP32
IPAddress GATEWAY(192, 168, 1, 1);       // Your router's IP (usually x.x.x.1)
IPAddress SUBNET(255, 255, 255, 0);
IPAddress DNS_SERVER(8, 8, 8, 8);

// ================================================================
// *** JACKET / MINER IDENTITY (sent in JSON) ***
// ================================================================

const char* JACKET_ID   = "MW-101";       // Must match the ID in the dashboard
const char* MINER_NAME  = "Marcus Vance"; // Will appear on the dashboard card
const char* MINER_ROLE  = "Drill Operator";
const char* MINE_LEVEL  = "Level 1 Drift";

// ================================================================
// PIN DEFINITIONS
// ================================================================

#define DHT_PIN       4
#define DHT_TYPE      DHT11
#define PULSE_PIN     34
#define GAS_PIN       35

// ================================================================
// OBJECTS
// ================================================================

DHT dht(DHT_PIN, DHT_TYPE);
WebServer server(80); // HTTP server on port 80

// ================================================================
// SENSOR VARIABLES
// ================================================================

int   pulseRaw     = 0;
int   gasRaw       = 0;
float temperature  = 0;
float humidity     = 0;
int   BPM          = 0;
int   gasPPM       = 0;
float batteryPct   = 95.0; // Simulated battery (replace with actual ADC read if available)

// BPM tracking
unsigned long lastBeatTime  = 0;
int pulseThreshold          = 2000;

// Status string
String statusStr = "SAFE";

// ================================================================
// SETUP
// ================================================================

void setup()
{
  Serial.begin(115200);
  delay(1000);
  dht.begin();
  analogReadResolution(12);

  Serial.println();
  Serial.println("================================================");
  Serial.println("  AEGISMINE SMART JACKET - FIRMWARE BOOT");
  Serial.println("  ESP32 + DHT11 + PULSE SENSOR + MQ GAS");
  Serial.println("================================================");
  Serial.println();

  // ---- WiFi Connection ----
  Serial.print("Connecting to WiFi: ");
  Serial.println(WIFI_SSID);

  // Apply static IP if configured
  if (!WiFi.config(STATIC_IP, GATEWAY, SUBNET, DNS_SERVER)) {
    Serial.println("[WARN] Static IP config failed. Using DHCP.");
  }

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int wifiTimeout = 0;
  while (WiFi.status() != WL_CONNECTED && wifiTimeout < 30) {
    delay(500);
    Serial.print(".");
    wifiTimeout++;
  }

  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("[OK] WiFi Connected!");
    Serial.print("[OK] ESP32 IP Address : ");
    Serial.println(WiFi.localIP());
    Serial.println();
    Serial.println("Dashboard URL:");
    Serial.print("  http://");
    Serial.print(WiFi.localIP());
    Serial.println("/data");
    Serial.println();
    Serial.println("  --> Type this IP in the dashboard 'Connect WiFi' button");
    Serial.println();
  } else {
    Serial.println("[WARN] WiFi connection failed! Running Serial-only mode.");
  }

  // ---- HTTP Route Handlers ----
  server.on("/data", HTTP_GET, handleDataRequest);
  server.on("/", HTTP_GET, handleRoot);
  server.on("/health", HTTP_GET, handleHealth);

  server.begin();
  Serial.println("[OK] HTTP Server started on port 80");
  Serial.println("================================================");
  Serial.println();

  delay(2000);
}

// ================================================================
// LOOP
// ================================================================

void loop()
{
  // Handle incoming HTTP requests
  server.handleClient();

  // Read DHT11
  temperature = dht.readTemperature();
  humidity    = dht.readHumidity();

  // Read Gas Sensor
  gasRaw  = analogRead(GAS_PIN);
  gasPPM  = map(gasRaw, 0, 4095, 0, 80); // Linear map: raw ADC -> 0-80 PPM range

  // Read Pulse Sensor
  pulseRaw = analogRead(PULSE_PIN);
  calculateBPM();

  // Evaluate Status
  evaluateStatus();

  // Print to Serial Monitor
  printSerialOutput();

  delay(500);
}

// ================================================================
// HTTP HANDLER: /data  --> Returns live JSON to the dashboard
// ================================================================

void handleDataRequest()
{
  // CORS headers - REQUIRED so the browser dashboard can fetch from file:///
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET");
  server.sendHeader("Cache-Control", "no-cache");

  String json = "{";
  json += "\"id\":\"" + String(JACKET_ID) + "\",";
  json += "\"name\":\"" + String(MINER_NAME) + "\",";
  json += "\"role\":\"" + String(MINER_ROLE) + "\",";
  json += "\"level\":\"" + String(MINE_LEVEL) + "\",";

  // Heart Rate
  if (BPM > 0) {
    json += "\"heartRate\":" + String(BPM) + ",";
  } else {
    json += "\"heartRate\":72,"; // fallback value while detecting
  }

  // Temperature
  if (!isnan(temperature)) {
    json += "\"temperature\":" + String(temperature, 1) + ",";
  } else {
    json += "\"temperature\":36.5,";
  }

  // Humidity
  if (!isnan(humidity)) {
    json += "\"humidity\":" + String((int)humidity) + ",";
  } else {
    json += "\"humidity\":60,";
  }

  // Gas (PPM from mapped raw ADC)
  json += "\"gas\":" + String(gasPPM) + ",";

  // Battery (replace with real ADC read if available)
  json += "\"battery\":" + String(batteryPct, 1) + ",";

  // Status
  json += "\"status\":\"" + statusStr + "\",";

  // Raw debug values
  json += "\"_gasRaw\":" + String(gasRaw) + ",";
  json += "\"_pulseRaw\":" + String(pulseRaw) + ",";
  json += "\"isHardware\":true";
  json += "}";

  server.send(200, "application/json", json);
}

// ================================================================
// HTTP HANDLER: / --> Simple info page
// ================================================================

void handleRoot()
{
  server.sendHeader("Access-Control-Allow-Origin", "*");
  String html = "<html><body style='background:#080c16;color:#f8fafc;font-family:monospace;padding:30px;'>";
  html += "<h2>&#x1F6E1; AegisMine Smart Jacket Online</h2>";
  html += "<p>Jacket ID: <b>" + String(JACKET_ID) + "</b></p>";
  html += "<p>Miner: <b>" + String(MINER_NAME) + "</b></p>";
  html += "<p>Status: <b>" + statusStr + "</b></p>";
  html += "<p>IP: <b>" + WiFi.localIP().toString() + "</b></p>";
  html += "<hr/>";
  html += "<p>Open <a style='color:#06b6d4;' href='/data'>/data</a> for live JSON</p>";
  html += "</body></html>";
  server.send(200, "text/html", html);
}

// ================================================================
// HTTP HANDLER: /health --> Simple ping check
// ================================================================

void handleHealth()
{
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.send(200, "application/json", "{\"status\":\"online\",\"id\":\"" + String(JACKET_ID) + "\"}");
}

// ================================================================
// BPM CALCULATION
// ================================================================

void calculateBPM()
{
  static bool pulseDetected = false;
  unsigned long currentTime = millis();

  if (pulseRaw > pulseThreshold && !pulseDetected)
  {
    pulseDetected = true;
    if (lastBeatTime > 0)
    {
      unsigned long beatInterval = currentTime - lastBeatTime;
      if (beatInterval >= 300 && beatInterval <= 1500)
      {
        BPM = 60000 / beatInterval;
      }
    }
    lastBeatTime = currentTime;
  }

  if (pulseRaw < pulseThreshold - 100)
  {
    pulseDetected = false;
  }
}

// ================================================================
// STATUS EVALUATOR
// ================================================================

void evaluateStatus()
{
  bool danger  = false;
  bool warning = false;

  // Temperature thresholds
  if (!isnan(temperature)) {
    if (temperature > 38.5)      danger  = true;
    else if (temperature > 37.5) warning = true;
    else if (temperature < 34.0) danger  = true;
    else if (temperature < 35.0) warning = true;
  }

  // Gas thresholds (mapped PPM)
  if (gasPPM >= 50)      danger  = true;
  else if (gasPPM >= 35) warning = true;

  // Heart Rate thresholds
  if (BPM > 0) {
    if (BPM > 120 || BPM < 50)       danger  = true;
    else if (BPM > 100 || BPM < 60)  warning = true;
  }

  if (danger)       statusStr = "DANGER";
  else if (warning) statusStr = "WARNING";
  else              statusStr = "SAFE";
}

// ================================================================
// SERIAL MONITOR OUTPUT (unchanged from your original code)
// ================================================================

void printSerialOutput()
{
  Serial.println("--------------------------------");

  if (isnan(temperature) || isnan(humidity)) {
    Serial.println("DHT11 : SENSOR ERROR");
  } else {
    Serial.print("Temperature : ");
    Serial.print(temperature);
    Serial.println(" C");

    Serial.print("Humidity    : ");
    Serial.print(humidity);
    Serial.println(" %");
  }

  Serial.print("Pulse Raw   : ");
  Serial.println(pulseRaw);

  Serial.print("Heart Rate  : ");
  if (BPM > 0) {
    Serial.print(BPM);
    Serial.println(" BPM");
  } else {
    Serial.println("Detecting...");
  }

  Serial.print("Gas Raw     : ");
  Serial.println(gasRaw);

  Serial.print("Gas PPM     : ");
  Serial.println(gasPPM);

  Serial.print("STATUS      : ");
  Serial.println(statusStr);

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("WiFi IP     : ");
    Serial.println(WiFi.localIP());
  }
}
