import {BattleStreams, Dex, RandomPlayerAI, Teams} from '../battle-engine/vendor/sim/index.mjs';
import {Protocol} from '@pkmn/protocol';
import {toXianjiuBattleData} from './host-adapter.js';
import {createMechanicState, normalizeCrossgenRules} from '../battle-engine/koji-crossgen-rules.mjs';
import moveNameMap from '../battle-engine/move-name-map.json';
import pokemonNameMap from '../battle-engine/pokemon-name-map.json';
import itemNameMap from '../battle-engine/item-name-map.json';
import mechanicMoveMap from '../battle-engine/mechanic-move-map.json';

const POLICY_VERSION='@pkmn/sim RandomPlayerAI 0.11.0';
const BATTLE_SEED_TEXT='koji-demo-01';
const dex=Dex.forGen(9);
const samplePlayerTeam=[
  {name:'喷火龙',species:'Charizard',item:'Charizardite X',ability:'Blaze',moves:['Flamethrower','Air Slash','Dragon Claw','Roost'],nature:'Timid',evs:{spa:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Fire',battleIntent:'天气'},
  {name:'皮卡丘',species:'Pikachu',item:'Pikanium Z',ability:'Static',moves:['Volt Tackle','Thunderbolt','Quick Attack','Protect'],nature:'Jolly',evs:{atk:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Electric',battleIntent:'Z招式'},
  {name:'妙蛙花',species:'Venusaur',item:'Venusaurite',ability:'Overgrow',moves:['Giga Drain','Sludge Bomb','Earthquake','Sleep Powder'],nature:'Modest',evs:{spa:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'F',teraType:'Grass'},
  {name:'耿鬼',species:'Gengar',item:'Gengarite',ability:'Cursed Body',moves:['Shadow Ball','Sludge Bomb','Thunderbolt','Focus Blast'],nature:'Timid',evs:{spa:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Ghost'},
  {name:'路卡利欧',species:'Lucario',item:'Lucarionite',ability:'Inner Focus',moves:['Aura Sphere','Flash Cannon','Extreme Speed','Protect'],nature:'Jolly',evs:{atk:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Steel'},
  {name:'烈咬陆鲨',species:'Garchomp',item:'Garchompite',ability:'Rough Skin',moves:['Earthquake','Dragon Claw','Rock Slide','Swords Dance'],nature:'Jolly',evs:{atk:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Ground'},
];
const sampleEnemyTeam=[
  {name:'水箭龟',species:'Blastoise',item:'Blastoisinite',ability:'Torrent',moves:['Surf','Ice Beam','Dark Pulse','Protect'],nature:'Modest',evs:{spa:252,hp:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Water'},
  {name:'皮卡丘',species:'Pikachu',item:'Pikanium Z',ability:'Static',moves:['Volt Tackle','Thunderbolt','Quick Attack','Protect'],nature:'Jolly',evs:{atk:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Electric'},
  {name:'暴鲤龙',species:'Gyarados',item:'Gyaradosite',ability:'Intimidate',moves:['Waterfall','Crunch','Ice Fang','Dragon Dance'],nature:'Jolly',evs:{atk:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Water'},
  {name:'胡地',species:'Alakazam',item:'Alakazite',ability:'Synchronize',moves:['Psychic','Focus Blast','Shadow Ball','Recover'],nature:'Timid',evs:{spa:252,spe:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Psychic'},
  {name:'班基拉斯',species:'Tyranitar',item:'Tyranitarite',ability:'Sand Stream',moves:['Stone Edge','Crunch','Earthquake','Dragon Dance'],nature:'Adamant',evs:{atk:252,hp:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'M',teraType:'Rock'},
  {name:'巨金怪',species:'Metagross',item:'Metagrossite',ability:'Clear Body',moves:['Meteor Mash','Zen Headbutt','Earthquake','Bullet Punch'],nature:'Adamant',evs:{atk:252,hp:252},ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31},level:50,gender:'',teraType:'Steel'},
];
const state={controller:null,playerTeam:samplePlayerTeam,enemyTeam:sampleEnemyTeam,playerRequest:null,playerSnapshot:null,enemySnapshot:null,turn:0,finished:false,logs:[],records:[],actions:[],activeSpecies:{p1:'',p2:''},activeFormes:{p1:'',p2:''},activeMechanics:{p1:'',p2:''},faintedSpecies:{p1:'',p2:''},hpOverrides:{p1:{},p2:{}},hpMaxOverrides:{p1:{},p2:{}},pendingMechanic:'',pendingMechanicSlot:0,result:null,scenario:'',playerPlanOverride:null,enemyPlanOverride:null};
const el=(id)=>document.getElementById(id);
const escapeHtml=(value)=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const slug=(value)=>String(value||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const spriteUrl=(pokemon)=>`https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/pokemon-sprites/static/showdown/normal/${slug(pokemon.species)}.png`;
const hashSeed=(text)=>{let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}let a=h>>>0;return [a&65535,(a>>>16)&65535,(a*2654435761)>>>16,(a*2246822519)>>>16];};
const hpInfo=(condition,fallbackMax=1)=>{const match=String(condition||'').match(/(\d+)\/(\d+)/);if(!match)return {current:0,max:Math.max(1,Number(fallbackMax)||1),percent:0,fainted:/fnt/.test(condition||'')};const current=Number(match[1]),max=Math.max(1,Number(match[2]));return {current,max,percent:Math.max(0,Math.min(100,current/max*100)),fainted:/fnt/.test(condition||'')||current===0};};
const moveEnglishName=(value)=>{const raw=String(value||'').trim();if(dex.moves.get(raw).exists)return dex.moves.get(raw).name;const canonical=moveNameMap.zhAlias[raw]||raw;return moveNameMap.zhToEn[canonical]||raw;};
const moveDisplayName=(value)=>{const raw=String(value||'').trim();const canonical=dex.moves.get(raw);return moveNameMap.enToZh[canonical.exists?canonical.name:raw]||raw;};
const pokemonDisplayName=(value)=>pokemonNameMap.enToZh[String(value||'').trim().toLowerCase()]||String(value||'');
const itemEnglishName=(value)=>{const raw=String(value||'').trim();if(!raw)return '';const canonical=dex.items.get(raw);if(canonical.exists)return canonical.name;const alias=itemNameMap.aliases[raw]||itemNameMap.aliases[raw.toLowerCase()];const english=alias&&itemNameMap.zhToEn[alias];if(english&&dex.items.get(english).exists)return dex.items.get(english).name;throw new Error(`携带道具无法识别：${raw}`);};
const normalizedItemNames=Object.fromEntries(Object.entries(itemNameMap.enToZh).map(([id,name])=>[id.replace(/[^a-z0-9]/g,''),name]));
const mechanicMapId=(value)=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
function lookupMechanicMove({mechanic,baseMove,activePokemon,available}){
  const baseId=mechanicMapId(baseMove);const speciesIdValue=mechanicMapId(activePokemon?.species);const itemId=mechanicMapId(activePokemon?.item);
  if(mechanic==='zmove'){
    const special=(mechanicMoveMap.specialZByItem[itemId]&&mechanicMoveMap.specialZByItem[itemId].baseMoveId===baseId)?mechanicMoveMap.specialZByItem[itemId]:null;
    if(special)return {id:special.moveId,name:special.name,power:special.power||null,kind:'special-z'};
    const requestMove=available?.canZMove?.[Number(activePokemon?.selectedMoveSlot||0)-1];
    if(!requestMove)return null;
    const baseData=dex.moves.get(baseMove);
    if(baseData.category==='Status')return {id:requestMove.move,name:requestMove.move,power:null,kind:'z-status'};
    const standard=mechanicMoveMap.zMovesByType[baseData.type];
    return standard?{id:standard.id,name:standard.name,power:baseData.zMove?.basePower||null,kind:'z'}:{id:requestMove.move,name:requestMove.move,power:null,kind:'z'};
  }
  if(mechanic==='gigantamax'){
    const gmax=mechanicMoveMap.gigantamaxBySpecies[speciesIdValue];const baseData=dex.moves.get(baseMove);
    if(!gmax||!baseData.exists)return null;
    if(baseData.category==='Status'){const guard=mechanicMoveMap.maxMovesByType.Status;return guard?{id:guard.id,name:guard.name,power:null,kind:'max-guard'}:null;}
    if(baseData.type!==gmax.type){const regular=mechanicMoveMap.maxMovesByBaseMove[baseId];return regular?{id:regular.moveId,name:regular.name,power:regular.power,kind:'max'}:null;}
    const power=['gmaxdrumsolo','gmaxfireball','gmaxhydrosnipe'].includes(gmax.moveId)?dex.getActiveMove(gmax.name).basePower:baseData.maxMove?.basePower||null;
    return {id:gmax.moveId,name:gmax.name,power,kind:'gmax'};
  }
  if(mechanic==='dynamax'){
    const max=mechanicMoveMap.maxMovesByBaseMove[baseId];
    return max?{id:max.moveId,name:max.name,power:max.power,kind:'max'}:null;
  }
  return null;
}
const itemDisplayName=(value)=>{const raw=String(value||'').trim();if(!raw)return '';const id=raw.toLowerCase().replace(/[^a-z0-9]/g,'');return normalizedItemNames[id]||normalizedItemNames[`${id}held`]||normalizedItemNames[`${id}bag`]||itemNameMap.aliases[raw]||raw;};
const displayPokemon=(teamPokemon)=>({name:teamPokemon.name||pokemonDisplayName(teamPokemon.species),species:teamPokemon.species,item:teamPokemon.item||'',ability:teamPokemon.ability||'',moves:[...(teamPokemon.moves||[])],teraType:teamPokemon.teraType||'',icon:teamPokemon.icon||slug(teamPokemon.species)});
const INTENT_ALIASES={weather:'天气',weatherTeam:'天气',trickRoom:'空间',space:'空间',terrain:'场地',hazard:'撒钉',stall:'受队',offense:'进攻',balance:'平衡',pivot:'轮转'};
function normalizeIntent(value){
  if(!value)return [];
  const values=Array.isArray(value)?value:[value];
  return values.flatMap(item=>String(item||'').split(/[、,，/|]/)).map(item=>item.trim()).filter(Boolean).map(item=>INTENT_ALIASES[item]||item).filter((item,index,all)=>all.indexOf(item)===index);
}
function teamIntent(team){
  const explicit=team.flatMap(pokemon=>[pokemon.battleIntent,pokemon.intent,pokemon.strategy,pokemon.tactic]);
  const tags=normalizeIntent(explicit);
  const text=team.map(pokemon=>String(pokemon.notes||pokemon.description||'')).join(' ');
  if(/天气|雨天|晴天|沙暴|雪天/.test(text))tags.push('天气');
  if(/空间|戏法空间|Trick Room/i.test(text))tags.push('空间');
  if(/撒钉|隐形岩|毒菱|黏黏网/.test(text))tags.push('撒钉');
  return tags.filter((item,index,all)=>all.indexOf(item)===index);
}
function teamPlan(team,override){const declared=[override,...team.map(pokemon=>pokemon.battleIntent||pokemon.intent||pokemon.strategy||pokemon.tactic)].filter(Boolean);return {tags:[...normalizeIntent(override),...teamIntent(team)].filter((item,index,all)=>all.indexOf(item)===index),declared};}

function speciesId(value){return dex.species.get(String(value||'')).id;}
function activeRosterEntry(team,snapshot,side){
  const activeSpecies=state.activeSpecies[side];
  const speciesKey=speciesId(activeSpecies);
  const activeIndex=team.findIndex(pokemon=>speciesId(pokemon.species)===speciesKey);
  const snapshotEntry=snapshot?.pokemon?.find(pokemon=>pokemon.active);
  const snapshotIndex=snapshotEntry?snapshot.pokemon.indexOf(snapshotEntry):-1;
  const index=activeIndex>=0?activeIndex:snapshotIndex>=0?snapshotIndex:0;
  return {pokemon:team[index]||team[0],snapshot:snapshot?.pokemon?.[index]||snapshotEntry,index};
}
function renderRosterHtml(team,snapshot,side){
  const active=state.activeSpecies[side];
  const activeTeamIndex=team.findIndex(pokemon=>speciesId(pokemon.species)===speciesId(active));
  const rows=team.map((pokemon,index)=>{
    const actual=snapshot?.pokemon?.[index];
    const actualSpecies=actual?.details?.split(',')[0]||'';
    const condition=state.hpOverrides[side][speciesId(actualSpecies)]||actual?.condition;
    const hp=hpInfo(state.faintedSpecies[side]&&speciesId(state.faintedSpecies[side])===speciesId(actualSpecies)?'0 fnt':condition,state.hpMaxOverrides[side][speciesId(actualSpecies)]||1);
    const isActive=activeTeamIndex>=0?index===activeTeamIndex:Boolean(actual?.active);
    return `<div class="roster-row ${isActive?'is-active':''} ${hp.fainted?'is-fainted':''}"><span class="roster-slot">${String(index+1).padStart(2,'0')}</span><img src="${spriteUrl(pokemon)}" alt="" onerror="this.style.visibility='hidden'"><span class="roster-name" title="${escapeHtml(pokemon.item?`携带：${itemDisplayName(pokemon.item)}`:'未携带道具')}">${escapeHtml(pokemon.name||pokemonDisplayName(pokemon.species))}${pokemon.item?`<small class="roster-item"> · ${escapeHtml(itemDisplayName(pokemon.item))}</small>`:''}</span><span class="roster-hp">${actual?`${hp.current}/${hp.max}`:'—'}</span></div>`;
  }).join('');
  return rows;
}
function renderRoster(target,team,snapshot){el(target).innerHTML=renderRosterHtml(team,snapshot,target==='player-roster'?'p1':'p2');}
function statusPill(condition){const match=String(condition||'').match(/\b(brn|par|psn|tox|slp|frz)\b/);const names={brn:'灼伤',par:'麻痹',psn:'中毒',tox:'剧毒',slp:'睡眠',frz:'冰冻'};return match?`<span class="status-pill">${names[match[1]]}</span>`:'';}
function renderCombatant(target,team,snapshot,side){
  const {pokemon:selected,snapshot:active}=activeRosterEntry(team,snapshot,side);
  if(!active&&!selected){el(target).innerHTML='<div class="combatant-placeholder">等待战斗初始化</div>';return;}
  const baseSpecies=state.activeSpecies[side]||active?.details?.split(',')[0]||selected?.species;
  const species=state.activeFormes[side]||baseSpecies;
  const activeCondition=state.hpOverrides[side][speciesId(baseSpecies)]||active?.condition;
  const isFainted=state.faintedSpecies[side]&&speciesId(state.faintedSpecies[side])===speciesId(baseSpecies);
  const hp=hpInfo(isFainted?'0 fnt':activeCondition,state.hpMaxOverrides[side][speciesId(baseSpecies)]||1);const tone=hp.percent>50?'healthy':hp.percent>20?'warning':'danger';
  const item=itemDisplayName(selected?.item||'无');const moves=(selected?.moves||[]).map(move=>`<span>${escapeHtml(moveDisplayName(move))}</span>`).join('');
  const forme=speciesId(species)!==speciesId(baseSpecies)?`<span class="forme-pill">${escapeHtml(pokemonDisplayName(species))}</span>`:'';
  const mechanic=state.activeMechanics[side]?`<span class="mechanic-active">${escapeHtml(state.activeMechanics[side])}</span>`:'';
  el(target).innerHTML=`<div class="combatant-copy"><div class="combatant-owner">${side==='p1'?'玩家':'引擎 AI'} · ${escapeHtml(side==='p1'?'P1':'P2')}</div><h3>${escapeHtml(selected?.name||pokemonDisplayName(active?.ident?.replace(/^p[12][a-z]?:\s*/, '').split(',')[0]||species)||'宝可梦')} ${forme} ${mechanic}</h3><div class="combatant-meta">Lv.${escapeHtml(active?.details?.match(/L(\d+)/)?.[1]||selected?.level||50)} ${statusPill(active?.condition)}</div><div class="held-item">携带道具：<b>${escapeHtml(item)}</b></div><div class="hp-line"><div class="hp-track"><span class="${tone}" style="width:${hp.percent}%"></span></div><b>${hp.current} / ${hp.max}</b></div><div class="combatant-moves">${moves}</div></div><img class="combatant-sprite" src="${spriteUrl({species})}" alt="${escapeHtml(selected?.name||pokemonDisplayName(species)||'') }" onerror="this.style.visibility='hidden'">`;
}
function updateViews(){
  renderRoster('player-roster',state.playerTeam,state.playerSnapshot);
  renderRoster('enemy-roster',state.enemyTeam,state.enemySnapshot);
  renderCombatant('player-active',state.playerTeam,state.playerSnapshot,'p1');
  renderCombatant('enemy-active',state.enemyTeam,state.enemySnapshot,'p2');
  const battleRoster=el('battle-rosters');
  battleRoster.innerHTML='<div class="roster-section-label">玩家</div>' + renderRosterHtml(state.playerTeam,state.playerSnapshot,'p1') + '<div class="roster-section-label enemy-label">@pkmn/sim AI</div>' + renderRosterHtml(state.enemyTeam,state.enemySnapshot,'p2');
  el('turn-label').textContent=state.turn?`第 ${state.turn} 回合`:'准备中';
  el('policy-note').textContent=`敌方策略 ${POLICY_VERSION} · 固定 seed 重放 · 计划标签：${state.controller?.enemyPlan?.tags?.join(' / ')||'未声明'}`;
  const intentEl=el('enemy-intent');if(intentEl)intentEl.innerHTML=(state.controller?.enemyPlan?.tags||[]).map(tag=>`<span class="intent-chip">${escapeHtml(tag)}</span>`).join('')||'<span class="intent-empty">未声明体系计划</span>';
}
function eventText(line){
  let parsed;try{parsed=Protocol.parseBattleLine(line).args;}catch{return '';}
  if(!parsed?.length)return '';
  const [kind,...args]=parsed;
  const ident=(value)=>String(value||'').replace(/^p[12][a-z]?:\s*/,'');
  if(kind==='turn')return `回合 ${args[0]}`;
  if(kind==='switch'||kind==='drag'){const side=String(args[0]||'').startsWith('p1')?'p1':'p2';const species=String(args[2]||'').split(',')[0];return `${side==='p1'?'玩家':'对手'}派出 ${pokemonDisplayName(ident(args[0]))}（${pokemonDisplayName(species)}）`;}
  if(kind==='detailschange'||kind==='-formechange'){const details=String(args[1]||'');const forme=details.split(',')[0];return `${pokemonDisplayName(ident(args[0]))} 形态变为 ${pokemonDisplayName(forme)}`;}
  if(kind==='-mega')return `${ident(args[0])} 发动 Mega 进化`;
  if(kind==='-zpower')return `${ident(args[0])} 发动 Z 招式`;
  if(kind==='-terastallize')return `${ident(args[0])} 太晶化为 ${args[1]||'未知属性'}`;
  if(kind==='-start'&&/dynamax/i.test(String(args[1]||'')))return `${ident(args[0])} 极巨化`;
  if(kind==='-end'&&/dynamax/i.test(String(args[1]||'')))return `${ident(args[0])} 结束极巨化`;
  if(kind==='move')return `${ident(args[0])} 使用 ${moveDisplayName(args[1])}${args[2]?` → ${ident(args[2])}`:''}`;
  if(kind==='-damage')return `${ident(args[0])} 受到伤害，HP ${args[1]}`;
  if(kind==='-heal')return `${ident(args[0])} 恢复 HP ${args[1]}`;
  if(kind==='-supereffective')return `${ident(args[0])} 受到效果绝佳的攻击`;
  if(kind==='-resisted')return `${ident(args[0])} 抵抗了攻击`;
  if(kind==='-immune')return `${ident(args[0])} 免疫了攻击`;
  if(kind==='-crit')return `${ident(args[0])} 被击中要害`;
  if(kind==='-status'){const statusNames={brn:'灼伤',par:'麻痹',psn:'中毒',tox:'剧毒',slp:'睡眠',frz:'冰冻'};return `${ident(args[0])} 陷入${statusNames[args[1]]||args[1]}状态`;}
  if(kind==='-curestatus')return `${ident(args[0])} 的状态恢复了`;
  if(kind==='-miss')return `${ident(args[0])} 未命中${args[1]?` → ${ident(args[1])}`:''}`;
  if(kind==='-fail')return `${ident(args[0])} 的附加效果失败`;
  if(kind==='-block')return `${ident(args[0])} 的附加效果被阻挡`;
  if(kind==='-activate')return `${ident(args[0])} 的附加效果生效`;
  if(kind==='faint')return `${ident(args[0])} 倒下了`;
  if(kind==='-weather')return `天气变化：${args[0]}`;
  if(kind==='-fieldstart')return `场地效果：${args[0]}`;
  if(kind==='-fieldend')return `场地效果结束：${args[0]}`;
  if(kind==='win')return `战斗结束，${args[0]} 获胜`;
  if(kind==='tie')return '战斗以平局结束';
  if(kind==='cant')return `${ident(args[0])} 无法行动：${args[1]||''}`;
  if(kind==='-boost'||kind==='-unboost'||kind==='-setboost')return `${ident(args[0])} 的 ${args[1]} ${kind==='-unboost'?'下降':kind==='-setboost'?'变为':'提升'} ${args[2]}`;
  if(kind==='-ability')return `${ident(args[0])} 触发特性 ${args[1]}`;
  if(kind==='-item')return `${ident(args[0])} 的道具生效：${args[1]}`;
  return '';
}

class PlayerSide extends BattleStreams.BattlePlayer{
  constructor(stream,controller){super(stream);this.controller=controller;this.request=null;}
  receiveRequest(request){
    this.request=request;
    if(request.teamPreview){this.choose('default');this.controller.actions.push({turn:0,side:'p1',source:'system',command:'default',label:'玩家确认队伍顺序'});return;}
    this.controller.playerRequest=request;this.controller.publish();
  }
  receiveError(error){if(this.controller.finished||this.controller.result||/game is over|battle is over/i.test(error.message))return;this.controller.error=error.message;this.controller.publish();}
}

class EngineEnemyAI extends RandomPlayerAI{
  constructor(stream,controller,seedText){super(stream,{seed:seedText});this.controller=controller;this.request=null;}
  receiveRequest(request){this.request=request;super.receiveRequest(request);}
  choose(command){
    if(this.request&&!this.request.wait&&!this.request.teamPreview){
      const isSwitch=/switch/.test(command);
      const label=isSwitch?'引擎 AI 换人':'引擎 AI 选择招式';
      this.controller.actions.push({turn:this.controller.turn,side:'p2',source:'pkmn-sim-random-player-ai',command,label,reason:'@pkmn/sim RandomPlayerAI 根据引擎当前合法行动请求选择行动；非 LLM 决策'});
    }
    super.choose(command);
    this.controller.publish();
  }
  receiveError(error){if(this.controller.finished||this.controller.result||/game is over|battle is over/i.test(error.message))return;this.controller.error=error.message;this.controller.publish();}
}

class BattleController{
  constructor({playerTeam,enemyTeam,playerPlan,enemyPlan,scenario,rulesInput,seedText,onChange}){
    this.playerTeam=playerTeam;this.enemyTeam=enemyTeam;this.sessionId=`battle-${Date.now().toString(36)}`;this.policyVersion=POLICY_VERSION;this.playerPlan=teamPlan(playerTeam,playerPlan);this.enemyPlan=teamPlan(enemyTeam,enemyPlan);this.scenario=scenario||'';this.crossgenRules=normalizeCrossgenRules(rulesInput);this.playerMechanics=createMechanicState(playerTeam,this.crossgenRules);this.enemyMechanics=createMechanicState(enemyTeam,this.crossgenRules);this.seedText=seedText;this.seed=hashSeed(seedText);this.onChange=onChange;this.turn=0;this.playerRequest=null;this.playerSnapshot=null;this.enemySnapshot=null;this.actions=[];this.rawLines=[];this.timeline=[];this.activeSpecies={p1:'',p2:''};this.faintedSpecies={p1:'',p2:''};this.activeFormes={p1:'',p2:''};this.activeMechanics={p1:'',p2:''};this.hpOverrides={p1:{},p2:{}};this.hpMaxOverrides={p1:{},p2:{}};this.hpTimeline=[];this.lastMoveBySide={p1:'',p2:''};this.result=null;this.finished=false;this.error='';this.stream=null;this.player=null;this.enemy=null;this.protocolLoop=null;this.starting=false;
  }
  publish(){this.onChange?.(this);}
  recordMechanic(side,mechanic){
    const species=this.activeSpecies[side];const team=side==='p1'?this.playerTeam:this.enemyTeam;const tracker=side==='p1'?this.playerMechanics:this.enemyMechanics;
    const index=team.findIndex(pokemon=>speciesId(pokemon.species)===speciesId(species));if(index>=0){tracker.usedBySlot[String(index+1)]=mechanic;tracker.usedCount+=1;tracker.usesRemaining=Math.max(0,tracker.usesRemaining-1);}
  }
  protocolSpecies(side,identValue){
    const raw=String(identValue||'').replace(/^p[12][a-z]?:\s*/, '').split(',')[0];
    const team=side==='p1'?this.playerTeam:this.enemyTeam;
    const match=team.find(pokemon=>pokemon.name===raw||pokemonDisplayName(pokemon.species)===raw||speciesId(pokemon.species)===speciesId(raw));
    return match?.species||this.activeSpecies[side]||raw;
  }
  recordLine(line){
    if(!line.startsWith('|'))return;
    this.rawLines.push(line);
    const parsed=Protocol.parseBattleLine(line).args;
    const eventSide=String(parsed?.[1]||'').startsWith('p1')?'p1':'p2';
    const eventSpecies=(parsed?.[0]==='switch'||parsed?.[0]==='drag')?String(parsed?.[2]||'').split(',')[0]:this.protocolSpecies(eventSide,parsed?.[1]);
    if(parsed?.[0]==='move'){this.lastMoveBySide[eventSide]=moveDisplayName(parsed[2]||'');}
    if(parsed?.[0]==='-damage'||parsed?.[0]==='-heal'){const condition=String(parsed[2]||'');const hpMatch=condition.match(/(\d+)\/(\d+)/);if(hpMatch)this.hpMaxOverrides[eventSide][speciesId(eventSpecies)]=Number(hpMatch[2]);this.hpOverrides[eventSide][speciesId(eventSpecies)]=condition;this.hpTimeline.push({turn:this.turn,side:eventSide,species:eventSpecies,kind:parsed[0].slice(1),condition,raw:line});}
    if(parsed?.[0]==='faint'){this.hpOverrides[eventSide][speciesId(eventSpecies)]='0 fnt';this.hpTimeline.push({turn:this.turn,side:eventSide,species:eventSpecies,kind:'faint',condition:'0 fnt',raw:line});}
    if(parsed?.[0]==='switch'||parsed?.[0]==='drag'){const condition=String(parsed[3]||'');const hpMatch=condition.match(/(\d+)\/(\d+)/);if(hpMatch)this.hpMaxOverrides[eventSide][speciesId(eventSpecies)]=Number(hpMatch[2]);if(condition)this.hpOverrides[eventSide][speciesId(eventSpecies)]=condition;}
    if(parsed?.[0]==='turn')this.turn=Number(parsed[1])||this.turn;
    if(parsed?.[0]==='switch'||parsed?.[0]==='drag'){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeSpecies[side]=String(parsed[2]||'').split(',')[0];this.faintedSpecies[side]='';this.activeFormes[side]='';this.activeMechanics[side]='';}
    if(parsed?.[0]==='faint'){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.faintedSpecies[side]=this.activeSpecies[side];}
    if(parsed?.[0]==='-mega'){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeMechanics[side]='Mega';this.recordMechanic(side,'mega');}
    if(parsed?.[0]==='detailschange'||parsed?.[0]==='-formechange'){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeFormes[side]=String(parsed[2]||'').split(',')[0];}
    if(parsed?.[0]==='-zpower'){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeMechanics[side]='Z 招式';this.recordMechanic(side,'zmove');}
    if(parsed?.[0]==='-terastallize'){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeMechanics[side]=`太晶化 · ${parsed[2]||''}`;this.recordMechanic(side,'terastal');}
    if(parsed?.[0]==='-start'&&/dynamax/i.test(String(parsed[2]||''))){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeMechanics[side]='极巨化';this.recordMechanic(side,'dynamax');}
    if(parsed?.[0]==='-end'&&/dynamax/i.test(String(parsed[2]||''))){const side=String(parsed[1]||'').startsWith('p1')?'p1':'p2';this.activeMechanics[side]='';}
    if(parsed?.[0]==='win')this.result={winner:parsed[1],draw:false};
    if(parsed?.[0]==='tie')this.result={winner:'平局',draw:true};
    let result=eventText(line);
    if(parsed?.[0]==='-status'){const targetSide=eventSide;const sourceSide=targetSide==='p1'?'p2':'p1';const move=this.lastMoveBySide[sourceSide];const statusNames={brn:'灼伤',par:'麻痹',psn:'中毒',tox:'剧毒',slp:'睡眠',frz:'冰冻'};result=`${move?move+' 判定成功：':''}${pokemonDisplayName(eventSpecies)}陷入${statusNames[parsed[2]]||parsed[2]}状态`;}
    if(parsed?.[0]==='-fail'||parsed?.[0]==='-miss'||parsed?.[0]==='-block'){const move=this.lastMoveBySide[eventSide];if(move)result=`${move}${parsed[0]==='-miss'?' 未命中':parsed[0]==='-block'?' 附加效果被阻挡':' 附加效果失败'}`;}
    if(result)this.timeline.push({turn:this.turn,text:result,raw:line});
    if(this.result){this.finished=true;this.playerRequest=null;this.publish();}
  }
  async start(){
    if(this.starting)return;this.starting=true;
    try{
      this.stream=new BattleStreams.BattleStream({keepAlive:true});
      const streams=BattleStreams.getPlayerStreams(this.stream);
      this.player=new PlayerSide(streams.p1,this);
      const aiSeed=`gen5,${this.seed.map(value=>value.toString(16).padStart(4,'0')).join('')}`;
      this.enemy=new EngineEnemyAI(streams.p2,this,aiSeed);
      void this.player.start();void this.enemy.start();
      this.protocolLoop=(async()=>{for await(const chunk of streams.omniscient){for(const line of chunk.split('\n'))this.recordLine(line);this.syncSnapshots();this.publish();}})();
      const p1=Teams.pack(this.playerTeam),p2=Teams.pack(this.enemyTeam);
      await streams.omniscient.write(`>start ${JSON.stringify({formatid:'gen9customgame',seed:this.seed,kojiRules:this.crossgenRules})}\n>player p1 ${JSON.stringify({name:'玩家',team:p1})}\n>player p2 ${JSON.stringify({name:'引擎 AI',team:p2})}`);
      await new Promise(resolve=>setTimeout(resolve,0));
      this.syncSnapshots();this.publish();
    }catch(error){this.error=error?.message||String(error);this.publish();}
    finally{this.starting=false;}
  }
  syncSnapshots(){this.playerSnapshot=this.player?.request?.side||this.playerSnapshot;this.enemySnapshot=this.enemy?.request?.side||this.enemySnapshot;this.playerRequest=this.player?.request||this.playerRequest;}
  legalMoves(){return (this.playerRequest?.active?.[0]?.moves||[]).map((move,index)=>({...move,slot:index+1}));}
  legalSwitches(){const pokemon=this.playerRequest?.side?.pokemon||[];return pokemon.map((entry,index)=>({...entry,slot:index+1})).filter(entry=>entry.active!==true&&!entry.condition?.includes('fnt'));}
  async choosePlayer(command,label){
    if(!this.playerRequest||this.finished||this.error)return;
    const request=this.playerRequest;
    if(request.forceSwitch&&!command.startsWith('switch '))return;
    if(!request.forceSwitch&&command.startsWith('move ')){
      const slot=Number(command.match(/^move (\d+)/)?.[1]);const legal=this.legalMoves().find(move=>move.slot===slot&&!move.disabled);if(!legal)return;
    }
    if(command.startsWith('switch ')){
      const slot=Number(command.match(/^switch (\d+)/)?.[1]);if(!this.legalSwitches().some(pokemon=>pokemon.slot===slot))return;
    }
    this.playerRequest=null;this.actions.push({turn:Math.max(1,this.turn),side:'p1',source:'player',command,label});this.player.choose(command);this.publish();
    await new Promise(resolve=>setTimeout(resolve,0));this.syncSnapshots();this.publish();
  }

}


function moveSummary(record){return `回合 ${record.turn}｜${record.text}`;}
function buildTruth(controller){
  const selected=controller.result?.winner==='玩家'?'胜利':controller.result?.winner==='引擎 AI'?'失败':'平局';
  const lines=controller.timeline.map(moveSummary).join('\n');
  return `<battle_engine_truth>\n规则：Gen 9 Custom Game\n随机种子：${controller.seedText} (${controller.seed.join(',')})\n敌方策略：${POLICY_VERSION}（读取引擎合法请求，不接收 LLM 行动指令）\n战斗结果：${selected}\n\n完整引擎事件：\n${lines}\n</battle_engine_truth>`;
}
function finalReport(controller){
  return {
    schemaVersion:1,engine:'@pkmn/sim',engineVersion:'0.11.0',protocolVersion:'@pkmn/protocol 0.7.4',policyVersion:POLICY_VERSION,
    formatId:'gen9customgame',seedText:controller.seedText,seed:controller.seed,
    playerTeam:controller.playerTeam.map(displayPokemon),enemyTeam:controller.enemyTeam.map(displayPokemon),
    actions:controller.actions,events:controller.timeline,hpTimeline:controller.hpTimeline,rawProtocol:controller.rawLines,plans:{player:controller.playerPlan,enemy:controller.enemyPlan},crossgenRules:controller.crossgenRules,mechanicState:{player:controller.playerMechanics,enemy:controller.enemyMechanics},xianjiuBattle:toXianjiuBattleData(controller).战场,
    result:controller.result,truth:buildTruth(controller),finishedAt:new Date().toISOString(),
  };
}
function mechanicLabel(id){return ({mega:'Mega进化',megax:'Mega X',megay:'Mega Y',zmove:'Z招式',dynamax:'极巨化',gigantamax:'超极巨化',terastallize:'太晶化'})[id]||id;}
function renderCommand(controller){
  const body=el('command-body'),request=controller.playerRequest;
  if(controller.finished){el('command-title').textContent='战斗已结束';el('command-state').textContent='FINAL';body.innerHTML='<p class="waiting-copy">战斗记录已冻结。你可以检查最终记录，再复制给 AI 润色。</p>';return;}
  if(controller.error){el('command-title').textContent='引擎错误';el('command-state').textContent='ERROR';body.innerHTML=`<p class="error-copy">${escapeHtml(controller.error)}</p>`;return;}
  if(!request){el('command-title').textContent='等待引擎 AI';el('command-state').textContent='AI TURN';body.innerHTML='<p class="waiting-copy">引擎 AI 正在读取合法行动请求…</p>';return;}
  if(request.forceSwitch){el('command-title').textContent='选择替补';el('command-state').textContent='FORCED SWITCH';body.innerHTML=controller.legalSwitches().map(pokemon=>`<button class="switch-choice" data-command="switch ${pokemon.slot}"><span>${String(pokemon.slot).padStart(2,'0')}</span><img src="${spriteUrl({species:pokemon.details.split(',')[0]})}" onerror="this.style.visibility=\'hidden\'"><b>${escapeHtml(pokemon.name||pokemonDisplayName(pokemon.details.split(',')[0]))}</b><small>${escapeHtml(pokemon.condition)}</small></button>`).join('');body.querySelectorAll('[data-command]').forEach(button=>button.addEventListener('click',()=>controller.choosePlayer(button.dataset.command,`玩家换上 ${button.querySelector('b').textContent}`)));return;}
  el('command-title').textContent='选择招式或换人';el('command-state').textContent='PLAYER TURN';
  const moves=controller.legalMoves();const active=request.side.pokemon.find(pokemon=>pokemon.active)||request.side.pokemon[0];
  const available=request.active?.[0]||{};const activeDynamax=Boolean(available.maxMoves&&!available.canDynamax);const activeDynamaxTurns=Number(available.kojiDynamaxTurns||0);
  const moveSuffix=state.pendingMechanic?` ${state.pendingMechanic}`:'';
  const moveButtons=moves.map(move=>{
    const data=dex.moves.get(move.id);const activeDetails=available.details||active?.details||'';const activeSpeciesName=String(activeDetails).split(',')[0];const activeTeamPokemon=controller.playerTeam.find(p=>p.species===activeSpeciesName||p.name===activeSpeciesName)||controller.playerTeam[0];const resolved=state.pendingMechanic?lookupMechanicMove({mechanic:state.pendingMechanic,baseMove:move.move,activePokemon:{...activeTeamPokemon,selectedMoveSlot:move.slot},available}):null;const zMove=state.pendingMechanic==='zmove'?available.canZMove?.[move.slot-1]:null;const gmax=state.pendingMechanic==='gigantamax'?available.maxMoves?.gigantamax:null;const maxVariant=state.pendingMechanic==='dynamax'?available.maxMoves?.maxMoves?.[move.slot-1]?.move:'';const activeMaxVariant=activeDynamax?(available.maxMoves.maxMoves?.[move.slot-1]?.move||''):'';const activeGmaxVariant=activeDynamax&&available.kojiMaxMode==='gmax'?(available.maxMoves.gigantamax||''):'';const shownMove=resolved?.id||zMove?.move||(gmax&&data.category!=='Status'?gmax:state.pendingMechanic==='dynamax'&&maxVariant?maxVariant:state.pendingMechanic==='gigantamax'&&gmax?gmax:activeGmaxVariant&&data.category!=='Status'?activeGmaxVariant:activeMaxVariant||move.move);const shownData=dex.moves.get(shownMove);const power=resolved?.power?`威力 ${resolved.power}`:(shownData.basePower?`威力 ${shownData.basePower}`:'变化招式');const incompatibleMechanic=state.pendingMechanic==='zmove'&&state.pendingMechanicSlot!==move.slot;const disabled=(move.disabled||incompatibleMechanic)?`disabled title="${escapeHtml(incompatibleMechanic?'该 Z 招式不对应当前选择':(move.disabledSource||'当前不可用'))}"`:'';
    const selected=state.pendingMechanic&&(!state.pendingMechanicSlot||state.pendingMechanicSlot===move.slot)?' selected-move':'';
    return `<button class="move-choice${selected}" data-command="move ${move.slot}${moveSuffix}" data-label="使用 ${escapeHtml(moveDisplayName(shownMove))}${state.pendingMechanic?` · ${escapeHtml(mechanicLabel(state.pendingMechanic))}`:''}" ${disabled}><span class="move-number">${String(move.slot).padStart(2,'0')}</span><span class="move-copy"><b>${escapeHtml(moveDisplayName(shownMove))}</b><small>${escapeHtml(shownData.type)} · ${escapeHtml(shownData.category)} · ${power}</small></span><span class="move-pp">${move.pp}/${move.maxpp} PP</span></button>`;
  }).join('');
  const mechanisms=[];const mechanicDisabled=controller.playerMechanics.usesRemaining<=0;const addMechanic=(id,label,slot=0,unavailable=false)=>mechanisms.push(`<button class="mechanic-chip ${state.pendingMechanic===id?'selected':''}" data-mechanic="${id}" data-slot="${slot}" ${(mechanicDisabled||unavailable)?'disabled':''}>${label}</button>`);
  if(available.canMegaEvo)addMechanic('mega','Mega 进化');
  if(available.canMegaEvoX)addMechanic('megax','Mega X');
  if(available.canMegaEvoY)addMechanic('megay','Mega Y');
  if(available.canDynamax){addMechanic('dynamax','极巨化');if(available.maxMoves?.gigantamax)addMechanic('gigantamax','超极巨化');}
  if(available.canTerastallize)addMechanic('terastallize',`太晶化 · ${escapeHtml(available.canTerastallize)}`);
  (available.canZMove||[]).forEach((zMove,index)=>{if(zMove&&!moves[index]?.disabled)addMechanic('zmove',`Z 招式 · ${escapeHtml(moveDisplayName(zMove.move))}`,index+1);});
  const supported=[['mega','Mega 进化'],['zmove','Z 招式'],['dynamax','极巨化'],['gigantamax','超极巨化'],['terastallize','太晶化']];
  for(const [id,label] of supported){if(!mechanisms.some(html=>html.includes(`data-mechanic="${id}"`)))addMechanic(id,label,0,true);}
  const pendingIsValid=state.pendingMechanic==='zmove'?(Boolean(available.canZMove?.[state.pendingMechanicSlot-1])):state.pendingMechanic==='gigantamax'?Boolean(available.maxMoves?.gigantamax):state.pendingMechanic==='dynamax'?Boolean(available.canDynamax):state.pendingMechanic==='mega'?Boolean(available.canMegaEvo||available.canMegaEvoX||available.canMegaEvoY):state.pendingMechanic==='terastallize'?Boolean(available.canTerastallize):true;
  if(state.pendingMechanic&&!pendingIsValid){state.pendingMechanic='';state.pendingMechanicSlot=0;return renderCommand(controller);}
  const mechanicPanel=mechanisms.length?`<div class="mechanic-row"><span>${activeDynamaxTurns?`极巨化剩余 ${activeDynamaxTurns} 回合 · `:''}剩余机制次数：${controller.playerMechanics.usesRemaining} · ${state.pendingMechanic?`已选择：${escapeHtml(mechanicLabel(state.pendingMechanic))}，请点击招式`:'机制（选择后再点招式）'}</span>${mechanisms.join('')}</div>`:'';
  const switches=controller.legalSwitches();const switchButtons=active?.trapped?'':switches.map(pokemon=>`<button class="switch-chip" data-command="switch ${pokemon.slot}">换上 ${escapeHtml(pokemon.name||pokemonDisplayName(pokemon.details.split(',')[0]))}</button>`).join('');
  body.innerHTML=`${mechanicPanel}<div class="move-grid">${moveButtons}</div>${switchButtons?`<div class="switch-row"><span>切换</span>${switchButtons}</div>`:''}`;
  body.querySelectorAll('.mechanic-chip').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.mechanic,slot=Number(button.dataset.slot)||0;if(state.pendingMechanic===id&&state.pendingMechanicSlot===slot){state.pendingMechanic='';state.pendingMechanicSlot=0;}else{state.pendingMechanic=id;state.pendingMechanicSlot=slot;}render(controller);}));
  body.querySelectorAll('.move-choice,.switch-chip').forEach(button=>button.addEventListener('click',()=>{state.pendingMechanic='';state.pendingMechanicSlot=0;controller.choosePlayer(button.dataset.command,button.dataset.label||button.textContent.trim());}));
}
function renderLog(){
  const list=el('battle-log');
  if(!state.logs.length){list.innerHTML='<li class="log-empty">战斗开始后，双方行动和引擎结算将记录在这里。</li>';return;}
  list.innerHTML=state.logs.slice(-80).map(entry=>`<li class="log-entry"><span class="log-turn">${entry.turn?`T${entry.turn}`:'SYS'}</span><span>${escapeHtml(entry.text)}</span></li>`).join('');list.scrollTop=list.scrollHeight;
}
function render(controller){
  state.playerRequest=controller.playerRequest;state.playerSnapshot=controller.playerSnapshot;state.enemySnapshot=controller.enemySnapshot;state.turn=controller.turn;state.finished=controller.finished;state.logs=controller.timeline;state.actions=controller.actions;state.activeSpecies=controller.activeSpecies;state.faintedSpecies=controller.faintedSpecies;state.hpOverrides=controller.hpOverrides;state.hpMaxOverrides=controller.hpMaxOverrides;state.activeFormes=controller.activeFormes;state.activeMechanics=controller.activeMechanics;state.result=controller.result;
  updateViews();renderCommand(controller);renderLog();
  if(controller.finished)showResult(controller);
}
function showResult(controller){
  const winner=controller.result?.winner||'未知';el('result-title').textContent=winner==='玩家'?'对战胜利':winner==='引擎 AI'?'对战结束 · AI 获胜':'对战结束';
  el('result-subtitle').textContent=`共进行 ${controller.turn} 回合 · ${POLICY_VERSION} · seed ${controller.seedText}`;
  el('final-record').value=JSON.stringify(finalReport(controller),null,2)+'\n\n'+buildTruth(controller)+`\n\n<prose_request>\n${el('polish-request').value.trim()}\n</prose_request>`;
  el('result-panel').classList.remove('hidden');el('result-panel').scrollIntoView({behavior:'smooth',block:'start'});
}
function teamFromInput(id){
  let value;try{value=JSON.parse(el(id).value);}catch(error){throw new Error(`${id==='player-team-input'?'玩家':'对手'}队伍 JSON 格式错误：${error.message}`);}
  const entries=Array.isArray(value)?value:(value?.team||value?.pokemon||value?.roster);
  if(!Array.isArray(entries)||entries.length<1||entries.length>6)throw new Error('队伍 JSON 需是 1 到 6 只宝可梦的数组，或包含 team / pokemon / roster 数组的对象。');
  const plan=value?.battleIntent||value?.intent||value?.strategy||value?.tactic||value?.对战意图||value?.战术||null;
  if(id==='player-team-input')state.playerPlanOverride=plan;else state.enemyPlanOverride=plan;
  return entries.map((pokemon,index)=>{
    const species=String(pokemon.species||'').trim();if(!species||!dex.species.get(species).exists)throw new Error(`第 ${index+1} 只宝可梦的 species 无法识别：${species||'空'}`);
    if(!Array.isArray(pokemon.moves)||pokemon.moves.length<1||pokemon.moves.length>4)throw new Error(`${species} 的 moves 需配置 1 到 4 个招式。`);
    const normalizedMoves=pokemon.moves.map(moveEnglishName);
    normalizedMoves.forEach(move=>{if(!dex.moves.get(move).exists)throw new Error(`${species} 的招式无法识别：${move}`);});
    const item=itemEnglishName(pokemon.item||'');const itemData=dex.items.get(item);const speciesData=dex.species.get(species);const canGigantamax=Boolean(mechanicMoveMap.gigantamaxBySpecies[mechanicMapId(species)]);return {...pokemon,item,moves:normalizedMoves,teamSlot:index+1,types:speciesData.types,name:String(pokemon.name||pokemonDisplayName(species)),ability:pokemon.ability||speciesData.abilities['0'],megaStone:Boolean(itemData.megaStone),zMove:Boolean(itemData.zMove),canZMove:Boolean(itemData.zMove),canDynamax:pokemon.canDynamax!==false,canTerastallize:Boolean(pokemon.teraType),gigantamax:canGigantamax&&(pokemon.gigantamax??true),nature:pokemon.nature||'Serious',level:Number(pokemon.level)||50};
  });
}
function populateRoster(){
  el('player-team-input').value=JSON.stringify(state.playerTeam,null,2);
  el('enemy-team-input').value=JSON.stringify(state.enemyTeam,null,2);
  el('player-roster').innerHTML=state.playerTeam.map(pokemon=>`<div class="mini-pokemon"><img src="${spriteUrl(pokemon)}" alt="" onerror="this.style.visibility='hidden'"><span>${escapeHtml(pokemon.name||pokemonDisplayName(pokemon.species))}</span><small>${escapeHtml(dex.species.get(pokemon.species).types.join(' / '))}${pokemon.item?` · 携带 ${escapeHtml(itemDisplayName(pokemon.item))}`:''}</small></div>`).join('');
  el('enemy-roster').innerHTML=state.enemyTeam.map(pokemon=>`<div class="mini-pokemon"><img src="${spriteUrl(pokemon)}" alt="" onerror="this.style.visibility='hidden'"><span>${escapeHtml(pokemon.name||pokemonDisplayName(pokemon.species))}</span><small>${escapeHtml(dex.species.get(pokemon.species).types.join(' / '))}${pokemon.item?` · 携带 ${escapeHtml(itemDisplayName(pokemon.item))}`:''}</small></div>`).join('');
}
function startBattle(){
  try{
    state.playerTeam=teamFromInput('player-team-input');state.enemyTeam=teamFromInput('enemy-team-input');state.scenario=el('scenario-input').value.trim();
    if(state.playerTeam.length!==6||state.enemyTeam.length!==6)throw new Error('跨世代机制演示要求双方各配置 6 只宝可梦。');
    const controller=new BattleController({playerTeam:state.playerTeam,enemyTeam:state.enemyTeam,playerPlan:state.playerPlanOverride,enemyPlan:state.enemyPlanOverride,scenario:state.scenario,rulesInput:JSON.parse(el('mechanics-input').value||'{}'),seedText:el('seed-input').value.trim()||BATTLE_SEED_TEXT,onChange:render});state.controller=controller;
    el('setup-panel').classList.add('hidden');el('battle-panel').classList.remove('hidden');el('result-panel').classList.add('hidden');el('engine-status').textContent='引擎运行中 · RandomPlayerAI 随机测试策略';
    state.turn=0;state.logs=[];state.actions=[];state.result=null;state.finished=false;render(controller);void controller.start();
  }catch(error){window.alert(error.message);}
}
async function copyText(text){try{await navigator.clipboard.writeText(text);return true;}catch{const area=document.createElement('textarea');area.value=text;document.body.appendChild(area);area.select();const ok=document.execCommand('copy');area.remove();return ok;}}
function reset(){if(state.controller?.stream)void state.controller.stream.writeEnd();state.controller=null;state.playerRequest=null;state.playerSnapshot=null;state.enemySnapshot=null;state.turn=0;state.finished=false;state.logs=[];state.actions=[];state.activeSpecies={p1:'',p2:''};state.faintedSpecies={p1:'',p2:''};state.hpOverrides={p1:{},p2:{}};state.hpMaxOverrides={p1:{},p2:{}};state.activeFormes={p1:'',p2:''};state.activeMechanics={p1:'',p2:''};state.pendingMechanic='';state.pendingMechanicSlot=0;state.result=null;el('setup-panel').classList.remove('hidden');el('battle-panel').classList.add('hidden');el('result-panel').classList.add('hidden');el('engine-status').textContent='离线原型 · 未连接酒馆';el('turn-label').textContent='等待开战';el('battle-log').innerHTML='<li class="log-empty">战斗开始后，双方行动和引擎结算将记录在这里。</li>';}

populateRoster();
el('start-battle').addEventListener('click',startBattle);
el('copy-record').addEventListener('click',async()=>{const ok=await copyText(el('final-record').value);el('copy-record').textContent=ok?'已复制记录':'复制失败';});
el('copy-polish').addEventListener('click',async()=>{const ok=await copyText(`${state.scenario}\n\n${el('final-record').value}`);el('copy-polish').innerHTML=ok?'已复制 AI 润色请求 <span>✓</span>':'复制失败';});
el('new-battle').addEventListener('click',reset);
el('reset-battle-live').addEventListener('click',reset);

