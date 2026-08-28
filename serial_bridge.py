import os
import re
import sys
import glob
import time
import json

# Try importing serial (pyserial). If not present, alert the user with install instructions.
try:
    import serial
except ImportError:
    print("\n[ERROR] The 'pyserial' package is not installed.")
    print("Please install it by running this command in your terminal:")
    print("    pip install pyserial")
    print("Then start this script again.\n")
    sys.exit(1)

def list_serial_ports():
    """Lists available serial COM ports."""
    if sys.platform.startswith('win'):
        ports = ['COM%s' % (i + 1) for i in range(256)]
    elif sys.platform.startswith('linux') or sys.platform.startswith('cygwin'):
        ports = glob.glob('/dev/tty[A-Za-z]*')
    elif sys.platform.startswith('darwin'):
        ports = glob.glob('/dev/tty.*')
    else:
        raise EnvironmentError('Unsupported operating system')

    result = []
    for port in ports:
        try:
            s = serial.Serial(port)
            s.close()
            result.append(port)
        except (OSError, serial.SerialException):
            pass
    return result

def main():
    print("==================================================")
    print("       AegisMine ESP32 Telemetry Python Bridge     ")
    print("==================================================")
    
    # 1. Scan ports
    print("Scanning for available serial COM ports...")
    ports = list_serial_ports()
    
    if not ports:
        print("\n[WARNING] No active serial COM ports found!")
        print("1. Make sure your ESP32 is plugged into the USB port.")
        print("2. Verify that your USB cable supports data transfer (not a power-only cable).")
        print("3. Check Device Manager to make sure CH340 or CP210x drivers are installed.\n")
        
        # Fallback loop to wait for device plug in
        while not ports:
            time.sleep(2)
            ports = list_serial_ports()
            if ports:
                print("Device detected!")
                break
    
    # 2. Select port
    selected_port = ""
    if len(ports) == 1:
        selected_port = ports[0]
        print(f"Auto-selected only available port: {selected_port}")
    else:
        print("\nAvailable ports:")
        for idx, port in enumerate(ports):
            print(f"  [{idx}] {port}")
        
        while not selected_port:
            try:
                choice = input(f"\nSelect port index [0-{len(ports)-1}] (default 0): ").strip()
                if not choice:
                    selected_port = ports[0]
                else:
                    val = int(choice)
                    if 0 <= val < len(ports):
                        selected_port = ports[val]
                    else:
                        print("Invalid index. Try again.")
            except ValueError:
                print("Please enter a valid number.")

    print(f"\nOpening {selected_port} at 115200 baud...")
    try:
        ser = serial.Serial(selected_port, 115200, timeout=1)
        # Flush buffers
        ser.reset_input_buffer()
    except Exception as e:
        print(f"\n[ERROR] Failed to open port {selected_port}: {e}")
        print("Please check if another program (like Arduino IDE Serial Monitor) is holding the port open.")
        input("\nPress Enter to exit...")
        sys.exit(1)

    print("\n--------------------------------------------------")
    print(" Connection Established! Parsing ESP32 stream...")
    print(" Write telemetry.json active. Press Ctrl+C to stop.")
    print("--------------------------------------------------\n")

    # Initial state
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
                # Read incoming bytes and decode to text
                raw_bytes = ser.read(ser.in_waiting)
                text = raw_bytes.decode('utf-8', errors='ignore')
                buffer += text
                
                # Process lines
                while "\n" in buffer:
                    line, buffer = buffer.split("\n", 1)
                    line = line.strip()
                    if not line:
                        continue
                    
                    # Print raw output to console
                    print(f"  [ESP32 -> Serial] {line}")
                    
                    # Match regular expressions
                    temp_match = re.search(r"Temperature\s*:\s*([\d\.]+)", line, re.IGNORECASE)
                    hum_match = re.search(r"Humidity\s*:\s*([\d\.]+)", line, re.IGNORECASE)
                    heart_match = re.search(r"Heart\s*Rate\s*:\s*(\d+)\s*BPM", line, re.IGNORECASE)
                    heart_detecting = re.search(r"Heart\s*Rate\s*:\s*Detecting", line, re.IGNORECASE)
                    gas_match = re.search(r"Gas\s*Raw\s*:\s*(\d+)", line, re.IGNORECASE)
                    status_match = re.search(r"STATUS\s*:\s*(\w+)", line, re.IGNORECASE)
                    dht_error = re.search(r"DHT11\s*:\s*SENSOR\s*ERROR", line, re.IGNORECASE)

                    updated = False
                    if dht_error:
                        telemetry["envTemp"] = "Sensor Error"
                        telemetry["humidity"] = "Sensor Error"
                        updated = True
                    if temp_match:
                        telemetry["envTemp"] = float(temp_match.group(1))
                        updated = True
                    if hum_match:
                        telemetry["humidity"] = float(hum_match.group(1))
                        updated = True
                    if heart_match:
                        telemetry["heartRate"] = int(heart_match.group(1))
                        updated = True
                    if heart_detecting:
                        telemetry["heartRate"] = "Detecting..."
                        updated = True
                    if gas_match:
                        raw_gas = int(gas_match.group(1))
                        # Scale 12-bit ADC to ppm
                        telemetry["gas"] = round((raw_gas / 4095.0) * 80)
                        updated = True
                    if status_match:
                        telemetry["status"] = status_match.group(1).upper()
                        updated = True

                    if updated:
                        telemetry["lastUpdate"] = time.time()
                        # Write structured JSON to file in local workspace
                        try:
                            with open("telemetry.json", "w") as f:
                                json.dump(telemetry, f)
                        except IOError as e:
                            print(f"[File Error] Could not write to telemetry.json: {e}")
            time.sleep(0.05)
            
    except KeyboardInterrupt:
        print("\nStopping Python Bridge. Closing COM port...")
    finally:
        ser.close()
        # Clean up local file
        if os.path.exists("telemetry.json"):
            try:
                os.remove("telemetry.json")
            except:
                pass
        print("COM port closed. Reverted to autopilot simulation.")

if __name__ == "__main__":
    main()
