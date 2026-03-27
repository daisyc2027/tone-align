/**
 * ToneAlign — Audio + Haptic ESP32 Firmware
 * ===========================================
 * This ESP32 handles two output functions:
 *
 *   1. AUDIO  — receives audio stream commands from the web app and drives
 *               a speaker via I2S (MAX98357A amplifier module recommended).
 *
 *   2. HAPTIC — receives haptic trigger commands from the web app and
 *               activates a vibration motor via a PWM-controlled MOSFET.
 *               Used for tactile feedback during training games, stress
 *               spike alerts, or rhythm-guided breathing exercises.
 *
 * Bluetooth device name: "ToneAlign_Audio"
 *
 * Command protocol (newline-terminated strings from the web app):
 *   FREQ:<hz>           — update the tinnitus notch frequency for audio filtering
 *   HAPTIC:pulse        — short vibration pulse (200ms)
 *   HAPTIC:breathe      — slow breathing rhythm pattern (inhale/exhale pulses)
 *   HAPTIC:alert        — strong alert pulse for stress spike notification
 *   HAPTIC:stop         — stop any ongoing haptic pattern
 *   AUDIO:play          — resume audio playback
 *   AUDIO:pause         — pause audio playback
 *   AUDIO:volume:<0-100>— set volume level
 *   STATUS              — reply with current state as JSON
 *
 * Wiring:
 *   MAX98357A BCLK  → GPIO 26 (I2S bit clock)
 *   MAX98357A LRC   → GPIO 25 (I2S word select / left-right clock)
 *   MAX98357A DIN   → GPIO 22 (I2S data out)
 *   MAX98357A VIN   → 5V
 *   MAX98357A GND   → GND
 *
 *   Haptic motor MOSFET gate → GPIO 13 (PWM output)
 *   Haptic motor +           → 3.3V (or 5V for stronger motors)
 *   Haptic motor -           → MOSFET drain
 *   MOSFET source            → GND
 *
 * Libraries needed:
 *   - Built-in "BluetoothSerial" (comes with ESP32 board package)
 *   - Built-in "driver/i2s.h" for I2S audio output
 *
 * Upload:
 *   Board: "ESP32 Dev Module"
 *   After upload, pair "ToneAlign_Audio" in your OS Bluetooth settings.
 */

#include <Arduino.h>
#include "BluetoothSerial.h"

BluetoothSerial SerialBT;

// ── Pin definitions ─────────────────────────────────────────────────────
const int HAPTIC_PIN = 13;        // PWM output to vibration motor MOSFET gate
const int I2S_BCLK   = 26;       // I2S bit clock (to MAX98357A)
const int I2S_LRC    = 25;       // I2S word select (to MAX98357A)
const int I2S_DOUT   = 22;       // I2S data out (to MAX98357A)

// ── State ───────────────────────────────────────────────────────────────
int currentNotchFreq = 4000;      // Current tinnitus notch frequency (Hz)
int volumeLevel = 70;             // Audio volume 0–100
bool audioPlaying = false;        // Whether audio playback is active

// ── Haptic patterns ─────────────────────────────────────────────────────
// Each pattern is a sequence of {intensity (0-255), duration_ms} pairs.
// The haptic engine runs asynchronously so it doesn't block BT communication.
enum HapticPattern { NONE, PULSE, BREATHE, ALERT };
HapticPattern activePattern = NONE;
unsigned long hapticStepTime = 0;
int hapticStep = 0;

// PWM configuration for haptic motor
const int HAPTIC_PWM_CHANNEL = 0;
const int HAPTIC_PWM_FREQ = 5000;     // 5 kHz PWM (inaudible)
const int HAPTIC_PWM_RESOLUTION = 8;  // 8-bit (0–255)

/**
 * Set haptic motor intensity (0 = off, 255 = full power).
 * Uses PWM so we can control vibration strength, not just on/off.
 */
void setHapticIntensity(int intensity) {
  ledcWrite(HAPTIC_PWM_CHANNEL, constrain(intensity, 0, 255));
}

/**
 * Start a haptic pattern.
 * The pattern runs in updateHaptic() called from loop().
 */
void startHaptic(HapticPattern pattern) {
  activePattern = pattern;
  hapticStep = 0;
  hapticStepTime = millis();
  Serial.printf("[Haptic] Starting pattern: %d\n", pattern);
}

/**
 * Stop any active haptic pattern and turn off the motor.
 */
