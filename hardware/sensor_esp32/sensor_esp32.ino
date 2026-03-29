/**
 * ToneAlign Node 2 — Sensor Telemetry Coprocessor
 * =================================================
 * Combines the MAX30102 heart rate/SpO2 sensor and GSR sensor into a
 * single unified firmware that streams biometric JSON to the web app
 * over Bluetooth Classic Serial (SPP).
 *
 * This merges the tested demo programs:
 *   - demo/heartoxygen.cpp  (raw MAX30102 register access, peak detection, SpO2)
 *   - demo/gsr.cpp          (16x oversampled ADC, moving average, baseline)
 *
 * Data flow:
 *   MAX30102 (I2C) ──┐
 *                     ├──▶ JSON packet ──▶ Bluetooth Serial ──▶ Web App
 *   GSR (ADC GPIO 36)─┘
 *
 * Output format (1 Hz, newline-terminated):
 *   {"gsr":2450,"hr":72,"spo2":98}\n
 *
 * The trailing \n is critical — the web app's LineBreakTransformer buffers
 * chunks until a complete line arrives before calling JSON.parse().
 *
 * Wiring:
 *   GPIO 21  → MAX30102 SDA (I2C data)
 *   GPIO 22  → MAX30102 SCL (I2C clock)
 *   GPIO 36  → GSR sensor signal (ADC1_CH0)
 *   3.3V     → All sensor VCC
 *   GND      → All sensor GND
 *
 * Bluetooth device name: "ToneAlign_Sensor"
 */

#include <Arduino.h>
#include <Wire.h>
#include "BluetoothSerial.h"

BluetoothSerial SerialBT;

// ════════════════════════════════════════════════════════════════════════
// ── MAX30102 Configuration (from demo/heartoxygen.cpp) ────────────────
// ════════════════════════════════════════════════════════════════════════

// The MAX30102 is accessed via raw I2C register reads/writes rather than
// a library. This gives us full control over the signal processing
// pipeline: DC removal → moving average → peak detection → BPM.

#define MAX30102_ADDR     0x57

// Register addresses
#define REG_INTR_STATUS   0x00
#define REG_FIFO_WR_PTR   0x04
#define REG_OVF_COUNTER   0x05
#define REG_FIFO_RD_PTR   0x06
#define REG_FIFO_DATA     0x07
#define REG_MODE_CONFIG   0x09
#define REG_SPO2_CONFIG   0x0A
#define REG_LED1_PA       0x0C  // Red LED current
#define REG_LED2_PA       0x0D  // IR LED current

// Finger detection — IR reflectance drops when no finger is on the sensor
#define FINGER_OFF_THRESHOLD  20000
#define FINGER_OFF_SAMPLES    5

// Peak detection timing — limits BPM to physiologically plausible range
#define MIN_PEAK_INTERVAL_MS  400   // max ~150 BPM
#define MAX_PEAK_INTERVAL_MS  1500  // min ~40 BPM

// DC removal filter coefficient (high-pass to extract AC pulse signal)
// 0.95 gives ~0.5 Hz cutoff at 25 SPS — passes the pulse, removes DC offset
#define DC_ALPHA 0.95f

// Moving average filter size (smooths the AC signal for cleaner peak detection)
#define MA_SIZE 4

// Beat interval averaging window
#define MAX_INTERVALS 8

// ── MAX30102 State ────────────────────────────────────────────────────

bool     hr_sensor_ok = false;
bool     finger_on = false;
int      low_signal_count = 0;

// DC removal filter state (separate for red and IR channels)
float    ir_dc = 0, red_dc = 0;

// Moving average low-pass filter for IR AC signal
float    ma_buf[MA_SIZE];
int      ma_idx = 0;
bool     ma_filled = false;

// Peak detection state
float    prev2_filtered = 0, prev1_filtered = 0;
unsigned long last_peak_ms = 0;

// Beat interval averaging for stable BPM
float    beat_intervals[MAX_INTERVALS];
int      interval_idx = 0;
int      interval_count = 0;
float    smoothed_hr = 0;

