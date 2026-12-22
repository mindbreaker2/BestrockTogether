'use strict'
const { Server } = require('bedrock-protocol/src/server')
const { CURRENT_VERSION, Versions } = require('bedrock-protocol/src/options')

function validateTarget (host, port, version) {
  if (typeof host !== 'string' || host.length > 253 ||
      !/^(?:[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?)$/.test(host) ||
      host.split('.').some(s => !s || s.length > 63 || s.startsWith('-') || s.endsWith('-'))) {
    throw new Error('Adresse IPv4 ou nom DNS invalide.')
  }
  if (/^[0-9.]+$/.test(host) && !require('node:net').isIPv4(host)) throw new Error('Adresse IPv4 invalide.')
  port = Number(port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port invalide.')
  if (!Object.hasOwn(Versions, version)) throw new Error('Version Bedrock non prise en charge.')
  return { host, port, version }
}

function transferPayload (target) {
  return { server_address: target.host, port: target.port, reload_world: false, gatherings_configuration: null }
}

// No relay is created. After login the client receives a Transfer packet.
async function startTransfer (settings, onEvent = () => {}, bind = {}) {
  const target = validateTarget(settings.host, settings.port, settings.version || CURRENT_VERSION)
  const server = new Server({
    host: bind.host || '0.0.0.0', port: bind.port ?? 19132, version: target.version,
    raknetBackend: 'jsp-raknet', offline: false,
    motd: 'BestRockTogether', maxPlayers: 4
  })
  attachTransfer(server, target, onEvent)
  await server.listen()
  onEvent('Serveur temporaire actif sur UDP ' + server.options.port + '.')
  return server
}

function attachTransfer (server, target, onEvent = () => {}) {
  server.on('connect', client => {
    onEvent('Client connecté au serveur temporaire.')
    client.once('join', () => {
      try {
        client.write('transfer', transferPayload(target))
        onEvent('Demande de transfert envoyée. Vérifie la connexion sur la console.')
        const timer = setTimeout(() => client.close(), 1500)
        timer.unref()
      } catch {
        onEvent('Échec de l’envoi du transfert.')
        client.close()
      }
    })
  })
}

module.exports = { validateTarget, transferPayload, startTransfer, attachTransfer, CURRENT_VERSION }
