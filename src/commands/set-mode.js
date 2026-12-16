'use strict'

const client = require('../client')
const { reject, run } = require('../audit')

module.exports = async (params) => {
  if (!params || params.mode === undefined) reject('setMode', 'ERR_MODE_REQUIRED')
  if (!client.MODES.includes(params.mode)) reject('setMode', 'ERR_BAD_MODE')
  return run('setMode', () => client.control({ mode: params.mode }))
}
