/**
 * ToneAlign Node 1 — Audio & Haptic Controller
 * ===============================================
 * Combines Bluetooth A2DP audio sink, dual DRV2605L haptic motors, and
 * Bluetooth Serial command input into a single unified firmware.
 *
 * This merges the tested demo programs:
 *   - demo/bluetooth.cpp  (ESP32-A2DP Sink — ESP acts as a BT speaker)
 *   - demo/haptic.cpp     (DRV2605L dual motor control via I2C + EN pins)
 *
 * Two Bluetooth profiles run simultaneously on the same ESP32:
 *   - A2DP Sink:  receives audio stream from the computer/phone
 *                  (user pairs "ToneAlignAudio" as a speaker in OS settings)
 *   - SPP Serial: receives haptic commands from the web app via Web Serial API
 *                  (HAPTIC:pulse, HAPTIC:breathe, HAPTIC:alert, HAPTIC:stop)
 *
 * The audio goes through I2S to the MAX98357A amplifier → bone conduction
 * exciters. The haptic motors provide tactile feedback (game responses,
 * stress alerts, guided breathing rhythm).
 *
 * Wiring:
 *   GPIO 25  → MAX98357A BCLK  (I2S bit clock)
 *   GPIO 26  → MAX98357A LRC   (I2S word select)
 *   GPIO 27  → MAX98357A DIN   (I2S data out)
 *   GPIO 21  → DRV2605L SDA    (I2C data, shared bus)
 *   GPIO 22  → DRV2605L SCL    (I2C clock, shared bus)
 *   GPIO 32  → Left DRV2605L EN   (enable pin — active HIGH)
 *   GPIO 33  → Right DRV2605L EN  (enable pin — active HIGH)
 *   3.3V     → All module VCC
 *   GND      → All module GND
 *
 * DRV2605L multiplexing:
 *   Both DRV2605L chips share the same I2C address (0x5A). We select
 *   which chip responds by toggling their EN pins — only the chip with
 *   EN=HIGH will ACK on the I2C bus.
 *
 * Dependencies (platformio.ini):
 *   lib_deps = https://github.com/pschatzmann/ESP32-A2DP.git
 */

#include <Arduino.h>
#include <Wire.h>
#include "BluetoothA2DPSink.h"
#include "BluetoothSerial.h"

// ════════════════════════════════════════════════════════════════════════
// ── Pin Definitions ───────────────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════════

// I2S audio output to MAX98357A amplifier
#define I2S_BCLK  25
#define I2S_LRC   26
#define I2S_DOUT  27

// DRV2605L haptic motor enable pins
// Both chips share I2C address 0x5A — EN pins select which one responds
#define MOTOR_LEFT_EN   32
#define MOTOR_RIGHT_EN  33

// ════════════════════════════════════════════════════════════════════════
// ── DRV2605L Haptic Driver (from demo/haptic.cpp) ─────────────────────
// ════════════════════════════════════════════════════════════════════════

#define DRV2605_ADDR    0x5A

// DRV2605L registers
#define REG_MODE        0x01
#define REG_RTPIN       0x02
#define REG_LIBRARY     0x03
#define REG_WAVESEQ1    0x04
#define REG_WAVESEQ2    0x05
#define REG_GO          0x0C
#define REG_OVERDRIVE   0x0D
#define REG_SUSTAINPOS  0x0E
#define REG_SUSTAINNEG  0x0F
#define REG_BREAK       0x10
#define REG_AUDIOMAX    0x11
#define REG_FEEDBACK    0x1A
#define REG_CONTROL3    0x1D

// Effect ID for strong click (from DRV2605L effect library)
const uint8_t STRONG_CLICK = 116;
// Softer effect for breathing rhythm
const uint8_t SOFT_BUZZ    = 47;

void drvWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(DRV2605_ADDR);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission();
}

uint8_t drvRead(uint8_t reg) {
  Wire.beginTransmission(DRV2605_ADDR);
  Wire.write(reg);
  Wire.endTransmission(false);
  Wire.requestFrom(DRV2605_ADDR, 1);
  return Wire.read();
}

/**
 * Initialize one DRV2605L chip (whichever has EN=HIGH).
 * Configures for ERM motor with maximum overdrive and sustain.
 */
void initDRV2605() {
  drvWrite(REG_MODE, 0x00);        // Internal trigger mode
  drvWrite(REG_RTPIN, 0x00);       // No real-time playback
  drvWrite(REG_OVERDRIVE, 1);      // Overdrive enabled
  drvWrite(REG_SUSTAINPOS, 255);   // Max positive sustain
  drvWrite(REG_SUSTAINNEG, 255);   // Max negative sustain
  drvWrite(REG_BREAK, 0);          // No braking time
  drvWrite(REG_AUDIOMAX, 0xFF);    // Max audio-to-vibe level

  // Configure for ERM motor (not LRA)
  uint8_t feedback = drvRead(REG_FEEDBACK);
  drvWrite(REG_FEEDBACK, feedback & 0x7F);   // Clear LRA bit
  uint8_t control3 = drvRead(REG_CONTROL3);
  drvWrite(REG_CONTROL3, control3 | 0x20);   // Set ERM open-loop

  drvWrite(REG_LIBRARY, 1);  // Use effect library 1
  drvWrite(REG_MODE, 0x00);  // Back to internal trigger
}

