#include <DHT.h>

// ================= PIN DEFINITIONS =================

#define DHT_PIN       4
#define DHT_TYPE      DHT11

#define PULSE_PIN     34
#define GAS_PIN       35

// ================= OBJECT =================

DHT dht(DHT_PIN, DHT_TYPE);

// ================= VARIABLES =================

int pulseRaw = 0;
int gasRaw = 0;

float temperature = 0;
float humidity = 0;

// Pulse calculation
unsigned long lastBeatTime = 0;
int BPM = 0;

int pulseThreshold = 2000;

// ================= SETUP =================

void setup()
{
  Serial.begin(115200);

  delay(1000);

  dht.begin();

  analogReadResolution(12);

  Serial.println();
  Serial.println("================================");
  Serial.println(" SMART MINING JACKET TEST");
  Serial.println(" ESP32 + DHT11 + PULSE + GAS");
  Serial.println("================================");
  Serial.println();

  delay(2000);
}

// ================= LOOP =================

void loop()
{
  // ---------------------------------
  // DHT11
  // ---------------------------------

  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  // ---------------------------------
  // GAS SENSOR
  // ---------------------------------

  gasRaw = analogRead(GAS_PIN);

  // ---------------------------------
  // PULSE SENSOR
  // ---------------------------------

  pulseRaw = analogRead(PULSE_PIN);

  calculateBPM();

  // ---------------------------------
  // SERIAL MONITOR OUTPUT
  // ---------------------------------

  Serial.println("--------------------------------");

  if (isnan(temperature) || isnan(humidity))
  {
    Serial.println("DHT11 : SENSOR ERROR");
  }
  else
  {
    Serial.print("Temperature : ");
    Serial.print(temperature);
    Serial.println(" °C");

    Serial.print("Humidity    : ");
    Serial.print(humidity);
    Serial.println(" %");
  }

  Serial.print("Pulse Raw   : ");
  Serial.println(pulseRaw);

  Serial.print("Heart Rate  : ");

  if (BPM > 0)
  {
    Serial.print(BPM);
    Serial.println(" BPM");
  }
  else
  {
    Serial.println("Detecting...");
  }

  Serial.print("Gas Raw     : ");
  Serial.println(gasRaw);

  // ---------------------------------
  // STATUS
  // ---------------------------------

  printStatus();

  delay(500);
}

// ==================================================
// BPM CALCULATION
// ==================================================

void calculateBPM()
{
  static bool pulseDetected = false;

  unsigned long currentTime = millis();

  // Detect pulse crossing threshold
  if (pulseRaw > pulseThreshold && !pulseDetected)
  {
    pulseDetected = true;

    if (lastBeatTime > 0)
    {
      unsigned long beatInterval =
          currentTime - lastBeatTime;

      // Valid heart beat range
      if (beatInterval >= 300 &&
          beatInterval <= 1500)
      {
        BPM = 60000 / beatInterval;
      }
    }

    lastBeatTime = currentTime;
  }

  // Reset after signal falls
  if (pulseRaw < pulseThreshold - 100)
  {
    pulseDetected = false;
  }
}

// ==================================================
// STATUS
// ==================================================

void printStatus()
{
  bool danger = false;
  bool warning = false;

  // Temperature
  if (!isnan(temperature))
  {
    if (temperature > 40)
    {
      danger = true;
    }
    else if (temperature > 35)
    {
      warning = true;
    }
  }

  // Gas
  // IMPORTANT:
  // These are ONLY prototype raw-value thresholds.
  // MQ sensors need calibration for real gas concentration.

  if (gasRaw > 3000)
  {
    danger = true;
  }
  else if (gasRaw > 2000)
  {
    warning = true;
  }

  // Heart rate
  if (BPM > 0)
  {
    if (BPM < 50 || BPM > 120)
    {
      danger = true;
    }
    else if (BPM < 60 || BPM > 100)
    {
      warning = true;
    }
  }

  Serial.print("STATUS      : ");

  if (danger)
  {
    Serial.println("DANGER");
  }
  else if (warning)
  {
    Serial.println("WARNING");
  }
  else
  {
    Serial.println("SAFE");
  }
}