// SpO2 accumulators (ratio of ratios method)
float    red_ac_sum = 0, red_dc_avg = 0;
float    ir_ac_sum = 0, ir_dc_avg = 0;
int      spo2_sample_count = 0;
int      current_spo2 = 0;

// ── MAX30102 Register I/O ─────────────────────────────────────────────

void writeReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MAX30102_ADDR);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission();
}

uint8_t readReg(uint8_t reg) {
  Wire.beginTransmission(MAX30102_ADDR);
  Wire.write(reg);
  Wire.endTransmission(false);
  Wire.requestFrom(MAX30102_ADDR, 1);
  return Wire.read();
}

bool readFifoSample(uint32_t &red, uint32_t &ir) {
  Wire.beginTransmission(MAX30102_ADDR);
  Wire.write(REG_FIFO_DATA);
  Wire.endTransmission(false);
  Wire.requestFrom(MAX30102_ADDR, 6);
  if (Wire.available() < 6) return false;
  // Each sample is 3 bytes (18-bit), red first then IR
  red = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  ir  = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  red &= 0x03FFFF;  // mask to 18 bits
  ir  &= 0x03FFFF;
  return true;
}

int availableFifoSamples() {
  int wrPtr = readReg(REG_FIFO_WR_PTR);
  int rdPtr = readReg(REG_FIFO_RD_PTR);
  int count = wrPtr - rdPtr;
  if (count < 0) count += 32;
  return count;
}

// Moving average filter — smooths the AC pulse signal for cleaner peaks
float applyMovingAvg(float val) {
  ma_buf[ma_idx] = val;
  ma_idx = (ma_idx + 1) % MA_SIZE;
  if (!ma_filled && ma_idx == 0) ma_filled = true;
  int count = ma_filled ? MA_SIZE : ma_idx;
  if (count == 0) return val;
  float sum = 0;
  for (int i = 0; i < count; i++) sum += ma_buf[i];
  return sum / count;
}

void resetHRState() {
  ir_dc = 0; red_dc = 0;
  prev2_filtered = 0; prev1_filtered = 0;
  last_peak_ms = 0;
  interval_count = 0; smoothed_hr = 0;
  spo2_sample_count = 0;
  red_ac_sum = 0; ir_ac_sum = 0;
  red_dc_avg = 0; ir_dc_avg = 0;
  ma_idx = 0; ma_filled = false;
  low_signal_count = 0;
  memset(ma_buf, 0, sizeof(ma_buf));
}

// ── MAX30102 Init ─────────────────────────────────────────────────────

void initMAX30102() {
  Wire.begin(21, 22);
  Wire.setClock(400000);
  delay(100);

  // Verify sensor is on the I2C bus
  Wire.beginTransmission(MAX30102_ADDR);
  if (Wire.endTransmission() != 0) {
    Serial.println("[HR] ERROR: MAX30102 not found at 0x57!");
    hr_sensor_ok = false;
    return;
  }
  Serial.printf("[HR] MAX30102 found. Part ID: 0x%02X\n", readReg(0xFF));
  hr_sensor_ok = true;

  // Soft reset the sensor
  writeReg(REG_MODE_CONFIG, 0x40);
  delay(200);
  while (readReg(REG_MODE_CONFIG) & 0x40) delay(10);

  // Clear FIFO pointers
  writeReg(REG_FIFO_WR_PTR, 0x00);
  writeReg(REG_OVF_COUNTER, 0x00);
  writeReg(REG_FIFO_RD_PTR, 0x00);

  // FIFO config: 4-sample averaging, rollover enabled
  // With 100 SPS base rate and 4x averaging → effective 25 SPS (good for HR)
  writeReg(0x08, 0x50);

  // SpO2 config: ADC range 16384nA, 100 SPS, 411µs pulse width
  writeReg(REG_SPO2_CONFIG, 0x67);

  // LED current (0x24 = ~7mA — enough for finger contact, low power)
  writeReg(REG_LED1_PA, 0x24);  // Red
  writeReg(REG_LED2_PA, 0x24);  // IR

  // Set SpO2 mode (uses both red + IR LEDs) — must be set last
  writeReg(REG_MODE_CONFIG, 0x03);

  Serial.println("[HR] MAX30102 initialized in SpO2 mode");
}

