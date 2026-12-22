'use strict'
// Codec compatibility only. No sockets or external connections are created.
const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { Versions } = require('bedrock-protocol/src/options')
const { createSerializer, createDeserializer } = require('bedrock-protocol/src/transforms/serializer')
const { validateTarget, transferPayload, attachTransfer } = require('../transfer')

test('TransferPacket: adresse et port conservés sur tous les schémas annoncés', () => {
  const versions = Object.keys(Versions)
  assert.ok(versions.length > 0)
  for (const version of versions) {
    const target = validateTarget('example.org', 19133, version)
    const encoded = createSerializer(version).createPacketBuffer({ name: 'transfer', params: transferPayload(target) })
    const decoded = createDeserializer(version).parsePacketBuffer(encoded).data
    assert.equal(decoded.name, 'transfer', version)
    assert.equal(decoded.params.server_address, target.host, version)
    assert.equal(decoded.params.port, target.port, version)
  }
  console.log(`Codec Transfer validé sur ${versions.length} versions annoncées (pas une validation console).`)
})

test('un seul paquet envoyé par client même si join est émis deux fois', async () => {
  const server = new EventEmitter()
  const client = new EventEmitter()
  const sent = []
  let closed = 0
  client.write = (name, payload) => sent.push({ name, payload })
  client.close = () => { closed += 1 }
  attachTransfer(server, { host: 'example.org', port: 19133 })
  server.emit('connect', client)
  client.emit('join')
  client.emit('join')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].name, 'transfer')
  assert.equal(sent[0].payload.server_address, 'example.org')
  assert.equal(sent[0].payload.port, 19133)
  await new Promise(resolve => setTimeout(resolve, 1650))
  assert.equal(closed, 1)
})

test('échec d’envoi: fermeture immédiate, sans deuxième tentative', () => {
  const server = new EventEmitter()
  const client = new EventEmitter()
  const events = []
  let closed = 0
  let attempts = 0
  client.write = () => { attempts += 1; throw new Error('test') }
  client.close = () => { closed += 1 }
  attachTransfer(server, { host: 'example.org', port: 19133 }, event => events.push(event))
  server.emit('connect', client)
  client.emit('join')
  client.emit('join')
  assert.equal(closed, 1)
  assert.equal(attempts, 1)
  assert.ok(events.some(e => e.includes('Échec')))
})
