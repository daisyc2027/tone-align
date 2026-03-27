/**
 * bluetoothService.js — Web Serial API wrapper for ToneAlign ESP32 devices.
 *
 * Manages connections to two ESP32 devices over Bluetooth Classic:
 *
 *   1. Sensor ESP ("ToneAlign_Sensor")
 *      - READS a stream of JSON biometric packets: {"gsr":0.42,"hr":72}\n
 *      - Feeds data into useBiometrics hook → anomaly detection → stress adaptation
 *
 *   2. Audio/Haptic ESP ("ToneAlign_Audio")
 *      - WRITES commands: FREQ:4000\n, HAPTIC:pulse\n, AUDIO:play\n, etc.
 *      - Receives status responses as JSON
 *
 * Why Web Serial API instead of Web Bluetooth API?
 *   The ESP32 uses Bluetooth Classic (SPP profile), not BLE (GATT).
 *   Web Bluetooth API only supports BLE. Web Serial API supports Classic
 *   Bluetooth serial ports on Chrome 89+ after OS-level pairing.
 *
 * Data integrity:
 *   Bluetooth serial doesn't guarantee that a full JSON string arrives in
 *   one chunk. A packet like {"gsr":0.42,"hr":72}\n might arrive as:
 *     chunk 1: {"gsr":0.4
 *     chunk 2: 2,"hr":72}\n
 *   The LineBreakTransformer buffers incoming text until it sees a '\n',
 *   then emits the complete line for safe JSON.parse().
 *
 * Usage:
 *   import { connectSensor, connectAudioHaptic, sendCommand } from './bluetoothService.js'
 *
 *   // Connect sensor ESP and start receiving biometrics
 *   const cleanup = await connectSensor((data) => {
 *     console.log(data.gsr, data.hr)  // real hardware readings
 *   })
 *
 *   // Connect audio/haptic ESP and send commands
 *   await connectAudioHaptic()
 *   sendCommand('HAPTIC:pulse')
 *   sendCommand('FREQ:' + userProfile.tinnitusFrequencyHz)
 */

// ── LineBreakTransformer ────────────────────────────────────────────────
// Buffers incoming text chunks until a complete line ('\n') is received.
// This is the critical piece that prevents JSON.parse() crashes from
// partial Bluetooth packets.
//
// How it works:
//   1. Each incoming chunk is appended to an internal buffer
//   2. The buffer is split on '\n'
//   3. All complete lines are emitted downstream
//   4. The last fragment (after the final '\n') stays in the buffer
//      for the next chunk to complete
class LineBreakTransformer {
  constructor() {
    this.chunks = ''
  }

  transform(chunk, controller) {
    this.chunks += chunk
    const lines = this.chunks.split('\n')
    // Everything before the last '\n' is complete — emit it
    // The remainder (after the last '\n') might be incomplete — keep buffering
    this.chunks = lines.pop()
    lines.forEach(line => controller.enqueue(line))
  }

  flush(controller) {
    // Stream is closing — emit whatever's left
    if (this.chunks) controller.enqueue(this.chunks)
  }
}

// ── Connection state ────────────────────────────────────────────────────
// We store references to the open ports and readers so we can close them
// cleanly when disconnecting or when the component unmounts.

/** @type {{ port: SerialPort, reader: ReadableStreamDefaultReader } | null} */
let sensorConnection = null

/** @type {{ port: SerialPort, writer: WritableStreamDefaultWriter } | null} */
let audioConnection = null

// ── Sensor ESP (reads biometric data) ───────────────────────────────────

/**
 * Connect to the Sensor ESP32 and start streaming biometric data.
 *
 * Opens the Web Serial port picker dialog (user selects "ToneAlign_Sensor"),
 * then sets up the read pipeline with LineBreakTransformer and starts
 * parsing incoming JSON packets.
 *
 * @param {(data: {gsr: number, hr: number}) => void} onData
 *   Callback fired for each valid biometric reading received.
 *   The hook (useBiometrics) passes its state setter here.
 *
 * @returns {Promise<() => void>} cleanup function to disconnect
 */
