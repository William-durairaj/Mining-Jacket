# AegisMine Command | 100% Offline & Self-Contained Safety Dashboard

A high-fidelity, real-time command dashboard for monitoring underground mine workers. This version of the dashboard is **100% self-contained and offline-compatible**. It has zero external dependencies, uses no internet CDN scripts, and does not trigger browser CORS or local file security blocks.

Neenga andha folder-ai **endha laptop-ku copy panni double-click panninaalum live dynamic features perfectly load aagum** (even without an internet connection).

---

## 🚀 How to Run (எப்படி இயக்குவது)

### Easy Launch:
1. Copy the folder containing these files to any laptop or computer.
2. Double-click **`index.html`** to open it directly in Chrome, Edge, Firefox, or Safari.
3. No internet, servers, or installations are required!

---

## 🛠️ Offline Architecture (இணையம் தேவையில்லை)

To prevent security warnings and allow complete offline usage, this dashboard uses:
- **Custom HTML5 Canvas Charts**: Written from scratch in JavaScript to draw real-time telemetry graphs directly on the screen without loading Chart.js from the web.
- **Inline SVGs**: All icons are embedded directly inside the code as XML vectors, so they load instantly offline without external icon scripts.
- **Zero WebSockets/CORS Blocks**: Avoids raw network brokers, keeping data processing strictly local to prevent browsers from triggering "unsafe attempt to load URL" blocks.
- **System Font Stacks**: Uses clean, responsive fallback sans-serif and monospace font families native to Windows, macOS, and Linux.

---

## 📊 Safety Threshold Configuration

Checks against thresholds run locally every 2 seconds:

| Sensor Metric | Safe Range (Green) | Warning Range (Yellow) | Danger/Hazard Range (Red) |
|---|---|---|---|
| **Heart Rate** | 60 – 100 BPM | 50 – 59 / 101 – 120 BPM | < 50 or > 120 BPM |
| **Body Temp** | 35.0°C – 37.5°C | 37.6°C – 38.5°C | < 35.0°C or > 38.5°C |
| **Toxic Gas (CO/CH4)** | < 35 ppm | 35 – 49 ppm | ≥ 50 ppm |
| **Jacket Battery** | ≥ 20% | 5% – 19% | < 5% |

---

## 🎯 Test Scenarios (முக்கிய அம்சங்கள்)

You can test all safety console triggers locally:
1. **Live Mine Map**: Watch worker markers containing ID tags move along the levels of the mine layout. Click a marker to scroll and highlight their vitals card on the right.
2. **Tabbed Canvas Charts**: Click **"Heart Rate"** or **"Gas levels"** tabs in the chart panel. Notice the custom line graphics adjust and scale automatically.
3. **Trigger Hazard**: Click **"Trigger Hazard"** in the header. The local engine will pick a random miner and ramp up their sensor metrics. Their card will flash red, their map marker will pulse, and a synthesized alarm beep will play.
4. **Sensor Overrides (HUD)**: Switch to the **"Miner Jacket HUD"** tab. Choose a miner and drag the sliders (e.g. increase Heart Rate to 130 BPM). Toggle back to the **"Supervisor Console"** and check their card to see how the status state updates in real-time.
5. **SOS Panic**: Press **"SOS PANIC"** in the wearer tab to simulate a manual distress call, which immediately outputs a critical warning in the log.
