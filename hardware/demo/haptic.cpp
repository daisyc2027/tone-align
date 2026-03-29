#include <Arduino.h>
#include <Wire.h>


#define DRV2605_ADDR 0x5A


// DRV2605L Registers
#define REG_MODE 0x01
#define REG_RTPIN 0x02
#define REG_LIBRARY 0x03
#define REG_WAVESEQ1 0x04
#define REG_WAVESEQ2 0x05
#define REG_GO 0x0C
#define REG_OVERDRIVE 0x0D
#define REG_SUSTAINPOS 0x0E
#define REG_SUSTAINNEG 0x0F
#define REG_BREAK 0x10
#define REG_AUDIOMAX 0x11
#define REG_FEEDBACK 0x1A
#define REG_CONTROL3 0x1D


// EN pins for each motor
#define MOTOR1_EN 25
#define MOTOR2_EN 26


const uint8_t STRONGEST_EFFECT = 116;


// Function to write a single byte to a register
void writeRegister(uint8_t reg, uint8_t val) {
 Wire.beginTransmission(DRV2605_ADDR);
 Wire.write(reg);
 Wire.write(val);
 Wire.endTransmission();
}


// Function to read a single byte from a register
uint8_t readRegister(uint8_t reg) {
 Wire.beginTransmission(DRV2605_ADDR);
 Wire.write(reg);
 Wire.endTransmission(false);
 Wire.requestFrom(DRV2605_ADDR, 1);
 return Wire.read();
}


void initializeChip() {
 writeRegister(REG_MODE, 0x00);
 writeRegister(REG_RTPIN, 0x00);
 writeRegister(REG_OVERDRIVE, 1);
 writeRegister(REG_SUSTAINPOS, 255);
 writeRegister(REG_SUSTAINNEG, 255);
 writeRegister(REG_BREAK, 0);
 writeRegister(REG_AUDIOMAX, 0xFF);


 uint8_t feedback = readRegister(REG_FEEDBACK);
 writeRegister(REG_FEEDBACK, feedback & 0x7F);
 uint8_t control3 = readRegister(REG_CONTROL3);
 writeRegister(REG_CONTROL3, control3 | 0x20);


 writeRegister(REG_LIBRARY, 1);
 writeRegister(REG_MODE, 0x00);
}


void playMotor1() {
 digitalWrite(MOTOR1_EN, HIGH);
 digitalWrite(MOTOR2_EN, LOW);
 delay(10);
  writeRegister(REG_GO, 0);
 delay(10);
 writeRegister(REG_WAVESEQ1, STRONGEST_EFFECT);
 writeRegister(REG_WAVESEQ2, 0);
 writeRegister(REG_GO, 1);
  delay(1500);
 writeRegister(REG_GO, 0);
 digitalWrite(MOTOR1_EN, LOW);
}


void playMotor2() {
 digitalWrite(MOTOR2_EN, HIGH);
 digitalWrite(MOTOR1_EN, LOW);
 delay(10);
  writeRegister(REG_GO, 0);
 delay(10);
 writeRegister(REG_WAVESEQ1, STRONGEST_EFFECT);
 writeRegister(REG_WAVESEQ2, 0);
 writeRegister(REG_GO, 1);
  delay(1500);
 writeRegister(REG_GO, 0);
 digitalWrite(MOTOR2_EN, LOW);
}


void setup() {
 Serial.begin(115200);
 Serial.println("\n--- DUAL MOTOR DRV2605L TEST ---");


 // Setup EN pins
 pinMode(MOTOR1_EN, OUTPUT);
 pinMode(MOTOR2_EN, OUTPUT);
 digitalWrite(MOTOR1_EN, LOW);
 digitalWrite(MOTOR2_EN, LOW);


 Wire.begin(21, 22);
 Wire.setClock(50000);
 delay(100);


 // Ping test
 Wire.beginTransmission(DRV2605_ADDR);
 if (Wire.endTransmission() != 0) {
   Serial.println("ERROR: No DRV2605L at 0x5A!");
   while(1) delay(1000);
 }


 // Initialize the active chip (doesn't matter which)
 digitalWrite(MOTOR1_EN, HIGH);
 delay(10);
 initializeChip();
 digitalWrite(MOTOR1_EN, LOW);


 Serial.println("DUAL MOTOR TEST READY!");
 Serial.println("Motor 1 = GPIO 25, Motor 2 = GPIO 26");
}


void loop() {
 Serial.println("Motor 1 - STRONG PUNCH!");
 playMotor1();
 delay(500);
  Serial.println("Motor 2 - STRONG PUNCH!");
 playMotor2();
 delay(500);
}


//add IN pin in final program?



// corresponding platformio.ini
// [env:esp32dev]
// platform = espressif32
// board = esp32dev
// framework = arduino
// monitor_speed = 115200