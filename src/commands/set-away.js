'use strict'

const client = require('../client')
const { reject, run } = require('../audit')

module.exports = async (params) => {
  if (!params || typeof params.away !== 'boolean') reject('setAway', 'ERR_AWAY_TYPE')
  return run('setAway', () => client.settings({ away: params.away ? 1 : 0 }))
}
