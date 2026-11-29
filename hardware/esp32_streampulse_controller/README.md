# StreamPulse ESP32 Hardware Controller

Interactive physical Wi-Fi hardware controller for the **StreamPulse Real-Time Social Media Sentiment Analysis System**.

---

## 1. Hardware Overview & Wiring

### Component List
- **1x ESP32 Development Board** (NodeMCU-32S / ESP32 DevKit V1, 30 or 38 pin)
- **1x I2C 16x2 LCD Display** (HD44780 with PCF8574 I2C adapter backpack)
- **3x Tactile Push Buttons** (START, STOP, STATUS)
- **2x 5mm LEDs** (Green for RUNNING, Red for STOPPED / ERROR / KAFKA ALERT)
- **2x Current-limiting Resistors** (220Ω to 330Ω)
- **Breadboard & Jumper Wires**

---

## 2. Complete Pin Mapping Table

| Component | Pin / Terminal | ESP32 GPIO | Description / Mode |
|---|---|---|---|
| **I2C LCD** | `GND` | `GND` | Ground |
| **I2C LCD** | `VCC` | `VIN` or `5V` | Power supply (5V recommended for bright backlight) |
| **I2C LCD** | `SDA` | **GPIO 21** | I2C Serial Data |
| **I2C LCD** | `SCL` | **GPIO 22** | I2C Serial Clock |
| **START Button** | Terminal 1<br>Terminal 2 | **GPIO 25**<br>`GND` | Active-LOW (`INPUT_PULLUP`), triggers `/api/hardware/start` |
| **STOP Button** | Terminal 1<br>Terminal 2 | **GPIO 26**<br>`GND` | Active-LOW (`INPUT_PULLUP`), triggers `/api/hardware/stop` |
| **STATUS Button** | Terminal 1<br>Terminal 2 | **GPIO 27**<br>`GND` | Active-LOW (`INPUT_PULLUP`), triggers immediate `/api/hardware/status` refresh |
| **RUNNING LED (Green)** | Anode (+)<br>Cathode (-) | **GPIO 18** (via 220Ω resistor)<br>`GND` | Active-HIGH: ON when collector is `RUNNING`, OFF otherwise |
| **STATUS / ERROR LED (Red)** | Anode (+)<br>Cathode (-) | **GPIO 19** (via 220Ω resistor)<br>`GND` | Active-HIGH: ON continuously when `STOPPED`; Blinks on `ERROR`, backend unavailable, or Kafka disconnect |

> [!NOTE]
> All GPIO pins are defined in `config.h`. If your physical breadboard uses different GPIO pins, adjust the definitions in `config.h` without modifying the core sketch.

---

## 3. LCD Screen Layout Specifications

The 16x2 LCD displays real-time telemetry formatted to 16 characters per line:

```
┌────────────────┐
│STATE: RUNNING  │  <-- Line 0: Current collection state (RUNNING, STOPPED, or ERROR)
│POSTS:334  KF:OK│  <-- Line 1: Live MongoDB total stored posts + Kafka health (OK/ERR)
└────────────────┘
```

### Display States:
- **Normal Operation:**
  - `STATE: RUNNING ` / `POSTS:334  KF:OK`
  - `STATE: STOPPED ` / `POSTS:334  KF:OK`
- **Three-Page System Status (STATUS Button):**
  - Pressing the **STATUS** button cycles through live diagnostic screens (returns to normal display after 6s):
    - **Page 1 (Overall Health):** `SYSTEM: ONLINE ` / `BACKEND: OK     `
    - **Page 2 (Data Storage):**   `KAFKA: CONNECTED` / `MONGO: CONNECTED`
    - **Page 3 (Stream & NLP):**   `SPARK: ACTIVE   ` / `NLP: ONLINE     `
- **In-Flight Ingestion:**
  - `STATE: POLLING ` / `POSTS:334  KF:OK`
- **Stale Telemetry (>15s without update):**
  - `STATE:RUNNING [!]` / `POSTS:334  KF:OK`
- **Kafka Cluster Down:**
  - `STATE: RUNNING ` / `POSTS:334 KF:ERR` (Red LED blinks periodically)
