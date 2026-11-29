/**
 * =============================================================================
 * StreamPulse — ESP32 Physical Hardware Controller Firmware
 * =============================================================================
 * 
 * Hardware Platform:
 *   - ESP32 Development Board (NodeMCU / DevKit V1)
 *   - I2C LCD Display (HD44780 16x2 with PCF8574 backpack)
 *   - 3x Tactile Push Buttons (START, STOP, STATUS)
 *   - 2x Indicator LEDs (Green: RUNNING, Red: STOPPED / ERROR / KAFKA)
 * 
 * Target Backend:
 *   - Host: http://192.168.29.145:5000/api/hardware
 *   - Protected via X-Hardware-Token header
 * 
 * Capstone Project: Real-Time Social Media Sentiment Analysis System
 * =============================================================================
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <ArduinoJson.h>

#include "config.h"
#include "secrets.h"

// -----------------------------------------------------------------------------
// State Enumerations
// -----------------------------------------------------------------------------
enum CollectorState {
  STATE_UNKNOWN,
  STATE_RUNNING,
  STATE_STOPPED,
  STATE_ERROR
};

enum KafkaState {
  KAFKA_UNKNOWN,
  KAFKA_CONNECTED,
  KAFKA_DISCONNECTED
};

enum LcdDisplayMode {
  DISPLAY_NORMAL = 0,     // Normal RUNNING/STOPPED and POSTS/KF telemetry
  DISPLAY_STATUS_PAGE_1,  // Page 1: SYSTEM: <status> / BACKEND: <status>
  DISPLAY_STATUS_PAGE_2,  // Page 2: KAFKA: <status> / MONGO: <status>
  DISPLAY_STATUS_PAGE_3   // Page 3: SPARK: <status> / NLP: <status>
};

// -----------------------------------------------------------------------------
// Global Hardware & State Variables
// -----------------------------------------------------------------------------
LiquidCrystal_I2C lcd(LCD_I2C_ADDR, LCD_COLS, LCD_ROWS);

// Display Mode & Page Timeout Tracking
LcdDisplayMode currentDisplayMode = DISPLAY_NORMAL;
unsigned long  lastStatusPageTime = 0;

// Subsystem Health Strings
char systemStatusStr[16]   = "ONLINE";
char backendStatusStr[16]  = "OK";
char kafkaStatusStr[16]    = "CONNECTED";
char dbStatusStr[16]       = "CONNECTED";
char sparkStatusStr[16]    = "ACTIVE";
char nlpStatusStr[16]      = "ONLINE";

// Live Telemetry Cache
CollectorState currentCollectorState = STATE_UNKNOWN;
KafkaState    currentKafkaState     = KAFKA_UNKNOWN;
long          currentTotalPosts     = 0;
bool          isSchedulerActive     = false;
bool          isIngestionRunning    = false;
bool          isBackendHealthy      = false;
bool          isQuotaExceeded       = false;
bool          isDataStale           = false;
bool          isAuthError           = false;
bool          isBackendUnreachable  = false;

// Concurrency & Debounce Guards
bool          isRequestPending      = false;
unsigned long lastStatusPollTime    = 0;
unsigned long lastWifiCheckTime     = 0;
unsigned long lastValidResponseTime = 0;
unsigned long lastStartPressTime    = 0;
unsigned long lastStopPressTime     = 0;
unsigned long lastStatusPressTime   = 0;
unsigned long lastRedBlinkTime      = 0;
bool          redBlinkState         = false;

// Buffer to store LCD line content (prevents flicker)
char lcdLine0[LCD_COLS + 1] = "Initializing... ";
char lcdLine1[LCD_COLS + 1] = "StreamPulse ESP ";

// -----------------------------------------------------------------------------
// Forward Function Declarations
// -----------------------------------------------------------------------------
void initHardware();
void connectWiFi();
void checkWiFi();
bool fetchStatus();
bool sendStartCommand();
bool sendStopCommand();
bool executeHttpRequest(const char* url, const char* method, String& responseBody, int& httpCode);
void parseStatusJson(const String& jsonPayload);
void updateLcd(const char* line0, const char* line1);
void refreshLcdFromState();
void renderStatusPage(LcdDisplayMode mode);
void updateLeds();

// =============================================================================
// SETUP
// =============================================================================
void setup() {
  Serial.begin(SERIAL_BAUD_RATE);
  delay(500);
  Serial.println();
  Serial.println("==================================================");
  Serial.println(" StreamPulse ESP32 Hardware Controller Starting...");
  Serial.println("==================================================");

  initHardware();
  connectWiFi();

  // Fetch initial telemetry if Wi-Fi is ready
  if (WiFi.status() == WL_CONNECTED) {
    fetchStatus();
  }
}

// =============================================================================
// MAIN LOOP
// =============================================================================
void loop() {
  unsigned long now = millis();

  // 1. Check Wi-Fi connection health periodically (non-blocking)
  if (now - lastWifiCheckTime >= WIFI_RECONNECT_INTERVAL_MS) {
    lastWifiCheckTime = now;
    checkWiFi();
  }

  // 2. Read START Push Button (Active-LOW with internal pull-up)
  if (digitalRead(PIN_BTN_START) == LOW) {
    if (!isRequestPending && (now - lastStartPressTime >= DEBOUNCE_DELAY_MS)) {
      lastStartPressTime = now;
      currentDisplayMode = DISPLAY_NORMAL; // Cancel status pages immediately
      Serial.println("[Button] START pressed. Initiating collection...");
      sendStartCommand();
    }
  }

  // 3. Read STOP Push Button (Active-LOW with internal pull-up)
  if (digitalRead(PIN_BTN_STOP) == LOW) {
    if (!isRequestPending && (now - lastStopPressTime >= DEBOUNCE_DELAY_MS)) {
      lastStopPressTime = now;
      currentDisplayMode = DISPLAY_NORMAL; // Cancel status pages immediately
      Serial.println("[Button] STOP pressed. Pausing collection...");
      sendStopCommand();
    }
  }

  // 4. Read STATUS Push Button (Active-LOW with internal pull-up)
  if (digitalRead(PIN_BTN_STATUS) == LOW) {
    if (!isRequestPending && (now - lastStatusPressTime >= DEBOUNCE_DELAY_MS)) {
      lastStatusPressTime = now;
      lastStatusPageTime = now;

      // Cycle through 3 status pages: NORMAL -> PAGE 1 -> PAGE 2 -> PAGE 3 -> PAGE 1 ...
      if (currentDisplayMode == DISPLAY_NORMAL) {
        currentDisplayMode = DISPLAY_STATUS_PAGE_1;
      } else if (currentDisplayMode == DISPLAY_STATUS_PAGE_1) {
        currentDisplayMode = DISPLAY_STATUS_PAGE_2;
      } else if (currentDisplayMode == DISPLAY_STATUS_PAGE_2) {
        currentDisplayMode = DISPLAY_STATUS_PAGE_3;
      } else if (currentDisplayMode == DISPLAY_STATUS_PAGE_3) {
        currentDisplayMode = DISPLAY_STATUS_PAGE_1;
      }

      int pageNum = (int)currentDisplayMode;

      Serial.println("[Button] STATUS pressed");
      Serial.println("[Status] Fetching system health");

      // Fetch fresh telemetry from backend
      bool fetchOk = fetchStatus();

      if (fetchOk) {
        Serial.printf("[Status] Backend: %s\n", backendStatusStr);
        Serial.printf("[Status] Kafka: %s\n", kafkaStatusStr);
        Serial.printf("[Status] MongoDB: %s\n", dbStatusStr);
        Serial.printf("[Status] Spark: %s\n", sparkStatusStr);
        Serial.printf("[Status] NLP: %s\n", nlpStatusStr);
      } else {
        Serial.println("[Status] Backend: DOWN");
      }

      Serial.printf("[LCD] Displaying status page %d\n", pageNum);

      // Immediately render the selected status page
      renderStatusPage(currentDisplayMode);
    }
  }

  // 5. Automatic periodic status polling (default: every 4 seconds)
  if (WiFi.status() == WL_CONNECTED && !isRequestPending) {
    if (now - lastStatusPollTime >= STATUS_POLL_INTERVAL_MS) {
      lastStatusPollTime = now;
      fetchStatus();
    }
  }

  // 6. Handle Status Page display timeout (return to normal display after 6s of inactivity)
  if (currentDisplayMode != DISPLAY_NORMAL) {
    if (now - lastStatusPageTime >= STATUS_PAGE_TIMEOUT_MS) {
      currentDisplayMode = DISPLAY_NORMAL;
      Serial.println("[LCD] Status page timeout. Returning to normal telemetry display.");
    }
  }

  // 7. Evaluate if displayed data is stale (no response for > 15 seconds)
  if (lastValidResponseTime > 0 && (now - lastValidResponseTime > STALE_DATA_TIMEOUT_MS)) {
    isDataStale = true;
  }

  // 8. Refresh LED indicators and LCD display
  updateLeds();

  if (currentDisplayMode == DISPLAY_NORMAL) {
    refreshLcdFromState();
  } else {
    renderStatusPage(currentDisplayMode);
  }

  // Small non-blocking yield to feed FreeRTOS watchdog
  delay(10);
}

// =============================================================================
// HARDWARE INITIALIZATION
// =============================================================================
void initHardware() {
  // Configure LED pins (2-LED physical configuration: Green & Red)
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);

  // Configure Button pins with internal pull-ups
  pinMode(PIN_BTN_START, INPUT_PULLUP);
  pinMode(PIN_BTN_STOP, INPUT_PULLUP);
  pinMode(PIN_BTN_STATUS, INPUT_PULLUP);

  // Initialize I2C Bus and LCD
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  lcd.init();
  lcd.backlight();
  lcd.clear();

  updateLcd("StreamPulse ESP", "Booting up...");
  Serial.println("[Init] Hardware pins, I2C bus, and LCD initialized.");
}

// =============================================================================
// WI-FI MANAGEMENT (Non-Blocking)
// =============================================================================
void connectWiFi() {
  Serial.print("[WiFi] Connecting to SSID: ");
  Serial.println(WIFI_SSID);

  updateLcd("Connecting WiFi.", WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  // Bounded initial connection attempt (up to 8 seconds)
  unsigned long startAttemptTime = millis();
  int dotCount = 0;
  while (WiFi.status() != WL_CONNECTED && millis() - startAttemptTime < 8000) {
    delay(500);
    Serial.print(".");
    dotCount++;
    char progress[LCD_COLS + 1];
    snprintf(progress, sizeof(progress), "Wait%s", dotCount % 2 == 0 ? "..." : "..");
    lcd.setCursor(10, 0);
    lcd.print(progress);
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WiFi] Connected! IP Address: ");
    Serial.println(WiFi.localIP());
    updateLcd("WiFi Connected!", WiFi.localIP().toString().c_str());
    delay(1000);
  } else {
    Serial.println("[WiFi] Connection timeout. Will retry in background loop.");
    updateLcd("WiFi Disconnect!", "Check network");
  }
}

void checkWiFi() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[WiFi] Wi-Fi lost. Attempting background reconnect...");
    WiFi.reconnect();
    isBackendUnreachable = true;
  }
}

// =============================================================================
// HTTP CLIENT ENGINE
// =============================================================================
bool executeHttpRequest(const char* url, const char* method, String& responseBody, int& httpCode) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[HTTP] Cannot send request: Wi-Fi disconnected.");
    isBackendUnreachable = true;
    return false;
  }

  isRequestPending = true;
  HTTPClient http;
  http.begin(url);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("X-Hardware-Token", HARDWARE_API_TOKEN);
  http.addHeader("Content-Type", "application/json");

  Serial.print("[HTTP] ");
  Serial.print(method);
  Serial.print(" ");
  Serial.println(url);

  unsigned long startTime = millis();
  if (strcmp(method, "POST") == 0) {
    httpCode = http.POST("{}");
  } else {
    httpCode = http.GET();
  }
  unsigned long duration = millis() - startTime;

  Serial.printf("[HTTP] Code: %d (took %lu ms)\n", httpCode, duration);

  if (httpCode > 0) {
    responseBody = http.getString();
    http.end();
    isRequestPending = false;

    if (httpCode == 200) {
      isBackendUnreachable = false;
      isAuthError = false;
      lastValidResponseTime = millis();
      isDataStale = false;
      return true;
    } else if (httpCode == 401) {
      isAuthError = true;
      Serial.println("[HTTP] Authentication failed (401 Unauthorized). Verify HARDWARE_API_TOKEN.");
      return false;
    } else {
      Serial.printf("[HTTP] Server returned non-200 status code: %d\n", httpCode);
      return false;
    }
  } else {
    Serial.printf("[HTTP] Connection failed: %s\n", http.errorToString(httpCode).c_str());
    http.end();
    isRequestPending = false;
    isBackendUnreachable = true;
    return false;
  }
}

// =============================================================================
// API COMMANDS
// =============================================================================

/**
 * Sends GET /api/hardware/status and updates live telemetry.
 */
