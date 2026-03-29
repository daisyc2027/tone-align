/**
 * bluetoothService.js — Web Serial API wrapper for ToneAlign ESP32 devices.
 *
 * Two connection types:
 *
 *   1. Sensor ESP ("ToneAlign_Sensor") — Web Serial (SPP)
 *      READS JSON biometric stream: {"gsr":2450,"hr":72,"spo2":98}\n
 *      Data flows into useBiometrics → anomaly detection → stress adaptation
 *
 *   2. Haptic ESP ("ToneAlign_Haptic") — Web Serial (SPP)
 *      WRITES haptic commands: HAPTIC:pulse\n, HAPTIC:breathe\n, etc.
 *      This is a separate SPP profile on the same physical ESP32 that
 *      also runs the A2DP audio sink.
 *
 * Audio does NOT use Web Serial:
 *   The Audio ESP appears as "ToneAlignAudio" — a standard Bluetooth speaker.
 *   The user pairs it in OS Bluetooth settings. The browser plays audio
 *   normally through the AudioPlayer component, and the OS routes the
 *   sound to the paired Bluetooth speaker → I2S → MAX98357A → bone
 *   conduction exciters. No code needed on our side for audio routing.
 *
 * Data integrity:
 *   Bluetooth Serial doesn't guarantee complete JSON in one chunk.
 *   LineBreakTransformer buffers incoming text until '\n', then emits
 *   the complete line for safe JSON.parse().
 */

// ── LineBreakTransformer ────────────────────────────────────────────────
// Buffers incoming BT serial chunks until a newline-terminated line arrives.
// This is the critical piece that prevents JSON.parse crashes from partial packets.
//
// Example: {"gsr":24 arrives first, then 50,"hr":72}\n arrives later.
// Without this, JSON.parse('{"gsr":24') throws. With it, we wait for the
// full line before parsing.
class LineBreakTransformer {
  constructor() {
    this.chunks = ''
  }

  transform(chunk, controller) {
    this.chunks += chunk
    const lines = this.chunks.split('\n')
    // Keep the incomplete last fragment in the buffer
    this.chunks = lines.pop()
    // Emit all complete lines
    lines.forEach(line => controller.enqueue(line))
  }

  flush(controller) {
    if (this.chunks) controller.enqueue(this.chunks)
  }
}

// ── Connection state ────────────────────────────────────────────────────

/** @type {{ port: SerialPort, reader: ReadableStreamDefaultReader } | null} */
let sensorConnection = null

/** @type {{ port: SerialPort, writer: WritableStreamDefaultWriter } | null} */
let hapticConnection = null

// ── Sensor ESP (reads biometric data) ───────────────────────────────────

/**
 * Connect to the Sensor ESP32 ("ToneAlign_Sensor") via Web Serial API.
 *
 * Opens the browser's serial port picker. The user selects the paired
 * ToneAlign_Sensor device. Once connected, incoming JSON packets are
 * parsed and forwarded to the onData callback.
 *
 * The sensor streams: {"gsr":2450,"hr":72,"spo2":98}\n
 *   - gsr:  raw ADC value (0–4095) — higher = more skin conductance = more stress
 *   - hr:   heart rate in BPM (0 if no finger detected)
 *   - spo2: blood oxygen percentage (0 if no finger detected)
 *
 * @param {(data: {gsr: number, hr: number, spo2: number}) => void} onData
 * @returns {Promise<() => void>} cleanup function
 */
export async function connectSensor(onData) {
  const port = await navigator.serial.requestPort()
  await port.open({ baudRate: 115200 })

  // Build read pipeline: raw bytes → text → complete lines → reader
  const textDecoder = new TextDecoderStream()
  port.readable.pipeTo(textDecoder.writable)
  const reader = textDecoder.readable
    .pipeThrough(new TransformStream(new LineBreakTransformer()))
    .getReader()

  sensorConnection = { port, reader }

  // Background read loop — runs until disconnect
  ;(async () => {
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) {
          try {
            const data = JSON.parse(value.trim())
            if (typeof data.gsr === 'number' && typeof data.hr === 'number') {
              onData(data)
            }
          } catch {
            // Non-JSON line (ESP debug log) — ignore
            console.debug('[BT Sensor] Non-JSON:', value)
          }
        }
      }
    } catch (err) {
      if (err.name !== 'NetworkError') {
        console.error('[BT Sensor] Read error:', err)
      }
    }
  })()

  return () => disconnectSensor()
}

export async function disconnectSensor() {
  if (!sensorConnection) return
  try {
    await sensorConnection.reader.cancel()
    await sensorConnection.port.close()
  } catch (err) {
    console.warn('[BT Sensor] Disconnect error:', err)
  }
  sensorConnection = null
}

/**
 * Send a command to the sensor ESP (e.g., CALIBRATE, PING).
 */
export async function sendSensorCommand(command) {
  if (!sensorConnection) return
  try {
    const encoder = new TextEncoder()
    const writer = sensorConnection.port.writable.getWriter()
    await writer.write(encoder.encode(command + '\n'))
    writer.releaseLock()
  } catch (err) {
    console.error('[BT Sensor] Send error:', err)
  }
}

export function isSensorConnected() {
  return sensorConnection !== null
}

// ── Haptic ESP (sends commands to Node 1) ───────────────────────────────

/**
 * Connect to the Haptic command channel ("ToneAlign_Haptic") via Web Serial.
 *
 * This is the SPP serial profile on the same physical ESP32 that runs
 * A2DP audio. Audio goes through A2DP (OS Bluetooth speaker pairing),
 * while haptic commands go through this SPP channel.
 */
export async function connectHaptic() {
  const port = await navigator.serial.requestPort()
  await port.open({ baudRate: 115200 })

  const encoder = new TextEncoder()
  const writer = port.writable.getWriter()

  hapticConnection = { port, writer }

  // Also set up reader for status/ping responses
  const textDecoder = new TextDecoderStream()
  port.readable.pipeTo(textDecoder.writable)
  const reader = textDecoder.readable
    .pipeThrough(new TransformStream(new LineBreakTransformer()))
    .getReader()

  ;(async () => {
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) console.debug('[BT Haptic] Response:', value)
      }
    } catch { /* disconnected */ }
  })()
}

/**
 * Send a command to the haptic ESP.
 * @param {string} command — e.g., "HAPTIC:pulse", "HAPTIC:breathe", "HAPTIC:stop"
 */
export async function sendHapticCommand(command) {
  if (!hapticConnection) {
    console.warn('[BT Haptic] Not connected — command dropped:', command)
    return
  }
  try {
    const encoder = new TextEncoder()
    await hapticConnection.writer.write(encoder.encode(command + '\n'))
  } catch (err) {
    console.error('[BT Haptic] Send error:', err)
  }
}

export async function disconnectHaptic() {
  if (!hapticConnection) return
  try {
    await hapticConnection.writer.write(new TextEncoder().encode('HAPTIC:stop\n'))
    hapticConnection.writer.releaseLock()
    await hapticConnection.port.close()
  } catch (err) {
    console.warn('[BT Haptic] Disconnect error:', err)
  }
  hapticConnection = null
}

export function isHapticConnected() {
  return hapticConnection !== null
}
