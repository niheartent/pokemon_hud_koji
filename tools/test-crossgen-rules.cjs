const assert = require('node:assert/strict');
(async () => {
  const {normalizeCrossgenRules,createMechanicTracker,recordMechanicUse}=await import('../battle-engine/koji-crossgen-rules.mjs');
  const rules=normalizeCrossgenRules({enabledMechanics:['mega','z招式','极巨化','tera'],maxUses:2});
  assert.deepEqual(rules,{id:'koji-crossgen-v1',enabledMechanics:['mega','zmove','dynamax','terastal'],maxUses:2});
  assert.deepEqual(normalizeCrossgenRules({enabledMechanics:['Mega','megaevo'],机制次数:0}),{id:'koji-crossgen-v1',enabledMechanics:['mega'],maxUses:0});
  assert.deepEqual(normalizeCrossgenRules({enabledMechanics:['tera']}),{id:'koji-crossgen-v1',enabledMechanics:['terastal'],maxUses:1});
  assert.throws(()=>normalizeCrossgenRules({enabledMechanics:['mega','unknown']}),/未知机制类别/);
  assert.throws(()=>normalizeCrossgenRules({maxUses:-1}),/机制次数上限/);
  assert.throws(()=>normalizeCrossgenRules({maxUses:'2'}),/机制次数上限/);
  const tracker=createMechanicTracker(rules.maxUses,rules.enabledMechanics);
  assert.equal(recordMechanicUse(tracker,'mega'),true);
  assert.equal(recordMechanicUse(tracker,'mega'),false,'the same mechanic category can only be consumed once');
  assert.equal(recordMechanicUse(tracker,'zmove'),true);
  assert.equal(recordMechanicUse(tracker,'terastal'),false,'the global cap still applies');
  assert.deepEqual(tracker,{maxUses:2,usedCount:2,usesRemaining:0,usedMechanics:{mega:true,zmove:true,dynamax:false,terastal:false}});
  console.log(JSON.stringify({passed:true,rule:rules.id,mechanics:rules.enabledMechanics,sideUseLimit:rules.maxUses,trackerProjection:true}));
})().catch(error=>{console.error(error);process.exitCode=1;});