/**
 * Fire a haptic effect on a specific motor.
 * Selects the motor via EN pin, plays the effect, then deselects.
 */
void fireMotor(int enPin, uint8_t effectId) {
  // Select this motor (deselect the other)
  digitalWrite(MOTOR_LEFT_EN,  enPin == MOTOR_LEFT_EN  ? HIGH : LOW);
  digitalWrite(MOTOR_RIGHT_EN, enPin == MOTOR_RIGHT_EN ? HIGH : LOW);
  delay(5);

  // Stop any previous effect, then play the new one
  drvWrite(REG_GO, 0);
  delay(5);
  drvWrite(REG_WAVESEQ1, effectId);
  drvWrite(REG_WAVESEQ2, 0);  // end sequence
  drvWrite(REG_GO, 1);
}

/**
 * Fire both motors simultaneously with the same effect.
 */
void fireBoth(uint8_t effectId) {
  // Enable both motors at once
  digitalWrite(MOTOR_LEFT_EN, HIGH);
  digitalWrite(MOTOR_RIGHT_EN, HIGH);
  delay(5);
  drvWrite(REG_GO, 0);
  delay(5);
  drvWrite(REG_WAVESEQ1, effectId);
  drvWrite(REG_WAVESEQ2, 0);
  drvWrite(REG_GO, 1);
}

void stopMotors() {
  digitalWrite(MOTOR_LEFT_EN, HIGH);
  delay(2);
  drvWrite(REG_GO, 0);
  digitalWrite(MOTOR_LEFT_EN, LOW);
  digitalWrite(MOTOR_RIGHT_EN, HIGH);
  delay(2);
  drvWrite(REG_GO, 0);
  digitalWrite(MOTOR_RIGHT_EN, LOW);
}

// ── Haptic Pattern Engine (non-blocking) ──────────────────────────────
// Patterns run via a state machine in loop() — never blocks BT audio.

enum HapticPattern { PAT_NONE, PAT_PULSE, PAT_BREATHE, PAT_ALERT };
HapticPattern activePattern = PAT_NONE;
unsigned long patternStartMs = 0;
int           patternStep = 0;

void startPattern(HapticPattern pat) {
  activePattern = pat;
  patternStep = 0;
  patternStartMs = millis();
  Serial.printf("[HAP] Pattern started: %d\n", pat);
}

void stopPattern() {
  activePattern = PAT_NONE;
  stopMotors();
  Serial.println("[HAP] Stopped");
}

/**
 * Non-blocking haptic pattern update. Called every loop iteration.
 *
 * PULSE:   both motors fire once (strong click)
 * BREATHE: alternating left/right soft pulses in a breathing rhythm
 *          4s inhale (left pulses) → 1s hold → 6s exhale (right pulses)
 * ALERT:   double strong pulse on both motors
 */
void updateHaptic() {
  if (activePattern == PAT_NONE) return;
  unsigned long elapsed = millis() - patternStartMs;

  switch (activePattern) {
    case PAT_PULSE:
      if (patternStep == 0) {
        fireBoth(STRONG_CLICK);
        patternStep = 1;
      } else if (elapsed > 500) {
        stopPattern();
      }
      break;

    case PAT_BREATHE: {
      // 11-second breathing cycle: 4s inhale, 1s hold, 6s exhale
      unsigned long cyclePos = elapsed % 11000;
      if (cyclePos < 4000) {
        // Inhale: pulse left motor every 800ms
        if ((cyclePos / 800) != patternStep) {
          patternStep = cyclePos / 800;
          fireMotor(MOTOR_LEFT_EN, SOFT_BUZZ);
        }
      } else if (cyclePos < 5000) {
        // Hold: both motors gentle buzz
        if (patternStep != 99) {
          patternStep = 99;
          fireBoth(SOFT_BUZZ);
        }
      } else {
        // Exhale: pulse right motor every 1000ms
        int exhaleStep = (cyclePos - 5000) / 1000;
        if (exhaleStep != patternStep) {
          patternStep = exhaleStep;
          fireMotor(MOTOR_RIGHT_EN, SOFT_BUZZ);
        }
      }
      break;
    }

    case PAT_ALERT:
      if (patternStep == 0) {
        fireBoth(STRONG_CLICK);
        patternStep = 1;
      } else if (patternStep == 1 && elapsed > 200) {
        fireBoth(STRONG_CLICK);
        patternStep = 2;
      } else if (patternStep == 2 && elapsed > 500) {
        stopPattern();
      }
      break;

    default:
      break;
  }
}