// ── MAX30102 Processing Loop ──────────────────────────────────────────
// Called every loop() iteration. Reads all available FIFO samples,
// runs the signal processing pipeline, and updates smoothed_hr + current_spo2.
//
// The MAX30102 MUST be polled every loop iteration (not just on the send
// interval) because it has a 32-sample FIFO that overflows if not drained.
// Missing samples causes gaps in the AC waveform and broken peak detection.

void processMAX30102() {
  if (!hr_sensor_ok) return;

  int numSamples = availableFifoSamples();
  uint32_t red_raw, ir_raw;

  for (int s = 0; s < numSamples; s++) {
    if (!readFifoSample(red_raw, ir_raw)) break;

    // ── Finger detection with hysteresis ────────────────────────────
    // Low IR reflectance = no finger. Require several consecutive low
    // readings to prevent false "finger removed" from a brief dip.
    if (ir_raw < FINGER_OFF_THRESHOLD) {
      low_signal_count++;
      if (low_signal_count >= FINGER_OFF_SAMPLES && finger_on) {
        finger_on = false;
        resetHRState();
      }
      continue;
    }
    low_signal_count = 0;

    if (!finger_on) {
      finger_on = true;
      ir_dc = ir_raw;
      red_dc = red_raw;
      last_peak_ms = millis();
      continue;  // skip first sample while DC filter initializes
    }

    // ── DC removal (high-pass filter) ───────────────────────────────
    // The raw signal has a large DC component from ambient light + tissue.
    // We want only the AC pulse component. The IIR filter tracks the DC
    // level slowly, and we subtract it to isolate the AC signal.
    ir_dc  = DC_ALPHA * ir_dc  + (1.0f - DC_ALPHA) * ir_raw;
    red_dc = DC_ALPHA * red_dc + (1.0f - DC_ALPHA) * red_raw;
    float ir_ac  = (float)ir_raw  - ir_dc;
    float red_ac = (float)red_raw - red_dc;

    // ── Low-pass filter (moving average) on IR AC ───────────────────
    // Smooths out high-frequency noise so peak detection finds real beats
    float ir_smooth = applyMovingAvg(ir_ac);

    // ── SpO2 accumulation (ratio of ratios method) ──────────────────
    // R = (AC_red/DC_red) / (AC_ir/DC_ir)
    // SpO2 ≈ 110 - 25*R (empirical linear approximation)
    red_ac_sum += fabsf(red_ac);
    ir_ac_sum  += fabsf(ir_ac);
    red_dc_avg += red_dc;
    ir_dc_avg  += ir_dc;
    spo2_sample_count++;

    // ── Peak detection ──────────────────────────────────────────────
    // A peak occurs when prev1 > prev2 AND prev1 > current (local max).
    // Adaptive threshold: peak must exceed 0.3% of the DC level to
    // reject noise-level fluctuations.
    float adaptive_threshold = ir_dc * 0.003f;

    if (prev1_filtered > adaptive_threshold &&
        prev1_filtered > prev2_filtered &&
        prev1_filtered > ir_smooth) {
      unsigned long now = millis();
      unsigned long interval = now - last_peak_ms;

      if (interval > MIN_PEAK_INTERVAL_MS && interval < MAX_PEAK_INTERVAL_MS) {
        // Valid beat — record the interval
        beat_intervals[interval_idx] = (float)interval;
        interval_idx = (interval_idx + 1) % MAX_INTERVALS;
        if (interval_count < MAX_INTERVALS) interval_count++;

        // Calculate HR from median-trimmed average of intervals
        // (rejects outliers from motion artifacts)
        if (interval_count >= 3) {
          float sorted[MAX_INTERVALS];
          for (int i = 0; i < interval_count; i++) sorted[i] = beat_intervals[i];
          // Insertion sort
          for (int i = 1; i < interval_count; i++) {
            float key = sorted[i]; int j = i - 1;
            while (j >= 0 && sorted[j] > key) { sorted[j+1] = sorted[j]; j--; }
            sorted[j+1] = key;
          }
          // Average the middle half (robust to outliers)
          int start = interval_count / 4;
          int end   = interval_count - interval_count / 4;
          if (end <= start) { start = 0; end = interval_count; }
          float sum = 0;
          for (int i = start; i < end; i++) sum += sorted[i];
          smoothed_hr = 60000.0f / (sum / (end - start));
        }
        last_peak_ms = now;
      } else if (interval >= MAX_PEAK_INTERVAL_MS) {
        last_peak_ms = now;  // reset timing without recording
      }
    }

    prev2_filtered = prev1_filtered;
    prev1_filtered = ir_smooth;
  }

  // ── Compute SpO2 periodically ───────────────────────────────────────
  if (spo2_sample_count > 50) {
    float r_ac = red_ac_sum / spo2_sample_count;
    float i_ac = ir_ac_sum  / spo2_sample_count;
    float r_dc = red_dc_avg / spo2_sample_count;
    float i_dc = ir_dc_avg  / spo2_sample_count;

    if (r_dc > 0 && i_dc > 0 && i_ac > 0) {
      float R = (r_ac / r_dc) / (i_ac / i_dc);
      current_spo2 = constrain((int)(110.0f - 25.0f * R), 85, 100);
    }
    red_ac_sum = 0; ir_ac_sum = 0;
    red_dc_avg = 0; ir_dc_avg = 0;
    spo2_sample_count = 0;
  }
}

