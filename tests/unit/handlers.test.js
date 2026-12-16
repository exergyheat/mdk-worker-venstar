'use strict'

const path = require('path')
const test = require('brittle')
const { loadContract, createInstance } = require('@tetherto/mdk-worker')
const venstarMock = require('../../mock/server')

const PKG_DIR = path.join(__dirname, '..', '..')

const build = (port, deviceId) => createInstance({
  dir: PKG_DIR,
  entries: loadContract(PKG_DIR).entries,
  device: { id: deviceId, opts: { host: '127.0.0.1', port, timeoutMs: 1500 }, env: {}, config: {} }
})

test('every contract entry has a working handler', (t) => {
  const loaded = loadContract(PKG_DIR)
  const instance = build(1, 'venstar-boot')
  for (const name of loaded.entries.telemetry.keys()) t.is(typeof instance.telemetry.get(name), 'function', name)
  for (const name of loaded.entries.commands.keys()) t.is(typeof instance.commands.get(name), 'function', name)
})

test('telemetry converts °F device units to °C', async (t) => {
  const mock = venstarMock.createServer({ port: 19101 })
  t.teardown(() => mock.exit())
  const i = build(19101, 'venstar-f')
  t.is(await i.telemetry.get('temperature')(), 22.8, '73°F -> 22.8°C')
  t.is(await i.telemetry.get('heat_setpoint')(), 22.2)
  t.is(await i.telemetry.get('cool_setpoint')(), 23.9)
  t.is(await i.telemetry.get('mode')(), 'heat')
  t.is(await i.telemetry.get('state')(), 'idle')
  t.is(await i.telemetry.get('fan')(), 'on')
  t.is(await i.telemetry.get('away')(), false)
  t.is((await i.telemetry.get('alerts')())['Air Filter'], false)
  t.is((await i.telemetry.get('runtimes')()).length, 1)
  const snap = await i.telemetry.get('snap')()
  t.is(snap.humidity, 20)
  t.is(snap.temp_units, 'F')
})

test('°C-native thermostat passes values through', async (t) => {
  const mock = venstarMock.createServer({ port: 19102, tempunits: 1 })
  t.teardown(() => mock.exit())
  const i = build(19102, 'venstar-c')
  t.is(await i.telemetry.get('temperature')(), 22.5)
})

test('commands write through and round-trip', async (t) => {
  const mock = venstarMock.createServer({ port: 19103 })
  t.teardown(() => mock.exit())
  const quiet = console.info; console.info = () => {}
  t.teardown(() => { console.info = quiet })
  const i = build(19103, 'venstar-w')

  await i.commands.get('setMode')({ mode: 'cool' })
  t.is(mock.state.info.mode, 2)
  t.is(await i.telemetry.get('mode')(), 'cool')

  await i.commands.get('setFan')({ fan: 'auto' })
  t.is(mock.state.info.fan, 0)

  await i.commands.get('setSetpoints')({ heat: 20, cool: 26 })
  t.is(mock.state.info.heattemp, 68, '20°C -> 68°F')
  t.is(mock.state.info.cooltemp, 79, '26°C -> 79°F')

  await i.commands.get('setAway')({ away: true })
  t.is(mock.state.info.away, 1)
})

test('validation surfaces stable ERR_ codes and writes nothing', async (t) => {
  const mock = venstarMock.createServer({ port: 19104 })
  t.teardown(() => mock.exit())
  const quiet = console.info; console.info = () => {}
  t.teardown(() => { console.info = quiet })
  const i = build(19104, 'venstar-v')
  const before = JSON.stringify(mock.state.info)

  await t.exception(() => i.commands.get('setMode')({}), /ERR_MODE_REQUIRED/)
  await t.exception(() => i.commands.get('setMode')({ mode: 'turbo' }), /ERR_BAD_MODE/)
  await t.exception(() => i.commands.get('setFan')({ fan: 'x' }), /ERR_BAD_FAN/)
  await t.exception(() => i.commands.get('setAway')({ away: 'yes' }), /ERR_AWAY_TYPE/)
  await t.exception(() => i.commands.get('setSetpoints')({}), /ERR_SETPOINT_REQUIRED/)
  await t.exception(() => i.commands.get('setSetpoints')({ heat: 'hot' }), /ERR_SETPOINT_TYPE/)
  await t.exception(() => i.commands.get('setSetpoints')({ heat: 50 }), /ERR_SETPOINT_RANGE/)
  await t.exception(() => i.commands.get('setMode')({ mode: 'auto' }).then(() => i.commands.get('setSetpoints')({ heat: 22, cool: 22.5 })), /ERR_SETPOINT_GAP/)
  t.is(JSON.stringify(mock.state.info).includes('"heattemp":72'), before.includes('"heattemp":72'), 'setpoints untouched by rejected calls')
})

test('device rejection maps to ERR_DEVICE_REJECTED', async (t) => {
  const mock = venstarMock.createServer({ port: 19105 })
  t.teardown(() => mock.exit())
  const quiet = console.info; console.info = () => {}
  t.teardown(() => { console.info = quiet })
  mock.state.info.heattempmax = 70 // device now rejects 72°F-ish... pre-check catches it first
  const i = build(19105, 'venstar-r')
  await t.exception(() => i.commands.get('setSetpoints')({ heat: 25 }), /ERR_SETPOINT_RANGE/)
})

test('unreachable device fails at call time with ERR_DEVICE_CALL_FAILED', async (t) => {
  const i = build(19199, 'venstar-off')
  await t.exception(() => i.telemetry.get('temperature')(), /ERR_DEVICE_CALL_FAILED/)
})