bool fetchStatus() {
  String response;
  int httpCode = 0;
  bool success = executeHttpRequest(URL_STATUS, "GET", response, httpCode);

  if (success) {
    parseStatusJson(response);
    return true;
  }
  return false;
}

/**
 * Sends POST /api/hardware/start to resume the collection scheduler.
 */
bool sendStartCommand() {
  updateLcd("CMD: STARTING...", "Please wait...");
  String response;
  int httpCode = 0;
  bool success = executeHttpRequest(URL_START, "POST", response, httpCode);

  if (success) {
    Serial.println("[Command] Start command executed successfully.");
    fetchStatus(); // Immediately refresh status to confirm RUNNING state
    return true;
  } else {
    updateLcd("START Failed!", isAuthError ? "Auth Error 401" : "Server Offline");
    delay(1200);
    return false;
  }
}

/**
 * Sends POST /api/hardware/stop to pause the collection scheduler.
 */
bool sendStopCommand() {
  updateLcd("CMD: STOPPING...", "Please wait...");
  String response;
  int httpCode = 0;
  bool success = executeHttpRequest(URL_STOP, "POST", response, httpCode);

  if (success) {
    Serial.println("[Command] Stop command executed successfully.");
    fetchStatus(); // Immediately refresh status to confirm STOPPED state
    return true;
  } else {
    updateLcd("STOP Failed!", isAuthError ? "Auth Error 401" : "Server Offline");
    delay(1200);
    return false;
  }
}

