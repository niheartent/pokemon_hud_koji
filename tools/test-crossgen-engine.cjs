const assert = require('node:assert/strict');
const { chromium } = require('../src/swsh/browser-runtime.cjs');
(async()=>{
 const {BattleStreams,Teams}=await import('../battle-engine/vendor/sim/index.mjs');
 class Player extends BattleStreams.BattlePlayer {
  constructor(stream, command, onRequest){super(stream);this.command=command;this.onRequest=onRequest;this.actions=0;this.firstRequest=null;}
  receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.actions++;if(this.actions===1)this.firstRequest=req.active?.[0]||null;this.onRequest?.(req,this.actions);this.choose(this.command(req,this.actions));}
 }
 async function run(mechanic,item='',maxUses=4){
  const stream=new BattleStreams.BattleStream({keepAlive:true});const ss=BattleStreams.getPlayerStreams(stream);let lines=[];let firstRequest;let secondRequest;
  const team={name:'Charizard',species:'Charizard',item,ability:'Blaze',moves:['Flamethrower','Protect','Roost','Air Slash'],teraType:'Fire',gigantamax:mechanic==='gigantamax',level:50};
  const foe={name:'Blastoise',species:'Blastoise',item:'',ability:'Torrent',moves:['Protect','Surf','Ice Beam','Tackle'],level:50};
  const command=(request,n)=>{if(n!==1)return 'move 1';const active=request.active?.[0]||{};const event=mechanic==='mega'?'mega':mechanic==='zmove'?'zmove':mechanic==='dynamax'?'dynamax':mechanic==='gigantamax'?'gigantamax':mechanic==='terastal'?'terastallize':'';const allowed=event==='mega'?active.canMegaEvo:event==='zmove'?active.canZMove:event==='dynamax'?active.canDynamax:event==='gigantamax'?active.maxMoves?.gigantamax:event==='terastallize'?active.canTerastallize:false;return allowed?`move 1 ${event}`:'move 1';};
  const p1=new Player(ss.p1,command,(req,n)=>{if(n===2)secondRequest=req.active?.[0]||null;});
  const p2=new Player(ss.p2,()=>`move 1`);
  void p1.start();void p2.start();
  (async()=>{for await(const chunk of ss.omniscient)lines.push(...chunk.split('\\n'));})();
  await ss.omniscient.write(`>start ${JSON.stringify({formatid:'gen9customgame',seed:[1,2,3,4],kojiRules:{enabledMechanics:['mega','zmove','dynamax','terastal'],maxUses}})}\n>player p1 ${JSON.stringify({name:'p1',team:Teams.pack([team])})}\n>player p2 ${JSON.stringify({name:'p2',team:Teams.pack([foe])})}`);
  await new Promise(resolve=>setTimeout(resolve,260));
  return {lines,firstRequest:p1.firstRequest,secondRequest};
 }
 const cases=[['mega','Charizardite X','|-mega|'],['zmove','Firium Z','|-zpower|'],['dynamax','','|-start|p1a: Charizard|Dynamax'],['gigantamax','','|-start|p1a: Charizard|Dynamax'],['terastal','','|-terastallize|']];
 for(const [mechanic,item,event] of cases){const result=await run(mechanic,item);assert.ok(result.lines.some(line=>line.includes(event)),`${mechanic} should execute in crossgen engine`);}
 const unavailableStone=await run('mega','');
 assert.equal(unavailableStone.firstRequest?.canMegaEvo,undefined,'Mega must require a valid Mega Stone');
 const noUses=await run('mega','Charizardite X',0);
 assert.equal(noUses.firstRequest?.canMegaEvo,undefined,'side usage cap must suppress mechanic requests at zero');
 assert.equal(noUses.lines.some(line=>line.includes('|-mega|')),false,'zero-use cap must prevent Mega from resolving');

 async function runDynamaxDuration(mode='dynamax'){
  const stream=new BattleStreams.BattleStream({keepAlive:true});const ss=BattleStreams.getPlayerStreams(stream);const requests=[];
  class DurationPlayer extends BattleStreams.BattlePlayer{constructor(side){super(side);this.actions=0;}receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.actions++;requests.push({turn:this.actions,active:req.active?.[0]||null});this.choose(this.actions===1?`move 1 ${mode}`:'move 1');}}
  class PassivePlayer extends BattleStreams.BattlePlayer{receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.choose('move 1');}}
  const p1=new DurationPlayer(ss.p1),p2=new PassivePlayer(ss.p2);void p1.start();void p2.start();
  const species=mode==='gigantamax'?'Charizard':'Snorlax';const ability=mode==='gigantamax'?'Blaze':'Immunity';const team={name:species,species,moves:['Splash','Splash','Splash','Splash'],ability,gigantamax:mode==='gigantamax',level:50};
  const foe={name:'Blissey',species:'Blissey',moves:['Splash','Splash','Splash','Splash'],ability:'Natural Cure',level:50};
  await ss.omniscient.write(`>start ${JSON.stringify({formatid:'gen9customgame',seed:[8,7,6,5],kojiRules:{enabledMechanics:['dynamax'],maxUses:1}})}\n>player p1 ${JSON.stringify({name:'p1',team:Teams.pack([team])})}\n>player p2 ${JSON.stringify({name:'p2',team:Teams.pack([foe])})}`);
  await new Promise(resolve=>setTimeout(resolve,250));return requests;
 }
 for(const mode of ['dynamax','gigantamax']){
  const durationRequests=await runDynamaxDuration(mode);
  assert.ok(durationRequests.length>=4,`${mode} test should reach turn 4; got ${durationRequests.length} requests`);
  for(const request of durationRequests.slice(1,3)){
   assert.ok(request.active?.maxMoves?.maxMoves?.length,`${mode} max moves should stay available during turn ${request.turn}`);
   assert.equal(request.active?.kojiMaxMode,mode==='gigantamax'?'gmax':'normal',`${mode} mode should persist during its three turns`);
  }
  assert.equal(durationRequests[3].active?.maxMoves,undefined,`${mode} move list should disappear after the three-turn state expires`);
 }
 async function runUnauthorizedMegaX(){
  const stream=new BattleStreams.BattleStream({keepAlive:true});const ss=BattleStreams.getPlayerStreams(stream);const errors=[];
  class InvalidPlayer extends BattleStreams.BattlePlayer{receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.choose('move 1 megax');}receiveError(error){errors.push(error.message);}}
  class PassivePlayer extends BattleStreams.BattlePlayer{receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.choose('move 1');}}
  const p1=new InvalidPlayer(ss.p1),p2=new PassivePlayer(ss.p2);void p1.start();void p2.start();
  const team={name:'Charizard',species:'Charizard',item:'Charizardite X',moves:['Flamethrower','Protect'],ability:'Blaze',level:50};
  const foe={name:'Blastoise',species:'Blastoise',moves:['Protect','Surf'],ability:'Torrent',level:50};
  await ss.omniscient.write(`>start ${JSON.stringify({formatid:'gen9customgame',seed:[2,4,6,8],kojiRules:{enabledMechanics:['zmove'],maxUses:4}})}\n>player p1 ${JSON.stringify({name:'p1',team:Teams.pack([team])})}\n>player p2 ${JSON.stringify({name:'p2',team:Teams.pack([foe])})}`);
  await new Promise(resolve=>setTimeout(resolve,160));return errors;
 }
 const megaXErrors=await runUnauthorizedMegaX();
 assert.ok(megaXErrors.some(error=>/Mega 机制次数已用尽或本场未开放/.test(error)),'Mega X must obey the same category gate as Mega');
 async function runCategoryReuse(){
  const stream=new BattleStreams.BattleStream({keepAlive:true});const ss=BattleStreams.getPlayerStreams(stream);const requests=[];const errors=[];
  class PlayerReuse extends BattleStreams.BattlePlayer{receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}requests.push(req);if(requests.length===1)this.choose('move 1 mega');else if(requests.length===2)this.choose('switch 2');else this.choose('move 1 mega');}receiveError(error){errors.push(error.message);}}
  class Passive extends BattleStreams.BattlePlayer{receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.choose('move 1');}}
  const p1=new PlayerReuse(ss.p1),p2=new Passive(ss.p2);void p1.start();void p2.start();
  const lead={name:'Charizard',species:'Charizard',item:'Charizardite X',moves:['Flamethrower','Protect'],ability:'Blaze',level:50};
  const second={name:'Venusaur',species:'Venusaur',item:'Venusaurite',moves:['Giga Drain','Protect'],ability:'Overgrow',level:50};
  const foe={name:'Blastoise',species:'Blastoise',moves:['Protect','Surf'],ability:'Torrent',level:50};
  await ss.omniscient.write(`>start ${JSON.stringify({formatid:'gen9customgame',seed:[3,3,3,3],kojiRules:{enabledMechanics:['mega','dynamax'],maxUses:2}})}\n>player p1 ${JSON.stringify({name:'p1',team:Teams.pack([lead,second])})}\n>player p2 ${JSON.stringify({name:'p2',team:Teams.pack([foe])})}`);
  await new Promise(resolve=>setTimeout(resolve,220));return {requests,errors};
 }
 const reuse=await runCategoryReuse();
 assert.ok(reuse.requests.length>=3,'category reuse test should reach the second active Pokemon');
 assert.equal(reuse.requests[2].active?.[0]?.canMegaEvo,undefined,'Mega category must be unavailable after another Pokemon used Mega');
 assert.ok(reuse.errors.some(error=>/Mega 机制次数已用尽或本场未开放|cannot mega evolve/i.test(error)),'second Mega command must be rejected by the engine');


 const locked=await run('mega','Charizardite X');
 assert.equal(locked.secondRequest?.canMegaEvo,undefined,'used Pokemon cannot Mega again');
 assert.equal(locked.secondRequest?.canDynamax,undefined,'used Pokemon cannot Dynamax after Mega');
 assert.equal(locked.secondRequest?.canTerastallize,undefined,'used Pokemon cannot Tera after Mega');
 assert.equal(locked.secondRequest?.canZMove,undefined,'used Pokemon cannot Z after Mega');
 console.log(JSON.stringify({passed:true,engine:'koji-crossgen-v1',mechanics:cases.map(x=>x[0]),perPokemonLockVerified:true,stoneGateVerified:true,usageCapVerified:true,dynamaxAndGigantamaxThreeTurnDurationVerified:true,megaXGateVerified:true,mechanicCategoryOnceVerified:true}));
})().catch(error=>{console.error(error);process.exitCode=1;});


