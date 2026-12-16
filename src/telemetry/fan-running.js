'use strict'

const client = require('../client')

module.exports = async () => (await client.getSnapshot()).fan_running
