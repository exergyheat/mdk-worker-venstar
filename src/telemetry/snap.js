'use strict'

const client = require('../client')

module.exports = async () => {
  const [snapshot, alerts] = await Promise.all([client.getSnapshot(), client.getAlerts()])
  return { ...snapshot, alerts }
}
