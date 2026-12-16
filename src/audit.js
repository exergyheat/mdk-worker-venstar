'use strict'

const { id } = require('@tetherto/mdk-worker/device')

// Shared by every write command: guard against concurrent writes, emit a
// structured audit line for each outcome, and map failures to stable ERR_ codes.
let running = false

const emit = (command, outcome, errorCode) => console.info(JSON.stringify({
  event: 'physical_command', command, deviceId: id, outcome, ...(errorCode ? { errorCode } : {})
}))

const code = (err) => {
  const m = /ERR_[A-Z0-9_]+/.exec(err && err.message)
  return m ? m[0] : 'ERR_DEVICE_CALL_FAILED'
}

const reject = (command, c) => {
  emit(command, 'rejected', c)
  throw new Error(c)
}

const run = async (command, fn) => {
  if (running) reject(command, 'ERR_COMMAND_IN_PROGRESS')
  running = true
  emit(command, 'started')
  try {
    const result = await fn()
    emit(command, 'succeeded')
    return result
  } catch (err) {
    emit(command, 'failed', code(err))
    throw err
  } finally {
    running = false
  }
}

module.exports = { reject, run }
