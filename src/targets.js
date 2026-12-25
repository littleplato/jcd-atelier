// A black CAD paint label (e.g. M_BLACK-1) is not evidence of a stone.
// Roles follow the source, so changing a finish never reclassifies a part.
export const isGemFinish = name => ['Onyx','Diamond','Emerald','Ruby','Sapphire','Amethyst','Topaz'].includes(name)
export const isStone = s => /^(?:d_|diamond|gem|stone|onyx|emerald|ruby|sapphire|amethyst|topaz)/i.test(s.source.trim())

export function scopes(items, onyx) {
  const visible = items.filter(s=>s.visible)
  if(onyx) return {
    'Ring band':visible.filter(s=>s.role.startsWith('Band ·')),
    Setting:visible.filter(s=>s.role.startsWith('Setting ')),
    'All visible':visible
  }
  return {
    Body:visible.filter(s=>!isStone(s)),
    Stones:visible.filter(isStone),
    'All visible':visible
  }
}

export function automaticTarget(items, finish) {
  const key=isGemFinish(finish)?'Stones':'Body'
  return scopes(items,false)[key]
}
