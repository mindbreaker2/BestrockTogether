'use strict'
const el = id => document.getElementById(id)
let token = ''
let initialized = false
let lastSaved = ''
let favorites = []
try { favorites = JSON.parse(localStorage.getItem('bestrock-favorites') || '[]') } catch {}
function renderFavorites () {
  el('favorites').replaceChildren()
  if (!favorites.length) { el('favorites').textContent = 'Les serveurs démarrés seront mémorisés.'; return }
  favorites.forEach((f, index) => {
    const use = document.createElement('button')
    use.textContent = f.host + ':' + f.port
    use.onclick = () => { el('host').value = f.host; el('port').value = f.port }
    const del = document.createElement('button')
    del.textContent = 'Supprimer'
    del.onclick = () => { favorites.splice(index, 1); save() }
    el('favorites').append(use, del)
  })
}
function save () { localStorage.setItem('bestrock-favorites', JSON.stringify(favorites)); renderFavorites() }
async function refresh () {
  try {
    const s = await (await fetch('/api/state')).json()
    token = s.token
    if (!initialized) { el('version').value = s.version; initialized = true }
    el('status').textContent = s.active ? 'Transfert actif' : 'Inactif'
    el('start').disabled = s.active || s.busy
    el('stop').disabled = !s.active || s.busy
    el('events').textContent = s.events.join('\n')
  } catch { el('status').textContent = 'Interface locale indisponible.' }
}
async function action (name, data) {
  const r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Local-Token': token }, body: JSON.stringify(data || {}) })
  const result = await r.json()
  if (!r.ok) throw new Error(result.error || 'Erreur')
  await refresh()
}
el('settings').onsubmit = async e => {
  e.preventDefault()
  const data = { host: el('host').value.trim(), port: Number(el('port').value), version: el('version').value.trim() }
  try {
    await action('start', data)
    favorites = [{ host: data.host, port: data.port }, ...favorites.filter(f => f.host !== data.host || f.port !== data.port)].slice(0, 20)
    save()
  } catch (err) { el('status').textContent = err.message }
}
el('stop').onclick = () => action('stop').catch(err => { el('status').textContent = err.message })
renderFavorites()
refresh()
setInterval(refresh, 3000)