// ════════════════════════════════════════════════════════════════════════
// ── GSR Configuration (from demo/gsr.cpp) ─────────────────────────────
// ════════════════════════════════════════════════════════════════════════

// The GSR sensor is a voltage divider that measures skin conductance.
// Sweat increases conductance → raw ADC value increases under stress.
// We oversample 16x and apply a 10-point moving average for stability.

#define GSR_PIN            36   // ADC1_CH0 (doesn't conflict with Bluetooth)
#define NUM_MULTISAMPLES   16   // oversample: read 16x and average

const int   gsr_numReadings = 10;
int         gsrReadings[10];
int         gsr_readIndex = 0;
long        gsrTotal = 0;
int         gsrAverage = 0;
float       gsr_baseline = 0;
bool        gsr_baselineSet = false;

unsigned long lastGSRRead = 0;
const unsigned long gsrInterval = 50;  // read every 50ms

// 16x oversampled ADC read — reduces noise by averaging
int oversampledRead(int pin) {
  long sum = 0;
  for (int i = 0; i < NUM_MULTISAMPLES; i++) {
    sum += analogRead(pin);
    delayMicroseconds(100);
  }
  return (int)(sum / NUM_MULTISAMPLES);
}

void initGSR() {
  for (int i = 0; i < gsr_numReadings; i++) gsrReadings[i] = 0;
  // ADC_6db gives better sensitivity in the 0–1.35V range where GSR
  // signals typically fall. If your circuit outputs >1.35V, use ADC_11db.
  analogReadResolution(12);
  analogSetPinAttenuation(GSR_PIN, ADC_6db);
  Serial.println("[GSR] Initialized on GPIO 36 (ADC1_CH0)");
}

// Non-blocking GSR read with moving average
void processGSR() {
  if (millis() - lastGSRRead < gsrInterval) return;
  lastGSRRead = millis();

  // Sliding window moving average
  gsrTotal -= gsrReadings[gsr_readIndex];
  gsrReadings[gsr_readIndex] = oversampledRead(GSR_PIN);
  gsrTotal += gsrReadings[gsr_readIndex];
  gsr_readIndex = (gsr_readIndex + 1) % gsr_numReadings;
  gsrAverage = gsrTotal / gsr_numReadings;

  // Set baseline from first full window of readings
  if (!gsr_baselineSet && gsr_readIndex == 0) {
    gsr_baseline = gsrAverage;
    gsr_baselineSet = true;
    Serial.printf("[GSR] Baseline set: %d\n", gsrAverage);
  }
}