// =============================================================================
// JSON TELEMETRY PARSER (ArduinoJson v6 & v7 Compatible)
// =============================================================================
void parseStatusJson(const String& jsonPayload) {
  #if ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument doc;
  #else
    StaticJsonDocument<1536> doc;
  #endif

  DeserializationError err = deserializeJson(doc, jsonPayload);
  if (err) {
    Serial.print("[JSON] Deserialization failed: ");
    Serial.println(err.c_str());
    return;
  }

  bool success = doc["success"] | false;
  if (!success) {
    Serial.println("[JSON] Payload indicates success=false");
    return;
  }

  JsonObject data = doc["data"];
  const char* stateStr = data["collectorState"] | "UNKNOWN";
  const char* kafkaStr = data["kafkaStatus"] | "UNKNOWN";
  
  // Total stored posts count (explicitly from MongoDB total)
  currentTotalPosts = data["totalPosts"] | 0;
  isSchedulerActive = data["schedulerActive"] | false;
  isIngestionRunning = data["isIngestionRunning"] | false;
  isBackendHealthy = data["backendHealthy"] | false;
  isQuotaExceeded = data["quotaExceeded"] | false;

  // Map Collector State
  if (strcmp(stateStr, "RUNNING") == 0) {
    currentCollectorState = STATE_RUNNING;
  } else if (strcmp(stateStr, "STOPPED") == 0) {
    currentCollectorState = STATE_STOPPED;
  } else if (strcmp(stateStr, "ERROR") == 0) {
    currentCollectorState = STATE_ERROR;
  } else {
    currentCollectorState = STATE_UNKNOWN;
  }

  // Map Kafka State
  if (strcmp(kafkaStr, "CONNECTED") == 0) {
    currentKafkaState = KAFKA_CONNECTED;
  } else if (strcmp(kafkaStr, "DISCONNECTED") == 0) {
    currentKafkaState = KAFKA_DISCONNECTED;
  } else {
    currentKafkaState = KAFKA_UNKNOWN;
  }

  // Extract and cache live subsystem health telemetry
  const char* dbStr  = data["databaseStatus"] | (isBackendHealthy ? "CONNECTED" : "DISCONNECTED");
  const char* spkStr = data["sparkStatus"] | "ACTIVE";
  const char* nlpStr = data["nlpStatus"] | "ONLINE";
  const char* sysStr = data["systemStatus"] | (isBackendHealthy ? "ONLINE" : "ERROR");
  const char* bkdStr = data["backendStatus"] | "OK";

  strncpy(kafkaStatusStr, kafkaStr, sizeof(kafkaStatusStr) - 1);
  kafkaStatusStr[sizeof(kafkaStatusStr) - 1] = '\0';

  strncpy(dbStatusStr, dbStr, sizeof(dbStatusStr) - 1);
  dbStatusStr[sizeof(dbStatusStr) - 1] = '\0';

  strncpy(sparkStatusStr, spkStr, sizeof(sparkStatusStr) - 1);
  sparkStatusStr[sizeof(sparkStatusStr) - 1] = '\0';

  strncpy(nlpStatusStr, nlpStr, sizeof(nlpStatusStr) - 1);
  nlpStatusStr[sizeof(nlpStatusStr) - 1] = '\0';

  strncpy(systemStatusStr, sysStr, sizeof(systemStatusStr) - 1);
  systemStatusStr[sizeof(systemStatusStr) - 1] = '\0';

  strncpy(backendStatusStr, bkdStr, sizeof(backendStatusStr) - 1);
  backendStatusStr[sizeof(backendStatusStr) - 1] = '\0';

  Serial.printf(
    "[Telemetry] State: %s | Sched: %d | Ingestion: %d | Kafka: %s | Posts: %ld | Healthy: %d\n",
    stateStr, isSchedulerActive, isIngestionRunning, kafkaStr, currentTotalPosts, isBackendHealthy
  );
}

