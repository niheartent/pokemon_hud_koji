import pokemonNameMap from '../battle-engine/pokemon-name-map.json';
import moveNameMap from '../battle-engine/move-name-map.json';
// Compatibility boundary for the current Xianjiu HUD battle renderer.
// Its stable contract is stat_data.战场.{规则,场景,场上,各方}; the extension
// namespace 同层战场 stores only a compact session index, never engine internals.
const STATUS_NAMES={brn:'灼伤',par:'麻痹',psn:'中毒',tox:'剧毒',slp:'睡眠',frz:'冰冻'};
const human=(value)=>String(value||'').replace(/\s+/g,' ').trim();
const pokemonDisplayName=(value)=>pokemonNameMap.enToZh[String(value||'').trim().toLowerCase()]||human(value);
function conditionOf(side,index){return side?.pokemon?.[index]?.condition||'';}
function activeEntry(team,snapshot){
  const index=(snapshot?.pokemon||[]).findIndex(pokemon=>pokemon.active);
  return index<0?null:{index,pokemon:team[index],battle:snapshot.pokemon[index]};
}
function statusLine(condition){const match=String(condition||'').match(/\b(brn|par|psn|tox|slp|frz)\b/);return match?`状态：${STATUS_NAMES[match[1]]}`:'';}
function pokemonDetail(pokemon,battle,withHp=true){
  const parts=[];
  if(withHp){const hp=String(battle?.condition||'').match(/(\d+\s*\/\s*\d+)/);if(hp)parts.push(hp[1].replace(/\s/g,''));}
  const status=statusLine(battle?.condition);if(status)parts.push(status);
  if(pokemon?.ability)parts.push(`特性：${human(pokemon.ability)}`);
  if(pokemon?.item)parts.push(`携带物：${human(pokemon.item)}`);
  if(Array.isArray(pokemon?.moves)&&pokemon.moves.length)parts.push(`招式：${pokemon.moves.map(move=>moveNameMap.enToZh[String(move)]||human(move)).join('、')}`);
  return parts;
}
function teamString(team,plan){
  const sections=[];const tags=plan?.tags||[];
  if(tags.length)sections.push(`战术：${tags.join('、')}`);
  team.forEach((pokemon,index)=>{
    const typeText=Array.isArray(pokemon.types)&&pokemon.types.length?`（${pokemon.types.join('/')}）`:'';
    const level=Number(pokemon.level)||50;
    sections.push(`队列 ${index+1}. ${human(pokemon.name||pokemonDisplayName(pokemon.species))}${typeText} Lv.${level}`);
    sections.push(...pokemonDetail(pokemon,null,false));
  });
  return sections.join('｜');
}
export function readLegacyBattleState(statData={}){
  const battle=statData?.战场||{};
  return {rules:battle.规则||'',scene:battle.场景||'',field:battle.场上||{},sides:battle.各方||{},session:battle.同层战场||null};
}
export function battleSummary(controller){
  const winner=controller.result?.winner||'';
  const status=controller.finished?'finished':controller.error?'error':controller.playerRequest?'awaiting-player':'running';
  const player=controller.playerTeam.map(p=>p.name||pokemonDisplayName(p.species)).join('、');
  const enemy=controller.enemyTeam.map(p=>p.name||pokemonDisplayName(p.species)).join('、');
  return {schemaVersion:1,sessionId:controller.sessionId||'',recordId:`turn-${controller.turn}`,turn:controller.turn,status,summary:`玩家：${player}｜对手：${enemy}｜结果：${winner||'进行中'}`,lastTruth:controller.timeline.at(-1)?.text||'',engine:'@pkmn/sim',engineVersion:'0.11.0',policyVersion:controller.policyVersion||'@pkmn/sim RandomPlayerAI 0.11.0'};
}
export function toXianjiuBattleData(controller,previous={}){
  const current=previous?.战场||{};const field={};const sides={};
  for(const [sideKey,team,snapshot,label,marker,plan] of [
    ['p1',controller.playerTeam,controller.playerSnapshot,'玩家','我方',controller.playerPlan],
    ['p2',controller.enemyTeam,controller.enemySnapshot,'对手','敌方',controller.enemyPlan],
  ]){
    const active=activeEntry(team,snapshot);
    if(active){
      const pokemon=active.pokemon||{};const key=`${label}·${human(pokemon.name||pokemonDisplayName(pokemon.species))}（${marker}）`;
      const level=Number(active.battle?.details?.match(/L(\d+)/)?.[1]||pokemon.level)||50;
      field[key]=[`Lv.${level}`,...pokemonDetail(pokemon,active.battle,true)].join('｜');
    }
    sides[label]=teamString(team,plan);
  }
  return {...previous,战场:{...current,规则:current.规则||'Gen 9 Custom Game',场景:controller.scenario||current.场景||'同层战场',场上:field,各方:sides,同层战场:battleSummary(controller)}};
}
