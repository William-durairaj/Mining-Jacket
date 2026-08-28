import serial
import json
import time
import re
import sys

PORT = "COM8"
BAUD = 115200

print("==================================================")
print("   AegisMine ESP32 Bridge — COM8 @ 115200 baud")
print("==================================================")

try:
    ser = serial.Serial(PORT, BAUD, timeout=1)
    ser.reset_input_buffer()
except Exception as e:
    print(f"[ERROR] Could not open {PORT}: {e}")
    sys.exit(1)

print(f"Connected to {PORT}! Streaming to telemetry.json...\n")

telemetry = {
    "heartRate": "Detecting...",
    "envTemp": 24.0,
    "humidity": 60.0,
    "gas": 12,
    "status": "SAFE",
    "lastUpdate": 0.0
}

buffer = ""

try:
    while True:
        if ser.in_waiting > 0:
            raw = ser.read(ser.in_waiting)
            text = raw.decode("utf-8", errors="ignore")
            buffer += text

            while "\n" in buffer:
                line, buffer = buffer.split("\n", 1)
                line = line.strip()
                if not line:
                    continue

                print(f"  [ESP32] {line}")

                updated = False

                if re.search(r"DHT11\s*:\s*SENSOR\s*ERROR", line, re.IGNORECASE):
                    telemetry["envTemp"] = "Sensor Error"
                    telemetry["humidity"] = "Sensor Error"
                    updated = True

                m = re.search(r"Temperature\s*:\s*([\d\.]+)", line, re.IGNORECASE)
                if m:
                    telemetry["envTemp"] = float(m.group(1))
                    updated = True

                m = re.search(r"Humidity\s*:\s*([\d\.]+)", line, re.IGNORECASE)
                if m:
                    telemetry["humidity"] = float(m.group(1))
                    updated = True

                m = re.search(r"Heart\s*Rate\s*:\s*(\d+)\s*BPM", line, re.IGNORECASE)
                if m:
                    telemetry["heartRate"] = int(m.group(1))
                    updated = True

                if re.search(r"Heart\s*Rate\s*:\s*Detecting", line, re.IGNORECASE):
                    telemetry["heartRate"] = "Detecting..."
                    updated = True

                m = re.search(r"Gas\s*Raw\s*:\s*(\d+)", line, re.IGNORECASE)
                if m:
                    raw_gas = int(m.group(1))
                    telemetry["gas"] = round((raw_gas / 4095.0) * 80)
                    updated = True

                m = re.search(r"STATUS\s*:\s*(\w+)", line, re.IGNORECASE)
                if m:
                    telemetry["status"] = m.group(1).upper()
                    updated = True

                if updated:
                    telemetry["lastUpdate"] = time.time()
                    with open("telemetry.json", "w") as f:
                        json.dump(telemetry, f)

        time.sleep(0.05)

except KeyboardInterrupt:
    print("\nStopping bridge...")
finally:
    ser.close()
    print("COM8 closed.")
