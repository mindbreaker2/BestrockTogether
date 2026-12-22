'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { validateTarget, transferPayload, CURRENT_VERSION } = require('../transfer')
const { createSerializer, createDeserializer } = require('bedrock-protocol/src/transforms/serializer')

test('valide une destination', () => {
  assert.deepEqual(validateTarget('play.example.org', '19132', CURRENT_VERSION),
    { host: 'play.example.org', port: 19132, version: CURRENT_VERSION })
})
test('refuse les destinations mal formées', () => {
  for (const host of ['', 'a/b', '999.1.1.1', '-bad', 'a..b', 'a;command'])
    assert.throws(() => validateTarget(host, 19132, CURRENT_VERSION))
  for (const port of [0, -1, 65536, 1.5, 'abc'])
    assert.throws(() => validateTarget('localhost', port, CURRENT_VERSION))
  assert.throws(() => validateTarget('localhost', 19132, 'unknown'))
})
test('encode puis décode le paquet Transfer Bedrock', () => {
  const target = validateTarget('play.example.org', 19133, CURRENT_VERSION)
  const payload = transferPayload(target)
  const encoded = createSerializer(CURRENT_VERSION).createPacketBuffer({ name: 'transfer', params: payload })
  const decoded = createDeserializer(CURRENT_VERSION).parsePacketBuffer(encoded)
  assert.equal(decoded.data.name, 'transfer')
  assert.equal(decoded.data.params.server_address, target.host)
  assert.equal(decoded.data.params.port, target.port)
  assert.equal(decoded.data.params.reload_world, false)
})
