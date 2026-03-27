/**
 * ToneAlign — Sensor ESP32 Firmware
 * ==================================
 * This ESP32 reads biometric data from two sensors:
 *   1. MAX30102 — pulse oximeter / heart rate sensor (I2C)
 *   2. GSR sensor — galvanic skin response (analog pin)
 *
 * It streams JSON packets over Bluetooth Classic to the ToneAlign web app
 * once per second. The web app uses the Web Serial API to receive these
 * packets and feed them into the anomaly detection + stress adaptation
 * systems.
 *
 * Bluetooth device name: "ToneAlign_Sensor"
 *
 * JSON output format (one line per reading, newline-terminated):
 *   {"gsr":0.42,"hr":72}\n
 *
 * The newline is critical — the frontend's LineBreakTransformer buffers
 * incoming chunks until it sees '\n', then parses the complete JSON.
 * Without it, partial chunks would cause JSON.parse() to fail.
 *
 * Wiring:
 *   MAX30102 SDA → GPIO 21 (default I2C SDA)
 *   MAX30102 SCL → GPIO 22 (default I2C SCL)
 *   GSR signal   → GPIO 36 (ADC1, analog input)
 *   GSR VCC      → 3.3V
 *   GSR GND      → GND
 *
 * Libraries needed (install via Arduino Library Manager):
 *   - "MAX30105" by SparkFun (for MAX30102 sensor)
 *   - Built-in "BluetoothSerial" (comes with ESP32 board package)
 *
 * Upload:
 *   Board: "ESP32 Dev Module"
 *   Upload speed: 115200
 *   After upload, pair "ToneAlign_Sensor" in your OS Bluetooth settings.
 */

#include <Arduino.h>
#include <Wire.h>
#include "BluetoothSerial.h"

// ── If you have the real MAX30102 sensor, uncomment this block ──────────
// #include "MAX30105.h"
// #include "heartRate.h"
// MAX30105 particleSensor;
// #define USE_REAL_HR_SENSOR
// ────────────────────────────────────────────────────────────────────────

BluetoothSerial SerialBT;

// ── Pin definitions ─────────────────────────────────────────────────────
const int GSR_PIN = 36;   // Analog input pin for GSR sensor (ADC1 channel)

// ── Timing ──────────────────────────────────────────────────────────────
unsigned long lastSendTime = 0;
const unsigned long SEND_INTERVAL_MS = 1000;  // Send biometrics every 1 second

// ── Heart rate averaging ────────────────────────────────────────────────
// The MAX30102 gives noisy beat-to-beat readings, so we average over
// the last N beats to get a stable BPM value.
const int HR_AVG_SIZE = 8;
int hrReadings[HR_AVG_SIZE];
int hrIndex = 0;
int hrTotal = 0;
int hrAvg = 72;  // Start with a reasonable default

// ── GSR calibration ─────────────────────────────────────────────────────
// The raw ADC value (0–4095 on ESP32) is converted to conductance in
// microsiemens (µS). This conversion depends on your circuit's voltage
// divider. Adjust GSR_SERIES_RESISTOR to match your hardware.
const float GSR_SERIES_RESISTOR = 1000000.0;  // 1 MΩ series resistor (typical)
const float GSR_VCC = 3.3;                     // ESP32 ADC reference voltage

/**
 * Convert raw ADC reading to GSR conductance in µS.
 *
 * The GSR sensor is essentially a voltage divider:
 *   V_out = V_cc * R_skin / (R_series + R_skin)
 *
 * Solving for conductance (1/R_skin):
 *   conductance = (V_cc - V_out) / (V_out * R_series)
 *
 * Typical resting values: 0.2–0.8 µS
 * Stress/arousal causes GSR to increase (more sweat = lower skin resistance).
 */
float readGSR() {
  // Average multiple ADC samples to reduce noise
  long adcSum = 0;
  for (int i = 0; i < 10; i++) {
    adcSum += analogRead(GSR_PIN);
    delayMicroseconds(100);
  }
  float adcAvg = adcSum / 10.0;

  // Convert ADC to voltage (ESP32 has 12-bit ADC: 0–4095 → 0–3.3V)
  float voltage = (adcAvg / 4095.0) * GSR_VCC;

  // Prevent division by zero when sensor is disconnected
  if (voltage < 0.01) return 0.0;

  // Convert to resistance, then to conductance in µS
  float resistance = GSR_SERIES_RESISTOR * (GSR_VCC - voltage) / voltage;
  float conductance = (1.0 / resistance) * 1000000.0;  // Convert S to µS

  return conductance;
}

/**
 * Read heart rate from the MAX30102 sensor.
 *
 * If USE_REAL_HR_SENSOR is defined, reads from the actual sensor.
 * Otherwise, generates realistic mock data for testing the BT pipeline
 * without needing the physical sensor connected.
 */
