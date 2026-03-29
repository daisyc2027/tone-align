#include <Arduino.h>
#include "LittleFS.h"
#include "AudioFileSourceLittleFS.h"
#include "AudioGeneratorWAV.h"
#include "AudioOutputI2S.h"

// Audio objects
AudioFileSourceLittleFS *file;
AudioGeneratorWAV *wav;
AudioOutputI2S *out;

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("I2S MAX98357A Audio Player Starting...");

  // 1. Mount the internal file system
  if (!LittleFS.begin(true)) {
    Serial.println("ERROR: LittleFS Mount Failed. Did you upload the file system image?");
    while (1);
  }

  // 2. Open the audio file
  file = new AudioFileSourceLittleFS("/test.wav");

  // 3. Initialize I2S Output
  out = new AudioOutputI2S();
  // Set I2S Pins: BCLK = 25, LRC (Word Select) = 26, DIN (Data) = 27
  out->SetPinout(25, 26, 27);
  // Max out the I2S digital volume (amplifier controls physical volume)
  out->SetGain(1.0);

  // 4. Start playing the WAV file
  wav = new AudioGeneratorWAV();
  wav->begin(file, out);
  Serial.println("Audio playing...");
}

void loop() {
  // Continuously feed the I2S buffer
  if (wav->isRunning()) {
    if (!wav->loop()) {
      wav->stop();
      Serial.println("Playback finished.");
    }
  }
}

// corresponding platformio.ini
// [env:esp32dev]
// platform = espressif32
// board = esp32dev
// framework = arduino
// monitor_speed = 115200
// lib_deps = earlephilhower/ESP8266Audio@^1.9.7
// board_build.filesystem = littlefs
