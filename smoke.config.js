'use strict'

// Device spec for `mdk validate worker --path . --smoke`.
const { once } = require('node:events')
const { createServer } = require('./mock/server')

module.exports = {
  async setup () {
    const mock = createServer({ host: '127.0.0.1', port: 0 })
    await once(mock.server, 'listening')
    return {
      config: { host: '127.0.0.1', port: mock.server.address().port, timeoutMs: 1500 },
      commands: {
        setMode: { mode: 'heat' },
        setFan: { fan: 'auto' },
        setSetpoints: { heat: 22, cool: 25 },
        setAway: { away: false }
      },
      teardown: () => mock.exit()
    }
  }
}
