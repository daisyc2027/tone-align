#include <Arduino.h>
#include "BluetoothA2DPSink.h"

// Create the A2DP Sink object
BluetoothA2DPSink a2dp_sink;

void setup() {
  Serial.begin(115200);
  Serial.println("Starting Bluetooth A2DP Sink...");

  // Define I2S Pins for the MAX98357A DAC
  // BCLK = 25, LRC (Word Select) = 26, DIN (Data) = 27
  i2s_pin_config_t my_pin_config = {
      .bck_io_num = 25,
      .ws_io_num = 26,
      .data_out_num = 27,
      .data_in_num = I2S_PIN_NO_CHANGE // Not using an input microphone
  };

  // Apply the pin configuration to the Bluetooth stream
  a2dp_sink.set_pin_config(my_pin_config);

  // Start the Bluetooth receiver and set the broadcast name
  a2dp_sink.start("ToneAlignAudio");
  
  Serial.println("Bluetooth started! You can now pair your phone to ToneAlignAudio.");
}

void loop() {
  // The ESP32-A2DP library uses FreeRTOS background tasks.
  // It handles the audio decoding and I2S streaming entirely in the background.
  // You do not need to put anything in the loop for the audio to play!
  delay(1000);
}