// ════════════════════════════════════════════════════════════════════════
// ── Bluetooth A2DP Audio Sink ─────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════════

// The ESP32-A2DP library makes this ESP appear as a Bluetooth speaker.
// The user pairs "ToneAlignAudio" in their OS Bluetooth settings, then
// the browser's audio output routes through it → I2S → MAX98357A →
// bone conduction exciters.
//
// The library handles audio decoding and I2S streaming entirely in
// FreeRTOS background tasks — loop() stays free for haptic updates.

BluetoothA2DPSink a2dp_sink;

// ════════════════════════════════════════════════════════════════════════
// ── Bluetooth Serial for Haptic Commands ──────────────────────────────
// ════════════════════════════════════════════════════════════════════════

// SPP runs alongside A2DP on the same ESP32. The web app connects via
// Web Serial API to send haptic trigger commands while audio streams
// through the A2DP channel.

BluetoothSerial SerialBT;

void processCommands() {
  if (!SerialBT.available()) return;
  String cmd = SerialBT.readStringUntil('\n');
  cmd.trim();
  if (cmd.length() == 0) return;

  Serial.println("[RX] " + cmd);

  if (cmd == "HAPTIC:pulse")        startPattern(PAT_PULSE);
  else if (cmd == "HAPTIC:breathe") startPattern(PAT_BREATHE);
  else if (cmd == "HAPTIC:alert")   startPattern(PAT_ALERT);
  else if (cmd == "HAPTIC:stop")    stopPattern();
  else if (cmd == "PING") {
    SerialBT.print("{\"type\":\"audio_haptic\",\"status\":\"ok\"}\n");
  }
  else if (cmd == "STATUS") {
    String status = "{\"type\":\"audio_haptic\","
                    "\"haptic\":\"" + String(activePattern != PAT_NONE ? "active" : "idle") +
                    "\"}\n";
    SerialBT.print(status);
  }
}

// ════════════════════════════════════════════════════════════════════════
// ── Setup & Loop ──────────────────────────────────────────────────────
// ════════════════════════════════════════════════════════════════════════

void setup() {
  Serial.begin(115200);
  Serial.println("\n╔══════════════════════════════════════╗");
  Serial.println("║  ToneAlign Audio+Haptic Node (Node 1)║");
  Serial.println("╚══════════════════════════════════════╝\n");

  // ── Haptic motor setup ──────────────────────────────────────────────
  pinMode(MOTOR_LEFT_EN, OUTPUT);
  pinMode(MOTOR_RIGHT_EN, OUTPUT);
  digitalWrite(MOTOR_LEFT_EN, LOW);
  digitalWrite(MOTOR_RIGHT_EN, LOW);

  Wire.begin(21, 22);
  Wire.setClock(50000);  // DRV2605L needs slower I2C
  delay(100);

  // Verify DRV2605L is on the bus
  digitalWrite(MOTOR_LEFT_EN, HIGH);
  delay(10);
  Wire.beginTransmission(DRV2605_ADDR);
  if (Wire.endTransmission() == 0) {
    initDRV2605();
    Serial.println("[HAP] Left DRV2605L initialized");
  } else {
    Serial.println("[HAP] WARNING: DRV2605L not found at 0x5A");
  }
  digitalWrite(MOTOR_LEFT_EN, LOW);

  // Initialize right motor
  digitalWrite(MOTOR_RIGHT_EN, HIGH);
  delay(10);
  initDRV2605();
  Serial.println("[HAP] Right DRV2605L initialized");
  digitalWrite(MOTOR_RIGHT_EN, LOW);

  // ── Bluetooth A2DP Sink (audio speaker) ─────────────────────────────
  // Configure I2S pins for the MAX98357A DAC/amplifier
  i2s_pin_config_t pin_config = {
    .bck_io_num   = I2S_BCLK,
    .ws_io_num    = I2S_LRC,
    .data_out_num = I2S_DOUT,
    .data_in_num  = I2S_PIN_NO_CHANGE
  };
  a2dp_sink.set_pin_config(pin_config);
  a2dp_sink.start("ToneAlignAudio");
  Serial.println("[A2DP] Started — pair 'ToneAlignAudio' as a speaker");

  // ── Bluetooth Serial (haptic command channel) ───────────────────────
  // Note: SPP name is different from A2DP name so they appear as
  // separate devices in the Web Serial port picker.
  SerialBT.begin("ToneAlign_Haptic");
  Serial.println("[SPP] Command channel ready — 'ToneAlign_Haptic'\n");
}

void loop() {
  // 1. Update haptic pattern state machine (non-blocking)
  updateHaptic();

  // 2. Process incoming haptic commands from web app
  processCommands();

  // A2DP audio streaming is handled entirely by FreeRTOS background
  // tasks — no code needed in loop() for audio playback.
  delay(10);
}