// =============================================================================
// LCD DISPLAY MANAGER
// =============================================================================

/**
 * Updates LCD only when line content changes to eliminate display flicker.
 */
void updateLcd(const char* line0, const char* line1) {
  if (strncmp(lcdLine0, line0, LCD_COLS) != 0) {
    char padded[LCD_COLS + 1];
    snprintf(padded, sizeof(padded), "%-16s", line0);
    lcd.setCursor(0, 0);
    lcd.print(padded);
    strncpy(lcdLine0, line0, LCD_COLS);
  }

  if (strncmp(lcdLine1, line1, LCD_COLS) != 0) {
    char padded[LCD_COLS + 1];
    snprintf(padded, sizeof(padded), "%-16s", line1);
    lcd.setCursor(0, 1);
    lcd.print(padded);
    strncpy(lcdLine1, line1, LCD_COLS);
  }
}

/**
 * Composes LCD screen content according to the active telemetry state.
 */
void refreshLcdFromState() {
  char line0[LCD_COLS + 1];
  char line1[LCD_COLS + 1];

  // Condition 1: Wi-Fi Disconnected
  if (WiFi.status() != WL_CONNECTED) {
    updateLcd("WiFi Disconnect!", "Reconnecting...");
    return;
  }

  // Condition 2: Authentication Error (401)
  if (isAuthError) {
    updateLcd("Auth Error 401", "Bad HW Token");
    return;
  }

  // Condition 3: Backend Server Unreachable
  if (isBackendUnreachable) {
    updateLcd("Backend Offline", "Check Host 5000");
    return;
  }

  // Line 0: Collector State (RUNNING, STOPPED, ERROR) + Stale Indicator
  const char* stateLabel = "UNKNOWN";
  if (currentCollectorState == STATE_RUNNING) {
    stateLabel = isIngestionRunning ? "POLLING" : "RUNNING";
  } else if (currentCollectorState == STATE_STOPPED) {
    stateLabel = "STOPPED";
  } else if (currentCollectorState == STATE_ERROR) {
    stateLabel = isQuotaExceeded ? "QUOTA ERR" : "ERROR";
  }

  if (isDataStale) {
    snprintf(line0, sizeof(line0), "STATE:%-7s [!]", stateLabel);
  } else {
    snprintf(line0, sizeof(line0), "STATE: %-10s", stateLabel);
  }

  // Line 1: Total Stored Posts + Kafka Cluster State
  const char* kafkaLabel = (currentKafkaState == KAFKA_CONNECTED) ? "OK" : "ERR";
  snprintf(line1, sizeof(line1), "POSTS:%-4ld KF:%-3s", currentTotalPosts, kafkaLabel);

  updateLcd(line0, line1);
}