int readHeartRate() {
#ifdef USE_REAL_HR_SENSOR
  // Real sensor reading — check if a beat was detected
  long irValue = particleSensor.getIR();

  // IR value > 50000 means a finger is on the sensor
  if (irValue > 50000) {
    if (checkForBeat(irValue)) {
      // Calculate instantaneous BPM from beat-to-beat interval
      long delta = millis() - lastBeatTime;
      lastBeatTime = millis();
      int bpm = 60000 / delta;

      // Sanity check: only accept physiologically plausible values
      if (bpm > 40 && bpm < 180) {
        // Rolling average for stability
        hrTotal -= hrReadings[hrIndex];
        hrReadings[hrIndex] = bpm;
        hrTotal += bpm;
        hrIndex = (hrIndex + 1) % HR_AVG_SIZE;
        hrAvg = hrTotal / HR_AVG_SIZE;
      }
    }
  }
  return hrAvg;
#else
  // Mock heart rate — realistic jitter for testing without hardware
  // Drifts slowly ±3 BPM around 72 to simulate natural HR variability
  hrAvg = hrAvg + random(-2, 3);
  hrAvg = constrain(hrAvg, 58, 105);
  return hrAvg;
#endif
}

/**
 * Bluetooth connection callback.
 * Logs when the web app connects or disconnects.
 */
void btCallback(esp_spp_cb_event_t event, esp_spp_cb_param_t *param) {
  if (event == ESP_SPP_SRV_OPEN_EVT) {
    Serial.println("[ToneAlign Sensor] Web app connected via Bluetooth");
  } else if (event == ESP_SPP_CLOSE_EVT) {
    Serial.println("[ToneAlign Sensor] Web app disconnected");
  }
}

void setup() {
  Serial.begin(115200);

  // ── Initialize GSR analog pin ───────────────────────────────────────
  // ESP32 ADC1 (GPIOs 32–39) can be used alongside WiFi/BT.
  // ADC2 pins (GPIOs 0,2,4,12-15,25-27) conflict with WiFi — avoid them.
  analogReadResolution(12);       // 12-bit resolution (0–4095)
  analogSetAttenuation(ADC_11db); // Full 0–3.3V range

  // ── Initialize MAX30102 (if using real sensor) ──────────────────────
#ifdef USE_REAL_HR_SENSOR
  if (!particleSensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("MAX30102 not found! Check wiring.");
    while (1);  // Halt — can't proceed without the sensor
  }
  // Configure for heart rate mode (red LED only, lower power than SpO2)
  particleSensor.setup();
  particleSensor.setPulseAmplitudeRed(0x0A);  // Low power — we only need HR
  particleSensor.setPulseAmplitudeGreen(0);   // Turn off green LED
  Serial.println("MAX30102 initialized");
#else
  Serial.println("[ToneAlign Sensor] Running in MOCK mode (no real HR sensor)");
#endif

  // ── Initialize heart rate averaging buffer ──────────────────────────
  for (int i = 0; i < HR_AVG_SIZE; i++) hrReadings[i] = 72;
  hrTotal = 72 * HR_AVG_SIZE;

  // ── Start Bluetooth ─────────────────────────────────────────────────
  // The device name "ToneAlign_Sensor" is what appears in OS pairing.
  // The web app's Web Serial API filters by this name when scanning.
  SerialBT.register_callback(btCallback);
  if (!SerialBT.begin("ToneAlign_Sensor")) {
    Serial.println("Bluetooth init failed!");
    return;
  }
  Serial.println("[ToneAlign Sensor] Bluetooth ready. Pair 'ToneAlign_Sensor' in OS settings.");
}

void loop() {
  // ── Send biometric data to the web app ────────────────────────────
  // Only send when a client (the web app) is connected, and only once
  // per SEND_INTERVAL_MS to avoid flooding the serial buffer.
  if (millis() - lastSendTime >= SEND_INTERVAL_MS) {
    if (SerialBT.hasClient()) {
      float gsr = readGSR();
      int hr = readHeartRate();

      // Format as JSON with a trailing newline.
      // The newline is ESSENTIAL — the frontend's LineBreakTransformer
      // buffers until '\n' before attempting JSON.parse().
      // Without it, partial chunks cause parse errors.
      String packet = "{\"gsr\":" + String(gsr, 3) + ",\"hr\":" + String(hr) + "}\n";
      SerialBT.print(packet);

      // Also log to USB serial for debugging
      Serial.print("[TX] ");
      Serial.print(packet);
    }
    lastSendTime = millis();
  }

  // ── Listen for commands from the web app ──────────────────────────
  // The web app can send commands to the sensor ESP (e.g., changing
  // the sampling rate or requesting a calibration burst).
  if (SerialBT.available()) {
    String cmd = SerialBT.readStringUntil('\n');
    cmd.trim();
    if (cmd.length() > 0) {
      Serial.println("[RX] " + cmd);

      // CALIBRATE command: send 30 rapid samples for baseline capture
      if (cmd == "CALIBRATE") {
        Serial.println("Starting calibration burst (30 samples at 100ms)...");
        for (int i = 0; i < 30; i++) {
          float gsr = readGSR();
          int hr = readHeartRate();
          String packet = "{\"gsr\":" + String(gsr, 3) + ",\"hr\":" + String(hr) + "}\n";
          SerialBT.print(packet);
          delay(100);
        }
        Serial.println("Calibration burst complete.");
      }
    }
  }

  delay(20);  // Small delay to prevent watchdog timer resets
}
