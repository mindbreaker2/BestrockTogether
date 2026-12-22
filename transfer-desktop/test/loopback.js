// Test réseau facultatif, sans compte Microsoft, limité à localhost.
'use strict'
const { Server } = require('bedrock-protocol/src/server')
const { Client } = require('bedrock-protocol/src/client')
const { attachTransfer, CURRENT_VERSION } = require('../transfer')
const assert = require('node:assert/strict')
async function main () {
  const server = new Server({ host: '127.0.0.1', port: 29132, version: CURRENT_VERSION,
    raknetBackend: 'jsp-raknet', offline: true })
  attachTransfer(server, { host: 'example.org', port: 19133 })
  await server.listen()
  let client
  let timer
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Délai dépassé')), 15000)
      client = new Client({ host: '127.0.0.1', port: 29132, version: CURRENT_VERSION,
        raknetBackend: 'jsp-raknet', useRaknetWorkers: false, offline: true,
        username: 'TestLocal', deviceOS: 1, conLog: () => {} })
      client.on('error', reject)
      client.once('connect_allowed', () => client.connect())
      client.once('transfer', packet => {
        try {
          assert.equal(packet.server_address, 'example.org')
          assert.equal(packet.port, 19133)
          resolve()
        } catch (e) { reject(e) }
      })
      // Client emits connect_allowed during construction, before listeners exist.
      client.connect()
    })
    console.log('Transfert reçu sur un client de test local.')
  } finally {
    clearTimeout(timer)
    if (client) client.close()
    await server.close()
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1 })