/**
 * Renders the dedicated 3-page system diagnostic status screens on the 16x2 LCD.
 * All lines are strictly formatted to 16 characters with padding to prevent visual artifacts.
 */
void renderStatusPage(LcdDisplayMode mode) {
  char line0[LCD_COLS + 1];
  char line1[LCD_COLS + 1];

  // If Wi-Fi is lost, authentication failed, or backend unreachable:
  if (WiFi.status() != WL_CONNECTED || isBackendUnreachable || isAuthError) {
    if (mode == DISPLAY_STATUS_PAGE_1) {
      snprintf(line0, sizeof(line0), "%-16s", "SYSTEM: ERROR");
      snprintf(line1, sizeof(line1), "%-16s", "BACKEND: DOWN");
    } else if (mode == DISPLAY_STATUS_PAGE_2) {
      snprintf(line0, sizeof(line0), "%-16s", "KAFKA: ERROR");
      snprintf(line1, sizeof(line1), "%-16s", "MONGO: ERROR");
    } else if (mode == DISPLAY_STATUS_PAGE_3) {
      snprintf(line0, sizeof(line0), "%-16s", "SPARK: OFFLINE");
      snprintf(line1, sizeof(line1), "%-16s", "NLP: OFFLINE");
    }
    updateLcd(line0, line1);
    return;
  }

  switch (mode) {
    case DISPLAY_STATUS_PAGE_1: {
      // PAGE 1 – Overall System Status
      // Line 1: SYSTEM: <ONLINE/DEGRADED/ERROR>
      // Line 2: BACKEND: <OK/DOWN>
      char sysBuf[20];
      snprintf(sysBuf, sizeof(sysBuf), "SYSTEM: %s", systemStatusStr);
      snprintf(line0, sizeof(line0), "%-16s", sysBuf);

      char bkdBuf[20];
      snprintf(bkdBuf, sizeof(bkdBuf), "BACKEND: %s", backendStatusStr);
      snprintf(line1, sizeof(line1), "%-16s", bkdBuf);
      break;
    }

    case DISPLAY_STATUS_PAGE_2: {
      // PAGE 2 – Database and Kafka
      // Line 1: KAFKA: <CONNECTED/DISCONN/ERROR>
      // Line 2: MONGO: <CONNECTED/DISCONN/ERROR>
      const char* kfDisplay = (strcmp(kafkaStatusStr, "CONNECTED") == 0) ? "CONNECTED" :
                              ((strcmp(kafkaStatusStr, "DISCONNECTED") == 0) ? "DISCONN" : "ERROR");
      const char* dbDisplay = (strcmp(dbStatusStr, "CONNECTED") == 0) ? "CONNECTED" :
                              ((strcmp(dbStatusStr, "DISCONNECTED") == 0) ? "DISCONN" : "ERROR");

      char kfBuf[20];
      snprintf(kfBuf, sizeof(kfBuf), "KAFKA: %s", kfDisplay);
      snprintf(line0, sizeof(line0), "%-16s", kfBuf);

      char dbBuf[20];
      snprintf(dbBuf, sizeof(dbBuf), "MONGO: %s", dbDisplay);
      snprintf(line1, sizeof(line1), "%-16s", dbBuf);
      break;
    }

    case DISPLAY_STATUS_PAGE_3: {
      // PAGE 3 – Processing Services
      // Line 1: SPARK: <ACTIVE/OFFLINE>
      // Line 2: NLP: <ONLINE/OFFLINE>
      const char* spkDisplay = (strcmp(sparkStatusStr, "ACTIVE") == 0) ? "ACTIVE" : "OFFLINE";
      const char* nlpDisplay = (strcmp(nlpStatusStr, "ONLINE") == 0) ? "ONLINE" : "OFFLINE";

      char spkBuf[20];
      snprintf(spkBuf, sizeof(spkBuf), "SPARK: %s", spkDisplay);
      snprintf(line0, sizeof(line0), "%-16s", spkBuf);

      char nlpBuf[20];
      snprintf(nlpBuf, sizeof(nlpBuf), "NLP: %s", nlpDisplay);
      snprintf(line1, sizeof(line1), "%-16s", nlpBuf);
      break;
    }

    default:
      return;
  }

  updateLcd(line0, line1);
}

