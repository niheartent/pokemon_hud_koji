const assert = require('node:assert/strict');
const { chromium } = require('../src/swsh/browser-runtime.cjs');
(async()=>{
 const {BattleStreams,Teams}=await import('../battle-engine/vendor/sim/index.mjs');
 class Player extends BattleStreams.BattlePlayer {
  constructor(stream, command, onRequest){super(stream);this.command=command;this.onRequest=onRequest;this.actions=0;}
  receiveRequest(req){if(req.wait)return;if(req.teamPreview){this.choose('default');return;}this.actions++;this.onRequest?.(req,this.actions);this.choose(this.command(req,this.actions));}
 }
 async function run(mechanic,item=''){
  const stream=new BattleStreams.BattleStream({keepAlive:true});const ss=BattleStreams.getPlayerStreams(stream);let lines=[];let secondRequest;
  const team={name:'Charizard',species:'Charizard',item,ability:'Blaze',moves:['Flamethrower','Protect','Roost','Air Slash'],teraType:'Fire',level:50};
  const foe={name:'Blastoise',species:'Blastoise',item:'',ability:'Torrent',moves:['Protect','Surf','Ice Beam','Tackle'],level:50};
  const command=(request,n)=>n===1?`move 1 ${mechanic==='mega'?'mega':mechanic==='zmove'?'zmove':mechanic==='dynamax'?'dynamax':mechanic==='terastal'?'terastallize':''}`.trim():'move 1';
  const p1=new Player(ss.p1,command,(req,n)=>{if(n===2)secondRequest=req.active?.[0]||null;});
  const p2=new Player(ss.p2,()=>`move 1`);
  void p1.start();void p2.start();
  (async()=>{for await(const chunk of ss.omniscient)lines.push(...chunk.split('\\n'));})();
  await ss.omniscient.write(`>start ${JSON.stringify({formatid:'gen9customgame',seed:[1,2,3,4]})}\n>player p1 ${JSON.stringify({name:'p1',team:Teams.pack([team])})}\n>player p2 ${JSON.stringify({name:'p2',team:Teams.pack([foe])})}`);
  await new Promise(resolve=>setTimeout(resolve,260));
  return {lines,secondRequest};
 }
 const cases=[['mega','Charizardite X','|-mega|'],['zmove','Firium Z','|-zpower|'],['dynamax','','|-start|p1a: Charizard|Dynamax'],['terastal','','|-terastallize|']];
 for(const [mechanic,item,event] of cases){const result=await run(mechanic,item);assert.ok(result.lines.some(line=>line.includes(event)),`${mechanic} should execute in crossgen engine`);}
 const locked=await run('mega','Charizardite X');
 assert.equal(locked.secondRequest?.canMegaEvo,undefined,'used Pokemon cannot Mega again');
 assert.equal(locked.secondRequest?.canDynamax,undefined,'used Pokemon cannot Dynamax after Mega');
 assert.equal(locked.secondRequest?.canTerastallize,undefined,'used Pokemon cannot Tera after Mega');
 assert.equal(locked.secondRequest?.canZMove,undefined,'used Pokemon cannot Z after Mega');
 console.log(JSON.stringify({passed:true,engine:'koji-crossgen-v1',mechanics:cases.map(x=>x[0]),perPokemonLockVerified:true}));
})().catch(error=>{console.error(error);process.exitCode=1;});


