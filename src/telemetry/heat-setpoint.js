'use strict'

const client = require('../client')

module.exports = async () => (await client.getSnapshot()).heat_setpoint
