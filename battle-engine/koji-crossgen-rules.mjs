export const CROSSGEN_MECHANICS = Object.freeze(['mega', 'zmove', 'dynamax', 'terastal']);

const ALIASES = Object.freeze({
  mega: 'mega', megaevo: 'mega', 'mega进化': 'mega',
  z: 'zmove', zmove: 'zmove', 'z招式': 'zmove',
  dynamax: 'dynamax', gmax: 'dynamax', '极巨化': 'dynamax',
  tera: 'terastal', terastal: 'terastal', terastallize: 'terastal', '太晶化': 'terastal',
});

export function normalizeCrossgenRules(input = {}) {
  const raw = input.enabledMechanics ?? input.机制类别 ?? CROSSGEN_MECHANICS;
  const list = Array.isArray(raw) ? raw : String(raw).split(/[、,，/|]/);
  const enabledMechanics = [...new Set(list.map(value => ALIASES[String(value).trim().toLowerCase()] || String(value).trim()).filter(value => CROSSGEN_MECHANICS.includes(value)))];
  if (!enabledMechanics.length) throw new Error('至少开启一种机制。');
  return {
    id: 'koji-crossgen-v1',
    enabledMechanics,
    perPokemonMechanicLock: true,
    allowMultipleMechanicsPerSide: true,
    mechanicUsesPerSide: Number.isInteger(input.maxUses??input.机制次数) ? Math.max(0,input.maxUses??input.机制次数) : CROSSGEN_MECHANICS.length,
    maxUses: Number.isInteger(input.maxUses??input.机制次数) ? Math.max(0,input.maxUses??input.机制次数) : CROSSGEN_MECHANICS.length,
  };
}

function itemId(pokemon) { return String(pokemon?.item || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function hasMegaAccess(pokemon) { return Boolean(pokemon?.megaStone); }
function hasZAccess(pokemon) { return Boolean(pokemon?.canZMove || pokemon?.zMove); }
function hasDynamaxAccess(pokemon) { return pokemon?.canDynamax !== false; }
function hasTeraAccess(pokemon) { return Boolean(pokemon?.teraType || pokemon?.canTerastallize); }

export function createMechanicState(team = [], rulesInput = {}, access = {}) {
  const rules = normalizeCrossgenRules(rulesInput);
  return {
    rules,
    usedBySlot: Object.fromEntries(team.map((pokemon, index) => [String(index + 1), null])),
    usesRemaining: rules.maxUses,
    usedCount: 0,
    access: {
      mega: access.mega !== false,
      zmove: access.zmove !== false,
      dynamax: access.dynamax !== false,
      terastal: access.terastal !== false,
    },
  };
}

export function availableMechanics(pokemon, state) {
  if (!pokemon || !state?.rules) return [];
  const allowed = [];
  const slot = String(pokemon.slot || pokemon.teamSlot || '');
  if (state.rules.enabledMechanics.includes('mega') && state.access.mega && hasMegaAccess(pokemon)) allowed.push('mega');
  if (state.rules.enabledMechanics.includes('zmove') && state.access.zmove && hasZAccess(pokemon)) allowed.push('zmove');
  if (state.rules.enabledMechanics.includes('dynamax') && state.access.dynamax && hasDynamaxAccess(pokemon)) allowed.push('dynamax');
  if (state.rules.enabledMechanics.includes('terastal') && state.access.terastal && hasTeraAccess(pokemon)) allowed.push('terastal');
  const used = state.usedBySlot?.[slot];
  return used || state.usesRemaining<=0 ? [] : allowed;
}

export function useMechanic(state, pokemon, mechanic) {
  const slot = String(pokemon?.slot || pokemon?.teamSlot || '');
  if (!slot) throw new Error('机制使用者缺少队伍槽位。');
  if (!state.rules.enabledMechanics.includes(mechanic)) throw new Error(`本场未开放机制：${mechanic}`);
  if (!availableMechanics(pokemon, state).includes(mechanic)) throw new Error(`宝可梦无法使用机制：${mechanic}`);
  state.usedBySlot[slot] = mechanic;
  state.usedCount += 1; state.usesRemaining = Math.max(0,state.usesRemaining-1);
  return {slot, mechanic, locked: availableMechanics(pokemon, state).length === 0};
}

export function mechanicRequest(pokemon, state) {
  return availableMechanics(pokemon, state).map(id => ({id, command: id === 'terastal' ? 'terastallize' : id}));
}
