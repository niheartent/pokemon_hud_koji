export const CROSSGEN_MECHANICS = Object.freeze(['mega', 'zmove', 'dynamax', 'terastal']);

const ALIASES = Object.freeze({
  mega: 'mega', megaevo: 'mega', 'mega进化': 'mega',
  z: 'zmove', zmove: 'zmove', 'z招式': 'zmove',
  dynamax: 'dynamax', gmax: 'dynamax', '极巨化': 'dynamax',
  tera: 'terastal', terastal: 'terastal', terastallize: 'terastal', '太晶化': 'terastal',
});

export function normalizeCrossgenRules(input = {}) {
  const raw = input.enabledMechanics ?? input.机制类别 ?? CROSSGEN_MECHANICS;
  const values = Array.isArray(raw) ? raw : String(raw).split(/[、,，/|]/);
  const mechanics = values.map(value => String(value).trim()).filter(Boolean);
  const unknown = mechanics.filter(value => !ALIASES[value.toLowerCase()]);
  if (unknown.length) throw new Error(`未知机制类别：${unknown.join('、')}`);
  const enabledMechanics = [...new Set(mechanics.map(value => ALIASES[value.toLowerCase()]))];
  if (!enabledMechanics.length) throw new Error('至少开启一种机制。');

  const rawMaxUses = input.maxUses ?? input.机制次数;
  const maxUses = rawMaxUses === undefined ? enabledMechanics.length : rawMaxUses;
  if (!Number.isInteger(maxUses) || maxUses < 0) throw new Error('机制次数上限必须是大于或等于 0 的整数。');
  return {id: 'koji-crossgen-v1', enabledMechanics, maxUses};
}

// UI projection only. The simulator owns eligibility, per-Pokemon locks, and actual use validation.
export function createMechanicTracker(maxUses, enabledMechanics = CROSSGEN_MECHANICS) {
  return {maxUses, usedCount: 0, usesRemaining: maxUses, usedMechanics: Object.fromEntries(enabledMechanics.map(id => [id, false]))};
}

export function recordMechanicUse(tracker, mechanic) {
  if (!tracker || !mechanic || tracker.usesRemaining <= 0 || tracker.usedMechanics?.[mechanic]) return false;
  tracker.usedCount += 1;
  tracker.usesRemaining -= 1;
  if (tracker.usedMechanics) tracker.usedMechanics[mechanic] = true;
  return true;
}
