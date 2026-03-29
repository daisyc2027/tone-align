#include <Arduino.h>
#include <Wire.h>

#define MAX30102_ADDR 0x57

// Registers
#define REG_INTR_STATUS   0x00
#define REG_FIFO_WR_PTR   0x04
#define REG_OVF_COUNTER   0x05
#define REG_FIFO_RD_PTR   0x06
#define REG_FIFO_DATA     0x07
#define REG_MODE_CONFIG   0x09
#define REG_SPO2_CONFIG   0x0A
#define REG_LED1_PA       0x0C
#define REG_LED2_PA       0x0D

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

  red = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  ir  = ((uint32_t)Wire.read() << 16) | ((uint32_t)Wire.read() << 8) | Wire.read();
  red &= 0x03FFFF;
  ir  &= 0x03FFFF;
  return true;
}

// Finger state
bool finger_on = false;
int low_signal_count = 0;
#define FINGER_OFF_THRESHOLD 20000
#define FINGER_OFF_SAMPLES 5  // need 5 consecutive low samples to confirm removal

// DC removal filter state
float ir_dc = 0;
float red_dc = 0;
#define DC_ALPHA 0.95f

// Moving average low-pass filter for IR AC (removes high-freq noise)
#define MA_SIZE 4
float ma_buf[MA_SIZE];
int ma_idx = 0;
bool ma_filled = false;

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

// Peak detection state
float prev2_filtered = 0;
float prev1_filtered = 0;
unsigned long last_peak_ms = 0;
#define MIN_PEAK_INTERVAL_MS 400   // max ~150 BPM (resting)
#define MAX_PEAK_INTERVAL_MS 1500  // min ~40 BPM

// Beat interval averaging
#define MAX_INTERVALS 8
float beat_intervals[MAX_INTERVALS];
int interval_idx = 0;
int interval_count = 0;
float smoothed_hr = 0;

// SpO2 accumulators
float red_ac_sum = 0, red_dc_avg = 0;
float ir_ac_sum = 0, ir_dc_avg = 0;
int spo2_sample_count = 0;

void resetState() {
  ir_dc = 0;
  red_dc = 0;
  prev2_filtered = 0;
  prev1_filtered = 0;
  last_peak_ms = 0;
  interval_count = 0;
  smoothed_hr = 0;
  spo2_sample_count = 0;
  red_ac_sum = 0;
  ir_ac_sum = 0;
  red_dc_avg = 0;
  ir_dc_avg = 0;
  ma_idx = 0;
  ma_filled = false;
  low_signal_count = 0;
  memset(ma_buf, 0, sizeof(ma_buf));
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n--- HR + SpO2 Monitor (MAX30102) ---");

  Wire.begin(21, 22);
  Wire.setClock(400000);
  delay(100);

  // Verify sensor
  Wire.beginTransmission(MAX30102_ADDR);
  if (Wire.endTransmission() != 0) {
    Serial.println("ERROR: MAX30102 not found!");
    while (1) delay(1000);
  }
  Serial.printf("Sensor found. Part ID: 0x%02X\n", readReg(0xFF));

  // Reset
  writeReg(REG_MODE_CONFIG, 0x40);
  delay(200);
  while (readReg(REG_MODE_CONFIG) & 0x40) delay(10);

  // Clear FIFO
  writeReg(REG_FIFO_WR_PTR, 0x00);
  writeReg(REG_OVF_COUNTER, 0x00);
  writeReg(REG_FIFO_RD_PTR, 0x00);

  // FIFO config: 4-sample averaging, rollover enabled
  writeReg(0x08, 0x50);

  // SpO2 config: ADC range 16384nA, 100 SPS, 411us pulse width
  // With 4x averaging -> effective 25 SPS (good for HR)
  writeReg(REG_SPO2_CONFIG, 0x67);

  // LED current
  writeReg(REG_LED1_PA, 0x24);
  writeReg(REG_LED2_PA, 0x24);

  // SpO2 mode — set last
  writeReg(REG_MODE_CONFIG, 0x03);

  Serial.println("Place finger firmly on sensor.");
}

int availableFifoSamples() {
  int wrPtr = readReg(REG_FIFO_WR_PTR);
  int rdPtr = readReg(REG_FIFO_RD_PTR);
  int count = wrPtr - rdPtr;
  if (count < 0) count += 32;
  return count;
}

