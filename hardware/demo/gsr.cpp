#include <Arduino.h>

#define GSR_PIN 36
#define NUM_MULTISAMPLES 16  // oversample: read 16x and average for less noise

// --- GSR Moving Average Variables ---
const int numReadings = 10;
int gsrReadings[numReadings];
int readIndex = 0;
long gsrTotal = 0;
int gsrAverage = 0;

// Baseline tracking for change detection
float baseline = 0;
bool baselineSet = false;

// Non-blocking timers
unsigned long lastGSRRead = 0;
const unsigned long gsrInterval = 50; // Read every 50ms (faster sampling)

int oversampledRead(int pin) {
  long sum = 0;
  for (int i = 0; i < NUM_MULTISAMPLES; i++) {
    sum += analogRead(pin);
    delayMicroseconds(100);
  }
  return (int)(sum / NUM_MULTISAMPLES);
}

void setup() {
  Serial.begin(115200);
  Serial.println("GSR Sensor Initializing...");

  for (int i = 0; i < numReadings; i++) {
    gsrReadings[i] = 0;
  }

  // Use ADC_6db for better sensitivity in the 0-1.35V range
  // If your signal regularly exceeds ~1.35V, change back to ADC_11db
  analogReadResolution(12);
  analogSetPinAttenuation(GSR_PIN, ADC_6db);
}

void loop() {
  if (millis() - lastGSRRead >= gsrInterval) {
    lastGSRRead = millis();

    gsrTotal = gsrTotal - gsrReadings[readIndex];
    gsrReadings[readIndex] = oversampledRead(GSR_PIN);
    gsrTotal = gsrTotal + gsrReadings[readIndex];

    readIndex = (readIndex + 1) % numReadings;

    gsrAverage = gsrTotal / numReadings;

    // Establish baseline from first full window
    if (!baselineSet && readIndex == 0) {
      baseline = gsrAverage;
      baselineSet = true;
      Serial.printf("Baseline set: %d\n", gsrAverage);
    }

    // Show smoothed value + delta from baseline
    if (baselineSet) {
      float delta = gsrAverage - baseline;
      Serial.printf("GSR: %d  delta: %+.0f\n", gsrAverage, delta);
    } else {
      Serial.printf("GSR: %d (calibrating...)\n", gsrAverage);
    }
  }
}