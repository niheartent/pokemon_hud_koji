const fs = require('node:fs');
const path = require('node:path');
(async()=>{
const {Dex} = await import('../battle-engine/vendor/sim/index.mjs');
const moveNames = JSON.parse(fs.readFileSync(path.join(__dirname, '../battle-engine/move-name-map.json'), 'utf8')).enToZh;
const itemNames = JSON.parse(fs.readFileSync(path.join(__dirname, '../battle-engine/item-name-map.json'), 'utf8')).enToZh;
const pokemonNames = JSON.parse(fs.readFileSync(path.join(__dirname, '../battle-engine/pokemon-name-map.json'), 'utf8')).enToZh;
const norm = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const maxByType = {};
for (const move of Dex.moves.all()) if (move.isMax === true) maxByType[move.category === 'Status' ? 'Status' : move.type] = {id:move.id,name:move.name,nameZh:moveNames[move.name] || move.name};
const zByType = {};
for (const item of Dex.items.all()) {
  if (item.zMove !== true || !item.zMoveType) continue;
  const move = Dex.moves.all().find(candidate => candidate.isZ === item.id && candidate.type === item.zMoveType);
  if (move) zByType[item.zMoveType] = {id:move.id,name:move.name,nameZh:moveNames[move.name] || move.name,itemId:item.id};
}
const maxMovesByBaseMove = {};
for (const move of Dex.moves.all()) {
  if (!move.maxMove?.basePower) continue;
  const regular = maxByType[move.category === 'Status' ? 'Status' : move.type];
  if (!regular) continue;
  maxMovesByBaseMove[move.id] = {moveId:regular.id,name:regular.name,nameZh:regular.nameZh,power:move.maxMove.basePower};
}
const gmaxBySpecies = {};
for (const species of Dex.species.all()) {
  if (!species.canGigantamax) continue;
  const move = Dex.moves.get(species.canGigantamax);
  if (!move.exists) continue;
  const base = species.baseSpecies || species.name;
  gmaxBySpecies[norm(base)] = {species:base,speciesZh:pokemonNames[norm(base)] || base,moveId:move.id,name:move.name,nameZh:moveNames[move.name] || move.name,type:move.type};
}
const specialZByItem = {};
for (const item of Dex.items.all()) {
  if (!item.zMove || item.zMove === true || !item.zMoveFrom) continue;
  const move = Dex.moves.get(item.zMove);
  specialZByItem[item.id] = {itemId:item.id,itemName:itemNames[item.id] || item.name,baseMoveId:Dex.moves.get(item.zMoveFrom).id,baseMoveName:item.zMoveFrom,baseMoveNameZh:moveNames[item.zMoveFrom] || item.zMoveFrom,moveId:move.id,name:move.name,nameZh:moveNames[move.name] || move.name,power:move.basePower || null,category:move.category,itemUsers:item.itemUser || []};
}
const specialZByBaseMove = {};
for (const entry of Object.values(specialZByItem)) (specialZByBaseMove[entry.baseMoveId] ||= []).push({itemId:entry.itemId,name:entry.name,nameZh:entry.nameZh,moveId:entry.moveId,power:entry.power,itemUsers:entry.itemUsers});
const data = {source:'@pkmn/sim bundled Dex',engineVersion:'0.11.0',generatedAt:new Date().toISOString(),maxMovesByType:maxByType,zMovesByType:zByType,maxMovesByBaseMove,specialZByItem,specialZByBaseMove,gigantamaxBySpecies:gmaxBySpecies};
fs.writeFileSync(path.join(__dirname, '../battle-engine/mechanic-move-map.json'), JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({maxTypes:Object.keys(maxByType).length,zTypes:Object.keys(zByType).length,baseMoves:Object.keys(maxMovesByBaseMove).length,specialZ:Object.keys(specialZByItem).length,gmaxSpecies:Object.keys(gmaxBySpecies).length}));
})().catch(error=>{console.error(error);process.exit(1)});