void loop() {
  int numSamples = availableFifoSamples();
  uint32_t red_raw, ir_raw;

  for (int s = 0; s < numSamples; s++) {
    if (!readFifoSample(red_raw, ir_raw)) break;

    // Finger detection with hysteresis
    if (ir_raw < FINGER_OFF_THRESHOLD) {
      low_signal_count++;
      if (low_signal_count >= FINGER_OFF_SAMPLES && finger_on) {
        Serial.println("-- finger removed --");
        finger_on = false;
        resetState();
      }
      continue;  // skip this sample, don't return — process rest of FIFO
    }
    low_signal_count = 0;

    if (!finger_on) {
      Serial.println("Finger detected!");
      finger_on = true;
      ir_dc = ir_raw;
      red_dc = red_raw;
      last_peak_ms = millis();
      continue;  // skip first sample while DC filter initializes
    }

    // DC removal
    ir_dc = DC_ALPHA * ir_dc + (1.0f - DC_ALPHA) * ir_raw;
    red_dc = DC_ALPHA * red_dc + (1.0f - DC_ALPHA) * red_raw;

    float ir_ac = (float)ir_raw - ir_dc;
    float red_ac = (float)red_raw - red_dc;

    // Low-pass filter the IR AC signal
    float ir_smooth = applyMovingAvg(ir_ac);

    // SpO2 accumulators
    red_ac_sum += fabsf(red_ac);
    ir_ac_sum += fabsf(ir_ac);
    red_dc_avg += red_dc;
    ir_dc_avg += ir_dc;
    spo2_sample_count++;

    // Peak detection: prev1 is a local maximum
    // Use adaptive threshold: must exceed 0.3% of DC level
    float adaptive_threshold = ir_dc * 0.003f;

    if (prev1_filtered > adaptive_threshold &&
        prev1_filtered > prev2_filtered &&
        prev1_filtered > ir_smooth) {
      unsigned long now = millis();
      unsigned long interval = now - last_peak_ms;
      if (interval > MIN_PEAK_INTERVAL_MS && interval < MAX_PEAK_INTERVAL_MS) {
        // Valid beat — record interval
        beat_intervals[interval_idx] = (float)interval;
        interval_idx = (interval_idx + 1) % MAX_INTERVALS;
        if (interval_count < MAX_INTERVALS) interval_count++;

        // Calculate median-like HR: average the middle intervals (reject outliers)
        if (interval_count >= 3) {
          // Sort a copy to find median range
          float sorted[MAX_INTERVALS];
          for (int i = 0; i < interval_count; i++) sorted[i] = beat_intervals[i];
          // Simple insertion sort
          for (int i = 1; i < interval_count; i++) {
            float key = sorted[i];
            int j = i - 1;
            while (j >= 0 && sorted[j] > key) { sorted[j+1] = sorted[j]; j--; }
            sorted[j+1] = key;
          }
          // Average the middle half
          int start = interval_count / 4;
          int end = interval_count - interval_count / 4;
          if (end <= start) { start = 0; end = interval_count; }
          float sum = 0;
          for (int i = start; i < end; i++) sum += sorted[i];
          float avg_interval = sum / (end - start);
          smoothed_hr = 60000.0f / avg_interval;
        }
        last_peak_ms = now;
      } else if (interval >= MAX_PEAK_INTERVAL_MS) {
        // Too long — reset peak timing but don't record
        last_peak_ms = now;
      }
    }

    prev2_filtered = prev1_filtered;
    prev1_filtered = ir_smooth;
  }

  // Print every 2 seconds when finger is on
  static unsigned long last_print = 0;
  if (finger_on && millis() - last_print > 2000) {
    last_print = millis();

    // HR
    if (smoothed_hr >= 40 && smoothed_hr <= 180) {
      Serial.printf("HR: %d bpm", (int)smoothed_hr);
    } else if (interval_count > 0) {
      Serial.print("HR: stabilizing...");
    } else {
      Serial.print("HR: measuring...");
    }

    // SpO2
    if (spo2_sample_count > 0) {
      float r_ac = red_ac_sum / spo2_sample_count;
      float i_ac = ir_ac_sum / spo2_sample_count;
      float r_dc = red_dc_avg / spo2_sample_count;
      float i_dc = ir_dc_avg / spo2_sample_count;

      if (r_dc > 0 && i_dc > 0 && i_ac > 0) {
        float R = (r_ac / r_dc) / (i_ac / i_dc);
        int spo2 = constrain((int)(110.0f - 25.0f * R), 85, 100);
        Serial.printf("  SpO2: %d%%\n", spo2);
      } else {
        Serial.println("  SpO2: --");
      }

      red_ac_sum = 0;
      ir_ac_sum = 0;
      red_dc_avg = 0;
      ir_dc_avg = 0;
      spo2_sample_count = 0;
    } else {
      Serial.println("  SpO2: --");
    }
  }

  delay(10);
}

// corresponding platformio.ini
// [env:esp32dev]
// platform = espressif32
// board = esp32dev
// framework = arduino
// monitor_speed = 115200
