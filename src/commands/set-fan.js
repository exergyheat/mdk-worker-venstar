'use strict'

const client = require('../client')
const { reject, run } = require('../audit')

module.exports = async (params) => {
  if (!params || params.fan === undefined) reject('setFan', 'ERR_FAN_REQUIRED')
  if (!client.FANS.includes(params.fan)) reject('setFan', 'ERR_BAD_FAN')
  return run('setFan', () => client.control({ fan: params.fan }))
}