// =============================================================================
// LED INDICATOR CONTROLLER (2-LED Physical Configuration: Green & Red)
// =============================================================================
void updateLeds() {
  unsigned long now = millis();

  // Condition 3 & 4: ERROR, backend unavailable, or Kafka disconnected:
  // Green OFF, Red blinking
  bool isErrorOrBlinking = (WiFi.status() != WL_CONNECTED) ||
                           isBackendUnreachable ||
                           isAuthError ||
                           (currentCollectorState == STATE_ERROR) ||
                           (currentCollectorState == STATE_UNKNOWN) ||
                           (currentKafkaState == KAFKA_DISCONNECTED);

  if (isErrorOrBlinking) {
    digitalWrite(PIN_LED_GREEN, LOW);

    if (now - lastRedBlinkTime >= LED_BLINK_INTERVAL_MS) {
      lastRedBlinkTime = now;
      redBlinkState = !redBlinkState;
      digitalWrite(PIN_LED_RED, redBlinkState ? HIGH : LOW);
    }
    return;
  }

  // Normal Operational States (Healthy connectivity)
  if (currentCollectorState == STATE_RUNNING) {
    // Condition 1: RUNNING: Green ON, Red OFF
    digitalWrite(PIN_LED_GREEN, HIGH);
    digitalWrite(PIN_LED_RED, LOW);
    redBlinkState = false;
  } else if (currentCollectorState == STATE_STOPPED) {
    // Condition 2: STOPPED: Green OFF, Red ON continuously
    digitalWrite(PIN_LED_GREEN, LOW);
    digitalWrite(PIN_LED_RED, HIGH);
    redBlinkState = false;
  }
}
