'use strict'

const { opts, env, config, logger } = require('@tetherto/mdk-worker/device')

// Plain I/O against the Venstar local API (v9). Documented at
// https://developer.venstar.com/ — no auth, JSON replies, form-encoded writes.
// Log only non-secret fields.
logger('venstar client: host=%s port=%s env keys=%o config keys=%o',
  opts.host, opts.port || 80, Object.keys(env || {}), Object.keys(config || {}))

const TIMEOUT_MS = opts.timeoutMs || 5000
const base = `http://${opts.host}:${opts.port || 80}`

const MODES = ['off', 'heat', 'cool', 'auto']
const FANS = ['auto', 'on']
const STATES = ['idle', 'heating', 'cooling', 'lockout', 'error']

const call = async (path, callOpts = {}) => {
  let res, body
  try {
    res = await fetch(base + path, { ...callOpts, signal: AbortSignal.timeout(TIMEOUT_MS) })
    body = await res.json()
  } catch (err) {
    if (err.name === 'TimeoutError') throw new Error(`ERR_DEVICE_CALL_FAILED: timeout ${path}`)
    throw new Error(`ERR_DEVICE_CALL_FAILED: ${(err.cause && err.cause.code) || err.message}`)
  }
  if (!res.ok) throw new Error(`ERR_DEVICE_CALL_FAILED: HTTP ${res.status} ${path}`)
  if (body && body.error) throw new Error(`ERR_DEVICE_REJECTED: ${body.reason || 'unknown'}`)
  return body
}

const post = (path, fields) => call(path, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(Object.entries(fields).map(([k, v]) => [k, String(v)])).toString()
})

// The device reports and accepts temperatures in its display units
// (tempunits 0 = °F, 1 = °C). Everything above this file speaks °C.
const toC = (info, v) => info.tempunits === 0 ? Math.round(((v - 32) * 5 / 9) * 10) / 10 : v
const fromC = (info, c) => info.tempunits === 0 ? Math.round(c * 9 / 5 + 32) : Math.round(c * 2) / 2

const getInfo = () => call('/query/info')

const normalise = (info) => ({
  name: info.name,
  temperature: toC(info, info.spacetemp),
  humidity: info.hum,
  heat_setpoint: toC(info, info.heattemp),
  cool_setpoint: toC(info, info.cooltemp),
  mode: MODES[info.mode],
  state: STATES[info.state],
  fan: FANS[info.fan],
  fan_running: info.fanstate === 1,
  away: info.away === 1,
  active_stage: info.activestage,
  setpoint_delta_c: info.tempunits === 0 ? Math.round(info.setpointdelta * 5 / 9 * 10) / 10 : info.setpointdelta,
  schedule: info.schedule === 1,
  temp_units: info.tempunits === 0 ? 'F' : 'C'
})

module.exports = {
  MODES,
  FANS,
  toC,
  fromC,
  getInfo,
  getSnapshot: async () => normalise(await getInfo()),
  getAlerts: async () => {
    const { alerts } = await call('/query/alerts')
    return Object.fromEntries(alerts.map((a) => [a.name, a.active === true]))
  },
  getRuntimes: async () => (await call('/query/runtimes')).runtimes,
  // /control needs mode, fan, heattemp and cooltemp together: read, merge, write.
  // `changes` is { mode?, fan?, heat? (°C), cool? (°C) }.
  control: async (changes) => {
    const info = await getInfo()
    const next = {
      mode: changes.mode !== undefined ? MODES.indexOf(changes.mode) : info.mode,
      fan: changes.fan !== undefined ? FANS.indexOf(changes.fan) : info.fan,
      heattemp: changes.heat !== undefined ? fromC(info, changes.heat) : info.heattemp,
      cooltemp: changes.cool !== undefined ? fromC(info, changes.cool) : info.cooltemp
    }
    await post('/control', next)
    return { ok: true, applied: normalise({ ...info, ...{ mode: next.mode, fan: next.fan, heattemp: next.heattemp, cooltemp: next.cooltemp } }) }
  },
  settings: async (fields) => {
    await post('/settings', fields)
    return { ok: true }
  }
}
