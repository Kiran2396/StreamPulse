#ifndef CONFIG_H
#define CONFIG_H

#include <Arduino.h>

// =============================================================================
// StreamPulse ESP32 Hardware Controller — Configuration Header
// =============================================================================

// -----------------------------------------------------------------------------
// 1. Backend Server & Endpoint Configuration
// -----------------------------------------------------------------------------
#define SERVER_HOST       "192.168.29.145"
#define SERVER_PORT       5000
#define URL_BASE          "http://" SERVER_HOST ":5000/api/hardware"
#define URL_START         URL_BASE "/start"
#define URL_STOP          URL_BASE "/stop"
#define URL_STATUS        URL_BASE "/status"

// -----------------------------------------------------------------------------
// 2. Hardware Pin Assignments (ESP32 DevKit V1)
// -----------------------------------------------------------------------------
// I2C LCD Display (HD44780 with PCF8574 backpack)
#define I2C_SDA_PIN       21   // ESP32 I2C Data pin (SDA)
#define I2C_SCL_PIN       22   // ESP32 I2C Clock pin (SCL)
#define LCD_I2C_ADDR      0x27 // I2C address
#define LCD_COLS          16   // LCD columns
#define LCD_ROWS          2    // LCD rows

// Push Buttons (Active-LOW with internal INPUT_PULLUP)
// Wiring: One terminal to GPIO pin, other terminal to GND
#define PIN_BTN_START     25   // START push button
#define PIN_BTN_STOP      26   // STOP push button
#define PIN_BTN_STATUS    27   // STATUS immediate refresh push button

// LED Indicators (Active-HIGH) - 2-LED Physical Configuration (Green & Red)
// Wiring: GPIO pin -> 220-330 Ohm resistor -> LED Anode (+) -> Cathode (-) to GND
#define PIN_LED_GREEN     18   // Green LED (GPIO 18): ON when RUNNING, OFF otherwise
#define PIN_LED_RED       19   // Red LED (GPIO 19): ON when STOPPED, Blinking on ERROR/Offline/Kafka Disconnect

// Semantic LED Aliases
#define PIN_LED_RUNNING   PIN_LED_GREEN
#define PIN_LED_ERROR     PIN_LED_RED

// -----------------------------------------------------------------------------
// 3. Timing & Network Parameters
// -----------------------------------------------------------------------------
#define HTTP_TIMEOUT_MS             3000   // Max HTTP socket wait time (3.0s)
#define DEBOUNCE_DELAY_MS           250    // Push button software debounce (ms)
#define STATUS_POLL_INTERVAL_MS     4000   // Periodic background status poll (4.0s)
#define WIFI_RECONNECT_INTERVAL_MS  5000   // Non-blocking Wi-Fi reconnect timer (5.0s)
#define STALE_DATA_TIMEOUT_MS       15000  // Mark data as stale if no update for 15s
#define STATUS_PAGE_TIMEOUT_MS      6000   // Duration to display status pages before returning to normal (6s)
#define LED_BLINK_INTERVAL_MS       500    // Red LED blink rate when in ERROR/Offline/Kafka disconnect (ms)
#define KAFKA_BLINK_INTERVAL_MS     LED_BLINK_INTERVAL_MS

// Serial baud rate for diagnostics
#define SERIAL_BAUD_RATE            115200

#endif // CONFIG_H
