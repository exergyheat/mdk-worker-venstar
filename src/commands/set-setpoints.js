'use strict'

const client = require('../client')
const { reject, run } = require('../audit')

const MIN_C = 4
const MAX_C = 37

const check = (v) => {
  if (v === undefined) return
  if (typeof v !== 'number' || !Number.isFinite(v)) reject('setSetpoints', 'ERR_SETPOINT_TYPE')
  if (v < MIN_C || v > MAX_C) reject('setSetpoints', 'ERR_SETPOINT_RANGE')
}

module.exports = async (params) => {
  const { heat, cool } = params || {}
  if (heat === undefined && cool === undefined) reject('setSetpoints', 'ERR_SETPOINT_REQUIRED')
  check(heat)
  check(cool)

  return run('setSetpoints', async () => {
    // Pre-check the device's own limits and, in auto mode, the heat/cool gap,
    // so a bad value fails with a stable code before anything is written.
    const info = await client.getInfo()
    const snap = await client.getSnapshot()
    const h = heat !== undefined ? heat : snap.heat_setpoint
    const c = cool !== undefined ? cool : snap.cool_setpoint
    const lim = (v) => client.toC(info, v)
    if (heat !== undefined && (client.fromC(info, heat) < info.heattempmin || client.fromC(info, heat) > info.heattempmax)) {
      throw new Error(`ERR_SETPOINT_RANGE: heat ${heat} outside ${lim(info.heattempmin)}–${lim(info.heattempmax)} °C`)
    }
    if (cool !== undefined && (client.fromC(info, cool) < info.cooltempmin || client.fromC(info, cool) > info.cooltempmax)) {
      throw new Error(`ERR_SETPOINT_RANGE: cool ${cool} outside ${lim(info.cooltempmin)}–${lim(info.cooltempmax)} °C`)
    }
    if (snap.mode === 'auto' && client.fromC(info, c) - client.fromC(info, h) < info.setpointdelta) {
      throw new Error(`ERR_SETPOINT_GAP: cool - heat must be >= ${snap.setpoint_delta_c} °C in auto mode`)
    }
    return client.control({ heat, cool })
  })
}
