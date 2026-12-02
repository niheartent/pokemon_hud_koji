const assert = require('node:assert/strict');
(async()=>{
  const {Dex}=await import('../battle-engine/vendor/sim/index.mjs');
  const map=require('../battle-engine/mechanic-move-map.json');
  const simVersion=require('../node_modules/@pkmn/sim/package.json').version;
  assert.equal(map.engineVersion,simVersion,'mechanic lookup map must match the bundled simulator');
  for(const [type,entry] of Object.entries(map.maxMovesByType)){
    const move=Dex.moves.get(entry.id);assert.ok(move.exists&&move.isMax,`Max move mapping must exist: ${type}`);
  }
  for(const [moveId,entry] of Object.entries(map.maxMovesByBaseMove)){
    const move=Dex.moves.get(moveId);assert.ok(move.exists,`base move mapping must exist: ${moveId}`);
    assert.equal(move.maxMove?.basePower,entry.power,`Max power must match simulator data: ${moveId}`);
    assert.ok(Dex.moves.get(entry.moveId).exists,`mapped Max move must exist: ${entry.moveId}`);
  }
  for(const [type,entry] of Object.entries(map.zMovesByType)){
    const item=Dex.items.get(entry.itemId);assert.equal(item.zMove,true,`standard type Z move must come from a generic Z crystal: ${type}`);
    assert.equal(Dex.moves.get(entry.id).isZ,entry.itemId,`Z move and crystal must agree: ${type}`);
  }
  for(const [itemId,entry] of Object.entries(map.specialZByItem)){
    const item=Dex.items.get(itemId);assert.equal(item.zMove,entry.name,`special crystal mapping must match: ${itemId}`);
    assert.equal(Dex.moves.get(item.zMove).id,entry.moveId,`special Z move must match simulator: ${itemId}`);
    assert.equal(Dex.moves.get(item.zMoveFrom).id,entry.baseMoveId,`base move restriction must match: ${itemId}`);
  }
  for(const [speciesId,entry] of Object.entries(map.gigantamaxBySpecies)){
    const species=Dex.species.get(entry.species);assert.equal(species.canGigantamax,entry.name,`G-Max eligibility must match simulator: ${speciesId}`);
    assert.ok(Dex.moves.get(entry.moveId).exists,`G-Max move must exist: ${entry.moveId}`);
  }
  console.log(JSON.stringify({passed:true,engineVersion:simVersion,maxMoves:Object.keys(map.maxMovesByBaseMove).length,zCrystals:Object.keys(map.specialZByItem).length,gigantamaxSpecies:Object.keys(map.gigantamaxBySpecies).length}));
})().catch(error=>{console.error(error);process.exitCode=1;});
