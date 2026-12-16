'use strict'

const http = require('http')

// Standalone simulator of the Venstar local API v9 (ColorTouch). Knows nothing
// about MDK. Defaults to °F display units like a US thermostat; pass
// tempunits: 1 for °C.
function createServer ({ host, port, tempunits = 0 } = {}) {
  const state = {
    info: {
      name: 'Thermostat', mode: 1, state: 0, fan: 1, fanstate: 1, tempunits, schedule: 0, schedulepart: 255,
      away: 0, spacetemp: tempunits === 0 ? 73 : 22.5, heattemp: tempunits === 0 ? 72 : 22, cooltemp: tempunits === 0 ? 75 : 24,
      cooltempmin: tempunits === 0 ? 35 : 2, cooltempmax: tempunits === 0 ? 99 : 37,
      heattempmin: tempunits === 0 ? 35 : 2, heattempmax: tempunits === 0 ? 99 : 37,
      activestage: 0, hum_active: 0, hum: 20, hum_setpoint: 0, dehum_setpoint: 99,
      setpointdelta: tempunits === 0 ? 2 : 1, availablemodes: 0
    },
    alerts: [{ name: 'Air Filter', active: false }, { name: 'UV Lamp', active: false }, { name: 'Service', active: false }],
    runtimes: [{ ts: 1797292800, heat1: 476, heat2: 19, cool1: 0, cool2: 0, aux1: 0, aux2: 0, fc: 0 }]
  }

  const server = http.createServer((req, res) => {
    const reply = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const form = (cb) => {
      let buf = ''
      req.on('data', (c) => { buf += c })
      req.on('end', () => cb(Object.fromEntries(new URLSearchParams(buf))))
    }
    const i = state.info

    if (req.method === 'GET' && req.url === '/') return reply(200, { api_ver: 9, type: 'residential', model: 'COLORTOUCH', firmware: '6.93' })
    if (req.method === 'GET' && req.url === '/query/info') return reply(200, i)
    if (req.method === 'GET' && req.url === '/query/sensors') {
      return reply(200, { sensors: [{ name: 'Thermostat', temp: i.spacetemp, hum: i.hum }] })
    }
    if (req.method === 'GET' && req.url === '/query/alerts') return reply(200, { alerts: state.alerts })
    if (req.method === 'GET' && req.url === '/query/runtimes') return reply(200, { runtimes: state.runtimes })
    if (req.method === 'POST' && req.url === '/control') {
      return form((f) => {
        const mode = Number(f.mode); const fan = Number(f.fan)
        const heat = Number(f.heattemp); const cool = Number(f.cooltemp)
        if (![mode, fan, heat, cool].every(Number.isFinite)) return reply(200, { error: true, reason: 'Missing or invalid parameter' })
        if (heat < i.heattempmin || heat > i.heattempmax) return reply(200, { error: true, reason: 'heattemp out of range' })
        if (cool < i.cooltempmin || cool > i.cooltempmax) return reply(200, { error: true, reason: 'cooltemp out of range' })
        if (mode === 3 && cool - heat < i.setpointdelta) return reply(200, { error: true, reason: 'setpoints too close' })
        Object.assign(i, { mode, fan, heattemp: heat, cooltemp: cool })
        reply(200, { success: true })
      })
    }
    if (req.method === 'POST' && req.url === '/settings') {
      return form((f) => {
        if (f.away !== undefined) i.away = Number(f.away)
        reply(200, { success: true })
      })
    }
    reply(404, { error: true, reason: 'not found' })
  })

  server.listen(port, host || '127.0.0.1')
  return { server, state, exit () { server.close(); server.closeAllConnections && server.closeAllConnections() } }
}

module.exports = { createServer }