void stopHaptic() {
  activePattern = NONE;
  hapticStep = 0;
  setHapticIntensity(0);
  Serial.println("[Haptic] Stopped");
}

/**
 * Non-blocking haptic pattern engine.
 * Called every loop() iteration. Advances through the pattern steps
 * based on elapsed time without using delay().
 *
 * This is critical — using delay() would block Bluetooth communication
 * and cause dropped packets from the web app.
 */
void updateHaptic() {
  if (activePattern == NONE) return;

  unsigned long now = millis();

  switch (activePattern) {

    // ── PULSE: single short vibration ─────────────────────────────────
    // Step 0: vibrate at full power for 200ms
    // Step 1: off — pattern complete
    case PULSE:
      if (hapticStep == 0) {
        setHapticIntensity(200);  // Strong but not max
        if (now - hapticStepTime >= 200) {
          hapticStep = 1;
          hapticStepTime = now;
        }
      } else {
        stopHaptic();
      }
      break;

    // ── BREATHE: slow inhale/exhale rhythm ────────────────────────────
    // Guides the user's breathing with gentle vibration pulses.
    // Inhale (4s gentle ramp up) → pause (1s) → exhale (6s gentle ramp down)
    // Repeats until HAPTIC:stop is received.
    case BREATHE: {
      unsigned long elapsed = now - hapticStepTime;
      int cyclePos = elapsed % 11000;  // 11-second cycle (4s in + 1s hold + 6s out)

      if (cyclePos < 4000) {
        // Inhale phase: gradually increase vibration
        int intensity = map(cyclePos, 0, 4000, 30, 150);
        setHapticIntensity(intensity);
      } else if (cyclePos < 5000) {
        // Hold phase: steady gentle vibration
        setHapticIntensity(80);
      } else {
        // Exhale phase: gradually decrease vibration
        int intensity = map(cyclePos, 5000, 11000, 150, 0);
        setHapticIntensity(max(0, intensity));
      }
      break;
    }

    // ── ALERT: strong double-pulse for stress spike notification ──────
    // Two sharp pulses with a short gap, then stop.
    case ALERT:
      if (hapticStep == 0) {
        setHapticIntensity(255);  // Max intensity first pulse
        if (now - hapticStepTime >= 150) {
          setHapticIntensity(0);
          hapticStep = 1;
          hapticStepTime = now;
        }
      } else if (hapticStep == 1) {
        if (now - hapticStepTime >= 100) {  // 100ms gap between pulses
          setHapticIntensity(255);
          hapticStep = 2;
          hapticStepTime = now;
        }
      } else if (hapticStep == 2) {
        if (now - hapticStepTime >= 150) {  // Second pulse
          stopHaptic();
        }
      }
      break;
  }
}

/**
 * Process a command received from the web app over Bluetooth.
 *
 * Commands are newline-terminated strings. The web app sends them
 * using the Web Serial API's TextEncoderStream.
 */
void processCommand(String cmd) {
  Serial.println("[RX] " + cmd);

  // ── Haptic commands ─────────────────────────────────────────────────
  if (cmd == "HAPTIC:pulse") {
    startHaptic(PULSE);
  }
  else if (cmd == "HAPTIC:breathe") {
    startHaptic(BREATHE);
  }
  else if (cmd == "HAPTIC:alert") {
    startHaptic(ALERT);
  }
  else if (cmd == "HAPTIC:stop") {
    stopHaptic();
  }

  // ── Audio commands ──────────────────────────────────────────────────
  // TODO: When I2S audio streaming is implemented, these commands
  // control the playback state. For now they just update state flags.
  else if (cmd == "AUDIO:play") {
    audioPlaying = true;
    Serial.println("[Audio] Play");
  }
  else if (cmd == "AUDIO:pause") {
    audioPlaying = false;
    Serial.println("[Audio] Paused");
  }
  else if (cmd.startsWith("AUDIO:volume:")) {
    volumeLevel = constrain(cmd.substring(13).toInt(), 0, 100);
    Serial.printf("[Audio] Volume set to %d%%\n", volumeLevel);
  }

  // ── Frequency update ────────────────────────────────────────────────
  // When the user changes their tinnitus frequency in the app settings,
  // the web app sends the new value here so the ESP can update any
  // real-time audio filtering applied on-device.
  else if (cmd.startsWith("FREQ:")) {
    currentNotchFreq = cmd.substring(5).toInt();
    Serial.printf("[Notch] Updated to %d Hz\n", currentNotchFreq);
    // TODO: update IIR notch filter coefficients for real-time audio
  }

  // ── Status request ──────────────────────────────────────────────────
  // The web app can request the current device state (used by the
  // DevicePairing page to show device info).
  else if (cmd == "STATUS") {
    String status = "{\"type\":\"audio_haptic\","
                    "\"notchFreq\":" + String(currentNotchFreq) + ","
                    "\"volume\":" + String(volumeLevel) + ","
                    "\"playing\":" + String(audioPlaying ? "true" : "false") + ","
                    "\"haptic\":\"" + String(activePattern != NONE ? "active" : "idle") + "\"}\n";
    SerialBT.print(status);
  }
}