// ════════════════════════════════════════════════════════════════════════
// ── Bluetooth Serial Streaming ────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════════

unsigned long lastSendTime = 0;
unsigned long sendInterval = 1000;  // default: send every 1 second

void btCallback(esp_spp_cb_event_t event, esp_spp_cb_param_t *param) {
  if (event == ESP_SPP_SRV_OPEN_EVT) {
    Serial.println("[BT] Web app connected");
  } else if (event == ESP_SPP_CLOSE_EVT) {
    Serial.println("[BT] Web app disconnected");
  }
}

// Process commands received from the web app
void processCommands() {
  if (!SerialBT.available()) return;
  String cmd = SerialBT.readStringUntil('\n');
  cmd.trim();
  if (cmd.length() == 0) return;

  Serial.println("[RX] " + cmd);

  if (cmd == "CALIBRATE") {
    // Burst mode: send 30 rapid samples at 100ms for onboarding baseline capture
    Serial.println("[CAL] Starting calibration burst...");
    for (int i = 0; i < 30; i++) {
      processMAX30102();
      processGSR();
      int hr  = (smoothed_hr >= 40 && smoothed_hr <= 180) ? (int)smoothed_hr : 0;
      int spo2 = finger_on ? current_spo2 : 0;
      String pkt = "{\"gsr\":" + String(gsrAverage) +
                   ",\"hr\":"  + String(hr) +
                   ",\"spo2\":" + String(spo2) + "}\n";
      SerialBT.print(pkt);
      delay(100);
    }
    Serial.println("[CAL] Burst complete");
  }
  else if (cmd.startsWith("RATE:")) {
    // Change the streaming interval (e.g., RATE:500 for 500ms)
    sendInterval = constrain(cmd.substring(5).toInt(), 100, 5000);
    Serial.printf("[CFG] Send interval: %lu ms\n", sendInterval);
  }
  else if (cmd == "PING") {
    SerialBT.print("{\"type\":\"sensor\",\"status\":\"ok\"}\n");
  }
}

// ════════════════════════════════════════════════════════════════════════
// ── Setup & Loop ──────────────────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════════

void setup() {
  Serial.begin(115200);
  Serial.println("\n╔══════════════════════════════════════╗");
  Serial.println("║  ToneAlign Sensor Node (Node 2)      ║");
  Serial.println("╚══════════════════════════════════════╝\n");

  initMAX30102();
  initGSR();

  // Start Bluetooth Serial
  SerialBT.register_callback(btCallback);
  if (!SerialBT.begin("ToneAlign_Sensor")) {
    Serial.println("[BT] ERROR: Bluetooth init failed!");
    return;
  }
  Serial.println("[BT] Ready — pair 'ToneAlign_Sensor' in OS settings\n");
}

void loop() {
  // 1. Poll MAX30102 every iteration (FIFO overflows if not drained)
  processMAX30102();

  // 2. Read GSR at 50ms intervals (non-blocking)
  processGSR();

  // 3. Stream JSON to web app at the configured interval
  if (millis() - lastSendTime >= sendInterval) {
    lastSendTime = millis();

    if (SerialBT.hasClient()) {
      int hr   = (smoothed_hr >= 40 && smoothed_hr <= 180) ? (int)smoothed_hr : 0;
      int spo2 = finger_on ? current_spo2 : 0;

      // JSON packet — newline terminated for LineBreakTransformer
      String packet = "{\"gsr\":" + String(gsrAverage) +
                      ",\"hr\":"  + String(hr) +
                      ",\"spo2\":" + String(spo2) + "}\n";
      SerialBT.print(packet);
      Serial.print("[TX] " + packet);
    }
  }

  // 4. Check for incoming commands from web app
  processCommands();

  delay(10);  // prevent watchdog resets
}
