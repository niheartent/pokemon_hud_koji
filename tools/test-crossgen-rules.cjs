const assert = require('node:assert/strict');
(async () => {
  const {normalizeCrossgenRules,createMechanicState,availableMechanics,useMechanic,mechanicRequest}=await import('../battle-engine/koji-crossgen-rules.mjs');
  const rules=normalizeCrossgenRules({enabledMechanics:['mega','zmove','dynamax','terastal']});
  assert.deepEqual(rules.enabledMechanics,['mega','zmove','dynamax','terastal']);
  assert.equal(rules.perPokemonMechanicLock,true);
  assert.equal(rules.allowMultipleMechanicsPerSide,true);
  const team=[
    {teamSlot:1,species:'Charizard',item:'Charizardite X',megaStone:true,canZMove:true,canDynamax:true,teraType:'Fire'},
    {teamSlot:2,species:'Pikachu',item:'Light Ball',canZMove:true,canDynamax:true,teraType:'Electric'},
  ];
  const state=createMechanicState(team,rules);
  assert.deepEqual(availableMechanics(team[0],state),['mega','zmove','dynamax','terastal']);
  const result=useMechanic(state,team[0],'mega');
  assert.deepEqual(result,{slot:'1',mechanic:'mega',locked:true});
  assert.deepEqual(mechanicRequest(team[0],state),[],'a Pokemon cannot use a second mechanism after Mega');
  assert.deepEqual(availableMechanics(team[1],state),['zmove','dynamax','terastal'],'another team member retains the other mechanics');
  useMechanic(state,team[1],'dynamax');
  assert.equal(state.usedBySlot['1'],'mega');
  assert.equal(state.usedBySlot['2'],'dynamax');
  const limited=createMechanicState(team,{enabledMechanics:['mega','terastal']});
  assert.deepEqual(availableMechanics(team[1],limited),['terastal'],'field mechanism selection gates unavailable mechanic categories');
  assert.throws(()=>useMechanic(limited,team[1],'zmove'),/本场未开放机制/);
  assert.throws(()=>useMechanic(state,team[0],'terastal'),/无法使用机制/);
  console.log(JSON.stringify({passed:true,rule:rules.id,mechanics:rules.enabledMechanics,perPokemonLock:true,multipleMechanicsPerSide:true,fieldGate:true}));
})().catch(error=>{console.error(error);process.exitCode=1;});