/**
 * Bluetooth connection callback.
 */
void btCallback(esp_spp_cb_event_t event, esp_spp_cb_param_t *param) {
  if (event == ESP_SPP_SRV_OPEN_EVT) {
    Serial.println("[ToneAlign Audio] Web app connected");
  } else if (event == ESP_SPP_CLOSE_EVT) {
    Serial.println("[ToneAlign Audio] Web app disconnected");
    stopHaptic();       // Safety: turn off haptics when disconnected
    audioPlaying = false;
  }
}

void setup() {
  Serial.begin(115200);

  // ── Haptic motor PWM setup ──────────────────────────────────────────
  // We use the ESP32's LEDC peripheral for PWM generation.
  // This gives us 8-bit (0–255) intensity control over the vibration motor.
  ledcSetup(HAPTIC_PWM_CHANNEL, HAPTIC_PWM_FREQ, HAPTIC_PWM_RESOLUTION);
  ledcAttachPin(HAPTIC_PIN, HAPTIC_PWM_CHANNEL);
  setHapticIntensity(0);  // Start with motor off
  Serial.println("[Haptic] PWM initialized on GPIO " + String(HAPTIC_PIN));

  // ── I2S audio output setup ──────────────────────────────────────────
  // TODO: Initialize I2S for MAX98357A when audio streaming is implemented.
  // For now the audio ESP only handles haptic feedback and command relay.
  // When ready, configure I2S with:
  //   i2s_config_t i2s_config = {
  //     .mode = I2S_MODE_MASTER | I2S_MODE_TX,
  //     .sample_rate = 32000,
  //     .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT,
  //     .channel_format = I2S_CHANNEL_FMT_RIGHT_LEFT,
  //     .communication_format = I2S_COMM_FORMAT_STAND_I2S,
  //     .dma_buf_count = 8,
  //     .dma_buf_len = 64,
  //   };
  //   i2s_pin_config_t pin_config = {
  //     .bck_io_num = I2S_BCLK,
  //     .ws_io_num = I2S_LRC,
  //     .data_out_num = I2S_DOUT,
  //     .data_in_num = I2S_PIN_NO_CHANGE,
  //   };
  //   i2s_driver_install(I2S_NUM_0, &i2s_config, 0, NULL);
  //   i2s_set_pin(I2S_NUM_0, &pin_config);
  Serial.println("[Audio] I2S not yet initialized (placeholder)");

  // ── Start Bluetooth ─────────────────────────────────────────────────
  SerialBT.register_callback(btCallback);
  if (!SerialBT.begin("ToneAlign_Audio")) {
    Serial.println("Bluetooth init failed!");
    return;
  }
  Serial.println("[ToneAlign Audio] Bluetooth ready. Pair 'ToneAlign_Audio' in OS settings.");
}

void loop() {
  // ── Process incoming commands from the web app ────────────────────
  if (SerialBT.available()) {
    String cmd = SerialBT.readStringUntil('\n');
    cmd.trim();
    if (cmd.length() > 0) {
      processCommand(cmd);
    }
  }

  // ── Update haptic patterns (non-blocking) ─────────────────────────
  updateHaptic();

  // ── TODO: I2S audio streaming loop ────────────────────────────────
  // When audio streaming is implemented, this is where you'd read
  // from a buffer and write to I2S:
  //   if (audioPlaying && audioBufferAvailable()) {
  //     size_t bytesWritten;
  //     i2s_write(I2S_NUM_0, audioBuffer, bufferSize, &bytesWritten, portMAX_DELAY);
  //   }

  delay(10);  // Small delay to prevent watchdog resets
}