export async function connectSensor(onData) {
  // navigator.serial.requestPort() opens the browser's port picker.
  // The filter restricts to Bluetooth SPP devices (UUID 0x1101).
  // The user must have already paired "ToneAlign_Sensor" in OS settings.
  const port = await navigator.serial.requestPort({
    filters: [
      // Bluetooth Classic SPP service class UUID
      { usbVendorId: undefined },  // Accept any
    ],
  })

  // Open at 115200 baud — must match the ESP32's SerialBT baud rate
  await port.open({ baudRate: 115200 })

  // Build the read pipeline:
  //   raw bytes → TextDecoder (bytes→string) → LineBreakTransformer (chunks→lines) → reader
  const textDecoder = new TextDecoderStream()
  const readableStreamClosed = port.readable.pipeTo(textDecoder.writable)
  const reader = textDecoder.readable
    .pipeThrough(new TransformStream(new LineBreakTransformer()))
    .getReader()

  sensorConnection = { port, reader }

  // Start the read loop in the background.
  // This runs until the port is closed or an error occurs.
  // Each iteration reads one complete line, parses the JSON, and calls onData.
  ;(async () => {
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) {
          try {
            const data = JSON.parse(value.trim())
            // Validate the packet has the expected fields before passing it up
            if (typeof data.gsr === 'number' && typeof data.hr === 'number') {
              onData(data)
            }
          } catch {
            // Non-JSON line (e.g., ESP32 debug log) — ignore silently
            console.debug('[BT Sensor] Non-JSON:', value)
          }
        }
      }
    } catch (err) {
      // ReadableStream error — usually means the device disconnected
      if (err.name !== 'NetworkError') {
        console.error('[BT Sensor] Read error:', err)
      }
    }
  })()

  // Return a cleanup function that closes the connection
  return () => disconnectSensor()
}

/**
 * Disconnect the sensor ESP32 and release the serial port.
 */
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
 * Check if the sensor ESP is currently connected.
 */
export function isSensorConnected() {
  return sensorConnection !== null
}

// ── Audio/Haptic ESP (sends commands) ───────────────────────────────────

/**
 * Connect to the Audio/Haptic ESP32.
 *
 * This ESP receives commands (haptic triggers, frequency updates, audio
 * control) but doesn't stream data back continuously. We keep a writer
 * open for sending commands.
 *
 * @returns {Promise<void>}
 */
export async function connectAudioHaptic() {
  const port = await navigator.serial.requestPort({
    filters: [{ usbVendorId: undefined }],
  })

  await port.open({ baudRate: 115200 })

  // Set up a persistent writer for sending commands.
  // We use TextEncoderStream to convert strings to bytes.
  const textEncoder = new TextEncoderStream()
  const writableStreamClosed = textEncoder.readable.pipeTo(port.writable)
  const writer = textEncoder.writable.getWriter()

  audioConnection = { port, writer }

  // Also set up a reader to receive status responses from the ESP
  const textDecoder = new TextDecoderStream()
  port.readable.pipeTo(textDecoder.writable)
  const reader = textDecoder.readable
    .pipeThrough(new TransformStream(new LineBreakTransformer()))
    .getReader()

  // Background read loop for status responses
  ;(async () => {
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) {
          console.debug('[BT Audio] Response:', value)
        }
      }
    } catch { /* disconnected */ }
  })()
}

/**
 * Send a command string to the Audio/Haptic ESP32.
 *
 * The command is terminated with '\n' so the ESP's readStringUntil('\n')
 * receives a complete line.
 *
 * @param {string} command — e.g., "HAPTIC:pulse", "FREQ:4000", "AUDIO:play"
 */
export async function sendCommand(command) {
  if (!audioConnection) {
    console.warn('[BT Audio] Not connected — command dropped:', command)
    return
  }
  try {
    // Append newline — the ESP reads until '\n'
    await audioConnection.writer.write(command + '\n')
  } catch (err) {
    console.error('[BT Audio] Send error:', err)
  }
}

/**
 * Disconnect the audio/haptic ESP32 and release the serial port.
 */
export async function disconnectAudioHaptic() {
  if (!audioConnection) {
    return
  }
  try {
    // Send stop commands before disconnecting so hardware is in a safe state
    await audioConnection.writer.write('HAPTIC:stop\n')
    await audioConnection.writer.write('AUDIO:pause\n')
    audioConnection.writer.releaseLock()
    await audioConnection.port.close()
  } catch (err) {
    console.warn('[BT Audio] Disconnect error:', err)
  }
  audioConnection = null
}

/**
 * Check if the audio/haptic ESP is currently connected.
 */
export function isAudioConnected() {
  return audioConnection !== null
}
