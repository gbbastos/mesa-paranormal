import { backend } from '../backend/index.js'

export const newInviteCode = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12)
export const inviteLink = (c) => `${location.origin}/convite/${c.id}/${c.inviteCode}`

// Apaga a campanha e tudo dentro dela; as fichas voltam a ficar sem campanha.
export async function deleteCampaign(c) {
  const paths = []
  for (const sub of ['log', 'combats', 'tokens', 'board', 'private']) {
    const docs = await backend.list(`campaigns/${c.id}/${sub}`)
    docs.forEach((d) => paths.push(`campaigns/${c.id}/${sub}/${d.id}`))
  }
  await backend.removeMany(paths)
  const chars = await backend.list('characters', { where: [['campaignId', '==', c.id]] })
  for (const ch of chars) {
    try { await backend.update(`characters/${ch.id}`, { campaignId: null }) } catch { /* ficha de outra pessoa sem permissão de edição */ }
  }
  await backend.remove(`campaigns/${c.id}`)
}