- **Wi-Fi Disconnected:**
  - `WiFi Disconnect!` / `Reconnecting...`
- **Backend Offline / Unreachable:**
  - `Backend Offline ` / `Check Host 5000`
- **Authentication Error (401):**
  - `Auth Error 401 ` / `Bad HW Token   `

---

## 4. Required Arduino IDE Libraries

Install the following libraries via **Arduino IDE -> Sketch -> Include Library -> Manage Libraries...**:

1. **`LiquidCrystal I2C`** (by Frank de Brabander or Marco Schwartz)
   - Search: `LiquidCrystal I2C`
   - Version: Latest (e.g. 1.1.2)
2. **`ArduinoJson`** (by Benoit Blanchon)
   - Search: `ArduinoJson`
   - Version: 6.x or 7.x (both versions supported seamlessly)
3. Built-in Core Libraries (Included with ESP32 board package):
   - `WiFi.h`
   - `HTTPClient.h`
   - `Wire.h`

---

## 5. Setup & Flashing Instructions

1. **Open Arduino IDE.**
2. **Select Board:** `Tools -> Board -> ESP32 Arduino -> ESP32 Dev Module` (or `DOIT ESP32 DEVKIT V1`).
3. **Configure Secrets:**
   - In `hardware/esp32_streampulse_controller/secrets.h`:
     ```c
     #define WIFI_SSID     "Your_WiFi_Network_Name"
     #define WIFI_PASSWORD "Your_WiFi_Password"
     #define HARDWARE_API_TOKEN "streampulse-hw-token-dev-2026"
     ```
   - Ensure the ESP32 and the backend development PC (`192.168.29.145`) are connected to the same local Wi-Fi router / subnet.
4. **Select Port:** `Tools -> Port -> COMx` (select the USB Serial Port of your ESP32).
5. **Compile & Upload:** Click **Upload** (or press `Ctrl + U`).
6. **Open Serial Monitor:** Set baud rate to **`115200`** to observe boot diagnostics and HTTP logs.

---

## 6. Step-by-Step Physical Test Procedure

1. **Power-On Boot Test:**
   - Verify that LCD backlight turns on and displays `StreamPulse ESP / Booting up...`.
   - Verify Wi-Fi connects within ~3–5 seconds and LCD briefly shows `WiFi Connected! / 192.168.29.x`.
2. **Initial Status Verification:**
   - Verify LCD displays `STATE: RUNNING ` or `STATE: STOPPED ` matching the actual backend state.
   - Verify line 1 displays `POSTS:<count>  KF:OK`.
   - Verify Green LED is lit (Red OFF) if RUNNING, or Red LED is lit continuously (Green OFF) if STOPPED.
3. **STOP Button Test:**
   - Press the **STOP** push button.
   - Verify Serial logs: `[Button] STOP pressed. Pausing collection...`.
   - Verify LCD briefly shows `CMD: STOPPING... / Please wait...`.
   - Verify LCD updates to `STATE: STOPPED `, Green LED turns OFF, and Red LED turns ON continuously.
   - Press STOP again: Verify idempotent behavior (no crash, remains STOPPED).
4. **START Button Test:**
   - Press the **START** push button.
   - Verify Serial logs: `[Button] START pressed. Initiating collection...`.
   - Verify LCD updates to `STATE: RUNNING `, Green LED turns ON, and Red LED turns OFF.
   - Press START again: Verify idempotent behavior (no duplicate timers created).
5. **STATUS Button Test:**
   - Press the **STATUS** push button.
   - Verify immediate HTTP GET request to `/api/hardware/status` and instant LCD refresh.
6. **Network Resiliency & Offline Test:**
   - Disconnect PC from Wi-Fi or stop the backend server:
   - Within 15 seconds, verify LCD indicates `STATE: RUNN [!]` (stale warning) or `Backend Offline / Check Host 5000`.
   - Verify Green LED turns OFF and Red LED blinks continuously.
   - Reconnect backend: Verify automatic recovery without needing an ESP32 hardware reset.
