(function(){

var WIN=(function(){try{if(window.parent&&window.parent!==window&&window.parent.document&&window.parent.document.body){return window.parent;}}catch(e){}return window;})();
var document=WIN.document;
/* ★★★ 发布新版只需改下面这一块：版本号 + 更新公告 ★★★ */
var PK_VER='6.1.11';
/*PK_NOTICE_BEGIN
v6.1.11 更新：
· 修复进化链里的几处编号错位：啃果虫使用蜜汁苹果现在正确显示为裹蜜虫、再进化为蜜集大蛇，蚊香君携带王者之证连接交换正确显示为蚊香蛙皇，铝钢龙使用复合金属正确显示为铝钢桥龙，丰蜜龙超极巨化改用自己那张图
PK_NOTICE_END*/
var PK_UPDATE_URL='https://raw.githubusercontent.com/xianjiu0926/pkm-hud/main/pkm-hud.js';
function pkVerCompare(a,b){
  function p(v){var m=String(v==null?'':v).match(/^(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?$/);return m?[Number(m[1]),Number(m[2]),Number(m[3]),m[4]||'']:null;}
  var x=p(a),y=p(b);
  if(!x||!y)return 0;
  for(var i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i]?1:-1;}
  if(x[3]===y[3])return 0;
  if(!x[3])return 1;
  if(!y[3])return -1;
  var xs=x[3].split('.'),ys=y[3].split('.');
  for(var j=0;j<Math.max(xs.length,ys.length);j++){
    if(xs[j]===undefined)return -1;
    if(ys[j]===undefined)return 1;
    var xn=/^\d+$/.test(xs[j]),yn=/^\d+$/.test(ys[j]);
    if(xn&&yn){if(Number(xs[j])!==Number(ys[j]))return Number(xs[j])>Number(ys[j])?1:-1;}
    else if(xs[j]!==ys[j])return xs[j]>ys[j]?1:-1;
  }
  return 0;
}
var PK_RUNTIME_DB='pk_hud_runtime_v1';
var PK_RUNTIME_STORE='slots';
var PK_RUNTIME_OPEN_TIMEOUT=6500;
var PK_RUNTIME_TX_TIMEOUT=6500;
var pkDbPromise=null;
function pkSha256Text(text){
  try{
    var c=WIN.crypto||window.crypto;if(!c||!c.subtle)return Promise.resolve('');
    return c.subtle.digest('SHA-256',new TextEncoder().encode(String(text||''))).then(function(d){return Array.prototype.map.call(new Uint8Array(d),function(x){return x.toString(16).padStart(2,'0');}).join('');}).catch(function(){return '';});
  }catch(e){return Promise.resolve('');}
}
function pkWithTimeout(promise,ms,label,onTimeout){
  return new Promise(function(resolve,reject){
    var done=false,t=WIN.setTimeout(function(){if(done)return;done=true;try{if(onTimeout)onTimeout();}catch(e){}reject(new Error(label||'操作超时'));},Math.max(250,Number(ms)||5000));
    Promise.resolve(promise).then(function(v){if(done)return;done=true;WIN.clearTimeout(t);resolve(v);},function(e){if(done)return;done=true;WIN.clearTimeout(t);reject(e);});
  });
}
function pkDbOpen(){
  if(pkDbPromise)return pkDbPromise;
  pkDbPromise=new Promise(function(resolve,reject){
    var done=false,tm=0,req=null;
    function fail(e){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);pkDbPromise=null;reject(e instanceof Error?e:new Error(String(e||'IndexedDB 打开失败')));}
    try{
      var idb=WIN.indexedDB||window.indexedDB;
      if(!idb){fail(new Error('IndexedDB 不可用'));return;}
      tm=WIN.setTimeout(function(){fail(new Error('HUD IndexedDB 打开超时；可能有旧标签页占用数据库'));},PK_RUNTIME_OPEN_TIMEOUT);
      req=idb.open(PK_RUNTIME_DB,1);
      req.onupgradeneeded=function(){try{if(!req.result.objectStoreNames.contains(PK_RUNTIME_STORE))req.result.createObjectStore(PK_RUNTIME_STORE);}catch(e){fail(e);}};
      req.onblocked=function(){fail(new Error('HUD IndexedDB 被其它旧页面阻塞，请关闭旧页面后重试'));};
      req.onsuccess=function(){if(done){try{req.result.close();}catch(e){}return;}done=true;if(tm)WIN.clearTimeout(tm);try{req.result.onversionchange=function(){try{req.result.close();}catch(e){}pkDbPromise=null;};}catch(e){}resolve(req.result);};
      req.onerror=function(){fail(req.error||new Error('IndexedDB 打开失败'));};
    }catch(e){fail(e);}
  });
  return pkDbPromise;
}
function pkSlotRead(key){
  return pkDbOpen().then(function(db){
    return new Promise(function(resolve,reject){
      var done=false,tx=null,tm=0;
      function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?resolve(v):reject(v);}
      try{
        tx=db.transaction(PK_RUNTIME_STORE,'readonly');
        tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('HUD IndexedDB 读取超时'));},PK_RUNTIME_TX_TIMEOUT);
        var r=tx.objectStore(PK_RUNTIME_STORE).get(key);
        r.onsuccess=function(){fin(true,r.result||null);};
        r.onerror=function(){fin(false,r.error||new Error('IndexedDB 读取失败'));};
        tx.onabort=function(){if(!done)fin(false,tx.error||new Error('IndexedDB 读取中止'));};
      }catch(e){fin(false,e);}
    });
  });
}
function pkSlotWrite(entries){
  return pkDbOpen().then(function(db){
    return new Promise(function(resolve,reject){
      var done=false,tx=null,tm=0;
      function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?resolve(v):reject(v);}
      try{
        tx=db.transaction(PK_RUNTIME_STORE,'readwrite');
        tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('HUD IndexedDB 写入超时'));},PK_RUNTIME_TX_TIMEOUT);
        var st=tx.objectStore(PK_RUNTIME_STORE);
        for(var i=0;i<entries.length;i++){if(entries[i][1]===null)st.delete(entries[i][0]);else st.put(entries[i][1],entries[i][0]);}
        tx.oncomplete=function(){fin(true,true);};
        tx.onerror=function(){fin(false,tx.error||new Error('IndexedDB 写入失败'));};
        tx.onabort=function(){if(!done)fin(false,tx.error||new Error('IndexedDB 写入中止'));};
      }catch(e){fin(false,e);}
    });
  });
}
function pkInstallRecord(ver,content){
  return pkSha256Text(content).then(function(contentSha){
    var rec={id:PK_RUNTIME_DB,version:ver,content:content,contentSha:contentSha||'',health:'pending',installedAt:Date.now()};
    return pkDbOpen().then(function(db){
      return new Promise(function(resolve,reject){
        var done=false,tx=null,tm=0;
        function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?resolve(v):reject(v);}
        try{
          tx=db.transaction(PK_RUNTIME_STORE,'readwrite');
          tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('HUD 更新包写入超时'));},PK_RUNTIME_TX_TIMEOUT);
          var st=tx.objectStore(PK_RUNTIME_STORE),r=st.get('active');
          r.onsuccess=function(){try{if(r.result)st.put(r.result,'previous');else st.delete('previous');st.put(rec,'active');}catch(e){fin(false,e);}};
          r.onerror=function(){fin(false,r.error||new Error('读取旧版本失败'));};
          tx.oncomplete=function(){fin(true,true);};
          tx.onerror=function(){fin(false,tx.error||new Error('存储不足，未安装'));};
          tx.onabort=function(){if(!done)fin(false,tx.error||new Error('更新写入中止'));};
        }catch(e){fin(false,e);}
      });
    });
  });
}
function pkRollbackRecord(){
  return pkSlotRead('previous').then(function(prev){return pkSlotWrite([['active',prev||null],['previous',null]]).then(function(){return prev?prev.version:'内置版';});});
}
function pkMarkHealthy(ver){
  return pkSlotRead('active').then(function(a){if(!a||a.version!==ver)return false;a.health='healthy';a.healthyAt=Date.now();return pkSlotWrite([['active',a]]).then(function(){return true;});});
}
function pkRollbackPending(ver){
  return pkSlotRead('active').then(function(a){if(!a||a.version!==ver||a.health==='healthy')return false;return pkRollbackRecord().then(function(){return true;});});
}
async function pkValidRecord(r){
  if(!(r&&r.id===PK_RUNTIME_DB&&typeof r.content==='string'&&r.content.indexOf('PK_VER')>=0&&r.content.indexOf('pkm-hud-btn')>=0))return false;
  if(r.contentSha){var h=await pkSha256Text(r.content);if(!h||h!==String(r.contentSha))return false;}
  try{new Function(r.content);}catch(e){return false;}
  return true;
}
function runPkmHud(boot){

var HUD_SCOPE_KEY='__pkmHudScope_v180';
try{var __oldScope=WIN[HUD_SCOPE_KEY];if(__oldScope&&typeof __oldScope.destroy==='function')__oldScope.destroy();}catch(e){}
function createHudScope(){
  var timers=new Set(),intervals=new Set(),cleanups=[],observers=new Set(),controllers=new Set(),dead=false;
  return {
    setTimeout:function(fn,ms){if(dead)return 0;var args=[].slice.call(arguments,2),id=WIN.setTimeout(function(){timers.delete(id);if(!dead)try{fn.apply(null,args);}catch(e){hudDiagError('timer',e);}},ms);timers.add(id);return id;},
    clearTimeout:function(id){try{WIN.clearTimeout(id);}catch(e){}timers.delete(id);},
    setInterval:function(fn,ms){if(dead)return 0;var args=[].slice.call(arguments,2),id=WIN.setInterval(function(){if(!dead)try{fn.apply(null,args);}catch(e){hudDiagError('interval',e);}},ms);intervals.add(id);return id;},
    clearInterval:function(id){try{WIN.clearInterval(id);}catch(e){}intervals.delete(id);},
    listen:function(target,type,fn,opt){if(!target||typeof target.addEventListener!=='function')return fn;target.addEventListener(type,fn,opt);cleanups.push(function(){try{target.removeEventListener(type,fn,opt);}catch(e){}});return fn;},
    emitter:function(src,type,fn){if(!src||typeof src.on!=='function')return fn;try{src.on(type,fn);cleanups.push(function(){try{if(typeof src.off==='function')src.off(type,fn);else if(typeof src.removeListener==='function')src.removeListener(type,fn);else if(typeof src.removeEventListener==='function')src.removeEventListener(type,fn);}catch(e){}});}catch(e){hudDiagError('eventSource bind',e);}return fn;},
    observe:function(ob){if(ob)observers.add(ob);return ob;},
    controller:function(c){if(c)controllers.add(c);return c;},
    uncontroller:function(c){controllers.delete(c);},
    cleanup:function(fn){if(typeof fn==='function')cleanups.push(fn);},
    destroy:function(){if(dead)return;dead=true;timers.forEach(function(id){try{WIN.clearTimeout(id);}catch(e){}});intervals.forEach(function(id){try{WIN.clearInterval(id);}catch(e){}});observers.forEach(function(o){try{o.disconnect();}catch(e){}});controllers.forEach(function(c){try{c.abort();}catch(e){}});for(var i=cleanups.length-1;i>=0;i--)try{cleanups[i]();}catch(e){}timers.clear();intervals.clear();observers.clear();controllers.clear();cleanups.length=0;},
    get destroyed(){return dead;},get timerCount(){return timers.size;},get intervalCount(){return intervals.size;},get observerCount(){return observers.size;},get controllerCount(){return controllers.size;}
  };
}
var hudDiag={startedAt:Date.now(),errors:[],external:[],events:[],counters:Object.create(null),activeRequests:0,maxActiveRequests:0};
function hudDiagInc(k,n){hudDiag.counters[k]=(Number(hudDiag.counters[k])||0)+(n==null?1:Number(n)||0);return hudDiag.counters[k];}
function hudDiagEvent(type,detail){hudDiag.events.push({at:Date.now(),type:String(type||'event'),detail:String(detail||'').slice(0,600)});if(hudDiag.events.length>60)hudDiag.events.splice(0,hudDiag.events.length-60);}
function hudDiagError(area,e){var row={at:Date.now(),area:String(area||'unknown'),name:String(e&&e.name||'Error'),message:String(e&&e.message||e||'').slice(0,900)};hudDiag.errors.push(row);if(hudDiag.errors.length>60)hudDiag.errors.splice(0,hudDiag.errors.length-60);hudDiagInc('errors');return row;}
function hudDiagExternal(area,msg){var row={at:Date.now(),area:String(area||'external'),name:'外部脚本',message:String(msg||'').slice(0,300)};hudDiag.external.push(row);if(hudDiag.external.length>20)hudDiag.external.splice(0,hudDiag.external.length-20);hudDiagInc('externalErrors');return row;}
function hudIsOpaqueError(m,ev){var t=String(m||'').trim();if(/^script error\.?$/i.test(t))return true;return !!(ev&&!ev.filename&&!Number(ev.lineno)&&/^script error/i.test(t));}
var hudScope=createHudScope();
try{WIN[HUD_SCOPE_KEY]=hudScope;}catch(e){}
hudScope.cleanup(function(){try{if(WIN[HUD_SCOPE_KEY]===hudScope)delete WIN[HUD_SCOPE_KEY];}catch(e){}});
function hudNewAbortController(){
  try{var C=WIN.AbortController||(typeof AbortController!=='undefined'?AbortController:null);if(C)return new C();}catch(e){}
  return {signal:null,abort:function(){}};
}
var PKM_REPO_RAW='https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/';
var PKM_DATA_BASE=PKM_REPO_RAW;
var PKM_REPO_MIRROR='https://cdn.jsdelivr.net/gh/xianjiu0926/Pokemon@main/';
function pkmRepoFirst(u){return u;}
function pkmRepoMirror(u){if(typeof u!=='string')return null;if(u.indexOf(PKM_REPO_RAW)===0)return PKM_REPO_MIRROR+u.slice(PKM_REPO_RAW.length);if(u.indexOf(PKM_REPO_MIRROR)===0)return PKM_REPO_RAW+u.slice(PKM_REPO_MIRROR.length);return null;}
function hudFetch(url,opt){
  var baseOpt=opt&&typeof opt==='object'?Object.assign({},opt):{};
  var firstUrl=pkmRepoFirst(url);
  var secondUrl=pkmRepoMirror(firstUrl);
  function once(u){
    var o=Object.assign({},baseOpt);
    if(o.cache===undefined)o.cache='no-store';
    var timeout=Math.max(1000,Math.min(120000,Number(o.timeout)||30000)),outerSignal=o.signal;delete o.timeout;
    var ctl=hudScope.controller(hudNewAbortController()),done=false,tm=0,timedOut=false;
    if(outerSignal){if(outerSignal.aborted){try{ctl.abort();}catch(e){}}else try{outerSignal.addEventListener('abort',function(){try{ctl.abort();}catch(e){}},{once:true});}catch(e){}}
    if(ctl.signal)o.signal=ctl.signal;else delete o.signal;
    hudDiagInc('fetch');hudDiag.activeRequests++;hudDiag.maxActiveRequests=Math.max(hudDiag.maxActiveRequests,hudDiag.activeRequests);
    var req=WIN.fetch(u,o);
    var guarded;if(ctl.signal){tm=WIN.setTimeout(function(){if(done)return;timedOut=true;try{ctl.abort();}catch(e){}},timeout);guarded=req;}
    else{guarded=Promise.race([req,new Promise(function(_,rej){tm=WIN.setTimeout(function(){if(done)return;timedOut=true;var e=new Error('请求超时');e.name='TimeoutError';rej(e);},timeout);})]);}
    return guarded.catch(function(e){if(timedOut&&e&&e.name==='AbortError'){try{e.message='请求超时';}catch(_){} }hudDiagError('fetch '+String(u).slice(0,180),e);throw e;}).finally(function(){done=true;if(tm)WIN.clearTimeout(tm);hudScope.uncontroller(ctl);hudDiag.activeRequests=Math.max(0,hudDiag.activeRequests-1);});
  }
  var first=once(firstUrl);
  if(!secondUrl)return first;
  return first.then(function(r){return (r&&r.ok)?r:once(secondUrl);},function(){return once(secondUrl);});
}


var HUD_CACHE_DB='pk_hud_cache_v2',HUD_CACHE_STORE='kv',HUD_CACHE_TTL=90*24*60*60*1000,HUD_CACHE_MAX_ENTRIES=2500,hudCacheDbP=null,hudCacheMem=Object.create(null),hudCacheReady=false,hudCacheLastTouch=Object.create(null);
function hudIsCacheKey(k){k=String(k||'');return /^(?:pk_sprite_|pk_icon_|pk_slug_|pk_ndex_|pk_dexthumb_|pk_mv_|pk_pm_|pk_ab_|pk_fid_|pk_item_|pk_itemimg_|pk_ps_|pk_psf_|pk_gh_)/.test(k)||['pk_dexlist','pk_itemlist','pk_abilist'].indexOf(k)>=0;}
function hudCacheDb(){if(hudCacheDbP)return hudCacheDbP;hudCacheDbP=new Promise(function(res,rej){try{var idb=WIN.indexedDB||window.indexedDB;if(!idb)throw new Error('IndexedDB 不可用');var rq=idb.open(HUD_CACHE_DB,1),done=false,tm=WIN.setTimeout(function(){if(done)return;done=true;hudCacheDbP=null;rej(new Error('HUD cache IndexedDB 打开超时'));},5000);rq.onupgradeneeded=function(){if(!rq.result.objectStoreNames.contains(HUD_CACHE_STORE))rq.result.createObjectStore(HUD_CACHE_STORE,{keyPath:'k'});};rq.onblocked=function(){if(done)return;done=true;WIN.clearTimeout(tm);hudCacheDbP=null;rej(new Error('HUD cache IndexedDB 被阻塞'));};rq.onsuccess=function(){if(done){try{rq.result.close();}catch(e){}return;}done=true;WIN.clearTimeout(tm);var db=rq.result;db.onversionchange=function(){try{db.close();}catch(e){}hudCacheDbP=null;};res(db);};rq.onerror=function(){if(done)return;done=true;WIN.clearTimeout(tm);hudCacheDbP=null;rej(rq.error||new Error('HUD cache IndexedDB 打开失败'));};}catch(e){hudCacheDbP=null;rej(e);}});return hudCacheDbP;}
function hudCacheEvictIfNeeded(){var ks=Object.keys(hudCacheMem);if(ks.length<=HUD_CACHE_MAX_ENTRIES+200)return;ks.sort(function(a,b){return Number(hudCacheLastTouch[a]||0)-Number(hudCacheLastTouch[b]||0);});var drop=ks.slice(0,ks.length-HUD_CACHE_MAX_ENTRIES);if(drop.length)hudCacheDeleteKeys(drop);}
function hudCachePut(k,v){var now=Date.now();hudCacheMem[k]=v;hudCacheLastTouch[k]=now;hudCacheEvictIfNeeded();return hudCacheDb().then(function(db){return new Promise(function(res,rej){var tx=db.transaction(HUD_CACHE_STORE,'readwrite');tx.objectStore(HUD_CACHE_STORE).put({k:k,v:v,t:now});var tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}rej(new Error('cache 写入超时'));},5000);tx.oncomplete=function(){WIN.clearTimeout(tm);res(true);};tx.onerror=tx.onabort=function(){WIN.clearTimeout(tm);rej(tx.error||new Error('cache 写入失败'));};});}).catch(function(e){hudDiagError('cache put',e);return false;});}
function hudCacheTouch(k){var now=Date.now(),last=Number(hudCacheLastTouch[k]||0);if(!Object.prototype.hasOwnProperty.call(hudCacheMem,k)||now-last<6*60*60*1000)return;hudCacheLastTouch[k]=now;hudCachePut(k,hudCacheMem[k]);}
function hudCachePutMany(rows){rows=(rows||[]).filter(function(r){return r&&r.length>=2&&r[0]!=null;});if(!rows.length)return Promise.resolve(true);var now=Date.now();rows.forEach(function(r){hudCacheMem[r[0]]=r[1];hudCacheLastTouch[r[0]]=now;});return hudCacheDb().then(function(db){return new Promise(function(res,rej){var tx=null,done=false,tm=0;function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?res(v):rej(v);}try{tx=db.transaction(HUD_CACHE_STORE,'readwrite');var st=tx.objectStore(HUD_CACHE_STORE);rows.forEach(function(r){st.put({k:r[0],v:r[1],t:now});});tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('cache 批量写入超时'));},8000);tx.oncomplete=function(){fin(true,true);};tx.onerror=function(){fin(false,tx.error||new Error('cache 批量写入失败'));};tx.onabort=function(){if(!done)fin(false,tx.error||new Error('cache 批量写入中止'));};}catch(e){fin(false,e);}});}).catch(function(e){hudDiagError('cache putMany',e);return false;});}
function hudCacheDeleteKeys(keys){keys=(keys||[]).filter(Boolean);keys.forEach(function(k){delete hudCacheMem[k];delete hudCacheLastTouch[k];});if(!keys.length)return Promise.resolve(true);return hudCacheDb().then(function(db){return new Promise(function(res,rej){var tx=null,done=false,tm=0;function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?res(v):rej(v);}try{tx=db.transaction(HUD_CACHE_STORE,'readwrite');var st=tx.objectStore(HUD_CACHE_STORE);keys.forEach(function(k){st.delete(k);});tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('cache delete timeout'));},5000);tx.oncomplete=function(){fin(true,true);};tx.onerror=function(){fin(false,tx.error||new Error('cache delete failed'));};tx.onabort=function(){if(!done)fin(false,tx.error||new Error('cache delete aborted'));};}catch(e){fin(false,e);}});}).catch(function(e){hudDiagError('cache delete',e);return false;});}
function hudCacheDeletePrefixes(prefixes){
  prefixes=prefixes||[];Object.keys(hudCacheMem).forEach(function(k){if(prefixes.some(function(p){return k.indexOf(p)===0;})){delete hudCacheMem[k];delete hudCacheLastTouch[k];}});
  return hudCacheDb().then(function(db){return new Promise(function(res,rej){var tx=null,done=false,tm=0;function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?res(v):rej(v);}try{tx=db.transaction(HUD_CACHE_STORE,'readwrite');var st=tx.objectStore(HUD_CACHE_STORE),rq=st.openCursor();tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('cache clear timeout'));},6000);rq.onsuccess=function(){var c=rq.result;if(!c)return;var k=String(c.key||'');if(prefixes.some(function(p){return k.indexOf(p)===0;}))c.delete();c.continue();};rq.onerror=function(){fin(false,rq.error||new Error('cache clear failed'));};tx.oncomplete=function(){fin(true,true);};tx.onerror=function(){fin(false,tx.error||new Error('cache clear tx failed'));};tx.onabort=function(){if(!done)fin(false,tx.error||new Error('cache clear aborted'));};}catch(e){fin(false,e);}});}).catch(function(e){hudDiagError('cache clear',e);return false;});
}

var hudCacheInitPromise=null;
function hudCacheInit(){
  if(hudCacheInitPromise)return hudCacheInitPromise;
  
  try{
    var legacy=[],dropThumbs=[];
    for(var i=0;i<localStorage.length;i++){
      var k=localStorage.key(i);if(!hudIsCacheKey(k))continue;
      if(k.indexOf('pk_dexthumb_')===0){dropThumbs.push(k);continue;}
      var raw=localStorage.getItem(k),v=raw;try{v=JSON.parse(raw);}catch(e){}
      hudCacheMem[k]=v;legacy.push([k,v]);
    }
    dropThumbs.forEach(function(dk){try{localStorage.removeItem(dk);}catch(e){}});
    if(legacy.length)hudCachePutMany(legacy).then(function(ok){if(ok)legacy.forEach(function(x){try{localStorage.removeItem(x[0]);}catch(e){}});});
  }catch(e){hudDiagError('cache legacy migrate',e);}
  hudCacheInitPromise=hudCacheDb().then(function(db){return new Promise(function(res,rej){
    var tx=null,done=false,tm=0;
    function fin(ok,v){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);ok?res(v):rej(v);}
    try{
      tx=db.transaction(HUD_CACHE_STORE,'readonly');var rq=tx.objectStore(HUD_CACHE_STORE).getAll();
      tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}fin(false,new Error('HUD cache 预加载超时'));},5000);
      rq.onsuccess=function(){var rows=(rq.result||[]),now=Date.now(),remove=[];rows.sort(function(a,b){return Number(b&&b.t||0)-Number(a&&a.t||0);});var kept=0;rows.forEach(function(r){if(!r||r.k==null)return;var t=Number(r.t||now),expired=(now-t)>HUD_CACHE_TTL;if(String(r.k).indexOf('pk_dexthumb_')===0||expired||kept>=HUD_CACHE_MAX_ENTRIES){remove.push(String(r.k));return;}kept++;hudCacheLastTouch[r.k]=t;if(hudCacheMem[r.k]===undefined)hudCacheMem[r.k]=r.v;});hudCacheReady=true;hudDiagInc('cachePruned',remove.length);fin(true,true);if(remove.length)hudScope.setTimeout(function(){hudCacheDeleteKeys(remove);},0);};
      rq.onerror=function(){fin(false,rq.error||new Error('HUD cache 预加载失败'));};
      tx.onabort=function(){if(!done)fin(false,tx.error||new Error('HUD cache 预加载中止'));};
    }catch(e){fin(false,e);}
  });}).catch(function(e){hudDiagError('cache preload',e);return false;});
  return hudCacheInitPromise;
}
hudCacheInitPromise=hudCacheInit();
hudScope.cleanup(function(){try{var q=hudCacheDbP;if(q&&typeof q.then==='function')q.then(function(db){try{db.close();}catch(e){}}).catch(function(){});}catch(e){}hudCacheDbP=null;});


var HUD_DIY_ASSET_DB='pk_diy_assets_v1',HUD_DIY_ASSET_STORE='assets',HUD_DIY_SCHEME='pkidb://',hudDiyAssetDbP=null,hudDiyBlobByRef=Object.create(null),hudDiyRefByBlob=Object.create(null),hudDiyResolvePending=Object.create(null),hudVisualRefreshTimer=0;
function hudDiyAssetDb(){if(hudDiyAssetDbP)return hudDiyAssetDbP;hudDiyAssetDbP=new Promise(function(res,rej){try{var idb=WIN.indexedDB||window.indexedDB;if(!idb)throw new Error('IndexedDB 不可用');var rq=idb.open(HUD_DIY_ASSET_DB,1),done=false,tm=WIN.setTimeout(function(){if(done)return;done=true;hudDiyAssetDbP=null;rej(new Error('DIY 图片库打开超时'));},6000);rq.onupgradeneeded=function(){if(!rq.result.objectStoreNames.contains(HUD_DIY_ASSET_STORE)){var st=rq.result.createObjectStore(HUD_DIY_ASSET_STORE,{keyPath:'id'});try{st.createIndex('created_at','created_at',{unique:false});}catch(e){}}};rq.onblocked=function(){if(done)return;done=true;WIN.clearTimeout(tm);hudDiyAssetDbP=null;rej(new Error('DIY 图片库被阻塞'));};rq.onsuccess=function(){if(done){try{rq.result.close();}catch(e){}return;}done=true;WIN.clearTimeout(tm);var db=rq.result;db.onversionchange=function(){try{db.close();}catch(e){}hudDiyAssetDbP=null;};res(db);};rq.onerror=function(){if(done)return;done=true;WIN.clearTimeout(tm);hudDiyAssetDbP=null;rej(rq.error||new Error('DIY 图片库打开失败'));};}catch(e){hudDiyAssetDbP=null;rej(e);}});return hudDiyAssetDbP;}
function hudBlobHash(blob){try{var c=WIN.crypto||crypto;if(!c||!c.subtle)return Promise.resolve('asset_'+Date.now()+'_'+Math.random().toString(36).slice(2));return blob.arrayBuffer().then(function(ab){return c.subtle.digest('SHA-256',ab);}).then(function(d){return 'sha256_'+Array.prototype.slice.call(new Uint8Array(d),0,16).map(function(x){return x.toString(16).padStart(2,'0');}).join('');});}catch(e){return Promise.resolve('asset_'+Date.now()+'_'+Math.random().toString(36).slice(2));}}
function hudDataUrlBlob(v){var m=String(v||'').match(/^data:(image\/[^;,]+);base64,(.*)$/s);if(!m)throw new Error('不是图片 DataURL');var bin=atob(m[2].replace(/\s+/g,'')),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:m[1]||'image/png'});}
function hudDiyAssetStoreBlob(blob){if(!blob||!/^image\//i.test(String(blob.type||'')))return Promise.reject(new Error('仅支持图片'));return hudBlobHash(blob).then(function(id){return hudDiyAssetDb().then(function(db){return new Promise(function(res,rej){var tx=db.transaction(HUD_DIY_ASSET_STORE,'readwrite');tx.objectStore(HUD_DIY_ASSET_STORE).put({id:id,blob:blob,type:blob.type||'image/png',size:Number(blob.size||0),created_at:Date.now()});var tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}rej(new Error('DIY 图片写入超时'));},7000);tx.oncomplete=function(){WIN.clearTimeout(tm);var ref=HUD_DIY_SCHEME+id;try{if(!hudDiyBlobByRef[ref]){var u=URL.createObjectURL(blob);hudDiyBlobByRef[ref]=u;hudDiyRefByBlob[u]=ref;}}catch(e){}res(ref);};tx.onerror=tx.onabort=function(){WIN.clearTimeout(tm);rej(tx.error||new Error('DIY 图片写入失败'));};});});});}
function hudDiyAssetGet(ref){var id=String(ref||'').indexOf(HUD_DIY_SCHEME)===0?String(ref).slice(HUD_DIY_SCHEME.length):'';if(!id)return Promise.resolve(null);return hudDiyAssetDb().then(function(db){return new Promise(function(res,rej){var tx=db.transaction(HUD_DIY_ASSET_STORE,'readonly'),rq=tx.objectStore(HUD_DIY_ASSET_STORE).get(id);var tm=WIN.setTimeout(function(){try{tx.abort();}catch(e){}rej(new Error('DIY 图片读取超时'));},6000);rq.onsuccess=function(){WIN.clearTimeout(tm);res(rq.result||null);};rq.onerror=function(){WIN.clearTimeout(tm);rej(rq.error||new Error('DIY 图片读取失败'));};});});}
function hudHydrateDiyDomOnly(){
  try{hudResolvePkidbImages(document);}catch(e){hudDiagError('DIY hydrate document',e);}
  try{if(overlay)hudResolvePkidbImages(overlay);}catch(e){hudDiagError('DIY hydrate overlay',e);}
  try{if(pageOverlay)hudResolvePkidbImages(pageOverlay);}catch(e){hudDiagError('DIY hydrate page',e);}
  hudDiagInc('diyDomHydrates');
  return true;
}
function hudScheduleVisualRefresh(){
  if(hudVisualRefreshTimer)return;
  hudVisualRefreshTimer=hudScope.setTimeout(function(){
    hudVisualRefreshTimer=0;
    // pkidb:// -> blob: is a view-layer hydration only. Do not rebuild the HUD here:
    // rebuilding creates a new refresh button and can feed legacy external .click() bridges.
    hudHydrateDiyDomOnly();
  },80);
}
function hudDiyAssetResolve(ref){ref=String(ref||'');if(ref.indexOf(HUD_DIY_SCHEME)!==0)return Promise.resolve(ref);if(hudDiyBlobByRef[ref])return Promise.resolve(hudDiyBlobByRef[ref]);if(hudDiyResolvePending[ref])return hudDiyResolvePending[ref];hudDiyResolvePending[ref]=hudDiyAssetGet(ref).then(function(rec){if(!rec||!rec.blob)return '';var u=URL.createObjectURL(rec.blob);hudDiyBlobByRef[ref]=u;hudDiyRefByBlob[u]=ref;hudScheduleVisualRefresh();return u;}).catch(function(e){hudDiagError('DIY asset resolve',e);return '';}).finally(function(){delete hudDiyResolvePending[ref];});return hudDiyResolvePending[ref];}
function hudDiyAssetResolveSync(ref){ref=String(ref||'');if(ref.indexOf(HUD_DIY_SCHEME)!==0)return ref;if(hudDiyBlobByRef[ref])return hudDiyBlobByRef[ref];hudDiyAssetResolve(ref);return '';}

function hudDiyAssetCanonicalRef(value){
  var v=String(value||'').trim();
  if(!v)return '';
  if(v.indexOf(HUD_DIY_SCHEME)===0)return v;
  if(/^blob:/i.test(v)&&hudDiyRefByBlob[v])return String(hudDiyRefByBlob[v]||'');
  return v;
}
async function hudDiyAssetPersistValue(value){
  var v=hudDiyAssetCanonicalRef(value);if(!v)return '';
  if(v.indexOf(HUD_DIY_SCHEME)===0){
    var rec=await hudDiyAssetGet(v);
    if(!rec||!rec.blob)throw new Error('HUD 本地图片引用已丢失');
    return v;
  }
  if(/^data:image\//i.test(v))return await hudDiyAssetStoreBlob(hudDataUrlBlob(v));
  if(/^blob:/i.test(v)){
    var known=hudDiyRefByBlob[v];
    if(known){
      var knownRec=await hudDiyAssetGet(known);
      if(knownRec&&knownRec.blob)return known;
    }
    
    var wins=[];
    try{wins.push(window);}catch(e){}
    try{if(WIN&&wins.indexOf(WIN)<0)wins.push(WIN);}catch(e){}
    var last=null;
    for(var i=0;i<wins.length;i++){
      var w=wins[i];
      try{
        if(!w||typeof w.fetch!=='function')continue;
        var r=await w.fetch(v,{credentials:'omit',referrerPolicy:'no-referrer'});
        if(!r.ok)throw new Error('HTTP '+r.status);
        var b=await r.blob();
        if(!/^image\//i.test(String(b.type||'')))throw new Error('blob 不是图片');
        return await hudDiyAssetStoreBlob(b);
      }catch(e){last=e;}
    }
    throw last||new Error('HUD blob 已失效');
  }
  
  return v;
}
function hudDiyAssetToDataUrl(ref){ref=String(ref||'');if(/^data:image\//i.test(ref))return Promise.resolve(ref);if(ref.indexOf(HUD_DIY_SCHEME)!==0)return Promise.resolve(ref);return hudDiyAssetGet(ref).then(function(rec){if(!rec||!rec.blob)throw new Error('本地 DIY 图片引用已丢失');return new Promise(function(res,rej){var rd=new FileReader();rd.onload=function(){res(String(rd.result||''));};rd.onerror=function(){rej(new Error('DIY 图片读取失败'));};rd.readAsDataURL(rec.blob);});});}
function hudDiyImgAttrs(ref){ref=String(ref||'').trim();if(ref.indexOf(HUD_DIY_SCHEME)===0){var u=hudDiyAssetResolveSync(ref);return (u?'src="'+esc(u)+'" ':'src="" ')+'data-pkidb="'+esc(ref)+'"';}return 'src="'+esc(ref)+'"';}
function hudDiyImgTag(ref,extra){ref=String(ref||'').trim();extra=extra||'';if(ref.indexOf(HUD_DIY_SCHEME)===0){var u=hudDiyAssetResolveSync(ref);if(u)return '<img src="'+esc(u)+'" '+extra+'>';return '<img data-pkidb="'+esc(ref)+'" '+extra+'>';}return '<img src="'+esc(ref)+'" '+extra+'>';}
function hudResolvePkidbImages(root){try{var list=(root||document).querySelectorAll('img[data-pkidb]');for(var i=0;i<list.length;i++)(function(el){var ref=el.getAttribute('data-pkidb');hudDiyAssetResolve(ref).then(function(u){if(u&&el&&el.isConnected)el.src=u;});})(list[i]);}catch(e){hudDiagError('DIY hydrate DOM',e);}}
hudScope.cleanup(function(){try{var q=hudDiyAssetDbP;if(q&&typeof q.then==='function')q.then(function(db){try{db.close();}catch(e){}}).catch(function(){});}catch(e){}hudDiyAssetDbP=null;Object.keys(hudDiyBlobByRef).forEach(function(r){try{URL.revokeObjectURL(hudDiyBlobByRef[r]);}catch(e){}});hudDiyBlobByRef={};hudDiyRefByBlob={};});
var css='#pkm-hud-win,#pkm-hud-inline{--frame:#7d95b5;--text:#c6d1e4;--dim:#8ba0b8;--hp:#32CD32;--male:#00BFFF;--female:#FF4500}'+
':where(#pkm-hud-win,#pkm-hud-inline) *{box-sizing:border-box;margin:0;padding:0}:where(#pkm-hud-btn){box-sizing:border-box}'+
'#pkm-hud-win,#pkm-hud-inline{font-family:"Segoe UI","Helvetica Neue","PingFang SC","Microsoft YaHei",monospace;color:var(--text)}'+
'.hud{--hud-pad:clamp(10px,3vw,14px);max-width:600px;margin:16px auto;padding:var(--hud-pad);border-radius:10px;position:relative;background-color:#0f1626;box-shadow:0 8px 24px rgba(0,0,0,.6);display:flex;flex-direction:column;overflow:hidden}'+
'.hud::before{content:"";position:absolute;top:0;left:0;right:0;bottom:0;border-radius:inherit;z-index:0;pointer-events:none;background-image:repeating-linear-gradient(0deg,rgba(150,180,220,.14) 0 2px,transparent 2px 10px,rgba(255,255,255,.05) 10px 11px,transparent 11px 20px,rgba(255,255,255,.05) 20px 21px,transparent 21px 30px,rgba(255,255,255,.05) 30px 31px,transparent 31px 40px,rgba(255,255,255,.05) 40px 41px,transparent 41px 50px),repeating-linear-gradient(90deg,rgba(150,180,220,.14) 0 2px,transparent 2px 10px,rgba(255,255,255,.05) 10px 11px,transparent 11px 20px,rgba(255,255,255,.05) 20px 21px,transparent 21px 30px,rgba(255,255,255,.05) 30px 31px,transparent 31px 40px,rgba(255,255,255,.05) 40px 41px,transparent 41px 50px)}'+
'.hud-inner{position:relative;z-index:1;flex:0 0 auto;height:560px;overflow:hidden}'+'@media(max-width:430px){.hud-inner{height:470px}}'+
'.tab-panel{display:none;height:100%;max-height:none;overflow-y:auto;overflow-x:hidden;padding-right:4px;overscroll-behavior:contain;-webkit-overscroll-behavior:contain}'+
'.tab-panel.active{display:block}'+
'.tab-panel::-webkit-scrollbar{width:5px}'+
'.tab-panel::-webkit-scrollbar-thumb{background:rgba(170,204,255,.4);border-radius:3px}'+
'.tab-bar{position:relative;z-index:2;flex:0 0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}'+
'.tab-btn{padding:6px 0;font-family:inherit;font-size:.78rem;font-weight:800;text-align:center;border:1px solid var(--frame);background:rgba(170,204,255,.12);color:var(--text);border-radius:4px;cursor:pointer}'+
'.tab-btn.active{background:rgba(43,74,111,.8);color:#fff}'+
'.menu-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:clamp(8px,2vw,12px)}'+
'.menu-item{position:relative;background:rgba(43,74,111,.35);border:1px solid var(--frame);border-radius:0;cursor:pointer;transition:background .15s,transform .08s}'+
'.menu-item:hover{background:rgba(170,204,255,.10)}'+
'.menu-item:active{transform:translateY(2px)}'+
'.menu-item-inner{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:10px 6px;min-height:60px}'+
'.menu-icon-wrap{display:flex;align-items:center;justify-content:center;height:30px}'+
'.menu-icon{width:30px;height:30px;object-fit:contain;image-rendering:pixelated}'+
'.menu-emoji{font-size:1.35rem;line-height:1}'+
'.menu-label{font-size:.78rem;font-weight:800;color:var(--text);text-shadow:1px 1px 0 #000}'+
'.menu-badge{display:inline-block;margin-left:4px;padding:0 4px;border-radius:8px;background:#e05050;color:#fff;font-size:.6rem;font-weight:800;line-height:14px;vertical-align:top}'+
'.card-bg-svg{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}'+
'.page-overlay{position:absolute;inset:0;background:rgba(10,16,30,.45);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);display:none;align-items:center;justify-content:center;z-index:500;padding:12px}'+
'.page-overlay.open{display:flex}'+
'.page{position:relative;width:100%;max-width:600px;max-height:100%;overflow-y:auto;background-color:#0f1626;border:2px solid var(--frame);border-radius:10px;box-shadow:0 0 14px rgba(170,204,255,.5)}'+
'.page-overlay.popout{position:fixed;inset:0;z-index:2147483601;padding:10px;align-items:center;align-items:safe center;justify-content:center}'+
'.page-overlay.popout.map-focus{z-index:2147483647;background:radial-gradient(circle at 50% 46%,rgba(19,35,58,.20) 0,rgba(7,12,24,.64) 58%,rgba(4,8,18,.78) 100%);backdrop-filter:blur(12px) saturate(.74) brightness(.66);-webkit-backdrop-filter:blur(12px) saturate(.74) brightness(.66);isolation:isolate;overscroll-behavior:contain}'+
'.page-overlay.popout.map-focus:before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(12,22,38,.10),rgba(3,7,16,.22));z-index:0}'+
'.page-overlay.popout.map-focus .page{position:relative;z-index:1;filter:none;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 18px 60px rgba(0,0,0,.58),0 0 0 1px rgba(124,196,248,.10)}'+
'.hud.page-child-open>:not(.page-overlay),.hud.modal-child-open>:not(.overlay){pointer-events:none!important}'+
'.page-overlay.popout .page{box-sizing:border-box;max-width:min(94vw,900px);max-height:86vh;overflow:hidden}'+
'.page-overlay.popout .page-body{max-height:calc(86vh - 44px);overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}'+
'.page-overlay.popout .page::before{background-image:none}'+
'.page::before{content:"";position:absolute;top:0;left:0;right:0;bottom:0;border-radius:8px;z-index:0;pointer-events:none;background-image:repeating-linear-gradient(0deg,rgba(150,180,220,.14) 0 2px,transparent 2px 10px,rgba(255,255,255,.05) 10px 11px,transparent 11px 20px,rgba(255,255,255,.05) 20px 21px,transparent 21px 30px,rgba(255,255,255,.05) 30px 31px,transparent 31px 40px,rgba(255,255,255,.05) 40px 41px,transparent 41px 50px),repeating-linear-gradient(90deg,rgba(150,180,220,.14) 0 2px,transparent 2px 10px,rgba(255,255,255,.05) 10px 11px,transparent 11px 20px,rgba(255,255,255,.05) 20px 21px,transparent 21px 30px,rgba(255,255,255,.05) 30px 31px,transparent 31px 40px,rgba(255,255,255,.05) 40px 41px,transparent 41px 50px)}'+
'.page-head{position:relative;z-index:2;display:flex;align-items:center;justify-content:flex-end;padding:4px 10px;border-bottom:1px solid rgba(170,204,255,.3);background:rgba(43,74,111,.7);position:sticky;top:0}'+
'.page-close{background:none;border:none;color:var(--text);font-size:1.3rem;cursor:pointer;opacity:.8}'+
'.page-close:hover{opacity:1}'+
'.page-body{position:relative;z-index:1;padding:14px}'+
'.grid{display:flex;gap:clamp(6px,2vw,12px);align-items:flex-start}'+
'.col{flex:1 1 0;display:flex;flex-direction:column;gap:clamp(8px,2vw,12px);min-width:0}'+
'.col+.col{margin-top:clamp(8px,3.5vw,18px)}'+
'.card-frame,.empty-frame{position:relative;background:transparent;filter:drop-shadow(0 0 6px rgba(125,149,181,.15))}'+
'.card-frame{cursor:pointer;transition:transform .12s ease,filter .12s ease}'+
'.card-frame:hover{transform:translateY(-2px);filter:drop-shadow(0 0 10px rgba(125,149,181,.3))}'+
'.empty-frame{filter:none}'+
'.card-inner,.empty-inner{position:relative;z-index:1;min-height:clamp(52px,13.5vw,68px)}'+
'.card-inner{display:flex;flex-direction:column;gap:clamp(2px,.6vw,4px);padding:clamp(4px,1vw,6px) clamp(10px,2.2vw,14px)}'+
'.empty-inner{display:flex;align-items:center;justify-content:center}'+
'.empty-txt{color:var(--dim);font-size:clamp(.68rem,2.6vw,.78rem);letter-spacing:2px;opacity:.7}'+
'.pk-top{display:flex;align-items:center;gap:clamp(5px,1.5vw,8px);flex:1;min-height:0}'+
'.pk-side{display:flex;flex-direction:column;align-items:flex-start;flex-shrink:0;padding:0}'+
'.pk-img{width:clamp(26px,8vw,34px);height:clamp(26px,8vw,34px);background-size:contain;background-repeat:no-repeat;background-position:center;image-rendering:pixelated;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}'+
'.pk-img.no-img{display:flex;align-items:center;justify-content:center;color:var(--dim);font-size:1rem;filter:none}'+
'.pk-img.fainted{filter:grayscale(1) brightness(.6) drop-shadow(0 2px 3px rgba(0,0,0,.5))}'+
'.pk-info{flex:1;display:flex;flex-direction:column;justify-content:center;gap:clamp(1px,.4vw,2px);min-width:0}'+
'.name-row{display:flex;justify-content:space-between;align-items:center;gap:6px}'+
'.pk-name{font-weight:800;font-size:clamp(.74rem,2.8vw,.88rem);color:var(--text);text-shadow:1px 1px 0 #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.shiny{color:#ffe066;text-shadow:0 0 4px rgba(255,224,102,.8);margin-left:3px}'+
'.gender-sym{font-weight:800;font-size:clamp(.85rem,3vw,.95rem);line-height:1;flex-shrink:0}'+
'.gender-sym.m{color:var(--male);text-shadow:0 0 5px rgba(0,191,255,.9)}'+
'.gender-sym.f{color:var(--female);text-shadow:0 0 5px rgba(255,69,0,.9)}'+
'.bar-row{display:flex;align-items:center;gap:clamp(3px,1vw,5px)}'+
'.bar-stack{flex:1;display:flex;flex-direction:column;gap:1px;min-width:0}'+
'.hp-label{font-size:clamp(.56rem,2vw,.62rem);font-weight:800;color:var(--text);opacity:.9;letter-spacing:1px;flex-shrink:0;text-shadow:0 0 2px rgba(0,0,0,.6)}'+
'.hp-bar{width:100%;height:clamp(3px,1vw,5px);background:rgba(0,0,0,.72);border-radius:999px;overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.6)}'+
'.hp-fill{height:100%;border-radius:999px;transition:width .35s}'+
'.hp-fill.hp-high{background:linear-gradient(180deg,#4ade80,#32CD32);box-shadow:0 0 4px rgba(50,205,50,.7)}'+
'.hp-fill.hp-mid{background:linear-gradient(180deg,#facc15,#eab308);box-shadow:0 0 4px rgba(250,204,21,.7)}'+
'.hp-fill.hp-low{background:linear-gradient(180deg,#f87171,#ef4444);box-shadow:0 0 4px rgba(239,68,68,.7)}'+
'.exp-bar{width:100%;height:clamp(2px,.55vw,3px);background:rgba(0,0,0,.72);border-radius:999px;overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.6)}'+
'.exp-fill{height:100%;border-radius:999px;background:linear-gradient(180deg,#7cc4f8,#4a9dd8);box-shadow:0 0 3px rgba(124,196,248,.6);transition:width .35s}'+
'.bottom-row{display:flex;justify-content:space-between;align-items:center;width:100%;padding:0 clamp(2px,.6vw,4px)}'+
'.pk-level,.hp-num{font-size:clamp(.66rem,2.5vw,.78rem);font-weight:800;color:var(--text);text-shadow:1px 1px 0 #000;line-height:1}'+
'.hp-num{text-align:right}'+
'.info-frame{position:relative;z-index:1;background:transparent;filter:drop-shadow(0 0 6px rgba(125,149,181,.15));margin-bottom:clamp(10px,2.5vw,14px)}'+
'.info-inner{position:relative;z-index:1;padding:clamp(10px,2.5vw,14px) clamp(12px,3vw,16px) clamp(10px,2.5vw,14px) clamp(8px,2.5vw,12px)}'+
'.info-title{font-weight:800;font-size:clamp(.8rem,3vw,.95rem);color:var(--text);margin-bottom:8px;margin-left:clamp(12px,3.5vw,18px);letter-spacing:1px;text-shadow:1px 1px 0 #000}'+
'.info-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed rgba(170,204,255,.25);font-size:clamp(.78rem,2.6vw,.88rem);color:var(--text)}'+
'.info-row:last-child{border-bottom:none}'+
'.info-row .k{color:var(--dim);flex-shrink:0;font-weight:600}'+
'.info-row .v{text-align:right;word-break:break-word}'+'.info-row-click{cursor:pointer;border-radius:4px;transition:background .15s}'+'.info-row-click:hover{background:rgba(170,204,255,.10)}'+'.cu-total{display:flex;justify-content:space-between;gap:10px;padding:6px 0 4px;font-size:.9rem;font-weight:800;color:var(--text)}'+'.cu-bar{height:7px;border-radius:4px;background:rgba(170,204,255,.15);overflow:hidden;margin:6px 0 10px}'+'.cu-bar>i{display:block;height:100%}'+'.cmd-panel{border:1px solid var(--frame);border-radius:6px;background:rgba(43,74,111,.22);margin-bottom:10px;padding:0 10px 8px}'+'.cmd-panel>summary{cursor:pointer;font-size:.82rem;font-weight:800;padding:7px 0;list-style:none}'+'.cmd-panel>summary::-webkit-details-marker{display:none}'+'.src-fold{border:1px solid var(--frame);border-radius:6px;background:rgba(43,74,111,.22);margin:8px 0 10px;padding:0 10px 8px}'+'.src-fold>summary{cursor:pointer;font-size:.82rem;font-weight:800;padding:7px 0;list-style:none;color:var(--text)}'+'.src-fold>summary::-webkit-details-marker{display:none}'+'.cmd-note{font-size:.7rem;color:var(--dim);line-height:1.5;padding-bottom:6px}'+'.cmd-row{display:flex;gap:6px;align-items:center;padding:3px 0}'+'.cmd-btn{flex:1;min-width:0;text-align:left;padding:6px 10px;font-family:inherit;font-size:.8rem;color:var(--text);background:rgba(43,74,111,.6);border:1px solid var(--frame);border-radius:4px;cursor:pointer}'+'.cmd-btn:hover{filter:brightness(1.2)}'+'.cmd-tip{flex:0 0 30px;padding:6px 0;font-family:inherit;font-size:.8rem;font-weight:800;color:var(--dim);background:rgba(170,204,255,.12);border:1px solid var(--frame);border-radius:4px;cursor:pointer}'+
'.info-row.cmd{justify-content:space-between;gap:10px;padding-right:clamp(10px,2.5vw,14px)}'+
'.info-row.cmd .v{text-align:right}'+
'.info-row.block{flex-direction:column;align-items:flex-start;gap:2px}'+
'.info-row.block .v{text-align:left;word-break:break-word}'+
'.trainer-frame .info-row{padding-left:clamp(6px,1.5vw,10px)}'+
'.heart{color:#f05060;font-size:.95rem;margin-left:2px}'+
'#badge-cycle,#aura-cycle{cursor:pointer;border-radius:4px;padding:0 4px}'+
'#badge-cycle:hover,#aura-cycle:hover{background:rgba(170,204,255,.14)}'+
'.badge-line{display:flex;flex-direction:column;align-items:flex-start;gap:6px;width:100%;margin-top:3px}'+
'#badge-entry .v{width:100%}'+
'.badge-region{font-size:.72rem;color:var(--dim);flex-shrink:0}'+
'.badge-cnt{display:none}'+
'.badge-row{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-start}'+
'.badge-cell{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center}'+
'.badge-cell img{width:22px;height:22px;object-fit:contain}'+
'.badge-cell.off img{filter:grayscale(1) brightness(.45);opacity:.45}'+
'.badge-more{font-size:.7rem;color:var(--dim)}'+
'.badge-tabs{display:flex;gap:4px;overflow-x:auto;padding-bottom:6px;margin-bottom:8px}'+
'.badge-tab{flex:0 0 auto;padding:2px 12px;font-family:inherit;font-size:.72rem;border:1px solid var(--frame);background:rgba(170,204,255,.12);color:var(--text);border-radius:4px;cursor:pointer}'+
'.badge-tab.active{background:rgba(43,74,111,.8);color:#fff}'+
'.badge-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}'+
'.badge-item{display:flex;flex-direction:column;align-items:center;gap:2px}'+
'.badge-item img{width:44px;height:44px;object-fit:contain}'+
'.badge-item.off img{filter:grayscale(1) brightness(.45);opacity:.4}'+
'.badge-name{font-size:.66rem;color:var(--text);text-align:center;line-height:1.3}'+
'.badge-item.off .badge-name{color:var(--dim)}'+
'.heart.empty{color:#888;opacity:.35}'+
'.nearby-item{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px dashed rgba(170,204,255,.25);font-size:.85rem;border-radius:6px;cursor:pointer;transition:background .12s}'+
'.nearby-item:hover{background:rgba(170,204,255,.08)}'+'.nearby-item.rival-item{cursor:default}'+'.nearby-item.rival-item:hover{background:transparent}'+
'.nearby-item:last-child{border-bottom:none}'+
'.nearby-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}'+
'.nearby-name{font-weight:800;font-size:.85rem;color:var(--text)}'+
'.nearby-sub{font-size:.75rem;color:var(--dim)}'+
'.nearby-frame{margin-top:clamp(10px,2.5vw,14px)}'+
'.nearby-scroll{display:flex;gap:clamp(6px,2vw,10px);overflow-x:auto;padding-bottom:6px;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch}'+
'.nearby-scroll::-webkit-scrollbar{height:4px}'+
'.nearby-scroll::-webkit-scrollbar-thumb{background:rgba(170,204,255,.4);border-radius:3px}'+
'.nearby-card{position:relative;flex:0 0 54%;background:transparent;filter:drop-shadow(0 0 6px rgba(125,149,181,.15));cursor:pointer;scroll-snap-align:start;transition:transform .12s ease,filter .12s ease}'+
'.nearby-card:hover{transform:translateY(-2px);filter:drop-shadow(0 0 10px rgba(125,149,181,.3))}'+
'.nearby-card-inner{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 8px;min-height:64px}'+
'.nearby-card .pk-img{width:32px;height:32px}'+
'.nearby-card-name-row{display:flex;align-items:center;justify-content:center;gap:4px;width:100%}'+
'.nearby-card-name{font-weight:800;font-size:.78rem;color:var(--text);text-align:center;text-shadow:1px 1px 0 #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.nearby-card-count{font-size:.72rem;color:var(--dim)}'+
'.tag{display:inline-block;font-size:.65rem;padding:0 4px;border-radius:3px;margin-left:4px;color:#fff;background:rgba(170,204,255,.35)}'+
'.tag.shiny{background:#f0d848;color:#333}'+
'.tag.boss{background:#c03028}'+
'.ailment{display:inline-block;font-size:.62rem;padding:0 4px;border-radius:3px;margin-left:4px;color:#fff;font-weight:800;background:rgba(170,204,255,.35)}'+'.ailment.tera{display:inline-flex;align-items:center;gap:2px;padding:0 5px 0 1px;text-shadow:0 1px 2px rgba(0,0,0,.55)}'+'.ailment.tera img{width:15px;height:15px;object-fit:contain;display:block}'+'.ailment.tera .tera-rest{font-weight:400;opacity:.92}'+'.bt-pk .ailment.tera{font-size:.66rem;margin-left:4px;vertical-align:middle}'+'.bt-pk .ailment.tera img{width:14px;height:14px}'+
'.ailment.par{background:#f8d830;color:#333}'+
'.ailment.psn{background:#a040a0}'+
'.ailment.brn{background:#f08030}'+
'.ailment.slp{background:#6890f0}'+
'.ailment.frz{background:#98d8d8;color:#123}'+
'.ailment.cnf{background:#f85888}'+
'.ailment.fnt{background:#6b7280;color:#fff}'+
'.gender-side{display:inline-flex;align-items:center;gap:3px;flex-shrink:0}'+
'.types{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}'+
'.type-chip{color:#fff;padding:1px 8px;border-radius:8px;font-size:.72rem;font-weight:800;line-height:1.4;text-shadow:0 1px 1px rgba(0,0,0,.3);white-space:nowrap}'+
'.task-item{padding:5px 0;font-size:.85rem;border-bottom:1px dashed rgba(170,204,255,.25);color:var(--text)}'+
'.task-item:last-child{border-bottom:none}'+
'.task-tag{display:inline-block;font-size:.68rem;padding:0 5px;border-radius:3px;color:#fff;margin-bottom:3px}'+
'.task-tag.main{background:#e05050}'+
'.task-tag.legend{background:#d8b830}'+
'.task-tag.random{background:#999}'+
'.task-text{line-height:1.55;color:#dce9ff;word-break:break-word}'+
'.event-item{padding:2px 0;border-bottom:none}'+
'.event-type{font-weight:800;font-size:.82rem;color:var(--text)}'+
'.event-item p{font-size:.8rem;color:#dce9ff;font-weight:400;letter-spacing:.2px;margin-top:1px;line-height:1.45}'+
'.world-frame .info-inner{padding-top:5px;padding-bottom:5px}'+
'.world-frame .info-title{margin-bottom:3px}'+
'.bt-item{padding:5px 0;border-bottom:1px dashed rgba(170,204,255,.25)}'+
'.bt-item:last-child{border-bottom:none}'+
'.bt-tag{font-weight:800;font-size:.82rem;color:var(--text);margin-bottom:3px}'+
'.bt-text{font-size:.8rem;color:#dce9ff;line-height:1.55;word-break:break-word;white-space:pre-wrap}'+
'.rel-item{display:flex;align-items:center;gap:6px;padding:5px 0;font-size:.82rem;color:var(--text)}'+
'.rel-name{width:60px;text-align:left;flex-shrink:0;color:var(--dim);font-weight:600}'+
'.rel-click{cursor:pointer;color:#7bab7b}'+
'.rel-name.rel-click{color:#7bab7b}'+
'.rel-settings{cursor:pointer;margin-left:4px;font-size:.8em;opacity:.75}'+
'.rel-settings:hover{opacity:1}'+
'.relset-list{max-height:60vh;overflow:auto}'+
'.relset-row{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid rgba(128,128,128,.15);font-size:.82rem}'+
'.relset-name{flex:0 0 72px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.relset-status{flex:0 0 72px;color:var(--dim);font-size:.72rem}'+
'.relset-btns{margin-left:auto;display:flex;gap:4px}'+
'.aura-list{display:flex;flex-direction:column;gap:8px}'+
'.aura-slot{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--frame);border-radius:8px;background:rgba(170,204,255,.06);cursor:pointer;transition:background-color .12s ease,border-color .12s ease}'+
'.aura-slot:hover{background:rgba(99,179,237,.12);border-color:rgba(99,179,237,.5)}'+
'.aura-slot.active{border-color:var(--pk-blue);background:rgba(99,179,237,.14);box-shadow:inset 0 -2px 0 rgba(99,179,237,.76)}'+
'.aura-slot.empty{cursor:default;opacity:.45}'+
'.aura-n{flex:0 0 auto;font-size:.78rem;font-weight:700;color:var(--dim);white-space:nowrap;line-height:1.5}'+
'.aura-slot.active .aura-n{color:var(--text)}'+
'.aura-body{flex:1;font-size:.85rem;line-height:1.5;word-break:break-word}'+
'.aura-line{word-break:break-word}'+
'.rel-bar{flex:1;height:8px;background:rgba(0,0,0,.4);border-radius:4px;overflow:hidden}'+
'.rel-fill{height:100%;background:#f08888;border-radius:4px}'+
'.rel-val{width:30px;text-align:right;flex-shrink:0;color:var(--dim)}'+
'.empty{text-align:center;padding:10px 0;color:var(--dim);letter-spacing:2px;font-size:.82rem}'+
'.bag-tabs{display:flex;gap:4px;margin-bottom:5px;overflow-x:auto;flex-wrap:nowrap;padding-bottom:4px}'+
'.bag-tabs .bag-tab:first-child{margin-left:auto}'+
'.bag-tabs .bag-tab:last-child{margin-right:auto}'+
'.bag-tabs::-webkit-scrollbar{display:none}'+
'.bag-tab{flex:0 0 auto;padding:3px 7px;font-family:inherit;font-size:.72rem;text-align:center;border:1px solid var(--frame);background:rgba(170,204,255,.12);color:var(--text);border-radius:4px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}'+
'.bag-tab.active{background:rgba(43,74,111,.8);color:#fff}'+
'.bag-list{display:flex;flex-direction:column;gap:6px;max-height:min(280px,46vh);overflow-y:auto;padding-right:4px}'+
'.item-entry{display:flex;align-items:center;gap:8px;padding:6px 0;padding-right:clamp(8px,2vw,12px);border-bottom:1px dashed rgba(170,204,255,.25)}'+
'.fold-inner .item-entry:last-child{padding-right:clamp(8px,2vw,12px)}'+
'.item-entry:last-child{border-bottom:none}'+
'.item-icon-wrap{width:28px;height:28px;flex-shrink:0;display:flex;align-items:center;justify-content:center}'+
'.item-icon{width:28px;height:28px;object-fit:contain;flex-shrink:0}'+
'.item-icon.placeholder{display:flex;align-items:center;justify-content:center;color:var(--dim);background:rgba(170,204,255,.12);border-radius:4px;width:28px;height:28px}'+
'.item-name{flex:1;font-size:.85rem;color:var(--text)}'+
'.item-count{font-size:.85rem;color:var(--dim)}'+
'.bag-list>.item-entry{display:grid;grid-template-columns:28px minmax(0,1fr) 36px auto;column-gap:8px;align-items:center;padding-right:clamp(8px,2vw,12px)}'+
'.bag-list>.item-entry .item-icon-wrap{width:28px;min-width:28px}'+
'.bag-list>.item-entry .item-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.bag-list>.item-entry .item-count{width:36px;min-width:36px;text-align:right;justify-self:end}'+
'.bag-list>.item-entry>[data-bag-discard],.bag-list>.item-entry>[data-bag-recat]{justify-self:end;text-align:center;padding-left:6px;padding-right:6px}'+
'.box-select{background:rgba(43,74,111,.7);color:#fff;border:1px solid var(--frame);border-radius:4px;padding:1px 14px;font-family:inherit;font-size:.75rem;margin-bottom:5px;width:auto;min-width:120px;text-align:center;text-align-last:center;float:right}'+
'.box-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-height:280px;overflow-y:auto;padding-right:4px;clear:both}'+
'.box-cell{display:flex;flex-direction:column;align-items:center;padding:6px;cursor:pointer;border-radius:6px;transition:background .12s}'+
'.box-cell:hover{background:rgba(170,204,255,.08)}'+
'.box-icon{width:48px;height:48px}'+
'.box-name{font-size:.65rem;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:60px;margin-top:2px;color:var(--text)}'+
'.btn-small{padding:4px 10px;font-family:inherit;font-size:.78rem;border:1px solid var(--frame);background:rgba(43,74,111,.7);color:#fff;border-radius:4px;cursor:pointer;flex-shrink:0}'+
'.btn-small:hover{filter:brightness(1.15)}'+
'.overlay{position:absolute;inset:0;background:rgba(10,16,30,.45);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);display:none;align-items:center;justify-content:center;z-index:1000;padding:12px}'+
'.overlay.open{display:flex}'+
'.modal{max-width:420px;width:100%;border:2px solid var(--frame);border-radius:8px;background-color:#0f1626;box-shadow:0 0 14px rgba(170,204,255,.5);overflow:hidden;max-height:100%;overflow-y:auto}'+
'.modal-head{display:flex;align-items:center;gap:10px;padding:12px;border-bottom:1px solid rgba(170,204,255,.3);background:rgba(43,74,111,.7)}'+
'.modal-name{font-weight:800;font-size:1.05rem;color:var(--text)}'+
'.modal-sub{font-size:.78rem;color:var(--dim);margin-top:2px}'+
'.close{margin-left:auto;background:none;border:none;color:var(--text);font-size:1.2rem;cursor:pointer;opacity:.8}'+
'.close:hover{opacity:1}'+
'.modal-body{padding:10px 14px 14px}'+
'.phone-preview{display:flex;align-items:center;justify-content:center;padding:8px 0;border-bottom:1px dashed rgba(170,204,255,.25);margin-bottom:10px}'+
'.phone-preview img{width:120px;height:120px;object-fit:contain;image-rendering:pixelated;filter:drop-shadow(0 3px 8px rgba(0,0,0,.6))}'+
'.phone-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:60vh;overflow-y:auto;padding:4px}'+
'.phone-cell{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border:1px solid var(--frame);border-radius:8px;cursor:pointer;background:rgba(170,204,255,.06)}'+
'.phone-cell:hover{background:rgba(99,179,237,.12);border-color:rgba(99,179,237,.5)}'+
'.phone-cell.on{border-color:var(--pk-blue);background:rgba(99,179,237,.14);box-shadow:inset 0 -2px 0 rgba(99,179,237,.76)}'+
'.phone-cell img{width:48px;height:48px;object-fit:contain;image-rendering:pixelated}'+
'.phone-cell-name{font-size:.62rem;color:var(--dim);text-align:center;line-height:1.2;word-break:break-all;max-width:100%}'+
'.pkm-big{position:relative;display:flex;align-items:center;justify-content:center;min-height:130px;padding:6px 0;border-bottom:1px dashed rgba(170,204,255,.25)}'+
'.pkm-big-img{width:120px;height:120px;object-fit:contain;filter:drop-shadow(0 3px 8px rgba(0,0,0,.6));cursor:pointer}'+
'.pkm-shiny-tag{position:absolute;top:6px;right:10px;font-size:.68rem;font-weight:800;color:#ffe066;text-shadow:0 0 6px rgba(255,224,102,.8);pointer-events:none}'+
'.pkm-shiny-tag.off{color:#8ba0b8;text-shadow:none}'+
'.abi-link{text-decoration:underline;text-underline-offset:2px;cursor:pointer}'+
'.abi-link:hover{color:#7cc4f8}'+
'.pkm-forms{display:flex;flex-wrap:wrap;gap:6px;padding:6px 0;border-bottom:1px dashed rgba(170,204,255,.25)}'+
'.pkm-form-btn.active{background:rgba(43,74,111,.9);border-color:#7cc4f8}'+
'.mv-tabs{display:flex;gap:4px;margin-bottom:4px}'+
'.mv-tab{flex:1;padding:4px 6px;font-size:.72rem;border:1px solid var(--pk-line);border-radius:6px;background:rgba(43,74,111,.3);color:var(--text);cursor:pointer}'+
'.mv-tab.active{background:rgba(43,74,111,.9);border-color:#7cc4f8;font-weight:800}'+
'.mv-panel{display:block}'+
'.mv-row{display:grid;grid-template-columns:56px 1fr 82px;gap:6px;align-items:center;padding:3px 0;border-bottom:1px dashed rgba(170,204,255,.15);font-size:.8rem}'+
'.mv-row:last-child{border-bottom:none}'+
'.mv-row.mv-head{color:var(--dim);font-size:.7rem;font-weight:800;border-bottom:1px solid rgba(170,204,255,.3)}'+
'.mv-c1{text-align:center;color:var(--dim);font-size:.78rem}'+
'.mv-c2{color:var(--text);text-align:center}'+
'.mv-c3{text-align:center;display:flex;align-items:center;gap:4px;justify-content:center}'+
'.mv-c3 .move-cat-ic{width:17px;height:17px}'+
'.mv-c3 .type-chip{width:4.6em;min-width:4.6em;justify-content:center;padding:1px 3px 1px 15px;box-sizing:border-box}'+
'.mv-name{cursor:pointer}'+
'.mv-name:hover{color:#7cc4f8}'+
'.evo-row{display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:6px;align-items:center;padding:3px 0;border-bottom:1px dashed rgba(170,204,255,.12);font-size:.8rem}'+
'.evo-row:last-child{border-bottom:none}'+
'.evo-from{text-align:left;font-weight:600}'+
'.evo-cond{text-align:center;color:var(--dim);font-size:.72rem;line-height:1.3;word-break:break-word}'+
'.evo-to{text-align:right;font-weight:600}'+
'#pkm-moves-row .k{width:100%;text-align:center}'+
'#pkm-moves{width:100%;max-width:360px;align-self:center}'+
'.row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed rgba(170,204,255,.25);font-size:.85rem;color:var(--text)}'+
'.row:last-child{border-bottom:none}'+
'.row .k{color:var(--dim);flex-shrink:0}'+
'.row .v{text-align:right}'+
'.row.block{flex-direction:column;align-items:flex-start;gap:2px}'+
'.row.block .v{text-align:left;word-break:break-word}'+
'.ball-icon{width:26px;height:26px;vertical-align:middle;image-rendering:pixelated;margin-right:2px}'+
'.moves{display:grid;grid-template-columns:1fr 1fr;gap:6px;flex:1;min-width:0}'+
'.move-cell{border:1px solid;border-radius:6px;padding:4px 6px;display:flex;flex-direction:column;gap:2px}'+
'.move-name{font-weight:800;font-size:.8rem;color:var(--text)}'+
'.move-meta{display:flex;align-items:center;gap:4px;font-size:.68rem;color:var(--dim)}'+
'.move-type{display:inline-block;color:#fff;padding:0 5px;border-radius:8px;font-size:.66rem;line-height:1.4}'+
'.type-ic{width:12px;height:12px;object-fit:contain;vertical-align:-2px;margin-right:3px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45));pointer-events:none}'+
'.type-chip{display:inline-flex;align-items:center;justify-content:center;position:relative;padding-left:19px;padding-right:7px}'+
'.type-chip .type-ic{position:absolute;left:5px;top:50%;transform:translateY(-50%);margin:0}'+
'.mv-c3 .type-chip .type-ic{left:1px;width:12px;height:12px}'+
'.move-type .type-ic{width:11px;height:11px;margin-right:2px}'+
'.move-cell .move-type{width:4.7em;min-width:4.7em;display:inline-flex;align-items:center;justify-content:center;padding:0 3px 0 14px;position:relative;box-sizing:border-box}'+
'.move-cell .move-type .type-ic{position:absolute;left:0;top:50%;transform:translateY(-50%);margin:0;width:11px;height:11px}'+
'.dt-hex .type-ic{display:none}'+
'.dt-move-cell .move-type .type-ic{position:absolute;left:0;top:50%;transform:translateY(-50%);margin:0;width:11px;height:11px}'+
'.move-cat{color:var(--dim)}'+'.move-cat-ic{width:13px;height:13px;object-fit:contain;vertical-align:-2px}'+
'.ivs{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}'+
'.iv{background:rgba(50,205,50,.14);border:1px solid rgba(50,205,50,.4);border-radius:6px;padding:1px 6px;font-size:.72rem}'+
'.dim{color:var(--dim)}'+
'.action-pkm{display:flex;align-items:center;gap:10px;margin-bottom:12px}'+
'.action-img{width:64px;height:64px}'+
'.action-info{flex:1;min-width:0}'+
'.action-btns{display:flex;flex-direction:column;gap:8px}'+
'.act-btn{display:block;width:100%;padding:9px;font-family:inherit;font-size:.9rem;font-weight:800;cursor:pointer;border-radius:6px;border:2px solid var(--frame);background:rgba(43,74,111,.7);color:#fff;transition:filter .15s,transform .08s}'+
'.act-btn:hover{filter:brightness(1.15)}'+
'.act-btn:active{transform:translateY(1px)}'+
'.trainer-frame .info-inner{padding-top:6px;padding-bottom:4px}'+
'.trainer-frame .info-title{margin-bottom:3px}'+
'.trainer-frame .info-row{padding-top:1px;padding-bottom:1px;border-bottom:none}'+
'.ball-wrap{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}'+
'.env-strip{display:flex;flex-direction:column;gap:4px;padding:6px 10px;margin-bottom:10px;border:1px solid var(--frame);border-radius:6px;background:rgba(25,40,65,.5);font-size:.72rem;color:var(--text)}'+
'.env-strip .env-line{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;min-width:0}'+
'.env-strip .env-item{min-width:0;word-break:break-word;line-height:1.45}'+
'.battle-list .bt-item{padding-left:clamp(8px,2vw,12px)}'+
'.battle-list .bt-text{padding-left:clamp(6px,1.5vw,10px)}'+
'.pk-lv-wrap{display:inline-flex;align-items:center;gap:5px;font-size:clamp(.66rem,2.5vw,.78rem)}'+
'.dex-search{margin-bottom:6px;padding-left:clamp(6px,2vw,12px)}'+
'.dex-search input{width:100%;max-width:260px;padding:5px 10px;font-family:inherit;font-size:.8rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text)}'+
'.dex-search input:focus{outline:none;border-color:#7cc4f8}'+
'.dex-cell.dex-hit{box-shadow:0 0 0 2px #7cc4f8;border-color:#7cc4f8}'+
'.dex-count{font-size:.8rem;color:var(--dim);margin-bottom:8px;padding-left:clamp(6px,2vw,12px)}'+
'.pokedex{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:6px;max-height:440px;overflow-y:auto;padding-left:clamp(6px,2vw,12px);padding-right:4px;min-width:0}'+
'.info-inner:has(.pokedex) .info-title{position:sticky;top:0;z-index:6}'+
'.dex-cell{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px;border-radius:6px;border:1px solid var(--frame);background:rgba(43,74,111,.25);min-width:0;overflow:hidden;cursor:pointer}'+
'.dex-cell:hover{filter:brightness(1.2)}'+
'.dex-cell[data-noclick]{cursor:default}'+
'.dex-cell.caught{background:rgba(50,205,50,.12);border-color:rgba(50,205,50,.6)}'+
'.dex-cell.seen{background:rgba(170,204,255,.08);border-color:rgba(170,204,255,.35)}'+
'.dex-cell.unknown{background:rgba(0,0,0,.25);border-color:rgba(255,255,255,.08)}'+
'.dex-no{font-size:.6rem;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}'+
'.dex-name{font-size:.72rem;font-weight:800;text-align:center;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}'+
'.dex-cell.unknown .dex-name{color:rgba(150,170,190,.5)}'+
'.dex-types{font-size:.6rem;color:var(--dim);white-space:nowrap;overflow:hidden;max-width:100%;text-overflow:ellipsis}'+
'.dex-cell.unknown .dex-types{visibility:hidden}'+
'.dex-img{width:100%;height:44px;display:flex;align-items:center;justify-content:center}'+
'.dex-img img{width:100%;height:100%;object-fit:contain}'+
'.dex-cell.unknown .dex-img img{filter:brightness(0) opacity(.45) !important}'+
'.pokedex.list-only{grid-template-columns:1fr;gap:3px}'+
'.pokedex.list-only .dex-cell{flex-direction:row;align-items:center;gap:8px;padding:3px 8px;text-align:left}'+
'.pokedex.list-only .dex-img{display:none}'+
'.pokedex.list-only .dex-no{flex:0 0 auto;min-width:42px;text-align:left}'+
'.pokedex.list-only .dex-name{text-align:left}'+
'.dex-tabs-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;margin-bottom:8px;padding-bottom:6px;padding-left:8%;padding-right:4%}'+
'.dex-tabs-scroll::-webkit-scrollbar{display:none}'+
'.dex-tabs-grid{display:grid;grid-template-columns:repeat(7,max-content);gap:4px;width:max-content}'+
'.dex-thumb-btn{padding:0 6px;font-size:.68rem;line-height:1.5;font-family:inherit;border:1px solid var(--frame);background:rgba(43,74,111,.7);color:#fff;border-radius:4px;cursor:pointer;float:right;margin-left:6px}'+
'.dex-filter-bar{display:flex;flex-wrap:nowrap;gap:4px;margin-bottom:6px;padding-left:8%;padding-right:4%;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}'+
'.dex-filter-bar::-webkit-scrollbar{display:none}'+
'.dex-filter-btn{flex:0 0 auto;white-space:nowrap;padding:3px 9px;font-size:.72rem;line-height:1.5;font-family:inherit;border:1px solid var(--frame);background:rgba(43,74,111,.5);color:var(--dim);border-radius:4px;cursor:pointer}'+
'.dex-filter-btn:hover{filter:brightness(1.2)}'+
'.dex-filter-btn.active{color:#fff;background:rgba(43,74,111,.92);border-color:#7cc4f8}'+
'.dex-filter-btn[data-f="caught"].active{background:rgba(50,205,50,.25);border-color:rgba(50,205,50,.7);color:#d5ffd5}'+
'.dex-filter-btn[data-f="seen"].active{background:rgba(170,204,255,.25);border-color:rgba(170,204,255,.6);color:#e6f0ff}'+
'.dex-filter-btn[data-f="unknown"].active{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.35);color:#e8e8e8}'+
'.item-badge{height:1em;width:auto;image-rendering:pixelated;object-fit:contain;flex-shrink:0;transform:scale(1.5);transform-origin:center}'+
'.info-title{margin-left:8%}'+
'.info-row.cmd,.info-row:last-child,.task-item:last-child,.event-item:last-child{padding-right:7%}'+
'.card-inner{padding-left:8%;padding-right:7%}'+
'.bottom-row{padding:0}'+
'.empty-inner{padding-left:8%}'+
'.nearby-card-inner{padding-left:6px;padding-right:6px}'+
'.dex-search,.dex-count,.pokedex{padding-left:8%}'+
'.battle-list .bt-item{padding-left:8%}'+
'.battle-list .bt-text{padding-left:0}'+
'.grid{margin-bottom:clamp(12px,3vw,18px)}'+
'.nearby-frame{margin-top:clamp(12px,3vw,18px)}'+
'.badge-tabs{padding-left:9%;padding-right:4%;scrollbar-width:none}'+
'.badge-tabs::-webkit-scrollbar{display:none}'+
'.set-title{font-weight:800;font-size:.85rem;color:var(--text);margin-bottom:8px}'+
'.set-opts{display:flex;flex-direction:column;gap:7px;margin-bottom:10px}'+
'.set-opt{display:flex;align-items:center;gap:6px;font-size:.85rem;color:var(--text);cursor:pointer}'+
'.set-opt input{margin:0;accent-color:#7cc4f8}'+
'.nearby-names{display:flex;flex-wrap:wrap;gap:6px}'+
'.nearby-name-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border:1px solid var(--frame);background:rgba(43,74,111,.35);border-radius:4px;cursor:pointer;font-size:.8rem;color:var(--text);transition:background .12s}'+
'.nearby-name-chip:hover{background:rgba(170,204,255,.12)}'+
'.nearby-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%;max-height:62vh;overflow-y:auto;overflow-x:hidden;padding-right:4px}'+
'.nearby-grid .box-cell{min-width:0;overflow:hidden}'+
'.nearby-grid .box-icon{width:clamp(38px,10vw,64px);height:clamp(38px,10vw,64px);max-width:100%}'+
'.nearby-grid .box-name{max-width:100%;width:100%}'+
'.nearby-page{overflow-x:hidden}'+
'.nearby-page .page-body{padding:10px 6px 12px}'+
'.nearby-wrap{width:100%;max-width:100%;min-width:0;overflow:hidden}'+
'.nearby-title{font-weight:800;font-size:clamp(.8rem,3vw,.95rem);color:var(--text);margin:2px 0 10px;letter-spacing:1px;text-shadow:1px 1px 0 #000}'+
'.detail-modal{max-width:560px;position:relative}'+
'.detail-modal .modal-body{padding-bottom:64px}'+
'.dt-nav{position:absolute;bottom:0;width:42px;height:42px;border:0;background:rgba(43,74,111,.92);color:#fff;font-size:1.05rem;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:4}'+
'.dt-nav.right{right:0;border-left:2px solid var(--frame);border-top:2px solid var(--frame)}'+
'.dt-nav.left{left:0;border-right:2px solid var(--frame);border-top:2px solid var(--frame)}'+
'.dt-page{display:none}'+
'.dt-page.active{display:block}'+
'.dt-grid{display:flex;gap:10px;align-items:stretch}'+
'.dt-left{flex:1 1 55%;min-width:0;display:flex;flex-direction:column;justify-content:center}'+
'.dt-right{flex:0 0 40%;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px;text-align:center}'+
'.dt-hex-list{display:flex;flex-direction:column;gap:0;align-items:stretch}'+
'.dt-hex-wrap{background:#7d95b5;clip-path:polygon(12% 0,88% 0,100% 50%,88% 100%,12% 100%,0 50%);padding:1px;filter:drop-shadow(0 0 4px rgba(125,149,181,.35))}'+
'.dt-hex{display:flex;align-items:center;justify-content:flex-start;gap:8px;padding:10px 22px 10px 26px;background:rgba(43,74,111,.65);cursor:pointer;font-family:inherit;color:var(--text);clip-path:polygon(12% 0,88% 0,100% 50%,88% 100%,12% 100%,0 50%);transition:filter .12s}'+
'.dt-hex .move-type{width:34px;min-width:34px;height:28px;display:inline-flex;align-items:center;justify-content:center;padding:0;border-radius:4px;font-size:.68rem;font-weight:800;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.3);box-sizing:border-box}'+
'.dt-hex:hover{filter:brightness(1.15)}'+
'.dt-hex-name{flex:1;text-align:left;font-weight:800;font-size:.85rem;color:var(--text);white-space:nowrap}'+
'.dt-top{width:100%;display:flex;align-items:center;gap:2px;justify-content:center}'+
'.dt-ball{width:24px;height:24px}'+
'.dt-name{font-weight:800;font-size:clamp(.95rem,3.2vw,1.15rem);color:var(--text);text-shadow:1px 1px 0 #000;white-space:nowrap}'+
'.dt-lv{font-size:clamp(.95rem,3.2vw,1.15rem);color:var(--dim);margin-top:0;text-align:center}'+
'.dt-big{width:96px;height:96px;background-size:contain;background-repeat:no-repeat;background-position:center;image-rendering:pixelated}'+
'.dt-sprite{display:flex;justify-content:center;align-items:center;margin:8px 0}'+
'.dt-hold{margin-top:0;font-size:.8rem;color:var(--text);text-align:center}'+'.trainer-frame{border:1px solid var(--frame);border-radius:10px;background:rgba(43,74,111,.28);overflow:hidden;filter:none}'+'.trainer-frame .info-inner{padding:8px 12px}'+'.trainer-frame .info-title{margin-left:0;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 4px}'+'.trainer-frame .info-row{padding-left:0}'+'.trainer-frame .info-row.cmd,.trainer-frame .info-row:last-child{padding-right:0}'+'.tr-env{font-size:.72rem;font-weight:400;letter-spacing:0;text-shadow:none;color:var(--dim);display:inline-flex;flex-wrap:wrap;gap:2px 8px;min-width:0;max-width:100%}'+'.tr-env span{min-width:0;overflow-wrap:anywhere;word-break:break-word}'+'.battle-frame{border:1px solid var(--frame);border-radius:10px;background:rgba(43,74,111,.22);overflow:hidden;filter:none}'+'.battle-frame .info-inner{padding:8px 12px}'+'.battle-frame .info-title{margin-left:0}'+'.plain-frame{border:1px solid var(--frame);border-radius:10px;background:rgba(43,74,111,.22);overflow:hidden;filter:none}'+'.plain-frame .info-inner{padding:8px 12px}'+'.plain-frame .info-title{margin-left:0}'+'.plain-frame .info-row{padding-left:0}'+'.plain-frame .info-row.cmd,.plain-frame .info-row:last-child,.plain-frame .task-item:last-child,.plain-frame .event-item:last-child{padding-right:0}'+
'@media(orientation:landscape){.dt-top{justify-content:center}}'+'.nb-grid{display:flex;flex-wrap:nowrap;align-items:stretch;gap:9px;padding:0 4% 4px 5%;overscroll-behavior-x:contain;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity;scrollbar-width:thin;scrollbar-color:rgba(170,204,255,.4) transparent}'+
'.nb-grid::-webkit-scrollbar{height:5px}'+
'.nb-grid::-webkit-scrollbar-thumb{background:rgba(170,204,255,.4);border-radius:3px}'+
'.nb-grid::-webkit-scrollbar-track{background:transparent}'+
'.nb-grid::after{content:"";flex:0 0 6px}'+
'.nb-grid>.nb-cell{flex:0 0 auto;width:clamp(92px,26vw,118px);scroll-snap-align:start}'+
'.nb-cell,.nearby-grid .nearby-cell{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:5px;padding:9px 6px 9px;border:1px solid rgba(125,149,181,.32);border-radius:13px;background:linear-gradient(180deg,rgba(42,66,101,.52),rgba(13,20,35,.92));box-shadow:inset 0 0 0 1px rgba(255,255,255,.025),0 4px 11px rgba(0,0,0,.34);cursor:pointer;min-width:0;overflow:hidden;isolation:isolate;transition:transform .14s ease,box-shadow .14s ease,filter .14s ease}'+
'.nb-cell::before,.nearby-grid .nearby-cell::before{content:"";position:absolute;inset:1px;border-radius:12px;pointer-events:none;background:linear-gradient(135deg,rgba(255,255,255,.045),transparent 38%,rgba(255,255,255,.015));z-index:0}'+
'.nb-aura{position:absolute;inset:-20%;pointer-events:none;z-index:0;opacity:0;background:radial-gradient(circle at 35% 35%,var(--nb-soft1),transparent 45%),radial-gradient(circle at 75% 70%,var(--nb-soft2),transparent 42%)}'+
'.nb-edge{position:absolute;left:0;right:0;top:0;height:4px;background:linear-gradient(90deg,var(--nb-accent1),rgba(255,255,255,.85),var(--nb-accent2));opacity:.92;pointer-events:none;z-index:3}'+
'.nb-cell:hover,.nearby-grid .nearby-cell:hover{transform:translateY(-2px);filter:brightness(1.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.05),0 9px 20px rgba(0,0,0,.4),0 0 0 1px var(--nb-soft2)}'+
'.nb-cell.is-legendary,.nearby-grid .nearby-cell.is-legendary{border-color:var(--nb-accent1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),0 0 0 1px var(--nb-soft1),-4px 0 18px var(--nb-glow1),4px 0 20px var(--nb-glow2)}'+
'.nb-cell.is-legendary .nb-aura,.nearby-grid .nearby-cell.is-legendary .nb-aura{opacity:.8;animation:nbLegendAura 2.8s ease-in-out infinite}'+
'.nb-cell.is-mythical,.nearby-grid .nearby-cell.is-mythical{border-color:rgba(255,120,169,.72);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06),0 0 15px rgba(255,120,169,.18),0 0 20px rgba(185,140,255,.12)}'+
'.nb-cell.is-ultra,.nearby-grid .nearby-cell.is-ultra{border-color:rgba(0,229,255,.78);box-shadow:inset 0 0 0 1px rgba(124,58,237,.18),0 0 16px rgba(0,229,255,.16)}'+
'.nb-cell.is-boss,.nearby-grid .nearby-cell.is-boss{border-color:rgba(255,154,61,.72)}'+
'.nb-cell.is-mega,.nearby-grid .nearby-cell.is-mega{border-color:rgba(88,200,255,.74);box-shadow:inset 0 0 0 1px rgba(139,92,246,.16),0 0 15px rgba(88,200,255,.14)}'+
'.nb-cell.is-dynamax,.nearby-grid .nearby-cell.is-dynamax{border-color:rgba(255,92,172,.72)}'+
'.nb-cell.is-dynamax .nb-edge,.nearby-grid .nearby-cell.is-dynamax .nb-edge{animation:nbDmaxEdge 1.8s ease-in-out infinite}'+
'.nb-cell.is-shiny::after,.nearby-grid .nearby-cell.is-shiny::after{content:"";position:absolute;inset:-35%;pointer-events:none;z-index:2;background:linear-gradient(112deg,transparent 38%,rgba(255,238,150,.16) 48%,rgba(255,255,255,.23) 50%,rgba(255,238,150,.13) 53%,transparent 63%);transform:translateX(-42%);animation:nbShinySweep 3.8s ease-in-out infinite}'+
'.nb-thumb-wrap{position:relative;z-index:2;display:flex;align-items:center;justify-content:center;width:100%;min-height:50px;padding-top:2px}'+
'.nearby-pic{filter:drop-shadow(0 2px 4px rgba(0,0,0,.38))}'+
'.nb-icon{width:clamp(44px,12vw,58px);height:clamp(44px,12vw,58px)}'+
'.nb-name-row{position:relative;z-index:4;display:flex;align-items:center;justify-content:center;gap:4px;max-width:100%;min-width:0}'+
'.nb-name{font-size:.73rem;font-weight:900;text-align:center;line-height:1.2;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;text-shadow:1px 1px 0 #000}'+
'.nb-name-icons{display:inline-flex;align-items:center;gap:3px;justify-content:center;flex-shrink:0}'+
'.nb-mark{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:6px;font-size:.5rem;font-weight:950;color:#fff;line-height:1;border:1px solid rgba(255,255,255,.18);box-shadow:0 1px 5px rgba(0,0,0,.3)}'+
'.nb-mark.legendary{border-radius:50%;min-width:16px;width:16px;padding:0;background:linear-gradient(135deg,var(--nb-mark1,#ffd54f),var(--nb-mark2,#fff0a8));color:#1e2430;box-shadow:0 0 9px var(--nb-mark-soft,rgba(255,213,79,.3))}'+
'.nb-mark.mythical{border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#ffc1da 32%,#b98cff 100%);color:#5d2750}'+
'.nb-mark.ultra{clip-path:polygon(15% 0,85% 0,100% 50%,85% 100%,15% 100%,0 50%);border-radius:0;background:linear-gradient(135deg,#00e5ff,#6d28d9)}'+
'.nb-mark.boss{border-radius:4px;background:linear-gradient(180deg,#ffc15c,#d94b17);color:#401605}'+
'.nb-mark.mega{transform:rotate(45deg);border-radius:4px;background:linear-gradient(135deg,#58c8ff,#8b5cf6)}'+
'.nb-mark.mega>span{transform:rotate(-45deg)}'+
'.nb-mark.dynamax{min-width:26px;border-radius:999px;background:linear-gradient(135deg,#ff5cac,#be123c);font-size:.42rem;letter-spacing:-.3px}'+
'.nb-mark.shiny{border-radius:50%;min-width:16px;width:16px;padding:0;background:linear-gradient(135deg,#fff4a8,#d8a800);color:#5a4800}'+
'.nb-pillbar{position:relative;z-index:4;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;min-height:18px;width:100%}'+'.nb-typebar{position:relative;z-index:4;display:flex;flex-wrap:nowrap;justify-content:center;gap:2px;min-height:16px;width:100%}'+
'.nb-typebar .type-chip{padding:1px 3px 1px 13px;font-size:.62rem}'+
'.nb-typebar .type-chip .type-ic{width:9px;height:9px;left:3px}'+
'.nb-pill{display:inline-flex;align-items:center;gap:3px;max-width:100%;padding:2px 6px;border-radius:999px;font-size:.56rem;font-weight:850;line-height:1.3;color:#eef6ff;background:rgba(125,149,181,.15);border:1px solid rgba(170,204,255,.2);box-shadow:inset 0 0 0 1px rgba(255,255,255,.02)}'+
'.nb-pill-ic{font-size:.57rem;font-weight:950}'+
'.nb-pill.legendary{background:linear-gradient(90deg,rgba(255,255,255,.055),var(--nb-pill-soft,rgba(255,213,79,.22)));border-color:var(--nb-pill1,#ffd54f);box-shadow:inset -8px 0 16px rgba(255,255,255,.025)}'+
'.nb-pill.legendary .nb-pill-ic{color:var(--nb-pill2,#fff0a8)}'+
'.nb-pill.mythical{background:linear-gradient(90deg,rgba(255,120,169,.22),rgba(185,140,255,.13));border-color:#ff8ab5}'+
'.nb-pill.ultra{border-radius:3px;clip-path:polygon(6% 0,94% 0,100% 50%,94% 100%,6% 100%,0 50%);background:linear-gradient(90deg,rgba(0,229,255,.22),rgba(124,58,237,.18));border-color:#00e5ff}'+
'.nb-pill.boss{border-radius:5px;background:linear-gradient(180deg,rgba(255,154,61,.27),rgba(220,38,38,.12));border-color:#ff9a3d}'+
'.nb-pill.mega{border-radius:5px;background:linear-gradient(90deg,rgba(88,200,255,.23),rgba(139,92,246,.20));border-color:#69cfff}'+
'.nb-pill.dynamax{background:linear-gradient(90deg,rgba(255,92,172,.26),rgba(225,29,72,.15));border-color:#ff5cac}'+
'.nb-pill.shiny{background:linear-gradient(90deg,rgba(255,228,122,.28),rgba(230,184,0,.12));border-color:#ffe47a;color:#fff7d0}'+
'.nb-type-chip{display:inline-flex;align-items:center;justify-content:center;padding:2px 6px;border-radius:999px;font-size:.55rem;font-weight:900;color:#fff;line-height:1.3;text-shadow:0 1px 1px rgba(0,0,0,.35);box-shadow:0 1px 4px rgba(0,0,0,.24)}'+
'.nb-cnt{position:relative;z-index:4;font-size:.66rem;color:#dfe9ff;font-weight:750;letter-spacing:.3px}'+
'.nb-toggle{float:right;font-size:.68rem;font-weight:500;color:var(--dim);cursor:pointer;margin-right:2%}'+
'.nb-toggle:hover{color:#7cc4f8}'+
'.nb-rare-count{display:inline-flex;align-items:center;margin-left:7px;padding:1px 6px;border-radius:999px;border:1px solid rgba(255,228,122,.22);background:rgba(255,228,122,.08);color:#ffeaa0;font-size:.58rem;font-weight:800;vertical-align:1px}'+
'.nearby-frame{margin-top:clamp(8px,2vw,12px)}'+'.nearby-frame .info-inner{padding-top:5px;padding-bottom:5px}'+'.nearby-frame .info-title{margin-bottom:4px}'+'.nearby-frame .nb-cell{padding:7px 6px 6px}'+'.nearby-frame .nb-cell .nb-thumb-wrap{min-height:42px;padding-top:0}'+'.nearby-frame .nb-cell .nb-pillbar:empty{display:none}'+
'.nearby-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:11px;width:100%;max-height:62vh;overflow-y:auto;overflow-x:hidden;padding:2px 5px 4px 2px}'+
'.nearby-grid .box-cell{min-width:0;overflow:hidden}'+
'.nearby-grid .box-icon{width:clamp(48px,11vw,70px);height:clamp(48px,11vw,70px);max-width:100%}'+
'.nearby-grid .box-name{max-width:100%;width:100%}'+
'.nb-page-count{font-size:.65rem;color:var(--dim);font-weight:600;margin-left:5px}'+
'.nearby-action-head{position:relative;overflow:hidden;align-items:center;gap:10px;padding:10px 11px;margin-bottom:9px;border-radius:11px;border:1px solid var(--nb-soft2);background:linear-gradient(180deg,rgba(43,74,111,.46),rgba(15,22,38,.9));box-shadow:0 0 0 1px var(--nb-soft2),-3px 0 13px var(--nb-soft1),3px 0 15px var(--nb-soft2)}'+
'.nearby-action-head .nb-edge{height:3px}'+
'.nearby-action-img{position:relative;z-index:2}'+
'.nearby-action-img .pk-img,.nearby-action-img .action-img{filter:drop-shadow(0 2px 5px rgba(0,0,0,.4))}'+
'.nearby-action-name{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:.86rem}'+
'.nearby-action-pills{justify-content:flex-start;margin:5px 0 3px}'+
'@keyframes nbLegendAura{0%,100%{opacity:.52;transform:scale(.96)}50%{opacity:.9;transform:scale(1.04)}}'+
'@keyframes nbDmaxEdge{0%,100%{opacity:.7;filter:brightness(.95)}50%{opacity:1;filter:brightness(1.25)}}'+
'@keyframes nbShinySweep{0%,68%{transform:translateX(-48%);opacity:0}76%{opacity:.85}90%,100%{transform:translateX(48%);opacity:0}}'+
'@media(prefers-reduced-motion:reduce){.nb-cell.is-legendary .nb-aura,.nearby-grid .nearby-cell.is-legendary .nb-aura,.nb-cell.is-dynamax .nb-edge,.nearby-grid .nearby-cell.is-dynamax .nb-edge,.nb-cell.is-shiny::after,.nearby-grid .nearby-cell.is-shiny::after{animation:none!important}}'+
'.fold-box{border:1px solid var(--frame);border-radius:6px;margin-bottom:10px;background:rgba(25,40,65,.35);overflow:hidden}'+'.fold-head{display:flex;align-items:center;justify-content:space-between;padding:7px 12px;font-size:.82rem;font-weight:800;cursor:pointer;background:rgba(43,74,111,.5)}'+'.fold-head:hover{background:rgba(170,204,255,.14)}'+'.fold-arrow{font-size:.8rem;opacity:.8}'+'.fold-inner{padding:8px 12px 10px}'+'.bt-scene{font-size:.78rem;line-height:1.5;color:#dce9ff;padding:6px 10px;margin-bottom:8px;border-left:3px solid var(--frame);background:rgba(43,74,111,.3);border-radius:0 6px 6px 0;word-break:break-word}'+'.bt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin-bottom:10px}'+'.bt-card{position:relative;min-width:0;padding:7px 9px;border:1px solid var(--frame);border-left:4px solid var(--bt-accent,var(--frame));border-radius:6px;background:linear-gradient(160deg,rgba(43,74,111,.55),rgba(15,22,38,.75));box-shadow:0 2px 6px rgba(0,0,0,.45)}'+'.bt-card.self{border-left-color:#4ade80;box-shadow:0 0 8px rgba(74,222,128,.18)}'+'.bt-card.ally{border-left-color:#7cc4f8}'+'.bt-card.foe{border-left-color:#f05060;background:linear-gradient(160deg,rgba(120,40,48,.5),rgba(20,14,20,.75))}'+'.bt-card.neu{border-left-color:#8ba0b8}'+'.bt-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px}'+'.bt-pk{font-weight:800;font-size:.85rem;color:var(--text);text-shadow:1px 1px 0 #000;word-break:break-all}'+'.bt-lv{font-size:.72rem;color:var(--dim);flex-shrink:0}'+'.bt-tr{font-size:.68rem;color:var(--dim);margin-top:1px}'+'.bt-hp{display:flex;align-items:center;gap:5px;margin:4px 0 3px}'+'.bt-hp .hp-bar{flex:1}'+'.bt-hpn{font-size:.66rem;color:var(--text);flex-shrink:0}'+'.bt-line{font-size:.7rem;line-height:1.45;color:#dce9ff;margin-top:2px;word-break:break-word}'+'.bt-line .abi-link{white-space:nowrap}'+'@media (min-width:900px){.bt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.bt-card{padding:6px 8px}.bt-stats,.bt-move,.bt-ab{white-space:nowrap}.bt-hp .hp-bar{flex:0 1 68%}.bt-head{padding-right:6px}.bt-line .bt-k{margin-right:2px}}'+'.bt-k{color:var(--dim);margin-right:4px}'+'.st-up{color:#4ade80}'+'.st-dn{color:#f87171}'+'.ailment.bad{background:#c03028;color:#fff}'+'.bt-side{border:1px dashed rgba(170,204,255,.35);border-radius:6px;margin-bottom:8px;overflow:hidden}'+'.bt-side-h{padding:4px 10px;font-size:.76rem;font-weight:800;background:rgba(43,74,111,.5)}'+'.bt-side-b{padding:5px 10px;font-size:.74rem;line-height:1.5;color:#dce9ff;word-break:break-word}'+'.bt-types{display:inline-flex;flex-wrap:wrap;gap:3px;margin-left:6px}'+'.bt-tactic{font-size:.74rem;line-height:1.5;color:#ffe9a8;padding:4px 10px;margin-bottom:6px;border-left:3px solid #d8b830;background:rgba(120,95,20,.2);border-radius:0 6px 6px 0;word-break:break-word}'+'.bt-meta{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:6px;padding-top:6px;font-size:.7rem;color:var(--dim);border-top:1px dashed rgba(170,204,255,.25)}'+'.detail-modal.one .modal-body{padding-bottom:14px}'+'.dt-sep{height:1px;background:rgba(170,204,255,.28);margin:10px 0}'+'.dt-more-btn{display:block;width:100%;margin-top:6px;padding:5px 10px;font-family:inherit;font-size:.74rem;font-weight:800;color:#7cc4f8;background:rgba(43,74,111,.45);border:1px dashed rgba(124,196,248,.5);border-radius:4px;cursor:pointer}'+
'.dt-more-btn:hover{background:rgba(124,196,248,.18)}'+
'.dt-move-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:8px}'+
'.dt-move-cell{display:flex;align-items:center;gap:6px;min-width:0;padding:7px 8px;border:1px solid var(--frame);border-radius:6px;background:rgba(43,74,111,.4);cursor:pointer;transition:filter .12s}'+
'.dt-move-cell:hover{filter:brightness(1.15)}'+
'.dt-move-cell .move-type{width:4.8em;min-width:4.8em;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0 3px 0 14px;position:relative;border-radius:4px;font-size:.6rem;font-weight:800;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.3);box-sizing:border-box;flex-shrink:0;white-space:nowrap}'+
'.dt-move-cell .move-name{flex:1;min-width:0;text-align:left;font-weight:800;font-size:.8rem;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.dt-more-list{margin-top:4px}'+'.bt-empty{display:flex;align-items:center;justify-content:center;height:100%;color:var(--dim);letter-spacing:3px;font-size:.86rem;text-align:center}'+'.tab-panel .bt-empty{height:auto;min-height:140px}'+'.bt-rule{font-size:.78rem;line-height:1.5;color:#ffe9a8;padding:6px 10px;margin-bottom:6px;border-left:3px solid #d8b830;background:rgba(120,95,20,.28);border-radius:0 6px 6px 0;word-break:break-word}'+'.fold-inner{min-width:0;overflow-x:hidden}'+'.fold-inner .bag-list{max-height:none}'+'.fold-body{max-height:200px;overflow-y:auto}'+'.fold-body::-webkit-scrollbar{width:5px}'+'.fold-body::-webkit-scrollbar-thumb{background:rgba(170,204,255,.4);border-radius:3px}'+'.quick-bar{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin:0 3% clamp(10px,2.5vw,14px) 3%}'+'.quick-chip{display:flex;align-items:center;justify-content:center;gap:2px;padding:6px 2px;font-size:clamp(.58rem,2.3vw,.7rem);font-weight:800;border-radius:4px;text-shadow:1px 1px 0 #000;white-space:nowrap;overflow:hidden}'+'.quick-emoji{font-size:.95rem;line-height:1}'+'.pk-left{display:flex;align-items:center;gap:4px;min-width:0;flex:1 1 auto;font-size:clamp(.74rem,2.8vw,.88rem)}'+'.mega-ic{height:1em;width:auto;flex:0 0 auto;image-rendering:pixelated}'+
'#pkm-hud-btn{position:fixed;z-index:2147483647;width:54px;height:54px;border-radius:50%;cursor:pointer;background:radial-gradient(circle at 30% 30%,#5a7db0,#2b4a6f);border:2px solid #7d95b5;box-shadow:0 4px 14px rgba(0,0,0,.5),0 0 12px rgba(124,196,248,.35);display:flex;align-items:center;justify-content:center;transition:box-shadow .15s;font-size:26px;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none}'+
'#pkm-hud-btn:hover{box-shadow:0 6px 20px rgba(0,0,0,.6),0 0 18px rgba(124,196,248,.6)}'+
'#pkm-hud-btn img{width:46px;height:46px;object-fit:cover;border-radius:50%;pointer-events:none}'+
'#pkm-hud-mapfab{position:fixed;z-index:2147483647;width:44px;height:44px;border-radius:50%;border:2px solid #7d95b5;background:radial-gradient(circle at 30% 30%,#5a7db0,#2b4a6f);color:#fff;font-size:22px;cursor:pointer;display:none;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,.5),0 0 12px rgba(124,196,248,.35);user-select:none;-webkit-user-select:none;touch-action:none}'+
'#pkm-hud-mapfab.show{display:flex}'+
'#pkm-hud-mask{position:fixed;inset:0;z-index:2147483500;background:rgba(8,12,24,.55);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:block;opacity:0;visibility:hidden;transition:opacity .18s ease,visibility 0s linear .18s;pointer-events:none}'+
'#pkm-hud-mask.open{opacity:1;visibility:visible;transition:opacity .18s ease,visibility 0s;pointer-events:auto}'+
'#pkm-hud-win{position:fixed;left:0;top:0;z-index:2147483600;width:min(94vw,650px);max-height:86vh;overflow-y:auto;display:block;border-radius:12px;overscroll-behavior:contain;-webkit-overscroll-behavior:contain;opacity:0;visibility:hidden;transform:translateY(14px) scale(.98);transform-origin:center;transition:opacity .18s ease,transform .18s ease,visibility 0s linear .18s;pointer-events:none}'+
'#pkm-hud-win.open{opacity:1;visibility:visible;transform:none;transition:opacity .18s ease,transform .18s ease,visibility 0s;pointer-events:auto}'+
'#pkm-hud-win .hud{margin:0;max-width:none;width:100%}'+
'#pkm-hud-close{position:absolute;right:8px;top:8px;z-index:10;width:32px;height:32px;border-radius:50%;border:1px solid var(--frame);background:rgba(43,74,111,.92);color:#fff;font-size:16px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}'+
'#pkm-hud-close:hover{background:rgba(150,60,60,.9)}'+
'#pkm-hud-inline{position:relative;display:block;margin:8px 0 4px;max-width:100%}'+
'#pkm-hud-inline .hud{max-width:600px;margin:0 auto;border-radius:8px}'+
'#pkm-hud-inline{--pkm-inline-h:500px}'+
'#pkm-hud-inline .hud-inner{height:var(--pkm-inline-h,500px)}'+
'@media(max-width:430px){#pkm-hud-inline{--pkm-inline-h:400px}}'+
'#pkm-hud-inline .tab-panel{overscroll-behavior:auto;-webkit-overscroll-behavior:auto}'+
'#pkm-hud-inline .tab-btn{padding:10px 0;min-height:44px;font-size:.8rem;touch-action:manipulation}'+
'.map-tabs{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}'+
'.map-tab{flex:0 0 auto;padding:2px 12px;font-family:inherit;font-size:.72rem;border:1px solid var(--frame);background:rgba(170,204,255,.12);color:var(--text);border-radius:4px;cursor:pointer}'+
'.map-tab.active{background:rgba(43,74,111,.8);color:#fff}'+
'.map-wrap{position:relative;width:100%;height:auto;min-height:140px;overflow:hidden;border:0;border-radius:8px;background:#0a1020;touch-action:none;cursor:grab}'+
'.map-wrap.dragging{cursor:grabbing}'+
'.map-stage{position:relative;width:100%;height:100%;transform-origin:0 0}'+
'.map-img{display:block;width:100%;height:100%;object-fit:fill;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-user-drag:none}'+
'.map-pin{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#7cc4f8;border:2px solid #fff;box-shadow:0 0 10px rgba(124,196,248,.9);animation:map-pin-pulse 1.2s ease-in-out infinite;pointer-events:none;z-index:2}'+
'.map-pin-label{position:absolute;transform:translate(-50%,-135%);white-space:nowrap;padding:1px 6px;border-radius:4px;background:rgba(15,22,38,.92);border:1px solid var(--frame);font-size:.68rem;font-weight:800;color:#fff;pointer-events:none;z-index:2}'+
'.map-no-loc{padding:10px;text-align:center;color:var(--dim);font-size:.78rem;letter-spacing:1px}'+
'.map-page{display:flex;flex-direction:column;gap:8px;margin:-14px -14px 0}'+
'.map-toolbar{display:flex;align-items:center;gap:8px;padding:0 12px}'+
'.map-toolbar .map-tabs{flex:1;margin-bottom:0}'+
'.map-controls{display:flex;align-items:center;gap:6px;padding:2px 12px;min-height:34px;position:relative;flex-wrap:nowrap;overflow:hidden}'+
'.map-size-btn{flex:0 0 auto;padding:3px 10px;font-family:inherit;font-size:.72rem;font-weight:800;border:1px solid var(--frame);background:rgba(170,204,255,.12);color:var(--text);border-radius:4px;cursor:pointer;white-space:nowrap}'+
'.map-size-btn:active{background:rgba(43,74,111,.8);color:#fff}'+
'.map-eye{flex:0 0 auto;padding:4px 14px;font-family:inherit;font-size:.85rem;font-weight:800;border:1px solid var(--frame);background:rgba(170,204,255,.12);color:var(--text);border-radius:4px;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:none}'+
'.map-eye:active{background:rgba(43,74,111,.8);color:#fff}'+
'.map-eye.on{background:rgba(43,74,111,.8);color:#fff;border-color:#7cc4f8}'+
'.map-zoom-hint{padding:4px 12px;font-size:.68rem;color:var(--dim);text-align:center;letter-spacing:1px}'+
'.map-spot-label{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;padding:1px 5px;border-radius:4px;background:rgba(15,22,38,.85);border:1px solid rgba(124,196,248,.5);font-size:.62rem;font-weight:800;color:#fff;pointer-events:auto;cursor:pointer;z-index:3;display:none}'+
'.map-spot-label.top{z-index:99;background:rgba(43,74,111,.95);border-color:#7cc4f8;box-shadow:0 0 8px rgba(124,196,248,.6)}'+
'.map-wrap.show-all.show-town .map-spot-label[data-cat="town"],.map-wrap.show-all.show-road .map-spot-label[data-cat="road"],.map-wrap.show-all.show-special .map-spot-label[data-cat="special"]{display:block}'+
'.map-filter{display:none;align-items:center;gap:4px;min-width:0;white-space:nowrap}'+
'.map-filter.show{display:flex}'+
'.map-size-pop{display:none;position:absolute;inset:0;align-items:center;gap:8px;padding:0 12px;background:#0f1626;z-index:5}'+
'.map-size-pop.open{display:flex}'+
'.map-size-pop input[type=range]{flex:1;min-width:60px;accent-color:#7cc4f8}'+
'.map-size-pop .dim{flex:0 0 auto;white-space:nowrap}'+
'.map-size-done{flex:0 0 auto;padding:2px 10px;font-family:inherit;font-size:.75rem;font-weight:800;border:1px solid var(--frame);background:rgba(43,74,111,.8);color:#fff;border-radius:4px;cursor:pointer}'+
'.map-labels{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none}'+
'@keyframes map-pin-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.3)}}'+
'#pkm-hud-btn .fab-update-dot{position:absolute;top:-3px;right:-3px;width:16px;height:16px;border-radius:50%;background:#e05050;border:2px solid #0f1626;box-shadow:0 0 8px rgba(224,80,80,.9);animation:pkm-fab-pulse 1.2s ease-in-out infinite;pointer-events:none;z-index:2}'+
'@keyframes pkm-fab-pulse{0%,100%{transform:scale(1);box-shadow:0 0 8px rgba(224,80,80,.9)}50%{transform:scale(1.3);box-shadow:0 0 16px rgba(224,80,80,1)}}'+
'.pt-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff4d4d;margin-left:5px;vertical-align:middle;box-shadow:0 0 5px rgba(255,77,77,.9);animation:pkm-pt-blink 1.05s ease-in-out infinite;flex:none}'+
'@keyframes pkm-pt-blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.15;transform:scale(.75)}}'+
'.tr-right{display:inline-flex;align-items:center;gap:6px;margin-left:auto;flex-shrink:1;min-width:0;max-width:100%;flex-wrap:wrap;justify-content:flex-end}'+
'.hud-refresh-btn{display:inline-flex;align-items:center;justify-content:center;width:1.45em;height:1.45em;padding:0;border:none;background:transparent;cursor:pointer;flex-shrink:0;align-self:center;line-height:1;font-family:inherit;font-size:inherit;color:inherit}'+
'.hud-refresh-btn img{width:2em;height:2em;object-fit:contain;display:block;pointer-events:none;margin-top:-0.23em}'+
'.hud-refresh-btn:hover{filter:brightness(1.2)}'+
'.hud-refresh-btn:disabled{opacity:.6;cursor:default}'+
'.hud-refresh-btn.spin img{animation:pkm-refresh-spin .6s linear}'+
'.hud-refresh-ok{color:#4ade80;font-size:1.25em;line-height:1;font-weight:800;margin-top:-0.24em}'+
'@keyframes pkm-refresh-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}'+
'#pkm-hud-win .trainer-frame .info-title{padding-right:28px}'+
'.map-island-label{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;padding:1px 6px;border-radius:4px;background:rgba(15,22,38,.68);border:1px solid rgba(74,222,128,.5);color:#c6d1e4;font-size:.62rem;font-weight:800;pointer-events:auto;cursor:pointer;z-index:3}'+
'.map-island-label .il-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#4ade80;margin-right:3px;vertical-align:1px;opacity:.8}'+
'.map-island-label.no-sub{cursor:default}'+
'.map-island-label.hl{border-color:#fff;background:rgba(255,255,255,.14);color:#fff;box-shadow:0 0 6px 1px rgba(255,255,255,.5);animation:island-hl-pulse 1.1s ease-in-out infinite}'+
'@keyframes island-hl-pulse{0%,100%{box-shadow:0 0 3px 1px rgba(255,255,255,.4)}50%{box-shadow:0 0 10px 4px rgba(255,255,255,.7)}}'+
'.map-back-btn{flex:0 0 auto;padding:4px 12px;font-family:inherit;font-size:.75rem;font-weight:800;border:1px solid var(--frame);background:rgba(43,74,111,.85);color:#fff;border-radius:4px;cursor:pointer;white-space:nowrap}'+
'.map-back-btn:hover{background:rgba(124,196,248,.28)}'+
'.map-pad-toggle{flex:0 0 auto;width:32px;height:32px;margin-right:6px;border-radius:7px;border:1px solid var(--frame);background:rgba(43,74,111,.86);color:#fff;font-size:16px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;touch-action:manipulation;user-select:none;-webkit-user-select:none}'+
'.map-pad-toggle:hover{background:rgba(124,196,248,.22)}'+
'.map-pad-toggle.on{background:rgba(124,196,248,.26);border-color:#7cc4f8;box-shadow:0 0 8px rgba(124,196,248,.35)}'+
'.map-viewer-frame{position:relative;max-width:100%;margin:0 auto;border:1px solid rgba(125,149,181,.72);border-radius:10px;background:#0a1020;box-shadow:0 3px 14px rgba(0,0,0,.35);overflow:hidden}'+
'.map-viewer-frame .map-wrap{margin:0!important;border-radius:8px;background:#0a1020;max-width:100%}'+
'.map-viewer-frame.manual-open .map-wrap{border-radius:8px 8px 0 0}'+
'.map-manual-controls{display:none;align-items:center;justify-content:space-between;gap:12px;min-height:86px;padding:7px 12px 9px;border-top:1px solid rgba(125,149,181,.6);background:linear-gradient(180deg,rgba(24,39,64,.96),rgba(12,22,38,.98));touch-action:manipulation;user-select:none;-webkit-user-select:none}'+
'.map-viewer-frame.manual-open .map-manual-controls{display:flex}'+
'.map-dpad{display:grid;grid-template-columns:36px 36px 36px;grid-template-rows:25px 30px 25px;gap:2px;align-items:center;justify-items:center;flex:0 0 auto}'+
'.map-dpad-core{grid-column:2;grid-row:2;width:16px;height:16px;border-radius:50%;border:1px solid rgba(125,149,181,.55);background:rgba(124,196,248,.10);box-shadow:inset 0 0 5px rgba(0,0,0,.5)}'+
'.map-manual-btn{display:flex;align-items:center;justify-content:center;padding:0;border:1px solid var(--frame);background:rgba(43,74,111,.82);color:#fff;border-radius:7px;font-family:inherit;font-weight:900;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none;box-shadow:0 2px 5px rgba(0,0,0,.28)}'+
'.map-manual-btn:hover{filter:brightness(1.16)}'+
'.map-manual-btn:active{transform:translateY(1px);background:rgba(124,196,248,.28)}'+
'.map-dpad .map-manual-btn{width:34px;height:27px;font-size:16px}'+
'.map-dpad [data-map-pan="up"]{grid-column:2;grid-row:1}'+
'.map-dpad [data-map-pan="left"]{grid-column:1;grid-row:2}'+
'.map-dpad [data-map-pan="right"]{grid-column:3;grid-row:2}'+
'.map-dpad [data-map-pan="down"]{grid-column:2;grid-row:3}'+
'.map-zoom-pad{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:0 0 auto;margin-left:auto}'+
'.map-zoom-pad .map-manual-btn{width:44px;height:44px;font-size:24px;line-height:1}'+
'@media(max-width:600px){.page-overlay.popout{padding:max(6px,env(safe-area-inset-top)) 4px max(6px,env(safe-area-inset-bottom));align-items:center;align-items:safe center;justify-content:center}.page-overlay.popout .page{box-sizing:border-box;width:96vw;max-width:96vw;max-height:90vh;max-height:90dvh}.page-overlay.popout .page-head{min-height:44px;padding:5px 6px}.page-overlay.popout .page-body{padding:10px 8px 12px;max-height:calc(90vh - 44px);max-height:calc(90dvh - 44px);overflow:auto;overflow-x:hidden}.map-page{margin:-10px -8px 0;gap:6px}.map-toolbar{padding:0 8px;gap:4px;min-width:0}.map-toolbar .map-tabs{flex-wrap:nowrap;overflow-x:auto;min-width:0;scrollbar-width:none;-webkit-overflow-scrolling:touch}.map-toolbar .map-tabs::-webkit-scrollbar{display:none}.map-tab{padding:4px 10px;min-height:30px}.map-controls{padding:2px 8px;overflow-x:auto}.map-zoom-hint{padding:4px 8px;font-size:.62rem;line-height:1.45;letter-spacing:.4px}.map-pad-toggle,.page-close{width:36px;height:36px;font-size:17px}.map-manual-controls{min-height:82px;padding:6px 9px 8px}.map-dpad{grid-template-columns:38px 38px 38px;grid-template-rows:24px 30px 24px}.map-dpad .map-manual-btn{width:36px;height:28px;font-size:17px}.map-zoom-pad{gap:6px}.map-zoom-pad .map-manual-btn{width:42px;height:42px;font-size:23px}}'+
'@media(hover:none){.card-frame:hover,.nearby-card:hover,.nb-cell:hover{transform:none!important;filter:none!important}.page-overlay,.overlay{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}'+
'@media(hover:none){.page-overlay.popout.map-focus{backdrop-filter:blur(9px) saturate(.76) brightness(.68)!important;-webkit-backdrop-filter:blur(9px) saturate(.76) brightness(.68)!important}}'+
'@media(prefers-reduced-motion:reduce){#pkm-hud-win,#pkm-hud-mask,.card-frame,.nearby-card,.nb-cell,.hp-fill,.exp-fill{transition:none!important}.map-pin,.fab-update-dot,.map-island-label.hl{animation:none!important}}'+'.pkm-hud-sub{z-index:1100;background:rgba(6,10,20,.32);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}';


css+='#pkm-hud-win,#pkm-hud-inline{--frame:rgba(255,255,255,.12);--text:#f4f7fb;--dim:#98a6ba;--hp:#63c86a;--male:#61b7ff;--female:#ff7893;--pk-bg:#0d121b;--pk-surface:#151c28;--pk-surface-2:#1b2433;--pk-surface-3:#222d3e;--pk-line:rgba(255,255,255,.085);--pk-line-strong:rgba(255,255,255,.14);--pk-red:#ef5350;--pk-blue:#63b3ed;--pk-yellow:#f3cf58;--pk-green:#63c86a;color-scheme:dark}'+
'#pkm-hud-win,#pkm-hud-inline{font-family:"Segoe UI","Helvetica Neue","PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:var(--text)}'+
'.hud{background:linear-gradient(180deg,#111824 0%,#0c111a 100%);box-shadow:0 16px 40px rgba(0,0,0,.42),inset 0 0 0 1px rgba(255,255,255,.065),inset 0 1px 0 rgba(255,255,255,.035);border-radius:14px}'+
'.hud::before,.page::before{background-image:linear-gradient(135deg,rgba(99,179,237,.035),transparent 32%),radial-gradient(circle at 88% 4%,rgba(239,83,80,.055),transparent 28%);opacity:.9}'+
'.tab-panel::-webkit-scrollbar,.bag-list::-webkit-scrollbar,.fold-body::-webkit-scrollbar{width:5px}.nearby-scroll::-webkit-scrollbar,.nb-grid::-webkit-scrollbar{height:5px}'+
'.tab-panel::-webkit-scrollbar-thumb,.bag-list::-webkit-scrollbar-thumb,.fold-body::-webkit-scrollbar-thumb,.nearby-scroll::-webkit-scrollbar-thumb,.nb-grid::-webkit-scrollbar-thumb{background:rgba(152,166,186,.34);border-radius:999px}'+
'.tab-btn{background:rgba(255,255,255,.035);border-color:var(--pk-line);color:var(--dim);border-radius:8px;box-shadow:none;transition:background-color .12s ease,color .12s ease,border-color .12s ease,transform .08s ease}'+
'.tab-btn:hover{background:rgba(255,255,255,.06);color:var(--text)}'+
'.tab-btn.active{background:rgba(239,83,80,.105);border-color:rgba(239,83,80,.25);color:#fff;box-shadow:inset 0 -3px 0 var(--pk-red)}'+
'.menu-item{background:linear-gradient(180deg,rgba(31,41,57,.92),rgba(21,28,40,.96));border-color:var(--pk-line);border-radius:10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.025);transition:background-color .12s ease,border-color .12s ease,transform .08s ease}'+
'.menu-item:hover{background:linear-gradient(180deg,rgba(38,49,67,.96),rgba(25,33,47,.98));border-color:rgba(99,179,237,.28)}'+
'.menu-icon-wrap{width:30px;border-radius:8px;background:rgba(255,255,255,.045);box-shadow:inset 0 0 0 1px rgba(255,255,255,.045)}'+
'.menu-label{color:#edf3fb;text-shadow:none}.menu-badge{background:var(--pk-red);box-shadow:none}'+
'.page-overlay,.overlay,#pkm-hud-mask,.pkm-hud-sub{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'+
'.page-overlay,.overlay{background:rgba(6,10,16,.76)}#pkm-hud-mask{background:rgba(6,10,16,.66)}.pkm-hud-sub{background:rgba(5,8,13,.82)}'+
'.page-overlay.popout.map-focus{background:radial-gradient(circle at 50% 42%,rgba(27,39,56,.42),rgba(5,8,13,.88) 70%);backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'+
'.page-overlay.popout.map-focus:before{background:linear-gradient(180deg,rgba(255,255,255,.018),rgba(0,0,0,.14))}'+
'.page,.modal{background:linear-gradient(180deg,#151d2a 0%,#101722 100%);border-color:rgba(255,255,255,.13);box-shadow:0 20px 48px rgba(0,0,0,.46),inset 0 1px 0 rgba(255,255,255,.035);border-radius:12px}'+
'.page-overlay.popout.map-focus .page{box-shadow:0 20px 48px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.035)}'+
'.page-head,.modal-head{background:linear-gradient(180deg,rgba(34,45,62,.98),rgba(25,34,48,.98));border-bottom-color:var(--pk-line);box-shadow:inset 0 -2px 0 rgba(239,83,80,.42)}'+
'.page-close,.close{color:#dce5f1;text-shadow:none;transition:color .12s ease,opacity .12s ease}.page-close:hover,.close:hover{color:#ff7b78}'+
'.card-frame,.empty-frame,.info-frame,.nearby-card,.nb-cell,.nearby-grid .nearby-cell{filter:none!important}'+
'.card-frame{transition:transform .12s ease}.card-frame:hover{transform:translateY(-2px);filter:none!important}'+
'.card-bg-svg polygon{fill:rgba(27,36,51,.97)!important;stroke:rgba(255,255,255,.13)!important;stroke-width:1.35!important}'+
'.card-frame:hover .card-bg-svg polygon{fill:rgba(33,44,61,.99)!important;stroke:rgba(99,179,237,.44)!important}'+
'.empty-frame .card-bg-svg polygon{fill:rgba(18,25,36,.66)!important;stroke:rgba(255,255,255,.065)!important}'+
'.card-frame:has(.card-bg-svg polygon[fill="#D70645"]) .card-bg-svg polygon{fill:rgba(96,29,51,.92)!important;stroke:rgba(255,103,157,.38)!important}'+
'.card-frame:has(.card-bg-svg polygon[fill="#D70645"]):hover .card-bg-svg polygon{fill:rgba(111,32,58,.96)!important;stroke:rgba(255,103,157,.56)!important}'+
'.pk-img{filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}.pk-img.fainted{filter:grayscale(1) brightness(.62) drop-shadow(0 2px 2px rgba(0,0,0,.3))}'+
'.pk-name,.pk-level,.hp-num,.nearby-card-name,.dt-name,.bt-pk{color:#f4f7fb;text-shadow:0 1px 1px rgba(0,0,0,.42)}'+
'.shiny{color:#ffe477;text-shadow:0 0 5px rgba(255,228,119,.42)}.gender-sym.m{color:#69bcff;text-shadow:none}.gender-sym.f{color:#ff8199;text-shadow:none}'+
'.hp-bar,.exp-bar{background:rgba(4,7,11,.78);box-shadow:inset 0 0 0 1px rgba(255,255,255,.045)}'+
'.hp-fill.hp-high{background:linear-gradient(90deg,#72d27a,#55bd63);box-shadow:none}.hp-fill.hp-mid{background:linear-gradient(90deg,#f3d35e,#e8ba42);box-shadow:none}.hp-fill.hp-low{background:linear-gradient(90deg,#ef7a78,#e45151);box-shadow:none}'+
'.exp-fill{background:linear-gradient(90deg,#76bdf1,#579ed8);box-shadow:none}'+
'.trainer-frame,.battle-frame,.plain-frame{background:linear-gradient(180deg,rgba(27,36,51,.94),rgba(20,27,39,.96));border-color:var(--pk-line);box-shadow:0 5px 16px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.025);border-radius:10px}'+
'.info-title{color:#f5f8fc;text-shadow:none;box-shadow:inset 3px 0 0 var(--pk-red)}'+
'.info-row,.row,.task-item,.bt-item,.item-entry,.pkm-big,.pkm-forms{border-bottom-style:solid;border-bottom-color:var(--pk-line)}'+
'.info-row .k,.row .k,.bt-k,.rel-name,.nearby-sub,.modal-sub,.tr-env{color:var(--dim)}'+
'.task-text,.event-item p,.bt-text,.bt-line,.bt-side-b{color:#d9e2ee}'+
'.heart{color:#ff6d72;text-shadow:none}.heart.empty{color:#657184;opacity:.42}'+
'.cmd-panel,.src-fold,.fold-box{background:rgba(255,255,255,.025);border-color:var(--pk-line);box-shadow:none}'+
'.fold-head{background:rgba(255,255,255,.035)}.fold-head:hover{background:rgba(99,179,237,.07)}'+
'.btn-small,.cmd-btn,.cmd-tip,.bag-tab,.badge-tab,.map-tab,.dex-filter-btn,.dex-thumb-btn,.map-size-btn,.map-eye,.map-back-btn,.map-pad-toggle,.map-manual-btn{border-color:var(--pk-line);background:rgba(255,255,255,.045);color:#e8eef7;box-shadow:none;border-radius:7px;transition:background-color .12s ease,border-color .12s ease,color .12s ease,transform .08s ease}'+
'.btn-small:hover,.cmd-btn:hover,.cmd-tip:hover,.bag-tab:hover,.badge-tab:hover,.map-tab:hover,.dex-filter-btn:hover,.dex-thumb-btn:hover,.map-size-btn:hover,.map-eye:hover,.map-back-btn:hover,.map-pad-toggle:hover,.map-manual-btn:hover{filter:none!important;background:rgba(99,179,237,.095);border-color:rgba(99,179,237,.31);color:#fff}'+
'.bag-tab.active,.badge-tab.active,.map-tab.active,.dex-filter-btn.active,.map-eye.on,.map-pad-toggle.on{background:rgba(99,179,237,.14);border-color:rgba(99,179,237,.5);color:#fff;box-shadow:inset 0 -2px 0 rgba(99,179,237,.76)}'+
'.dex-filter-btn[data-f="caught"].active{background:rgba(99,200,106,.13);border-color:rgba(99,200,106,.48);color:#dcffe0}.dex-filter-btn[data-f="seen"].active{background:rgba(99,179,237,.13);border-color:rgba(99,179,237,.48);color:#e7f4ff}.dex-filter-btn[data-f="unknown"].active{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.18);color:#edf2f7}'+
'.act-btn{background:linear-gradient(180deg,rgba(40,52,72,.98),rgba(28,38,54,.98));border-color:rgba(255,255,255,.13);box-shadow:0 3px 10px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.035);text-shadow:none}'+
'.act-btn:hover{filter:none!important;background:linear-gradient(180deg,rgba(48,63,86,.99),rgba(33,45,63,.99));border-color:rgba(99,179,237,.34)}'+
'#pkm-hud-win input[type="text"],#pkm-hud-win input[type="password"],#pkm-hud-win input[type="search"],#pkm-hud-win textarea,#pkm-hud-win select,#pkm-hud-inline input[type="text"],#pkm-hud-inline input[type="password"],#pkm-hud-inline input[type="search"],#pkm-hud-inline textarea,#pkm-hud-inline select{background:#121a26!important;border-color:rgba(255,255,255,.12)!important;color:#eef3f9!important;box-shadow:inset 0 1px 2px rgba(0,0,0,.18)!important}'+
'#pkm-hud-win input[type="text"]:focus,#pkm-hud-win input[type="password"]:focus,#pkm-hud-win input[type="search"]:focus,#pkm-hud-win textarea:focus,#pkm-hud-win select:focus,#pkm-hud-inline input[type="text"]:focus,#pkm-hud-inline input[type="password"]:focus,#pkm-hud-inline input[type="search"]:focus,#pkm-hud-inline textarea:focus,#pkm-hud-inline select:focus{outline:none!important;border-color:rgba(99,179,237,.58)!important;box-shadow:0 0 0 2px rgba(99,179,237,.09)!important}'+
'.item-icon-wrap{background:rgba(255,255,255,.035);border-radius:7px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.04)}.item-icon.placeholder{background:rgba(255,255,255,.045)}'+
'.item-entry{transition:background-color .1s ease}.item-entry:not(.item-no-click):hover{background:rgba(255,255,255,.022)}'+
'.box-cell{background:rgba(255,255,255,.025);box-shadow:inset 0 0 0 1px rgba(255,255,255,.055)}.box-cell:hover{background:rgba(99,179,237,.06)}'+
'.dex-cell{background:rgba(255,255,255,.027);border-color:var(--pk-line);box-shadow:none;transition:background-color .12s ease,border-color .12s ease,transform .08s ease}.dex-cell:hover{filter:none!important;background:rgba(99,179,237,.06);border-color:rgba(99,179,237,.25)}'+
'.dex-cell.caught{background:rgba(99,200,106,.055);border-color:rgba(99,200,106,.24)}.dex-cell.seen{background:rgba(99,179,237,.04);border-color:rgba(99,179,237,.18)}.dex-cell.unknown{background:rgba(0,0,0,.16);border-color:rgba(255,255,255,.055)}'+
'.type-chip,.nb-type-chip{box-shadow:inset 0 0 0 1px rgba(255,255,255,.11);text-shadow:0 1px 1px rgba(0,0,0,.24)}'+
'.tag,.ailment,.task-tag,.nb-pill,.nb-mark{box-shadow:none}'+
'.nb-cell,.nearby-grid .nearby-cell{background:linear-gradient(180deg,rgba(31,41,57,.96),rgba(18,25,36,.98));border-color:rgba(255,255,255,.095);box-shadow:0 6px 15px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.025);transition:transform .12s ease,border-color .12s ease,background-color .12s ease}'+
'.nb-cell::before,.nearby-grid .nearby-cell::before{background:linear-gradient(135deg,rgba(255,255,255,.028),transparent 42%)}'+
'.nb-edge{height:3px;background:linear-gradient(90deg,var(--nb-accent1),var(--nb-accent2));opacity:.82}'+
'.nb-cell:hover,.nearby-grid .nearby-cell:hover{filter:none!important;transform:translateY(-2px);box-shadow:0 8px 18px rgba(0,0,0,.25),inset 0 1px 0 rgba(255,255,255,.03);border-color:rgba(99,179,237,.26)}'+
'.nb-cell.is-legendary,.nearby-grid .nearby-cell.is-legendary,.nb-cell.is-mythical,.nearby-grid .nearby-cell.is-mythical,.nb-cell.is-ultra,.nearby-grid .nearby-cell.is-ultra,.nb-cell.is-boss,.nearby-grid .nearby-cell.is-boss,.nb-cell.is-mega,.nearby-grid .nearby-cell.is-mega,.nb-cell.is-dynamax,.nearby-grid .nearby-cell.is-dynamax{box-shadow:0 6px 16px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.035)}'+
'.nb-cell.is-legendary .nb-aura,.nearby-grid .nearby-cell.is-legendary .nb-aura{opacity:.32;animation:none!important;transform:none!important}'+
'.nb-cell.is-dynamax .nb-edge,.nearby-grid .nearby-cell.is-dynamax .nb-edge{animation:none!important;opacity:.92}'+
'.nb-cell.is-shiny::after,.nearby-grid .nearby-cell.is-shiny::after{inset:0;transform:none!important;animation:none!important;opacity:.7;background:radial-gradient(circle at 86% 12%,rgba(255,242,160,.28),transparent 20%)}'+
'.nearby-action-head{background:linear-gradient(180deg,rgba(31,41,57,.96),rgba(18,25,36,.98));box-shadow:0 7px 18px rgba(0,0,0,.24);border-color:var(--nb-soft2)}'+
'.bt-card{background:linear-gradient(160deg,rgba(31,42,58,.94),rgba(18,24,35,.96));box-shadow:0 4px 11px rgba(0,0,0,.21);border-color:rgba(255,255,255,.11)}.bt-card.foe{background:linear-gradient(160deg,rgba(82,35,43,.72),rgba(30,20,26,.94))}'+
'.bt-side{border-color:var(--pk-line)}.bt-side-h{background:rgba(255,255,255,.035)}.bt-tactic,.bt-rule{background:rgba(243,207,88,.07);border-left-color:#dcbf55;color:#f7e6a5}'+
'.rel-bar{background:rgba(0,0,0,.34);box-shadow:inset 0 0 0 1px rgba(255,255,255,.04)}.rel-fill{background:linear-gradient(90deg,#e86d78,#f08b96)}'+
'.map-viewer-frame{border-color:rgba(255,255,255,.12);background:#0c131e;box-shadow:0 8px 22px rgba(0,0,0,.3)}.map-wrap{background:#0c131e}.map-manual-controls{background:linear-gradient(180deg,#182131,#111824);border-top-color:var(--pk-line)}'+
'.map-pin{background:var(--pk-red);box-shadow:0 0 0 3px rgba(239,83,80,.16),0 0 10px rgba(239,83,80,.38)}.map-spot-label.top{border-color:var(--pk-blue);box-shadow:0 0 0 2px rgba(99,179,237,.12)}'+
'#pkm-hud-btn{background:linear-gradient(180deg,#ef5b58 0 45%,#222b37 46% 53%,#f5f7fa 54% 100%);border-color:rgba(255,255,255,.72);box-shadow:0 7px 20px rgba(0,0,0,.42),0 0 0 1px rgba(0,0,0,.18);transition:transform .12s ease,box-shadow .12s ease}'+
'#pkm-hud-btn::before{content:"";position:absolute;left:50%;top:50%;width:12px;height:12px;transform:translate(-50%,-50%);border-radius:50%;background:#f7f8fa;box-shadow:0 0 0 4px #222b37,0 0 0 5px rgba(255,255,255,.42);pointer-events:none}#pkm-hud-btn:has(img)::before{display:none}'+
'#pkm-hud-btn:hover{transform:translateY(-1px);box-shadow:0 9px 24px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.2)}'+
'#pkm-hud-mapfab{background:linear-gradient(180deg,#4d86bd,#315f8f);border-color:rgba(255,255,255,.34);box-shadow:0 6px 18px rgba(0,0,0,.38)}'+
'.card-frame:hover,.nearby-card:hover,.nb-cell:hover,.dex-cell:hover,.btn-small:hover,.act-btn:hover,.cmd-btn:hover,.map-manual-btn:hover{filter:none!important}'+
'@media(max-width:600px){.hud{box-shadow:0 10px 26px rgba(0,0,0,.38),inset 0 0 0 1px rgba(255,255,255,.055)}.page,.modal{box-shadow:0 14px 34px rgba(0,0,0,.44),inset 0 1px 0 rgba(255,255,255,.025)}.nb-cell,.nearby-grid .nearby-cell{box-shadow:0 4px 11px rgba(0,0,0,.2)}}';
css+='.menu-icon-wrap{background:none;border-radius:0;box-shadow:none}'+
'.item-icon-wrap{background:none;border-radius:0;box-shadow:none}'+
'.info-title{box-shadow:none;color:#c9d5e5}'+
'.page-head,.modal-head{box-shadow:none}'+
'.pk-name,.nearby-card-name,.dt-name,.bt-pk{color:#c9d5e5}'+
'.nb-name{color:#c9d5e5}'+
'.modal-name{color:#c9d5e5}'+
'.info-row{color:#c9d5e5}'+
'.menu-label{color:#c9d5e5}'+
'.card-bg-svg polygon{stroke:rgba(255,255,255,.23)!important;stroke-width:2.2!important;fill:var(--pk-surface)!important}'+
'.empty-frame .card-bg-svg polygon{fill:color-mix(in srgb, var(--pk-bg) 40%, transparent)!important}'+
'.hud{background:linear-gradient(180deg,var(--pk-surface) 0%,var(--pk-bg) 100%)}'+
'.page,.modal{background:linear-gradient(180deg,#151d2a 0%,#101722 100%)}'+
'.trainer-frame,.battle-frame,.plain-frame,.nearby-frame{background:linear-gradient(180deg,var(--pk-surface) 0%,var(--pk-bg) 100%);border:1.8px solid rgba(255,255,255,.23);border-radius:10px}'+
'.nearby-frame{box-shadow:0 5px 16px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.025)}'+
'.menu-item{background:linear-gradient(180deg,var(--pk-surface-2) 0%,var(--pk-surface) 100%)}'+
'.nb-cell,.nearby-grid .nearby-cell{background:linear-gradient(180deg,var(--pk-surface-2) 0%,var(--pk-surface) 100%)}'+
'.bt-card{background:linear-gradient(160deg,var(--pk-surface-2) 0%,var(--pk-surface) 100%)}'+
'.nearby-action-head{background:linear-gradient(180deg,var(--pk-surface-2) 0%,var(--pk-surface) 100%)}'+
'.tab-btn.active{background:rgba(255,255,255,.08);border-color:var(--pk-line-strong);color:#fff;box-shadow:0 4px 10px rgba(0,0,0,.28);transform:translateY(-2px)}'+
'.map-viewer-frame,.map-wrap{background:#0c131e}'+
'.map-manual-controls{background:linear-gradient(180deg,#182131,#111824)}'+
'.act-btn{background:linear-gradient(180deg,var(--pk-surface-2) 0%,var(--pk-surface) 100%);border-color:var(--pk-line-strong)}'+
'.act-btn:hover{background:linear-gradient(180deg,var(--pk-surface-3) 0%,var(--pk-surface-2) 100%);border-color:var(--pk-blue)}'+
'.btn-small,.cmd-btn,.cmd-tip,.bag-tab,.badge-tab,.map-tab,.dex-filter-btn,.dex-thumb-btn,.map-size-btn,.map-eye,.map-back-btn,.map-pad-toggle,.map-manual-btn{background:rgba(255,255,255,.05)}'+
'.hud::before,.page::before{background-image:repeating-linear-gradient(0deg, rgba(150,180,220,.14) 0 2px, transparent 2px 10px, rgba(255,255,255,.05) 10px 11px, transparent 11px 20px, rgba(255,255,255,.05) 20px 21px, transparent 21px 30px, rgba(255,255,255,.05) 30px 31px, transparent 31px 40px, rgba(255,255,255,.05) 40px 41px, transparent 41px 50px),repeating-linear-gradient(90deg, rgba(150,180,220,.14) 0 2px, transparent 2px 10px, rgba(255,255,255,.05) 10px 11px, transparent 11px 20px, rgba(255,255,255,.05) 20px 21px, transparent 21px 30px, rgba(255,255,255,.05) 30px 31px, transparent 31px 40px, rgba(255,255,255,.05) 40px 41px, transparent 41px 50px);background-position:5px 5px;opacity:1}'+
'.card-bg-svg polygon{fill:color-mix(in srgb, var(--pk-bg) 59%, transparent)!important}'+
'.trainer-frame,.battle-frame,.plain-frame,.nearby-frame{background:linear-gradient(180deg, color-mix(in srgb, var(--pk-surface) 59%, transparent) 0%, color-mix(in srgb, var(--pk-bg) 59%, transparent) 100%)}'+
'.menu-item{background:linear-gradient(180deg, color-mix(in srgb, var(--pk-surface-2) 59%, transparent) 0%, color-mix(in srgb, var(--pk-surface) 59%, transparent) 100%)}'+
'.nb-cell,.nearby-grid .nearby-cell{background:linear-gradient(180deg, color-mix(in srgb, var(--pk-surface-2) 59%, transparent) 0%, color-mix(in srgb, var(--pk-surface) 59%, transparent) 100%)}'+
'.bt-card{background:linear-gradient(160deg, color-mix(in srgb, var(--pk-surface-2) 59%, transparent) 0%, color-mix(in srgb, var(--pk-surface) 59%, transparent) 100%)}'+
'.nearby-action-head{background:linear-gradient(180deg, color-mix(in srgb, var(--pk-surface-2) 59%, transparent) 0%, color-mix(in srgb, var(--pk-surface) 59%, transparent) 100%)}'+
'.fold-head{height:30px;padding:5px 12px;line-height:1}'+
'.menu-item,.nb-cell,.nearby-grid .nearby-cell,.fold-box{border:1.8px solid rgba(255,255,255,.23)}';

try{
  var _deadIds=['pkm-hud-btn','pkm-hud-mapfab','pkm-hud-mask','pkm-hud-win'];
  for(var _di=0;_di<_deadIds.length;_di++){
    var _de=document.getElementById(_deadIds[_di]);
    if(_de&&_de.parentNode){_de.parentNode.removeChild(_de);}
  }
}catch(e){}
try{
  var _ss=document.querySelectorAll('style');
  for(var _si=0;_si<_ss.length;_si++){
    var _st=_ss[_si];
    if(_st.textContent&&_st.textContent.indexOf('pkm-hud-btn')>=0&&_st.parentNode){_st.parentNode.removeChild(_st);}
  }
}catch(e){}
try{WIN.__pkmHudLoaded=true;}catch(e){}
try{
  if(WIN.__pkmHudAssetLocksHandler){WIN.removeEventListener('pkworkshop:asset-locks-changed',WIN.__pkmHudAssetLocksHandler);}
  if(WIN.__pkmHudAssetStorageHandler){WIN.removeEventListener('storage',WIN.__pkmHudAssetStorageHandler);}
  WIN.__pkmHudAssetLocksHandler=function(){try{pkmHudRenderCurrent();}catch(e){hudDiagError('asset lock refresh',e);}};
  WIN.__pkmHudAssetStorageHandler=function(e){try{if(e&&e.key==='pk_pokemon_asset_locks_v1')pkmHudRenderCurrent();}catch(ex){hudDiagError('asset lock storage',ex);}};
  hudScope.listen(WIN,'pkworkshop:asset-locks-changed',WIN.__pkmHudAssetLocksHandler);
  hudScope.listen(WIN,'storage',WIN.__pkmHudAssetStorageHandler);
}catch(e){hudDiagError('asset lock bind',e);}

if(!document.getElementById('pkm-hud-css')){
  var st=document.createElement('style');
  st.type='text/css';
  st.id='pkm-hud-css';
  st.textContent=css;
  (document.head||document.body).appendChild(st);
}

var PK_IS_TAURI=false;
try{
  var _ua2=(navigator.userAgent||'');
  var _isTauri=!!(WIN.__TAURI_INTERNALS__||WIN.__TAURI__)||/^tauri:/.test(WIN.location.protocol)||/tauri\.localhost/.test(WIN.location.hostname)||/Tauri/i.test(_ua2);
  var _isHarmony=/ArkWeb/i.test(_ua2)||/HarmonyOS/i.test(_ua2)||/OpenHarmony/i.test(_ua2);
  PK_IS_TAURI=_isTauri;
  if(_isTauri||_isHarmony){
    var _rm=document.createElement('meta');
    _rm.name='referrer';
    _rm.content='no-referrer';
    var _hd=document.head||document.documentElement;
    if(_hd)_hd.insertBefore(_rm,_hd.firstChild);
  }
}catch(e){}

var MENU=[
  {key:'bag',label:'背包',emoji:'🎒',img:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/背包.png')},
  {key:'box',label:'盒子',emoji:'📦',img:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/盒子.png')},
  {key:'rel',label:'人际关系',emoji:'💬',img:''},
  {key:'rivals',label:'劲敌',emoji:'👥',img:''},
  {key:'breeding',label:'繁育',emoji:'🥚',img:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/繁育.png'),isz:20},
  {key:'pokedex',label:'图鉴',emoji:'📖',img:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/图鉴.png')},
  {key:'badge',label:'徽章盒',emoji:'🏅',img:''},
  {key:'milestone',label:'履历',emoji:'📜',img:''},
  {key:'map',label:'地图',emoji:'🗺️',img:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/地图.png')},
  {key:'settings',label:'设置',emoji:'⚙️',img:''}
];

var DEFAULT_STAT={"训练家":{"名字":"","活力":3,"活力上限":3,"金钱":0,"徽章":"","身份":"","声望":"0 无名","气场":"无","可命令等级":10,"出身":"","里程碑":"","服装":""},"队伍":{"1":{"名字":"空"},"2":{"名字":"空"},"3":{"名字":"空"},"4":{"名字":"空"},"5":{"名字":"空"},"6":{"名字":"空"}},"附近宝可梦":{},"背包":{},"盒子":{},"人际关系":{},"任务":{"主线":"","支线":"","传说":""},"劲敌":{},"通讯录":{},"繁育":{"蛋":"","剩余步数":0,"存放":""},"世界事件":{"附近遭遇":"","地区新闻":"","区域动态":""},"战场":{"场景":"","规则":"","场上":{},"各方":{}},"环境":{"当前地点":"","日期":"","时间":"","赛程":"","行程":"","单元剧":"","战斗推进":"1回合"}};

function cloneStat(){try{if(typeof WIN.structuredClone==='function')return WIN.structuredClone(DEFAULT_STAT);}catch(e){}return JSON.parse(JSON.stringify(DEFAULT_STAT));}
function mergeStat(extra){
  var out=cloneStat();
  function m(a,b){for(var k in b){if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&a[k]&&typeof a[k]==='object'){m(a[k],b[k]);}else{a[k]=b[k];}}}
  if(extra)m(out,extra);
  return out;
}
function loadFromMvu(){
  try{
    var mv=WIN.Mvu||window.Mvu;
    if(!mv||!mv.getMvuData)return null;
    var d=null;
    try{
      var f=window.frameElement;
      if(f&&f.closest){
        var m=f.closest('.mes');
        var id=m?parseInt(m.getAttribute('mesid')||''):NaN;
        if(!isNaN(id))d=mv.getMvuData({type:'message',message_id:id});
      }
    }catch(e){}
    if(!(d&&d.stat_data&&d.stat_data.训练家)){
      try{
        var mes=WIN.document.querySelectorAll('.mes');
        for(var i=mes.length-1;i>=0;i--){
          var mid=parseInt(mes[i].getAttribute('mesid')||'');
          if(isNaN(mid))continue;
          var dd=mv.getMvuData({type:'message',message_id:mid});
          if(dd&&dd.stat_data&&dd.stat_data.训练家){d=dd;break;}
        }
      }catch(e){}
    }
    return (d&&d.stat_data&&d.stat_data.训练家)?mergeStat(d.stat_data):null;
  }catch(e){return null;}
}
function loadFromText(text){
  try{
    if(!text)return null;
    var re=/\u005B([^\u005D]+)\u005D([\s\S]*?)\u005B\/\1\u005D/g,blocks={},bm;
    while((bm=re.exec(text))!==null){
      var oo={};
      bm[2].trim().split('\n').forEach(function(line){
        var idx=line.indexOf(':');
        if(idx<0)return;
        oo[line.slice(0,idx).trim()]=line.slice(idx+1).trim();
      });
      blocks[bm[1]]=oo;
    }
    if(!blocks['训练家信息'])return null;
    var out=cloneStat(),tr=blocks['训练家信息'];
    var np=(tr['名字']||'').split('|');
    out.训练家.名字=np[0].trim();
    if(np[1]){var vv=np[1].match(/(\d+)\/(\d+)/);if(vv){out.训练家.活力=parseInt(vv[1],10);out.训练家.活力上限=parseInt(vv[2],10);}}
    var mp=(tr['金钱']||'0').split('|');
    out.训练家.金钱=parseInt(mp[0],10)||0;
    if(mp[1]){var pp=mp[1].match(/(\d+)/);if(pp)out.训练家.PP=parseInt(pp[1],10);}
    out.训练家.徽章=tr['徽章']||'';
    out.训练家.身份=tr['身份']||'';
    out.训练家.声望=tr['声望']||'0 无名';
    out.训练家.气场=tr['气场']||'无';
    out.训练家.可命令等级=parseInt(tr['可命令等级']||'0',10)||0;
    var team=blocks['队伍状态']||{};
    for(var i=1;i<=6;i++){
      var nm=team['队伍'+i+'_名字'];
      if(!nm||nm==='空')continue;
      out.队伍[String(i)]={名字:nm,英文名:'',昵称:'',等级:parseInt(team['队伍'+i+'_等级']||'1',10)||1,性别:team['队伍'+i+'_性别']||'',是否闪光:team['队伍'+i+'_是否闪光']==='是',图标:team['队伍'+i+'_图标']||'',HP:team['队伍'+i+'_HP']||'0/0',经验:team['队伍'+i+'_经验']||'0/0',属性1:team['队伍'+i+'_属性1']||'',属性2:team['队伍'+i+'_属性2']||'无',技能:team['队伍'+i+'_技能']||'',性格:team['队伍'+i+'_性格']||'',特性:team['队伍'+i+'_特性']||'',携带道具:team['队伍'+i+'_携带道具']||'无',携带道具英文:'',亲密度:parseInt(team['队伍'+i+'_亲密度']||'0',10)||0,个体值:team['队伍'+i+'_个体值']||'',精灵球:team['队伍'+i+'_精灵球']||'',精灵球英文:team['队伍'+i+'_精灵球英文']||'',孵化剩余:team['队伍'+i+'_孵化剩余']||''};
    }
    var near=blocks['附近宝可梦']||{},ng={};
    for(var k in near){var mt=k.match(/附近(\d+)_(.+)/);if(mt){ng[mt[1]]=ng[mt[1]]||{};ng[mt[1]][mt[2]]=near[k];}}
    for(var g in ng){var dd=ng[g],rawShiny=(dd['是否闪光']!=null?dd['是否闪光']:dd['闪光']),attr=String(dd['属性']||dd['类型']||'').split(/[\/、,，|]+/).map(function(x){return x.trim();}).filter(Boolean);out.附近宝可梦[g]=Object.assign({},dd,{名字:dd['名字']||dd['名称']||'',英文名:dd['英文名']||dd['EnglishName']||'',数量:parseInt(dd['数量']||dd['count']||'1',10)||1,是否闪光:/^(?:是|true|1|yes|y|闪光|異色|异色)$/i.test(String(rawShiny||'').trim()),状态:dd['状态']||dd['标签']||dd['特征']||'普通',图标:dd['图标']||dd['图片']||dd['icon']||'',属性1:dd['属性1']||dd['类型1']||attr[0]||'',属性2:dd['属性2']||dd['类型2']||attr[1]||'无',标签:dd['标签']||'',特征:dd['特征']||'',稀有度:dd['稀有度']||dd['分类']||'',形态:dd['形态']||dd['特殊形态']||''});}
    for(var bk in blocks){if(bk.indexOf('背包_')===0){var cat=bk.replace('背包_','');var its=blocks[bk];for(var it in its){var ps=its[it].split(',');out.背包[it]={类型:cat,数量:parseInt(ps[0],10)||0,图标:(ps[1]||'').trim()};}}}
    var rel=blocks['人际关系']||{};
    for(var rn in rel){var rv=rel[rn].match(/(\d+)/);out.人际关系[rn]={好感度:rv?parseInt(rv[1],10):0};}
    return out;
  }catch(e){return null;}
}
function loadStatDataLight(){
  var d=loadFromMvu();
  if(d)return d;
  try{var backup=JSON.parse(localStorage.getItem('pk_mvu_backup_'+chatKey())||'null');if(backup&&backup.训练家)return backup;}catch(e){}
  try{
    var el=WIN.document.querySelector('.statusbar-data-source')||document.querySelector('.statusbar-data-source');
    if(el){
      var t=loadFromText(el.value||el.textContent||'');
      if(t)return t;
    }
  }catch(e){}
  return cloneStat();
}
function loadStatData(){
  var d=loadFromMvu();
  if(d){try{localStorage.setItem('pk_mvu_backup_'+chatKey(),JSON.stringify(d));}catch(e){}return d;}
  return loadStatDataLight();
}

var stat_data=loadStatData();

var hudLocationIndex=new Map(),hudLocationIndexDirty=true,hudStateRevCounter=1,hudStateFingerprint='';
function hudRebuildLocationIndex(){
  var idx=new Map();
  function add(id,loc){id=String(id||'');if(!id)return;var a=idx.get(id);if(!a){a=[];idx.set(id,a);}a.push(loc);}
  try{var t=(stat_data&&stat_data.队伍)||{};for(var i=1;i<=6;i++){var p=t[String(i)],id=hudPokemonId(p);if(id)add(id,{type:'team',slot:String(i),pokemon:pkmHudClone(p)});}var bs=(stat_data&&stat_data.盒子)||{};Object.keys(bs).forEach(function(b){var box=bs[b]||{};Object.keys(box).forEach(function(sl){var p2=box[sl],id2=hudPokemonId(p2);if(id2)add(id2,{type:'box',box:String(b),slot:String(sl),pokemon:pkmHudClone(p2)});});});}catch(e){hudDiagError('location index',e);}
  hudLocationIndex=idx;hudLocationIndexDirty=false;hudDiagInc('locationIndexRebuild');return idx;
}
function hudComputeStateFingerprint(){try{var raw=JSON.stringify({队伍:(stat_data&&stat_data.队伍)||{},盒子:(stat_data&&stat_data.盒子)||{}}),h=2166136261;for(var i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16)+':'+raw.length;}catch(e){return '';}}
function hudMarkStateDirty(reason){hudLocationIndexDirty=true;hudStateRevCounter++;if(hudStateRevCounter>2147483000)hudStateRevCounter=1;hudStateFingerprint=hudComputeStateFingerprint();if(reason)hudDiagEvent('state',reason);}
function hudExternalStateChanged(){
  try{var fp=hudComputeStateFingerprint();if(fp!==hudStateFingerprint){hudStateFingerprint=fp;hudLocationIndexDirty=true;hudStateRevCounter++;if(hudStateRevCounter>2147483000)hudStateRevCounter=1;return true;}}catch(e){}return false;
}
function hudEnsureLocationIndex(){if(hudLocationIndexDirty)hudRebuildLocationIndex();return hudLocationIndex;}
try{hudExternalStateChanged();hudRebuildLocationIndex();}catch(e){}


var __pkmHudPersistQueue=Promise.resolve();

var __pkmHudPersistEpoch=0;
function pkmHudClone(v){try{if(typeof WIN.structuredClone==='function')return WIN.structuredClone(v);}catch(e){}try{return JSON.parse(JSON.stringify(v));}catch(e2){return v;}}
function pkmHudMvuTarget(){
  try{
    var mv=WIN.Mvu||window.Mvu;
    if(!mv||typeof mv.getMvuData!=='function')return null;
    try{
      var latest=mv.getMvuData({type:'message',message_id:'latest'});
      if(latest&&latest.stat_data&&latest.stat_data.队伍){
        return {mv:mv,data:latest,opt:{type:'message',message_id:'latest'}};
      }
    }catch(e){}
    var mes=[];
    try{mes=WIN.document.querySelectorAll('.mes');}catch(e){}
    for(var i=mes.length-1;i>=0;i--){
      var id=parseInt(mes[i].getAttribute('mesid')||'',10);
      if(isNaN(id))continue;
      try{
        var d=mv.getMvuData({type:'message',message_id:id});
        if(d&&d.stat_data&&d.stat_data.队伍){
          return {mv:mv,data:d,opt:{type:'message',message_id:id}};
        }
      }catch(e){}
    }
  }catch(e){}
  return null;
}
function pkmHudPersistStatData(opt){
  opt=opt||{};
  pkmLastLocalWrite=Date.now();
  try{var _ic=hudPhoneIdentityCore();if(_ic&&typeof _ic.guardStatData==='function'){var _gr=_ic.guardStatData(stat_data,{source:'hud-persist'});if(_gr&&_gr.recovered)hudDiagEvent('identity-guard','restored '+_gr.recovered+' missing ID(s) before MVU persist');}}catch(e){hudDiagError('identity guard before persist',e);}
  hudMarkStateDirty(opt.force?'authoritative-persist':'local-persist');
  var epoch=(opt.epoch==null?__pkmHudPersistEpoch:Number(opt.epoch)||0);
  var snap=pkmHudClone(stat_data);
  __pkmHudPersistQueue=__pkmHudPersistQueue.catch(function(){return false;}).then(function(){
    
    if(!opt.force&&epoch!==__pkmHudPersistEpoch)return false;
    var t=pkmHudMvuTarget();
    if(!t||!t.mv||typeof t.mv.replaceMvuData!=='function')return false;
    var n=pkmHudClone(t.data)||{};
    n.stat_data=snap;
    var p;
    try{p=t.mv.replaceMvuData(n,t.opt);}catch(e){return false;}
    return Promise.resolve(p).then(function(){
      try{localStorage.setItem('pk_mvu_backup_'+chatKey(),JSON.stringify(snap));}catch(e){}
      try{hudRebuildLocationIndex();}catch(e){}
      try{pkmAutoSnap=pkmStateSnapshot(snap);}catch(e){}
      return true;
    }).catch(function(){return false;});
  });
  return __pkmHudPersistQueue;
}
function pkmHudAuthoritativeAssetMutation(opt){
  opt=opt&&typeof opt==='object'?opt:{};
  var action=String(opt.action||''),id=String(opt.pokemonId||opt.pokemon_id||'').trim();
  if(!id)return Promise.reject(new Error('缺少永久精灵ID'));
  if(action!=='remove-box-by-id'&&action!=='replace-box-by-id')return Promise.reject(new Error('HUD 不支持该资产变动：'+action));
  var loc=hudFindPokemonLocations(id);
  if(loc.length>1)return Promise.reject(new Error('HUD 检测到 '+loc.length+' 个同一精灵ID实体，已拒绝自动修改'));
  if(!loc.length)return Promise.resolve({ok:true,notFound:true,pokemonId:id});
  var hit=loc[0];
  if(hit.type!=='box')return Promise.reject(new Error('同ID精灵当前位于队伍，不能由云仓自动清理'));
  stat_data.盒子=stat_data.盒子||{};
  var box=stat_data.盒子[String(hit.box)];
  if(!box)return Promise.reject(new Error('HUD 盒子位置已变化，请重新扫描'));
  var current=box[String(hit.slot)];
  if(!current||hudPokemonId(current)!==id)return Promise.reject(new Error('HUD 精灵位置已变化，请重新扫描'));
  var replacement=(opt.replacement&&typeof opt.replacement==='object')?pkmHudClone(opt.replacement):{名字:'空'};
  var prevSlotVal=current;
  box[String(hit.slot)]=replacement;
  __pkmHudPersistEpoch++;
  var authoritativeEpoch=__pkmHudPersistEpoch;
  return pkmHudPersistStatData({force:true,epoch:authoritativeEpoch}).then(function(ok){
    if(!ok){box[String(hit.slot)]=prevSlotVal;hudMarkStateDirty('authoritative-rollback');hudRebuildLocationIndex();throw new Error('HUD 权威资产状态写回 MVU 失败');}
    try{pkmHudRenderCurrent();}catch(e){}
    return {ok:true,pokemonId:id,type:'box',box:String(hit.box),slot:String(hit.slot),replacement:pkmHudClone(replacement),stateRevision:hudStateRevision()};
  });
}
function pkmHudRenderCurrent(){
  try{render();resizeFrame();try{pkmPartnerDotsRefresh();}catch(e){}return true;}catch(e){return false;}
}

var winMode='0';
try{winMode=localStorage.getItem('pk_winmode')||'0';}catch(e){winMode='0';}
function lsGet(key,fb){
  if(hudIsCacheKey(key)){
    if(Object.prototype.hasOwnProperty.call(hudCacheMem,key)){hudCacheTouch(key);return pkmHudClone(hudCacheMem[key]);}
    try{var raw=localStorage.getItem(key);if(raw!=null){var v=raw;try{v=JSON.parse(raw);}catch(e){}hudCacheMem[key]=v;hudCachePut(key,v).then(function(ok){if(ok)try{localStorage.removeItem(key);}catch(e){}});return pkmHudClone(v);}}catch(e){hudDiagError('cache legacy read',e);}
    return fb;
  }
  try{var v2=JSON.parse(localStorage.getItem(key));return (v2==null)?fb:v2;}catch(e){return fb;}
}
function lsSet(key,v){
  if(hudIsCacheKey(key)){hudCachePut(key,pkmHudClone(v));return;}
  try{localStorage.setItem(key,JSON.stringify(v));}catch(e){hudDiagError('localStorage set '+key,e);}
}
var DIY_INPUT_STYLE='width:100%;box-sizing:border-box;padding:6px 10px;margin-bottom:6px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none;display:block';
var diyType='move';
var diyStorageRawSeen='';
var hudDiyNameIndex=new Map();
var hudDiyMigrationPromise=null,hudDiyMigrationTimer=0;
var hudDiyLastVisualFingerprint='',hudDiyVisualRefreshTimer=0,hudDiyVisualRefreshForce=false;
function diyNormalizeData(d){
  d=(d&&typeof d==='object')?d:{};
  d.move=(d.move&&typeof d.move==='object')?d.move:{};
  d.ability=(d.ability&&typeof d.ability==='object')?d.ability:{};
  d.item=(d.item&&typeof d.item==='object')?d.item:{};
  d.pokemon=(d.pokemon&&typeof d.pokemon==='object')?d.pokemon:{};
  return d;
}
function hudDiyIndexKey(n){return String(n||'').trim().toLowerCase();}
function hudBuildDiyIndex(){
  var idx=new Map(),bucket=(diyData&&diyData.pokemon)||{};
  function put(n,rootKey,root,stage,stageIndex){if(!n)return;var keys=[String(n).trim(),baseName(String(n).trim())];for(var q=0;q<keys.length;q++){var k=hudDiyIndexKey(keys[q]);if(k&&!idx.has(k))idx.set(k,{rootKey:String(rootKey),root:root,stage:stage,stageIndex:stageIndex});}}
  Object.keys(bucket).forEach(function(rootKey){var root=bucket[rootKey];if(!root)return;put(rootKey,rootKey,root,root,-1);put(root.name,rootKey,root,root,-1);if(Array.isArray(root.chain))root.chain.forEach(function(st,i){if(st)put(st.name,rootKey,root,st,i);});});
  hudDiyNameIndex=idx;hudDiagInc('diyIndexRebuild');return idx;
}
function hudDiyLookup(name){if(!name)return null;var k=hudDiyIndexKey(String(name).trim()),x=hudDiyNameIndex.get(k);if(x)return x;var b=hudDiyIndexKey(baseName(String(name).trim()));return hudDiyNameIndex.get(b)||null;}
function diyLoad(){
  try{var raw=localStorage.getItem('pk_diy')||'';diyStorageRawSeen=raw;var d=raw?JSON.parse(raw):null;if(d&&typeof d==='object')return diyNormalizeData(d);}catch(e){hudDiagError('DIY load',e);}
  return {move:{},ability:{},item:{},pokemon:{}};
}
var diyData=diyLoad();
hudBuildDiyIndex();
diyPreloadImages();
hudScope.setTimeout(function(){hudMigrateInlineDiyAssets();},120);

function hudLegacyDiySnapshot(){
  // Never expose the live diyData object. Older Phone Suite bridges historically hydrated
  // pkidb:// references by mutating the returned object to blob:, which could race with
  // HUD canonicalization and cause a pkidb <-> blob refresh loop.
  try{return JSON.parse(JSON.stringify(diyData||{move:{},ability:{},item:{},pokemon:{}}));}
  catch(e){return {move:{},ability:{},item:{},pokemon:{}};}
}
try{WIN.__pkmDiyData=function(){return hudLegacyDiySnapshot();};}catch(e){}
try{if(window!==WIN)window.__pkmDiyData=function(){return hudLegacyDiySnapshot();};}catch(e){}
var diyDelStep=0,diyDelType='move',diyDelName='';
var diyEditingName='';
var diyClearStep=0;
function diySyncFromStorage(force){
  try{
    var raw=localStorage.getItem('pk_diy')||'';
    if(!force&&raw===diyStorageRawSeen)return false;
    diyStorageRawSeen=raw;
    var d=raw?JSON.parse(raw):null;
    if(d&&typeof d==='object'){diyData=diyNormalizeData(d);hudBuildDiyIndex();diyPreloadImages();return true;}
  }catch(e){hudDiagError('DIY sync',e);}
  return false;
}
function diyCanonicalizeRuntimeUrls(v){
  if(typeof v==='string')return hudDiyRefByBlob[v]||v;
  if(Array.isArray(v))return v.map(diyCanonicalizeRuntimeUrls);
  if(v&&typeof v==='object'){Object.keys(v).forEach(function(k){v[k]=diyCanonicalizeRuntimeUrls(v[k]);});}
  return v;
}
function diySave(opt){
  opt=opt||{};
  try{
    diyData=diyNormalizeData(diyCanonicalizeRuntimeUrls(diyData));
    var raw=JSON.stringify(diyData);
    localStorage.setItem('pk_diy',raw);diyStorageRawSeen=raw;hudBuildDiyIndex();
  }catch(e){hudDiagError('DIY save',e);}
  diyPreloadImages();
  if(!opt.skipAssetMigration)hudScheduleDiyMigration(40);
}
function hudScheduleDiyMigration(delay){
  if(hudDiyMigrationTimer)hudScope.clearTimeout(hudDiyMigrationTimer);
  hudDiyMigrationTimer=hudScope.setTimeout(function(){
    hudDiyMigrationTimer=0;
    Promise.resolve(hudMigrateInlineDiyAssets()).catch(function(e){hudDiagError('DIY scheduled migrate',e);});
  },Math.max(20,Number(delay)||40));
}
function hudDiyVisualFingerprint(){
  var raw='';
  try{raw=localStorage.getItem('pk_diy')||'';}catch(e){}
  if(!raw){try{raw=JSON.stringify(diyData||{});}catch(e){raw='';}}
  var h=2166136261;
  for(var i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}
  return (h>>>0).toString(16)+':'+raw.length;
}
function hudRefreshDiyVisuals(force){
  var synced=false;
  try{synced=diySyncFromStorage(false);}catch(e){}
  var fp=hudDiyVisualFingerprint();
  // Always hydrate existing <img data-pkidb> nodes, but rebuild panels only when
  // the canonical DIY data actually changed (or an explicit caller forces it).
  hudHydrateDiyDomOnly();
  if(!force&&!synced&&fp===hudDiyLastVisualFingerprint){hudDiagInc('diyVisualRendersSkipped');return false;}
  hudDiyLastVisualFingerprint=fp;
  try{hudBuildDiyIndex();diyPreloadImages();}catch(e){}
  try{pkmHudRenderCurrent();hudDiagInc('diyVisualRenders');}catch(e){hudDiagError('DIY visual render',e);return false;}
  hudHydrateDiyDomOnly();
  return true;
}
function hudScheduleDiyVisualRefresh(force){
  hudDiyVisualRefreshForce=hudDiyVisualRefreshForce||!!force;
  if(hudDiyVisualRefreshTimer)return;
  hudDiyVisualRefreshTimer=hudScope.setTimeout(function(){
    var f=hudDiyVisualRefreshForce;hudDiyVisualRefreshForce=false;hudDiyVisualRefreshTimer=0;
    hudRefreshDiyVisuals(f);
  },70);
}
hudDiyLastVisualFingerprint=hudDiyVisualFingerprint();
try{hudScope.listen(WIN,'pkworkshop:diy-imported',function(){
  try{
    diySyncFromStorage(true);hudBuildDiyIndex();diyPreloadImages();
    Promise.resolve(hudMigrateInlineDiyAssets()).then(function(){hudScheduleDiyVisualRefresh(true);},function(){hudScheduleDiyVisualRefresh(true);});
  }catch(e){hudDiagError('Workshop DIY sync event',e);}
});}catch(e){}
try{hudScope.listen(WIN,'pkworkshop:diy-runtime-hydrated',function(){
  // This event means image URLs were hydrated, not that DIY data changed.
  // Re-resolve DOM images only; never rebuild the HUD or animate the manual refresh button.
  hudHydrateDiyDomOnly();hudDiagInc('diyRuntimeHydratedEvents');
});}catch(e){}
try{hudScope.listen(WIN,'storage',function(e){if(e&&e.key==='pk_diy'){try{diySyncFromStorage(true);}catch(_){}hudScheduleDiyVisualRefresh(false);}});}catch(e){}
function hudMigrateInlineDiyAssets(){
  if(hudDiyMigrationPromise)return hudDiyMigrationPromise;
  try{var ps=(WIN.__PokemonPhoneSuite||window.__PokemonPhoneSuite),lib=ps&&ps.diyLibrary;if(lib&&Number(lib.schema||0)>=2){diyPreloadImages();hudHydrateDiyDomOnly();hudDiagInc('diyExternalOwnerMigrationSkips');return Promise.resolve(false);}}catch(e){}
  hudDiyMigrationPromise=(async function(){
    var jobs=[],changed=false;
    function one(obj,key){
      if(!obj||!obj[key])return;
      var v=String(obj[key]||'');
      if(/^data:image\//i.test(v))jobs.push(hudDiyAssetStoreBlob(hudDataUrlBlob(v)).then(function(ref){obj[key]=ref;changed=true;}));
      else if(v.indexOf(HUD_DIY_SCHEME)===0)hudDiyAssetResolve(v);
      else if(/^blob:/i.test(v))jobs.push(hudDiyAssetPersistValue(v).then(function(ref){if(ref&&ref!==v){obj[key]=ref;changed=true;}}).catch(function(e){hudDiagError('DIY blob migrate',e);}));
    }
    try{
      Object.keys((diyData&&diyData.pokemon)||{}).forEach(function(k){var o=diyData.pokemon[k];one(o,'img');if(o&&Array.isArray(o.chain))o.chain.forEach(function(st){one(st,'img');});});
      Object.keys((diyData&&diyData.item)||{}).forEach(function(k){one(diyData.item[k],'img');});
    }catch(e){hudDiagError('DIY asset scan',e);}
    if(!jobs.length)return false;
    try{
      await Promise.all(jobs);
      if(changed){diySave({skipAssetMigration:true});hudDiagEvent('DIY','内联图片（DataURL/blob）已迁入 IndexedDB');}
      return changed;
    }catch(e){hudDiagError('DIY asset migrate',e);return false;}
  })().finally(function(){hudDiyMigrationPromise=null;});
  return hudDiyMigrationPromise;
}

function diyPreloadImages(){
  try{
    var seen={};
    function add(u){
      u=String(u==null?'':u).trim();
      if(!u||seen[u])return;seen[u]=1;
      if(u.indexOf(HUD_DIY_SCHEME)===0){hudDiyAssetResolve(u);return;}
      if(!/^(?:https?:\/\/|data:image\/)/i.test(u))return;
      try{var im=new Image();try{im.referrerPolicy='no-referrer';}catch(e2){}im.onerror=function(){try{im.onerror=null;}catch(e3){}};im.src=u;}catch(e4){}
    }
    var p=diyData.pokemon||{};
    for(var k in p){
      var o=p[k];
      if(!o)continue;
      add(o.img);
      if(o.chain){for(var i=0;i<o.chain.length;i++){var st=o.chain[i];if(st)add(st.img);}}
    }
    var it=diyData.item||{};
    for(var k2 in it){var io=it[k2];if(io)add(io.img);}
  }catch(e){}
}
function diyRefreshTeam(){
  try{
    cards=buildCards();
    var grid=document.querySelector('#tab-1 .grid');
    if(grid){grid.outerHTML=teamHTML();}
    resolvePkmImgs(document);resolveItemImgs(document);hudResolvePkidbImages(document);resizeFrame();
  }catch(e){hudDiagError('DIY team refresh',e);}
}


var PKM_ASSET_LOCKS_KEY='pk_pokemon_asset_locks_v1';
function hudPhoneIdentityCore(){try{return (WIN.__PokemonPhoneSuite&&WIN.__PokemonPhoneSuite.pokemonIdentity)||(window.__PokemonPhoneSuite&&window.__PokemonPhoneSuite.pokemonIdentity)||null;}catch(e){return null;}}
function hudPokemonId(p){try{var c=hudPhoneIdentityCore();if(c&&typeof c.readId==='function')return String(c.readId(p)||'');}catch(e){}p=p&&typeof p==='object'?p:{};return String(p.精灵ID||p.pokemonId||p.pokemon_id||p.培育实例ID||p.nurseryInstanceId||p.instanceId||'').trim();}
function hudPokemonReferenceId(ref){try{var c=hudPhoneIdentityCore();if(c&&typeof c.referenceId==='function')return String(c.referenceId(ref)||'');}catch(e){}ref=ref&&typeof ref==='object'?ref:{};return String(ref.pokemonId||ref.pokemon_id||ref.instanceId||hudPokemonId(ref.pokemon)||'').trim();}
function hudIsCloudStub(p){return !!(p&&typeof p==='object'&&(p.云端引用===true||p.云端引用===1||String(p.云端状态||'').toLowerCase()==='cold'||String(p.云端状态||'').toLowerCase()==='cloud'));}
function hudAssetChatKey(){try{var ST=WIN&&WIN.SillyTavern,ctx=ST&&ST.getContext?ST.getContext():null,id=ctx&&((typeof ctx.getCurrentChatId==='function'&&ctx.getCurrentChatId())||ctx.chatId);if(id!==undefined&&id!==null&&String(id)!=='')return 'chat:'+String(id);}catch(e){}return '';}
function hudAssetLocks(){try{var x=JSON.parse(WIN.localStorage.getItem(PKM_ASSET_LOCKS_KEY)||'null'),ck=hudAssetChatKey();if(!x||!Array.isArray(x.locks))return [];if(ck&&x.chatKey&&String(ck)!==String(x.chatKey))return [];return x.locks;}catch(e){return [];}}
function hudPokemonLockById(id){id=String(id||'');if(!id)return null;var a=hudAssetLocks();for(var i=0;i<a.length;i++)if(String(a[i]&&a[i].pokemonId||'')===id)return a[i];return null;}
function hudPokemonLock(p){return hudPokemonLockById(hudPokemonId(p));}
function hudAssertPokemonMutable(p,action){if(!p||!p.名字||p.名字==='空')return true;try{var c=hudPhoneIdentityCore();if(c&&typeof c.inspect==='function'){var ii=c.inspect(p);if(ii.conflict){hudMsg('这只精灵包含互相冲突的永久ID，已禁止'+String(action||'修改')+'；请先到小手机 → 培育中心 → 数据完整性处理。');return false;}if(ii.id&&!ii.valid){hudMsg('这只精灵的永久ID格式异常，已禁止'+String(action||'修改')+'；请先到小手机的数据完整性工具检查。');return false;}}}catch(e){hudDiagError('pokemon identity mutable guard',e);return false;}if(hudIsCloudStub(p)){hudMsg('这是得文云仓的冷存引用，不能在 HUD 中直接'+String(action||'修改')+'。请到小手机 → 培育中心 → 得文云仓正式取回。');return false;}var l=hudPokemonLock(p);if(l){var label=String(l.type||'资产事务');hudMsg('这只精灵正在执行「'+label+'」，HUD 已暂时锁定'+String(action||'修改')+'操作。请先在小手机完成/恢复该事务。');return false;}return true;}
function hudPhoneAssetBridge(){try{return (WIN.__PokemonPhoneSuite&&WIN.__PokemonPhoneSuite.pokemonAssets)||(window.__PokemonPhoneSuite&&window.__PokemonPhoneSuite.pokemonAssets)||null;}catch(e){return null;}}
function hudEnsurePokemonIdentity(p){
  if(!p||typeof p!=='object'||!p.名字||p.名字==='空')return '';
  try{var c=hudPhoneIdentityCore();if(c){var id0=typeof c.readId==='function'?String(c.readId(p)||''):'';if(id0)return id0;if(typeof c.guardStatData==='function'){var tmp={队伍:{'1':p},盒子:{}};c.guardStatData(tmp,{source:'hud-ensure'});id0=typeof c.readId==='function'?String(c.readId(p)||''):'';if(id0)return id0;}if(typeof c.ensureRuntime==='function'){id0=String(c.ensureRuntime(p,{source:'hud-ensure'})||'');if(id0)return id0;}if(Number(c.schema||0)>=3)return '';if(typeof c.ensure==='function')return String(c.ensure(p)||'');}}catch(e){hudDiagError('pokemon identity core ensure',e);}
  var id=hudPokemonId(p);if(id)return id;
  try{var a=hudPhoneAssetBridge();if(a&&typeof a.makePokemonId==='function'&&typeof a.stampIdentity==='function'){id=String(a.makePokemonId()||'');if(id)a.stampIdentity(p,id);}}catch(e){}
  return hudPokemonId(p);
}
function hudRecordAssetMutation(p,opt){
  try{
    if(!p||typeof p!=='object')return false;
    hudEnsurePokemonIdentity(p);
    var a=hudPhoneAssetBridge();
    if(a&&typeof a.recordMutation==='function')return !!a.recordMutation(p,opt||{});
  }catch(e){}
  return false;
}
function hudFindPokemonLocations(id){id=String(id||'');if(!id)return [];var a=hudEnsureLocationIndex().get(id)||[];return a.map(function(x){return pkmHudClone(x);});}
function hudStateRevision(){return 'r'+String(hudStateRevCounter)+':'+String(hudStateFingerprint||hudComputeStateFingerprint()||'0');}


function hudDiyCanonicalData(){
  try{
    var raw=localStorage.getItem('pk_diy')||'';
    if(raw){var d=JSON.parse(raw);if(d&&typeof d==='object')return diyNormalizeData(d);}
  }catch(e){}
  try{diySyncFromStorage(false);}catch(e){}
  return diyNormalizeData(pkmHudClone(diyData||{}));
}
function hudResolveDiyPokemonInfo(input){
  var p=(input&&typeof input==='object')?input:{名字:String(input||'')},name=String(p.名字||p.name||'').trim();
  if(!name)return {isDiy:false,name:'',rootKey:'',stageIndex:-1,image:''};
  try{diySyncFromStorage(false);}catch(e){}
  var hit=hudDiyLookup(name);if(!hit)return {isDiy:false,name:name,rootKey:'',stageIndex:-1,image:''};
  var root=hit.root||{},stage=hit.stage||root,img=String(stage.img||root.img||'').trim();
  if(!img&&root.chain&&root.chain.length){for(var z=0;z<root.chain.length;z++){if(root.chain[z]&&root.chain[z].img){img=String(root.chain[z].img);break;}}}
  return {isDiy:true,name:name,rootKey:String(hit.rootKey||''),stageIndex:Number(hit.stageIndex),stageName:String(stage.name||name),image:img,root:pkmHudClone(root),stage:pkmHudClone(stage)};
}


(function(){
  var api={
    version:'2.12.0',
    capabilities:{nearbyVisualV3:true,nearbyDiagnostics:true,pokemonIdentity:true,pokemonIdentityCore:true,pokemonIdentityMigrationV3:true,identityGuard:true,pokemonReferenceV2:true,assetLocks:true,cloudStubs:true,stateRevision:true,locations:true,assetMutationBridge:true,authoritativeAssetMutation:true,diyCanonicalData:true,diyPokemonResolver:true,spriteProviders:true,dynamicSpriteUrls:true,diyBundleInstallV2:true,diyWorldbookSync:false,diyAssetCanonicalRef:true,diyAssetPersistence:true,diyAssetHydrationV2:true,diyHydrationDomOnlyV1:true,programmaticRefreshGuardV1:true,silentMvuRefresh:true,pendingWriteBarrier:true,diyExternalOwnerV1:true,diyExternalOwnerV2:true,diyEditorUi:false,diyWorldbookOnlyCompatV1:false,diyWorldbookWriter:false,diyReadOnlyRuntimeV1:true},
    getStatData:function(){return pkmHudClone(stat_data);},
    getNearbyDiagnostics:function(){try{return pkmHudClone(nearbyDiagnostics());}catch(e){return [];}},
    getTeam:function(){return pkmHudClone((stat_data&&stat_data.队伍)||{});},
    getBoxes:function(){return pkmHudClone((stat_data&&stat_data.盒子)||{});},
    getPokemon:function(id){var a=hudFindPokemonLocations(id);return a.length?pkmHudClone(a[0]):null;},
    findPokemonLocations:function(id){return hudFindPokemonLocations(id);},
    getPokemonLock:function(id){var x=hudPokemonLockById(id);return x?pkmHudClone(x):null;},
    isCloudStub:function(p){return hudIsCloudStub(p);},
    ensurePokemonIdentity:function(p){return hudEnsurePokemonIdentity(p);},
    getPokemonIdentity:function(p){try{var c=hudPhoneIdentityCore();return c&&typeof c.inspect==='function'?pkmHudClone(c.inspect(p)):{id:hudPokemonId(p)};}catch(e){return {id:hudPokemonId(p)};}},
    getPokemonReferenceId:function(ref){return hudPokemonReferenceId(ref);},
    getPokemonIdentityDiagnostics:function(){try{var c=hudPhoneIdentityCore();return c&&typeof c.diagnose==='function'?c.diagnose():Promise.resolve(null);}catch(e){return Promise.resolve(null);}},
    scanLegacyPokemonIdentity:function(){try{var c=hudPhoneIdentityCore();return c&&typeof c.scanLegacy==='function'?c.scanLegacy():Promise.resolve(null);}catch(e){return Promise.resolve(null);}},
    recordAssetMutation:function(p,opt){return hudRecordAssetMutation(p,opt||{});},
    applyAssetMutation:function(opt){return pkmHudAuthoritativeAssetMutation(opt||{});},
    getStateRevision:function(){return hudStateRevision();},
    getDiyData:function(){try{var s=(WIN.__PokemonPhoneSuite||window.__PokemonPhoneSuite),lib=s&&s.diyLibrary;if(lib&&typeof lib.ready==='function'&&lib.ready()&&typeof lib.getCanonicalDataSync==='function')return pkmHudClone(lib.getCanonicalDataSync());}catch(e){}try{diySyncFromStorage(false);}catch(e){}return pkmHudClone(diyData||{});},
    getDiyDataCanonical:function(){try{var s=(WIN.__PokemonPhoneSuite||window.__PokemonPhoneSuite),lib=s&&s.diyLibrary;if(lib&&typeof lib.ready==='function'&&lib.ready()&&typeof lib.getCanonicalDataSync==='function')return pkmHudClone(lib.getCanonicalDataSync());}catch(e){}return pkmHudClone(hudDiyCanonicalData());},
    getDiyPokemonInfo:function(input){return pkmHudClone(hudResolveDiyPokemonInfo(input));},
    canonicalizeImageRef:function(value){return hudDiyAssetCanonicalRef(value);},
    persistImageValue:function(value){return hudDiyAssetPersistValue(value);},
    resolveImageRef:function(value){return hudDiyAssetResolve(String(value||''));},
    refreshDiyAssets:function(){return Promise.resolve(hudMigrateInlineDiyAssets()).then(function(){hudRefreshDiyVisuals(false);return true;},function(){hudRefreshDiyVisuals(false);return false;});},
    hydrateDiyDomOnly:function(){return hudHydrateDiyDomOnly();},
    getSpriteProviders:function(){return pkmHudClone(hudSpriteProviders());},
    buildPokemonSpriteUrls:function(opt){return hudBuildPokemonSpriteUrls(opt||{}).then(function(r){return pkmHudClone(r);});},
    reloadDiy:function(){try{diySyncFromStorage(true);return hudRefreshDiyVisuals(true);}catch(e){return false;}},
    installDiyBundle:function(bundle,opt){
      opt=opt&&typeof opt==='object'?opt:{};bundle=bundle&&typeof bundle==='object'?bundle:{};if(bundle.diy&&typeof bundle.diy==='object')bundle=bundle.diy;else if(bundle.bundle&&typeof bundle.bundle==='object')bundle=bundle.bundle;
      /* v2.4.0：HUD 是只读消费者。所有 DIY / 世界书写入都必须交给 Phone Suite。 */
      var suite=null,lib=null;try{suite=(WIN.__PokemonPhoneSuite||window.__PokemonPhoneSuite);lib=suite&&suite.diyLibrary;}catch(e){}
      if(!opt.skipLocalInstall&&lib&&typeof lib.installBundle==='function'){
        return Promise.resolve(typeof lib.ensure==='function'?lib.ensure():true).then(function(){return lib.installBundle(pkmHudClone(bundle),{source:String(opt.source||'hud-compat'),overwrite:true,sourceRecord:{kind:String(opt.source||'hud-compat')}});}).then(function(rr){try{diySyncFromStorage(true);hudBuildDiyIndex();diyPreloadImages();hudRefreshDiyVisuals(true);}catch(e){}return {count:Number(rr&&rr.count||0),pokemon:Number(rr&&rr.pokemon||0),changed:Number(rr&&rr.changed||0),installed:rr&&rr.installed||[],worldbookQueued:0,worldbookScheduled:false,externalOwner:true,readOnlyHud:true};});
      }
      if(opt.skipLocalInstall){try{diySyncFromStorage(true);hudBuildDiyIndex();diyPreloadImages();hudRefreshDiyVisuals(true);}catch(e){}return {count:0,pokemon:0,changed:0,installed:[],worldbookQueued:0,worldbookScheduled:false,externalOwner:true,localInstallSkipped:true,readOnlyHud:true};}
      return Promise.reject(new Error('HUD v2.4.0 已切换为 DIY 只读运行时；请安装/启用 Phone Suite v1.43+ 后再写入 DIY。'));
    },
    persist:function(){return pkmHudPersistStatData();},
    flushPendingWrites:function(){return __pkmHudPersistQueue.catch(function(){return false;});},
    refreshView:function(){return pkmHudRenderCurrent();},
    refreshFromMvuSilent:function(){try{return hudRefreshFromMvuSilent();}catch(e){return false;}},
    refreshFromMvu:function(){try{hudRefresh();return true;}catch(e){return false;}},
    setTeamSlot:function(slot,pokemon){
      slot=String(parseInt(slot,10)||'');if(!slot||Number(slot)<1||Number(slot)>6)return Promise.reject(new Error('无效队伍位置'));
      stat_data.队伍=stat_data.队伍||{};var cur=stat_data.队伍[slot],incoming=pokemon||{名字:'空'};
      if(incoming&&incoming.名字&&incoming.名字!=='空'){if(!hudAssertPokemonMutable(incoming,'外部写入'))return Promise.reject(new Error('目标精灵永久ID冲突或当前不可写'));hudEnsurePokemonIdentity(incoming);}
      if(cur&&cur.名字&&cur.名字!=='空'&&(hudPokemonLock(cur)||hudIsCloudStub(cur)))return Promise.reject(new Error('当前队伍位置的精灵正在资产事务中或是云仓引用，拒绝外部覆盖'));
      if(incoming&&incoming.名字&&incoming.名字!=='空'&&(hudPokemonLock(incoming)||hudIsCloudStub(incoming)))return Promise.reject(new Error('目标精灵正在资产事务中或是云仓引用，拒绝通过通用 HUD API 移动'));
      var hadPrev=Object.prototype.hasOwnProperty.call(stat_data.队伍,slot),prevSlot=stat_data.队伍[slot];
      stat_data.队伍[slot]=pkmHudClone(incoming);
      return pkmHudPersistStatData().then(function(ok){
        if(!ok){if(hadPrev)stat_data.队伍[slot]=prevSlot;else delete stat_data.队伍[slot];hudMarkStateDirty('team-slot-rollback');hudRebuildLocationIndex();return false;}
        pkmHudRenderCurrent();return true;
      });
    }
  };
  try{WIN.__pkmHudApi=api;}catch(e){}
  try{if(window!==WIN)window.__pkmHudApi=api;}catch(e){}
})();

function diyGet(type,name){if(!name)return null;var t=diyData[type]||{};return t[name]||null;}
function diyHas(type,name){
  if(!name)return false;
  if(type==='pokemon')return !!hudDiyLookup(name);
  var p=diyData[type]||{};return !!(p[name]||p[baseName(name)]);
}
function diyLabel(type){return {move:'技能',ability:'特性',item:'道具',pokemon:'精灵'}[type]||'';}
function diyVal(id){var e=document.getElementById(id);return e?e.value.trim():'';}
function diyInput(id,ph){return '<input type="text" id="'+id+'" placeholder="'+esc(ph)+'" style="'+DIY_INPUT_STYLE+'">';}
function diyArea(id,ph){return '<textarea id="'+id+'" placeholder="'+esc(ph)+'" style="'+DIY_INPUT_STYLE+'min-height:56px;resize:vertical"></textarea>';}
function diyStatInput(id,ph){return '<input type="text" id="'+id+'" placeholder="'+esc(ph)+'" style="flex:1;min-width:0;box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none">';}
function diyStatsText(st){
  if(!st)return '';
  if(typeof st==='string')return st;
  return 'HP '+(st.hp||'-')+' · 攻击 '+(st.atk||'-')+' · 防御 '+(st.def||'-')+' · 特攻 '+(st.spa||'-')+' · 特防 '+(st.spd||'-')+' · 速度 '+(st.spe||'-');
}

function diyVisionDefaults(){return {provider:'openai',baseUrl:'',apiKey:'',model:'',proxyBase:'',proxyToken:'',maxTokens:'2048',rememberSecrets:false};}
var DIY_VISION_CFG_KEY='pk_vision_cfg',DIY_VISION_SESSION_SECRET='pk_vision_secret_session_v2',DIY_VISION_SAVED_SECRET='pk_vision_secret_saved_v2';
function diyVisionDefaultBase(provider){
  if(provider==='gemini')return 'https://generativelanguage.googleapis.com/v1beta';
  if(provider==='claude')return 'https://api.anthropic.com';
  return 'https://api.openai.com/v1';
}
function diyVisionDefaultPrompt(){
  return '请描述这张图片中宝可梦（精灵）的外观：包括体型、主要配色、花纹/斑纹、头部特征、眼睛、四肢、尾巴、翅膀、装饰物等。用简洁的中文写一段详细的外观描述，直接输出描述，不要多余说明。';
}
function diyVisionCfg(){
  var d=diyVisionDefaults(),c=null;
  try{c=JSON.parse(localStorage.getItem(DIY_VISION_CFG_KEY)||'null');if(c&&typeof c==='object'){['provider','baseUrl','model','proxyBase','maxTokens','rememberSecrets'].forEach(function(k){if(c[k]!=null)d[k]=c[k];});}}catch(e){}
  
  try{if(c&&(c.apiKey||c.proxyToken)){sessionStorage.setItem(DIY_VISION_SESSION_SECRET,JSON.stringify({apiKey:String(c.apiKey||''),proxyToken:String(c.proxyToken||'')}));var clean=Object.assign({},c);delete clean.apiKey;delete clean.proxyToken;localStorage.setItem(DIY_VISION_CFG_KEY,JSON.stringify(clean));}}catch(e){}
  var sec=null;
  try{sec=JSON.parse((d.rememberSecrets?localStorage.getItem(DIY_VISION_SAVED_SECRET):sessionStorage.getItem(DIY_VISION_SESSION_SECRET))||'null');}catch(e){}
  if(!sec){try{sec=JSON.parse(sessionStorage.getItem(DIY_VISION_SESSION_SECRET)||'null');}catch(e){}}
  if(sec){d.apiKey=String(sec.apiKey||'');d.proxyToken=String(sec.proxyToken||'');}
  if(!d.baseUrl)d.baseUrl=diyVisionDefaultBase(d.provider);
  return d;
}
function diyVisionSave(cfg){
  cfg=Object.assign(diyVisionDefaults(),cfg||{});
  var pub={provider:cfg.provider,baseUrl:cfg.baseUrl,model:cfg.model,proxyBase:cfg.proxyBase,maxTokens:cfg.maxTokens,rememberSecrets:!!cfg.rememberSecrets};
  var sec={apiKey:String(cfg.apiKey||''),proxyToken:String(cfg.proxyToken||'')};
  try{localStorage.setItem(DIY_VISION_CFG_KEY,JSON.stringify(pub));sessionStorage.setItem(DIY_VISION_SESSION_SECRET,JSON.stringify(sec));if(pub.rememberSecrets)localStorage.setItem(DIY_VISION_SAVED_SECRET,JSON.stringify(sec));else localStorage.removeItem(DIY_VISION_SAVED_SECRET);}catch(e){hudDiagError('vision secret save',e);}
}
function diyVisionSet(key,val){var c=diyVisionCfg();c[key]=val;diyVisionSave(c);}
var diyVisionModelsCache=[];
function diyVisionProviderChange(v){
  var c=diyVisionCfg();
  c.provider=v;c.baseUrl='';c.model='';
  diyVisionSave(c);
  diyVisionModelsCache=[];
  var b=document.getElementById('vision-base');
  if(b){b.value='';b.placeholder='API 地址，如 '+diyVisionDefaultBase(v);}
  var m=document.getElementById('vision-model');
  if(m){m.value='';m.placeholder='点击右侧选择模型';}
  var pnl=document.getElementById('vision-model-panel');
  if(pnl){pnl.style.display='none';pnl.innerHTML='';}
  diyVisionModelsMsg('已切换服务商，可重新点「选择模型」获取列表');
}
function diyVisionBtnHTML(){
  return '<div class="info-frame plain-frame"><div class="info-inner"><div class="info-title">AI 识图</div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><button type="button" class="btn-small" data-vision-settings style="background:rgba(43,74,111,.7)">🤖 AI 识图设置</button><span class="dim" style="font-size:.72rem">配置 API 后，可在精灵表单里点「AI识图」自动生成外观描述</span></div></div></div>';
}
function openVisionSettings(){
  clearBack();
  var c=diyVisionCfg();
  var provSel='<select id="vision-provider" style="'+DIY_INPUT_STYLE+'">'+
    '<option value="openai"'+(c.provider==='openai'?' selected':'')+'>OpenAI 兼容（GPT-4o 等 / 中转站）</option>'+
    '<option value="gemini"'+(c.provider==='gemini'?' selected':'')+'>Google Gemini</option>'+
    '<option value="claude"'+(c.provider==='claude'?' selected':'')+'>Anthropic Claude</option>'+
    '</select>';
  var modelRow='<div style="display:flex;gap:6px;align-items:flex-start;margin-bottom:6px">'+
    '<input type="text" id="vision-model" placeholder="点击右侧选择模型" value="'+esc(c.model)+'" style="flex:1;min-width:0;box-sizing:border-box;padding:6px 10px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none;margin-bottom:0">'+
    '<button type="button" class="btn-small" data-vision-pick style="flex-shrink:0;background:rgba(43,74,111,.7)">🎯 选择模型</button>'+
    '</div>'+
    '<div id="vision-model-panel" style="display:none;max-height:200px;overflow-y:auto;border:1px solid var(--frame);border-radius:4px;background:rgba(25,40,65,.55);margin-bottom:6px"></div>'+
    '<div id="vision-models-msg" class="dim" style="font-size:.72rem;margin-bottom:6px">点「选择模型」拉取可用模型，选择后自动填入左侧输入框；也可直接手填。</div>';
  overlay.innerHTML='<div class="modal" style="max-width:480px"><div class="modal-head"><div class="modal-name">AI 识图设置</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    '<div class="set-title" style="margin-left:0">服务商</div>'+provSel+
    '<div class="set-title" style="margin-left:0">API 地址</div><input type="text" id="vision-base" placeholder="API 地址，如 '+esc(diyVisionDefaultBase(c.provider))+'" value="'+esc(c.baseUrl)+'" style="'+DIY_INPUT_STYLE+'">'+
    '<div class="set-title" style="margin-left:0">API Key</div><input type="password" id="vision-key" placeholder="API Key（必填）" value="'+esc(c.apiKey)+'" style="'+DIY_INPUT_STYLE+'">'+
    '<div class="set-title" style="margin-left:0">模型</div>'+modelRow+
    '<div class="set-title" style="margin-left:0">最大回复长度（tokens，默认 2048，被截断就调大）</div><input type="text" id="vision-max-tokens" placeholder="2048" value="'+esc(c.maxTokens)+'" style="'+DIY_INPUT_STYLE+'">'+
    '<label class="set-opt" style="margin:6px 0"><input type="checkbox" id="vision-remember-secret"'+(c.rememberSecrets?' checked':'')+'>在本设备长期保存 API Key / 代理令牌</label>'+ 
    '<div class="dim" style="font-size:.72rem;margin-top:2px">默认仅保存到当前浏览器会话；关闭页面后 Key 会消失。只有勾选上方选项才写入长期本地存储。只有点「AI识图」时才会把图片发给所填 API。</div>'+
    '<details style="margin:8px 0"><summary class="dim" style="cursor:pointer;font-size:.78rem">🛡 跨域代理（可选：直连被 CORS 拦截时使用本机 proxy.py）</summary>'+
    '<div class="set-title" style="margin-left:0;margin-top:8px">代理地址</div><input type="text" id="vision-proxy-base" placeholder="http://127.0.0.1:8765" value="'+esc(c.proxyBase)+'" style="'+DIY_INPUT_STYLE+'">'+
    '<div class="set-title" style="margin-left:0">代理令牌（proxy.py 启动后打印，可留空）</div><input type="password" id="vision-proxy-token" placeholder="留空" value="'+esc(c.proxyToken)+'" style="'+DIY_INPUT_STYLE+'">'+
    '</details>'+
    '<div class="action-btns" style="margin-top:10px"><button class="act-btn" data-vision-save>✔ 完成</button><button class="act-btn" data-close>返回</button></div>'+
    '</div></div>';
  overlay.classList.add('open');
  var vp=document.getElementById('vision-provider');
  if(vp)vp.addEventListener('change',function(){diyVisionProviderChange(vp.value);});
  var vb=document.getElementById('vision-base');
  if(vb)vb.addEventListener('input',function(){diyVisionSet('baseUrl',vb.value.trim());});
  var vk=document.getElementById('vision-key');
  if(vk)vk.addEventListener('input',function(){diyVisionSet('apiKey',vk.value.trim());});
  var vm=document.getElementById('vision-model');
  if(vm)vm.addEventListener('input',function(){diyVisionSet('model',vm.value.trim());});
  var pb=document.getElementById('vision-proxy-base');
  if(pb)pb.addEventListener('input',function(){diyVisionSet('proxyBase',pb.value.trim());});
  var pt=document.getElementById('vision-proxy-token');
  if(pt)pt.addEventListener('input',function(){diyVisionSet('proxyToken',pt.value.trim());});
  var mt=document.getElementById('vision-max-tokens');
  if(mt)mt.addEventListener('input',function(){diyVisionSet('maxTokens',mt.value.trim());});
  var pk=document.querySelector('[data-vision-pick]');
  if(pk)pk.addEventListener('click',function(e){e.stopPropagation();diyVisionPickModels();});
  var pnl=document.getElementById('vision-model-panel');
  if(pnl)pnl.addEventListener('click',function(e){var it=e.target.closest('[data-model]');if(it){diyVisionPickSelect(it.getAttribute('data-model'));}});
}
function diyVisionSaveFromModal(){
  var cfg=diyVisionCfg();
  var prov=document.getElementById('vision-provider');
  var base=document.getElementById('vision-base');
  var key=document.getElementById('vision-key');
  var model=document.getElementById('vision-model');
  var pb=document.getElementById('vision-proxy-base');
  var pt=document.getElementById('vision-proxy-token');
  var mt=document.getElementById('vision-max-tokens');
  var rs=document.getElementById('vision-remember-secret');
  if(prov)cfg.provider=prov.value;
  if(base)cfg.baseUrl=base.value.trim();
  if(key)cfg.apiKey=key.value.trim();
  if(model)cfg.model=model.value.trim();
  if(pb)cfg.proxyBase=pb.value.trim();
  if(pt)cfg.proxyToken=pt.value.trim();
  if(mt)cfg.maxTokens=mt.value.trim();
  cfg.rememberSecrets=!!(rs&&rs.checked);
  diyVisionSave(cfg);
  overlay.classList.remove('open');
  clearBack();
}
function diyVisionPickModels(){
  var cfg=diyVisionCfg();
  var prov=document.getElementById('vision-provider');
  var base=document.getElementById('vision-base');
  var key=document.getElementById('vision-key');
  if(prov)cfg.provider=prov.value;
  if(base)cfg.baseUrl=base.value.trim();
  if(key)cfg.apiKey=key.value.trim();
  if(!cfg.apiKey){diyVisionModelsMsg('请先填写 API Key');return;}
  if(diyVisionModelsCache.length){
    diyVisionRenderModelsPanel(diyVisionModelsCache);
    diyVisionModelsMsg('已缓存 '+diyVisionModelsCache.length+' 个模型，点击即可选择');
    return;
  }
  var btn=document.querySelector('[data-vision-pick]');
  if(btn){btn.textContent='⏳ 读取中…';btn.disabled=true;}
  var pnl=document.getElementById('vision-model-panel');
  if(pnl){pnl.innerHTML='<div class="dim" style="padding:8px 10px;font-size:.78rem">正在读取可用模型…</div>';pnl.style.display='';}
  diyVisionFetchModels(diyVisionModelsURL(cfg),cfg,function(list){
    diyVisionModelsCache=list||[];
    if(btn){btn.textContent='🎯 选择模型';btn.disabled=false;}
    diyVisionRenderModelsPanel(diyVisionModelsCache);
    diyVisionModelsMsg(diyVisionModelsCache.length?('已读取 '+diyVisionModelsCache.length+' 个模型，点击即可选择'):'未读取到模型，可手动填写');
  },function(err){
    if(btn){btn.textContent='🎯 选择模型';btn.disabled=false;}
    if(pnl){pnl.style.display='none';pnl.innerHTML='';}
    diyVisionModelsMsg('读取失败：'+err);
  });
}
function diyVisionRenderModelsPanel(list){
  var pnl=document.getElementById('vision-model-panel');
  if(!pnl)return;
  if(!list||!list.length){pnl.style.display='none';pnl.innerHTML='';return;}
  pnl.innerHTML=list.map(function(m){
    return '<div data-model="'+esc(m)+'" style="padding:6px 10px;font-size:.82rem;cursor:pointer;border-bottom:1px dashed rgba(170,204,255,.2);word-break:break-all">'+esc(m)+'</div>';
  }).join('');
  pnl.style.display='';
}
function diyVisionPickSelect(m){
  var inp=document.getElementById('vision-model');
  if(inp){inp.value=m;diyVisionSet('model',m);}
  var pnl=document.getElementById('vision-model-panel');
  if(pnl){pnl.style.display='none';}
  diyVisionModelsMsg('已选择模型：'+m);
}
function diyVisionModelsMsg(t){
  var el=document.getElementById('vision-models-msg');
  if(el)el.textContent=t;
}
function diyVisionModelsURL(cfg){
  if(cfg.provider==='gemini')return String(cfg.baseUrl).replace(/\/+$/,'')+'/models?key='+encodeURIComponent(cfg.apiKey);
  if(cfg.provider==='claude')return String(cfg.baseUrl).replace(/\/+$/,'')+'/v1/models';
  return String(cfg.baseUrl).replace(/\/+$/,'')+'/models';
}
function diyVisionFetchModels(url,cfg,cb,errCb){
  diyVisionDoFetch(cfg,url,'GET',null,function(j){cb&&cb(diyVisionParseModels(j));},errCb);
}
function diyVisionParseModels(j){
  var out=[];
  try{
    if(j&&Array.isArray(j.data)){for(var i=0;i<j.data.length;i++){var id=j.data[i]&&j.data[i].id;if(id)out.push(String(id));}}
    if(j&&Array.isArray(j.models)){for(var i=0;i<j.models.length;i++){var n=j.models[i]&&j.models[i].name;if(n)out.push(String(n).replace(/^models\//,''));}}
  }catch(e){}
  var seen={},res=[];
  for(var k=0;k<out.length;k++){var s=String(out[k]).trim();if(s&&!seen[s]){seen[s]=1;res.push(s);}}
  return res;
}
function diyEvoEnsureDescShown(p){
  if(!diyEvoDescShow[p]){
    diyEvoDescShow[p]=true;
    var w=document.getElementById('evo-desc-wrap-'+p);
    if(w){w.innerHTML=diyEvoDescHTML(p);diyEvoDescAutosize(p);}
    var b=document.getElementById('evo-desc-btn-'+p);
    if(b)b.textContent='✕ 收起外观描述';
  }
}
function diyEvoUpload(p){
  p=parseInt(p,10);
  var f=document.getElementById('evo-img-file-'+p);
  if(f)f.click();
}
function diyEvoFileChange(input){
  var p=parseInt(String(input.id).replace('evo-img-file-',''),10);
  if(!input.files||!input.files.length)return;
  var file=input.files[0];
  if(!/^image\//.test(file.type||'')){diyMsg('请选择图片或 GIF 文件');return;}
  if(file.size>8*1024*1024){diyMsg('文件超过 8MB，请压缩后再上传（建议 ≤2MB）');return;}
  hudDiyAssetStoreBlob(file).then(function(ref){var t=document.getElementById('evo-img-'+p);if(t)t.value=ref;hudMsg('本地图片/GIF 已保存到 IndexedDB，不再占用 localStorage；点「AI识图」可自动生成外观描述');}).catch(function(e){hudDiagError('DIY evo image store',e);diyMsg('图片保存失败：'+String(e&&e.message||e));});
}
function diyItemUpload(){var f=document.getElementById('diy-item-img-file');if(f)f.click();}
function diyItemFileChange(input){
  if(!input.files||!input.files.length)return;
  var file=input.files[0];
  if(!/^image\//.test(file.type||'')){diyMsg('请选择图片或 GIF 文件');return;}
  if(file.size>8*1024*1024){diyMsg('文件超过 8MB，请压缩后再上传（建议 ≤2MB）');return;}
  hudDiyAssetStoreBlob(file).then(function(ref){var t=document.getElementById('diy-img');if(t)t.value=ref;hudMsg('本地图片已保存到 IndexedDB，不再占用 localStorage');}).catch(function(e){hudDiagError('DIY item image store',e);diyMsg('图片保存失败：'+String(e&&e.message||e));});
}
function diyEvoVision(p){
  p=parseInt(p,10);
  var src=diyVal('evo-img-'+p);
  if(!src){diyMsg('请先上传图片或填写图片链接，再点「AI识图」');return;}
  openVisionPrompt(p,src);
}
function openVisionPrompt(p,src){
  clearBack();
  var sv=String(src||'');
  var imgHtml=(sv.indexOf(HUD_DIY_SCHEME)===0||/^data:image\//i.test(sv)||/^https?:\/\//i.test(sv))?'<div style="text-align:center;margin-bottom:8px"><img '+hudDiyImgAttrs(sv)+' style="max-width:120px;max-height:120px;object-fit:contain;image-rendering:pixelated;border:1px solid var(--frame);border-radius:4px;background:rgba(43,74,111,.3)" onerror="this.remove()"></div>':'';
  overlay.innerHTML='<div class="modal" style="max-width:480px"><div class="modal-head"><div class="modal-name">AI 识图 · 生成外观描述</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    imgHtml+
    '<div class="set-title" style="margin-left:0">识别提示词（可留空，留空用默认）</div>'+
    '<textarea id="vision-run-prompt" placeholder="'+esc(diyVisionDefaultPrompt())+'" style="'+DIY_INPUT_STYLE+'min-height:72px;resize:vertical"></textarea>'+
    '<div id="vision-run-msg" class="dim" style="font-size:.75rem;margin-bottom:6px">点击「开始识图」后会把图片和提示词发给已配置的 API。</div>'+
    '<div class="action-btns" style="margin-top:8px"><button class="act-btn" data-vision-run>▶ 开始识图</button><button class="act-btn" data-close>返回</button></div>'+
    '</div></div>';
  overlay.classList.add('open');
  hudResolvePkidbImages(overlay);
  var run=document.querySelector('[data-vision-run]');
  if(run)run.addEventListener('click',function(e){e.stopPropagation();diyVisionRunFromPrompt(p);});
}
function diyVisionRunFromPrompt(p){
  var src=diyVal('evo-img-'+p);
  var promptEl=document.getElementById('vision-run-prompt');
  var prompt=promptEl?promptEl.value:'';
  var btn=document.querySelector('[data-vision-run]');
  var msg=document.getElementById('vision-run-msg');
  if(btn){btn.textContent='⏳ 识图中…';btn.disabled=true;}
  if(msg){msg.textContent='正在调用 API 识图…';msg.style.color='';}
  diyVisionRecognize(src,prompt,function(text){
    if(btn){btn.textContent='▶ 开始识图';btn.disabled=false;}
    diyEvoEnsureDescShown(p);
    var ta=document.getElementById('evo-desc-'+p);
    if(ta){ta.value=text;diyEvoDescCache[p]=text;}
    if(msg){msg.textContent='✔ 识别成功，已填入「外观描述」：'+text;msg.style.color='#4ade80';}
  },function(err){
    if(btn){btn.textContent='▶ 开始识图';btn.disabled=false;}
    if(msg){msg.textContent='✘ 识图失败：'+err;msg.style.color='#f87171';}
  });
}
function diyVisionRecognize(src,prompt,cb,errCb){
  var cfg=diyVisionCfg();
  if(!cfg.apiKey){errCb&&errCb('未填写 API Key（在 DIY 页面「AI 识图设置」里填写）');return;}
  if(!cfg.model){errCb&&errCb('未选择模型（在 AI 识图设置里点「选择模型」）');return;}
  var s=String(src||''),pr=String(prompt||'').trim()||diyVisionDefaultPrompt();
  if(s.indexOf(HUD_DIY_SCHEME)===0){hudDiyAssetToDataUrl(s).then(function(data){diyVisionRecognizeResolved(cfg,data,pr,cb,errCb);}).catch(function(e){errCb&&errCb(String(e&&e.message||e));});return;}
  diyVisionRecognizeResolved(cfg,s,pr,cb,errCb);
}
function diyVisionRecognizeResolved(cfg,s,pr,cb,errCb){
  var isData=/^data:image\//i.test(s);
  try{if(cfg.provider==='gemini')diyVisionGemini(cfg,s,isData,pr,cb,errCb);else if(cfg.provider==='claude')diyVisionClaude(cfg,s,isData,pr,cb,errCb);else diyVisionOpenAI(cfg,s,isData,pr,cb,errCb);}catch(e){errCb&&errCb(e&&e.message?e.message:String(e));}
}
function diyVisionOpenAI(cfg,src,isData,prompt,cb,errCb){
  var url=String(cfg.baseUrl).replace(/\/+$/,'')+'/chat/completions';
  var content=[{type:'text',text:prompt},{type:'image_url',image_url:{url:src}}];
  diyVisionFetch(url,{model:cfg.model,messages:[{role:'user',content:content}],max_tokens:(parseInt(cfg.maxTokens,10)||2048)},cfg,cb,errCb);
}
function diyVisionGemini(cfg,src,isData,prompt,cb,errCb){
  var base=String(cfg.baseUrl).replace(/\/+$/,'');
  var url=base+'/models/'+encodeURIComponent(cfg.model)+':generateContent?key='+encodeURIComponent(cfg.apiKey);
  function go(dataUrl,mime){
    var parts=[{text:prompt},{inline_data:{mime_type:mime||'image/png',data:String(dataUrl).replace(/^data:image\/[^;]+;base64,/,'')}}];
    diyVisionFetch(url,{contents:[{parts:parts}],generationConfig:{maxOutputTokens:(parseInt(cfg.maxTokens,10)||2048)}},cfg,cb,errCb);
  }
  if(isData){
    var m=(src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/)||[])[1]||'image/png';
    go(src,m);
  }else{
    hudFetch(src).then(function(r){if(!r.ok)throw new Error('图片下载失败 HTTP '+r.status);return r.blob();}).then(function(b){
      var rd=new FileReader();
      rd.onload=function(){go(String(rd.result||''),b.type||'image/png');};
      rd.onerror=function(){errCb&&errCb('图片读取失败');};
      rd.readAsDataURL(b);
    }).catch(function(e){errCb&&errCb('Gemini 需要 base64：链接图片抓取失败（可能跨域），请改用上传本地图片。'+(e&&e.message?(' '+e.message):''));});
  }
}
function diyVisionClaude(cfg,src,isData,prompt,cb,errCb){
  var url=String(cfg.baseUrl).replace(/\/+$/,'')+'/v1/messages';
  var content=[];
  if(isData){
    var m=(src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/)||[])[1]||'image/png';
    content.push({type:'image',source:{type:'base64',media_type:m,data:src.replace(/^data:image\/[^;]+;base64,/,'')}});
  }else{
    content.push({type:'image',source:{type:'url',url:src}});
  }
  content.push({type:'text',text:prompt});
  diyVisionFetch(url,{model:cfg.model,max_tokens:(parseInt(cfg.maxTokens,10)||2048),messages:[{role:'user',content:content}]},cfg,cb,errCb);
}
function diyVisionProxyBase(cfg){
  var b=String(cfg.proxyBase||'').trim();
  if(!b)return '';
  return b.replace(/\/+$/,'');
}
var diyVisionActiveCtl=null;
function diyVisionCancel(){if(diyVisionActiveCtl){try{diyVisionActiveCtl.abort();}catch(e){}diyVisionActiveCtl=null;}}
function diyVisionDoFetch(cfg,url,method,body,onJson,onErr){
  diyVisionCancel();var proxy=diyVisionProxyBase(cfg),ctl=hudNewAbortController();diyVisionActiveCtl=ctl;
  var req;
  if(proxy){var ph={'Content-Type':'application/json'};if(cfg.proxyToken)ph['X-Fusion-Token']=cfg.proxyToken;var proxyKey=(cfg.provider==='gemini')?'':cfg.apiKey;req=hudFetch(proxy+'/request',{method:'POST',headers:ph,credentials:'omit',referrerPolicy:'no-referrer',body:JSON.stringify({url:url,method:method,key:proxyKey,body:body}),signal:ctl.signal,timeout:90000});}
  else{var h={'Content-Type':'application/json'};if(cfg.provider==='claude'){h['x-api-key']=cfg.apiKey;h['anthropic-version']='2023-06-01';}else if(cfg.provider==='openai'){h['Authorization']='Bearer '+cfg.apiKey;}req=hudFetch(url,{method:method,headers:h,credentials:'omit',referrerPolicy:'no-referrer',body:(method==='POST'?JSON.stringify(body):undefined),signal:ctl.signal,timeout:90000});}
  req.then(function(r){return r.text().then(function(t){var j=null;try{j=JSON.parse(t);}catch(e){}if(!r.ok)throw new Error('HTTP '+r.status+'：'+String(t).slice(0,300));return j;});}).then(function(j){onJson&&onJson(j);}).catch(function(e){var msg=e&&e.name==='AbortError'?'请求已取消或超时':(e&&e.message?e.message:String(e));if(/Failed to fetch|NetworkError|Network request failed|Load failed|TypeError/i.test(msg))msg='网络请求失败：多半是 CORS/跨域被拦截、网络不可达或混合内容。可改用「AI 识图设置」里的跨域代理（本机 proxy.py），或换支持浏览器直连的 API 地址。';onErr&&onErr(msg);}).finally(function(){if(diyVisionActiveCtl===ctl)diyVisionActiveCtl=null;});
}
function diyVisionFetch(url,body,cfg,cb,errCb){
  diyVisionDoFetch(cfg,url,'POST',body,function(j){
    var t=diyVisionExtract(j);
    if(!t){errCb&&errCb('返回内容为空（请检查模型名/API 地址）');return;}
    cb&&cb(t);
  },errCb);
}
function diyVisionExtract(j){
  try{
    if(j&&j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)return String(j.choices[0].message.content).trim();
    if(j&&j.candidates&&j.candidates[0]&&j.candidates[0].content&&j.candidates[0].content.parts){
      var ps=j.candidates[0].content.parts;
      for(var i=0;i<ps.length;i++){if(ps[i]&&ps[i].text)return String(ps[i].text).trim();}
    }
    if(j&&j.content&&j.content[0]&&j.content[0].text)return String(j.content[0].text).trim();
  }catch(e){}
  return '';
}
var TYPE_LIST=[];
var CN_NUM=['','一','二','三','四','五','六','七','八','九','十'];
var diyTypeCount=2;var diyEvoCount=1;var diyEvoTypeCounts=[];var diyEvoBranchCounts=[];var diyEvoAbiCats=[];var diyEvoDescShow=[];var diyEvoDescCache=[];var diyMoveCount=1;var diyMoveRows=[];
function diyTypeSelectHTML(i){
  var opts='<option value="">无</option>'+TYPE_LIST.map(function(t){return '<option value="'+t+'">'+t+'</option>';}).join('');
  return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px"><span style="font-size:.78rem;color:var(--dim);flex-shrink:0;min-width:44px">属性'+(CN_NUM[i]||i)+'</span><select id="diy-type-'+i+'" style="flex:1;min-width:0;box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none">'+opts+'</select></div>';
}
function diyTypesHTML(){
  var out='';
  for(var i=1;i<=diyTypeCount;i++){out+=diyTypeSelectHTML(i);}
  return out;
}
function diyAddType(){
  var vals=[];
  for(var i=1;i<=diyTypeCount;i++){var e=document.getElementById('diy-type-'+i);vals.push(e?e.value:'');}
  diyTypeCount++;
  var tc=document.getElementById('diy-types');
  if(tc)tc.innerHTML=diyTypesHTML();
  for(var j=0;j<vals.length;j++){var e2=document.getElementById('diy-type-'+(j+1));if(e2)e2.value=vals[j];}
}
var abiListCache=null,abiListLoading=false,abiListCbs=[];
function fetchAbiList(cb){
  if(abiListCache){cb&&cb(abiListCache);return;}
  var _c=lsGet('pk_abilist',null);if(_c&&_c.length){abiListCache=_c;cb&&cb(_c);return;}
  if(abiListLoading){cb&&abiListCbs.push(cb);return;}
  abiListLoading=true;
  pkmDbLoad('abil','abilities.json',['name','en'],function(store){
    var data=store&&store.data?store.data:[];
    var list=[],seen={};
    for(var i=0;i<data.length;i++){
      var n=String(data[i]&&data[i].name||'').trim();
      if(n&&!seen[n]){seen[n]=1;list.push(n);}
    }
    list.sort();
    abiListCache=list;abiListLoading=false;
    if(list.length){lsSet('pk_abilist',list);}
    var cbs=abiListCbs;abiListCbs=[];
    for(var i=0;i<cbs.length;i++){try{cbs[i](list);}catch(e){}}
    if(cb)cb(list);
  });
}
var diyAbilityCat='';
function diyAbilityWrapHTML(){
  if(diyAbilityCat==='diy'){
    var diy=Object.keys(diyData.ability||{}).sort();
    var diyHtml=diy.length?diy.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>暂无DIY特性</option>';
    return '<select id="diy-ability" style="'+DIY_INPUT_STYLE+'"><option value="">无</option>'+diyHtml+'</select>';
  }
  if(diyAbilityCat==='orig'){
    var orig=abiListCache||[];
    var origHtml=orig.length?orig.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>加载中...</option>';
    return '<input id="diy-ability-search" placeholder="搜索原有特性" style="'+DIY_INPUT_STYLE+'"><select id="diy-ability" style="'+DIY_INPUT_STYLE+'"><option value="">无</option>'+origHtml+'</select>';
  }
  return '';
}
function diyAbilityHTML(){
  return '<select id="diy-ability-cat" style="'+DIY_INPUT_STYLE+'"><option value="">选择特性类型</option><option value="orig">原有特性</option><option value="diy">DIY特性</option></select><div id="diy-ability-wrap">'+diyAbilityWrapHTML()+'</div>';
}
function diyFilterAbility(){
  var q=(document.getElementById('diy-ability-search')||{}).value||'';
  q=q.trim().toLowerCase();
  var sel=document.getElementById('diy-ability');
  if(!sel)return;
  var opts=sel.querySelectorAll('option');
  for(var i=0;i<opts.length;i++){
    var o=opts[i];
    if(!o.value){o.hidden=false;continue;}
    o.hidden=(q && o.value.toLowerCase().indexOf(q)<0);
  }
}
function diyLoadAbiOptions(){
  fetchAbiList(function(list){
    if(diyAbilityCat!=='orig')return;
    var sel=document.getElementById('diy-ability');
    if(!sel)return;
    var cur=sel.value;
    sel.innerHTML='<option value="">无</option>'+(list&&list.length?list.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>加载失败</option>');
    sel.value=cur;
  });
}
var diyLorebook='宝可梦 战斗爽MVU-大世界终极版';
try{var _dl=localStorage.getItem('pk_diy_lorebook2');if(_dl)diyLorebook=_dl;}catch(e){}
var diyLoreMode='select';
try{var _dlm=localStorage.getItem('pk_diy_loremode');if(_dlm==='input')diyLoreMode='input';}catch(e){}
var lorebookListCache=null;
var LORE_ENTRY_TEMPLATE={key:[],keysecondary:[],comment:'',content:'',constant:true,vectorized:false,selective:true,selectiveLogic:0,addMemo:false,order:100,position:0,disable:false,ignoreBudget:false,excludeRecursion:false,preventRecursion:false,matchPersonaDescription:false,matchCharacterDescription:false,matchCharacterPersonality:false,matchCharacterDepthPrompt:false,matchScenario:false,matchCreatorNotes:false,delayUntilRecursion:0,probability:100,useProbability:true,depth:4,outletName:'',group:'',groupOverride:false,groupWeight:100,scanDepth:null,caseSensitive:null,matchWholeWords:null,useGroupScoring:null,automationId:'',role:null,sticky:null,cooldown:null,delay:null,triggers:[],displayIndex:0,characterFilter:{isExclude:false,names:[],tags:[]}};
function tryParentLorebooks(){
  try{
    var w=WIN;
    if(!w)return null;
    var arr=null;
    if(w.world_names&&Array.isArray(w.world_names))arr=w.world_names;
    else if(w.lorebookNames&&Array.isArray(w.lorebookNames))arr=w.lorebookNames;
    else if(w.lorebooks&&Array.isArray(w.lorebooks))arr=w.lorebooks;
    else if(w.power_user&&w.power_user.lorebooks&&Array.isArray(w.power_user.lorebooks))arr=w.power_user.lorebooks;
    if(!arr)return null;
    return arr.map(function(x){return typeof x==='string'?x:(x&&x.name?x.name:'');}).filter(function(x){return x;});
  }catch(e){return null;}
}
function fetchLorebookList(cb){
  if(lorebookListCache){cb&&cb(lorebookListCache);return;}
  var names=[];
  try{
    var w=WIN,ST=w&&w.SillyTavern,ctx=ST&&ST.getContext?ST.getContext():null;
    if(ctx&&typeof ctx.getWorldInfoNames==='function'){
      var gl=ctx.getWorldInfoNames();
      if(Array.isArray(gl))gl.forEach(function(n){if(n)names.push(String(n));});
    }
  }catch(e){}
  try{
    var par=tryParentLorebooks();
    if(par)par.forEach(function(n){if(names.indexOf(n)<0)names.push(n);});
  }catch(e){}
  try{
    [].slice.call(document.querySelectorAll('#world_info,select[name="world_info"],#world_info_select,#world_editor_select')).forEach(function(sel){
      Array.prototype.slice.call(sel.options||[]).forEach(function(o){
        var v=String(o.value||o.text||'').trim();
        if(v&&v!=='---'&&!/^select/i.test(v)&&names.indexOf(v)<0)names.push(v);
      });
    });
  }catch(e){}
  var out=['当前世界信息'];
  names.forEach(function(n){
    var s=String(n==null?'':n).trim();
    if(!s||/^\d+$/.test(s))return;
    if(out.indexOf(s)<0)out.push(s);
  });
  lorebookListCache=out;
  cb&&cb(lorebookListCache);
}
function getCsrfToken(cb){
  hudFetch('/csrf-token')
    .then(function(r){return r.ok?r.json():Promise.reject();})
    .then(function(j){cb&&cb((j&&j.token)||'');})
    .catch(function(){cb&&cb('');});
}
function getLorebookData(name,cb){
  function parse(raw){try{var d=raw?JSON.parse(raw):null;return (d&&typeof d==='object')?d:null;}catch(e){return null;}}
  var d=null;
  try{d=parse(localStorage.getItem('world_info'));}catch(e){}
  if(d){cb&&cb(d);return;}
  try{
    var w=WIN;
    if(w&&w!==window){
      d=parse(w.localStorage.getItem('world_info'));
      if(d){cb&&cb(d);return;}
      var keys=[];
      for(var i=0;i<w.localStorage.length;i++){
        var k=w.localStorage.key(i);
        if(k&&/world|lore|wi|book|entry|info/i.test(k))keys.push(k);
      }
      try{diyMsg('父窗口相关键：'+(keys.length?keys.join(', '):'（无）'));}catch(e2){}
    }
  }catch(e){}
  try{
    var keys2=[];
    for(var j=0;j<localStorage.length;j++){
      var k2=localStorage.key(j);
      if(k2&&/world|lore|wi|book|entry|info/i.test(k2))keys2.push(k2);
    }
    try{diyMsg('本窗口相关键：'+(keys2.length?keys2.join(', '):'（无）'));}catch(e3){}
  }catch(e){}
  cb&&cb(null);
}
function saveLorebookData(name,data,cb){
  try{
    localStorage.setItem('world_info',JSON.stringify(data));
    try{var w=WIN;if(w&&w!==window)w.world_info=data;}catch(e){}
    cb&&cb(true);
  }catch(e){cb&&cb(false);}
}
function diyLoreText(type,obj){
  if(type==='move'){
    var t='技能：'+obj.name+'\n属性：'+(obj.type||'-')+'\n分类：'+(obj.cat||'-')+'\n威力：'+(obj.power||'-')+'\n命中：'+(obj.acc||'-');
    if(obj.desc)t+='\n描述：'+obj.desc;
    if(obj.eff)t+='\n详细效果：'+obj.eff;
    return t;
  }
  if(type==='ability'){
    var a='特性：'+obj.name+'\n介绍：'+(obj.text||'-');
    if(obj.detail)a+='\n详细效果：'+obj.detail;
    return a;
  }
  if(type==='item'){
    return '道具：'+obj.name+'\n介绍：'+(obj.text||'-');
  }
  var types=(obj.types&&obj.types.length)?obj.types:(obj.type?[obj.type]:[]);
  var p='精灵：'+obj.name+'\n属性：'+(types.length?types.join('/'):'-')+'\n特性：'+(obj.ability||'-');
  if(obj.moves&&obj.moves.length)p+='\n专属技能：'+diyMovesTextLore(obj);
  if(obj.item)p+='\n相关道具：'+obj.item;
  if(obj.stats)p+='\n种族值：'+diyStatsText(obj.stats);
  if(obj.desc)p+='\n外观描述：'+obj.desc;
if(obj.chain&&obj.chain.length>1)p+='\n进化链：'+diyChainText(obj);
  return p;
}
function diyLorebookValue(){
  if(diyLoreMode==='input'){
    var custom=document.getElementById('diy-lorebook-custom');
    var cv=custom?custom.value.trim():'';
    return cv||diyLorebook;
  }
  var sel=document.getElementById('diy-lorebook');
  return (sel&&sel.value)?sel.value:diyLorebook;
}
function diySetLoreMode(mode){
  diyLoreMode=(mode==='input')?'input':'select';
  try{localStorage.setItem('pk_diy_loremode',diyLoreMode);}catch(e){}
  var selWrap=document.getElementById('diy-lore-select-wrap');
  var inWrap=document.getElementById('diy-lore-input-wrap');
  var btnSel=document.getElementById('diy-lore-mode-select');
  var btnIn=document.getElementById('diy-lore-mode-input');
  var on='border-color:#7cc4f8;color:#fff;background:rgba(43,74,111,.9)';
  if(selWrap)selWrap.style.display=(diyLoreMode==='select')?'':'none';
  if(inWrap)inWrap.style.display=(diyLoreMode==='input')?'':'none';
  if(btnSel)btnSel.style.cssText=(diyLoreMode==='select')?on:'';
  if(btnIn)btnIn.style.cssText=(diyLoreMode==='input')?on:'';
}
function diyFillLorebookOptions(){
  var sel=document.getElementById('diy-lorebook');
  if(!sel)return;
  fetchLorebookList(function(list){
    if(!sel||!document.body.contains(sel))return;
    var cur=sel.value||diyLorebook;
    var h='<option value="">—— 请选择世界书 ——</option>';
    (list||[]).forEach(function(n){
      var s=String(n==null?'':n).trim();
      if(!s||/^\d+$/.test(s))return;
      h+='<option value="'+esc(s)+'"'+(s===cur?' selected':'')+'>'+esc(s)+'</option>';
    });
    sel.innerHTML=h;
  });
}
function diyLorebookHTML(){
  var selActive=diyLoreMode==='select';
  var modeBtn='<div style="display:flex;gap:6px;margin-bottom:6px">'+
    '<button type="button" id="diy-lore-mode-select" class="btn-small" style="'+(selActive?'border-color:#7cc4f8;color:#fff;background:rgba(43,74,111,.9)':'')+'">📖 选择世界书</button>'+
    '<button type="button" id="diy-lore-mode-input" class="btn-small" style="'+(!selActive?'border-color:#7cc4f8;color:#fff;background:rgba(43,74,111,.9)':'')+'">⌨ 手动输入</button>'+
    '</div>';
  var selectHtml='<div id="diy-lore-select-wrap"'+(selActive?'':' style="display:none"')+'><select id="diy-lorebook" style="'+DIY_INPUT_STYLE+'"><option value="">—— 正在读取世界书列表… ——</option></select></div>';
  var inputHtml='<div id="diy-lore-input-wrap"'+(selActive?' style="display:none"':'')+'><input type="text" id="diy-lorebook-custom" placeholder="世界书文件名，如 宝可梦DIY" value="'+esc(diyLorebook)+'" style="'+DIY_INPUT_STYLE+'"></div>';
  return '<div class="info-frame plain-frame"><div class="info-inner"><div class="info-title">写入世界书(推荐自建外挂世界书，方便删除，删除缓存不会删除世界书条目，只会关闭)</div>'+modeBtn+selectHtml+inputHtml+'</div></div>';
}
function diyLoreCreateCmd(type,name,obj,book){
  var text=diyLoreText(type,obj);
  var one=text.replace(/\"/g,'＂').replace(/\|/g,'｜');
  var title=('自创'+diyLabel(type)+'：'+name).replace(/\"/g,'＂').replace(/\|/g,'｜');
  var book2=book.replace(/\"/g,'＂').replace(/\|/g,'｜');
  return '/createentry file="'+book2+'" '+one+' | /setvar key=uid {{pipe}} | /setentryfield file="'+book2+'" uid={{pipe}} field=comment '+title+' | /getvar uid | /setentryfield file="'+book2+'" uid={{pipe}} field=constant true';
}
function diyWriteLorebook(type,name,oldName,silent){
  var obj=diyGet(type,name);
  if(!obj){if(!silent)diyDoneMsg();return;}
  var book=diyLorebookValue();
if(!book){if(!silent)diyMsg('已保存 DIY（未填写世界书文件名，未写入）');return;}
  var text=diyLoreText(type,obj);
  var one=text.replace(/\"/g,'＂').replace(/\|/g,'｜');
  var title=('自创'+diyLabel(type)+'：'+name).replace(/\"/g,'＂').replace(/\|/g,'｜');
  var book2=book.replace(/\"/g,'＂').replace(/\|/g,'｜');
  if(oldName && oldName===name){
    var cmdUpd='/findentry file="'+book2+'" field=comment "'+title+'" | /setentryfield file="'+book2+'" uid={{pipe}} field=content '+one;
    sendMessage(cmdUpd);
    if(!silent)diyMsg('已保存编辑，并已更新世界书「'+book+'」中对应条目内容');
    return;
  }
  var dis='';
  if(oldName){
    var oldTitle=('自创'+diyLabel(type)+'：'+oldName).replace(/\"/g,'＂').replace(/\|/g,'｜');
    dis='/findentry file="'+book2+'" field=comment "'+oldTitle+'" | /setentryfield file="'+book2+'" uid={{pipe}} field=disable true | ';
  }
  sendMessage(dis+diyLoreCreateCmd(type,name,obj,book));
  if(!silent)diyMsg('已保存 DIY，并已写入世界书「'+book+'」（蓝灯常驻）');
}
function diyDisableLorebook(type,name){
  try{
    var book=diyLorebookValue();
if(!book)return;
    var title=('自创'+diyLabel(type)+'：'+name).replace(/"/g,'＂').replace(/\|/g,'｜');
    var book2=book.replace(/"/g,'＂').replace(/\|/g,'｜');
    var cmd='/findentry file="'+book2+'" field=comment "'+title+'" | /setentryfield file="'+book2+'" uid={{pipe}} field=disable true';
    sendMessage(cmd);
  }catch(e){}
}

var RANDOM_MODE_TITLE='[随机模式] 随机宝可梦';
var RANDOM_MODE_POSITION=1;
var RANDOM_MODE_ORDER=860;
var RANDOM_MODE_DEFAULT_CONTENT='<Random_Pokemon_Enforcement>\n[最高优先级覆写] 高于原作队伍设定、本地图鉴与场景生态。\n物种抽取（一律D100骰，按序取自<Dice_Sequence>，禁自行编造或跳骰）:\n  世代骰(D100，值=该代全国图鉴区间): 1~11=1-151 12~22=152-251 23~33=252-386 34~44=387-493 45~55=494-649 56~66=650-721 67~77=722-809 78~88=810-905 89~100=906-1025\n  编号骰(D100): 全国图鉴编号 = 该代起始号 + ⌊骰 × (该代末号−起始号+1) ÷ 100⌋ − 1 → 取该编号物种\nNPC队伍: 逐只抽满全队后，读其属性·速度·特性分布反推战术体系，再逐只配性格·特性·道具·四招服务该体系。等级·数量·搭档数·机制数照<WorldSettingGuide>，搭档补种族照<Pokemon_Partner>。战术逻辑·性格·口癖照原人设保留\n野外遭遇与附近宝可梦: 无视气候·地形·海陆·昼夜与地区图鉴，抽出即用\n禁修正: 抽到鲤鱼王即鲤鱼王，禁因不符身份或生态而暗改\n</Random_Pokemon_Enforcement>';
var randomModeEnabled=false;
try{randomModeEnabled=(localStorage.getItem('pk_randommode')==='1');}catch(e){randomModeEnabled=false;}
function randomModeContent(){
  try{var c=localStorage.getItem('pk_randommode_content');if(c&&c.trim())return c;}catch(e){}
  return RANDOM_MODE_DEFAULT_CONTENT;
}
function randomModeSaveContent(c){try{localStorage.setItem('pk_randommode_content',c);}catch(e){}}
function randomModeSetOn(v){
  randomModeEnabled=!!v;
  try{localStorage.setItem('pk_randommode',randomModeEnabled?'1':'0');}catch(e){}
}
function randomModeSyncUI(){
  try{
    var chk=document.querySelector('input[data-toggle="randommode"]');
    if(chk)chk.checked=randomModeEnabled;
    var ed=document.getElementById('random-mode-editor');
    if(ed)ed.style.display=randomModeEnabled?'':'none';
  }catch(e){}
}
function randomModeBook(){
  var book=diyLorebookValue();
  return book?book.replace(/"/g,'＂').replace(/\|/g,'｜'):'';
}
function randomModeTitleEsc(){
  return RANDOM_MODE_TITLE.replace(/"/g,'＂').replace(/\|/g,'｜');
}
function randomModeMatchingUids(){
  var found=[];
  function scan(d){
    if(!d||typeof d!=='object')return;
    var es=(d.entries)||(d.world_info&&d.world_info.entries);
    if(!es)return;
    function hit(e){
      return e&&String(e.comment||'')===RANDOM_MODE_TITLE;
    }
    if(Array.isArray(es)){
      for(var i=0;i<es.length;i++){var e=es[i];if(hit(e)&&e.uid!=null)found.push(e.uid);}
    }else{
      for(var k in es){var e2=es[k];if(hit(e2))found.push(e2.uid!=null?e2.uid:k);}
    }
  }
  try{scan(JSON.parse(localStorage.getItem('world_info')||'null'));}catch(e){}
  try{
    var w=WIN;
    if(w&&w!==window){
      var wd=null;
      try{wd=w.world_info;}catch(e){}
      if(!wd){try{wd=JSON.parse(w.localStorage.getItem('world_info')||'null');}catch(e){}}
      scan(wd);
    }
  }catch(e){}
  var seen={},out=[];
  for(var j=0;j<found.length;j++){var u=String(found[j]);if(!seen[u]){seen[u]=1;out.push(u);}}
  return out;
}
function randomModeDisableCmd(book,uids){
  return uids.map(function(u){return '/setentryfield file="'+book+'" uid='+u+' field=disable true';}).join(' | ');
}
function randomModeMsg(msg){
  var el=document.getElementById('entertain-msg');
  if(el){el.textContent=msg;return;}
  hudMsg(msg);
}
function randomModeOn(){
  var book=randomModeBook();
  if(!book){randomModeSyncUI();randomModeMsg('请先在「DIY → 写入世界书」里选择世界书文件名');return;}
  var one=randomModeContent().replace(/\"/g,'＂').replace(/\|/g,'｜');
  var title=randomModeTitleEsc();
  var pre='';
  var uids=randomModeMatchingUids();
  if(uids.length)pre=randomModeDisableCmd(book,uids)+' | ';
  var cmd=pre+'/createentry file="'+book+'" '+one+' | /setvar key=uid {{pipe}} | /setentryfield file="'+book+'" uid={{pipe}} field=comment '+title+' | /getvar uid | /setentryfield file="'+book+'" uid={{pipe}} field=constant true | /getvar uid | /setentryfield file="'+book+'" uid={{pipe}} field=position '+RANDOM_MODE_POSITION+' | /getvar uid | /setentryfield file="'+book+'" uid={{pipe}} field=order '+RANDOM_MODE_ORDER;
  sendMessage(cmd);
  randomModeSetOn(true);
  randomModeSyncUI();
  randomModeMsg('随机模式已开启：已写入世界书「'+diyLorebookValue()+'」（蓝灯常驻·高权重，顺序'+RANDOM_MODE_ORDER+'）');
}
function randomModeOff(){
  var book=randomModeBook();
  if(!book){randomModeSyncUI();randomModeMsg('请先在「DIY → 写入世界书」里选择世界书文件名');return;}
  var title=randomModeTitleEsc();
  var uids=randomModeMatchingUids();
  var cmd=uids.length?randomModeDisableCmd(book,uids):('/findentry file="'+book+'" field=comment "'+title+'" | /setentryfield file="'+book+'" uid={{pipe}} field=disable true');
  sendMessage(cmd);
  randomModeSetOn(false);
  randomModeSyncUI();
  randomModeMsg('随机模式已关闭：已关闭世界书「'+diyLorebookValue()+'」对应条目');
}
function randomModePushContent(content,msg){
  var book=randomModeBook();
  if(!book){randomModeMsg('请先在「DIY → 写入世界书」里选择世界书文件名');return;}
  var one=content.replace(/\"/g,'＂').replace(/\|/g,'｜');
  var title=randomModeTitleEsc();
  var cmd='/findentry file="'+book+'" field=comment "'+title+'" | /setentryfield file="'+book+'" uid={{pipe}} field=content '+one;
  sendMessage(cmd);
  randomModeMsg(msg);
}
function randomModeApply(){
  var ta=document.getElementById('random-mode-content');
  var content=ta?ta.value:randomModeContent();
  randomModeSaveContent(content);
  randomModePushContent(content,'已更新世界书「'+diyLorebookValue()+'」中随机模式条目内容');
}
function randomModeRestore(){
  var ta=document.getElementById('random-mode-content');
  if(ta)ta.value=RANDOM_MODE_DEFAULT_CONTENT;
  randomModeSaveContent(RANDOM_MODE_DEFAULT_CONTENT);
  randomModePushContent(RANDOM_MODE_DEFAULT_CONTENT,'已恢复随机模式默认内容，并更新世界书「'+diyLorebookValue()+'」');
}
function randomModeHTML(){
  var randChk=randomModeEnabled?' checked':'';
  var randContent=esc(randomModeContent());
  var editor='<div id="random-mode-editor"'+(randomModeEnabled?'':' style="display:none"')+'>'+
    '<div class="set-opts"><textarea id="random-mode-content" style="'+DIY_INPUT_STYLE+'min-height:120px;resize:vertical">'+randContent+'</textarea></div>'+
    '<div class="set-opts" style="flex-direction:row;flex-wrap:wrap"><button type="button" class="act-btn" data-random-apply style="flex:1;min-width:0">✅ 确认并更新世界书条目</button><button type="button" class="act-btn" data-random-restore style="flex:1;min-width:0">↺ 变回原内容</button></div>'+
    '<div class="dim" style="font-size:.72rem;margin:4px 0 6px">写入目标为「DIY → 写入世界书」所选的世界书；条目常驻（蓝灯），权重已调高（插入位置1·顺序'+RANDOM_MODE_ORDER+'，高于机制与随机遭遇条目）。开启后可修改规则文本，点「确认」更新世界书对应条目；「变回原内容」一键恢复默认规则并更新。</div>'+
    '</div>';
  return '<div class="set-title" style="margin-top:0">随机模式</div>'+
    '<div class="set-opts"><label class="set-opt"><input type="checkbox" data-toggle="randommode"'+randChk+'>随机宝可梦模式（开启→写入世界书条目，关闭→关闭该条目）</label></div>'+
    editor;
}
function entertainmentModeHTML(){
  return '<div class="set-title">娱乐模式</div>'+
    '<div class="set-opts"><button type="button" class="act-btn" data-entertain-open>🎮 娱乐模式</button></div>'+
    '<div class="dim" style="font-size:.72rem;margin:4px 0 6px">点击弹出娱乐模式面板，内含随机宝可梦模式等玩法，后续可继续扩充。</div>';
}
function openEntertainmentMode(){
  clearBack();
  overlay.innerHTML='<div class="modal" style="max-width:560px"><div class="modal-head"><div class="modal-name">娱乐模式</div><button class="close" data-close>✕</button></div><div class="modal-body">'+randomModeHTML()+'<div id="entertain-msg" class="dim" style="font-size:.78rem;margin-top:8px;color:#ffe9a8;min-height:1em"></div><div class="action-btns" style="margin-top:10px"><button class="act-btn" data-close>完成</button></div></div></div>';
  overlay.classList.add('open');
  bindRandomMode(overlay);
}
function diyFormHTML(type){
  diyTypeCount=2;
  diyAbilityCat='';
  if(type==='pokemon'){diyEvoCount=1;diyEvoTypeCounts=[];diyEvoBranchCounts=[];diyEvoAbiCats=[];diyEvoDescShow=[];diyEvoDescCache=[];diyMoveCount=1;diyMoveRows=[];}
  var btns=diyBtnsHTML();
  if(type==='move'){
    return '<div class="set-title" style="margin-left:8px">新增技能</div>'+diyInput('diy-name','技能名称（必填）')+diyInput('diy-type','属性，如 电')+diyInput('diy-cat','分类，如 物理')+diyInput('diy-power','威力，如 80')+diyInput('diy-acc','命中，如 100')+diyArea('diy-desc','描述')+diyArea('diy-eff','详细效果')+btns;
  }
  if(type==='ability'){
  return '<div class="set-title" style="margin-left:8px">新增特性</div>'+diyInput('diy-name','特性名称（必填）')+diyArea('diy-effect','介绍')+diyArea('diy-detail','详细效果')+btns;
}
  if(type==='item'){
    return '<div class="set-title" style="margin-left:8px">新增道具</div>'+diyInput('diy-name','道具名称（必填）')+diyArea('diy-effect','介绍')+diyInput('diy-img','图片链接（可选，或点下方上传本地图片）')+'<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap"><button type="button" class="btn-small" data-diy-item-upload style="background:rgba(43,74,111,.7)">📁 上传本地图片</button><span class="dim" style="font-size:.7rem">支持 PNG/JPG/GIF，建议 ≤2MB</span></div><input type="file" id="diy-item-img-file" accept="image/*" style="display:none">'+btns;
  }
  return diyPkmFormHTML()+btns;
}
function diyEncode(s){
  try{return btoa(unescape(encodeURIComponent(s)));}catch(e){return '';}
}
function diyDecode(c){
  try{return decodeURIComponent(escape(atob(String(c==null?'':c).replace(/[\s\n\r]+/g,'').trim())));}catch(e){return '';}
}
function diyCopyText(txt,done){
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){done&&done(true);},function(){diyCopyFallback(txt,done);});
    }else{diyCopyFallback(txt,done);}
  }catch(e){diyCopyFallback(txt,done);}
}
function diyShare(type,name){
  var obj=diyGet(type,name);
  if(!obj){diyMsg('未找到该自创内容');return;}
  var payload={v:2,t:type,n:name,d:obj};
  if(type==='pokemon'){
    var extras={ability:{},move:{},item:{}};
    function pick(kind,a){if(a&&!extras[kind][a]){var o=diyGet(kind,a);if(o)extras[kind][a]=o;}}
    function scanAbi(st){if(!st)return;pick('ability',st.ability);}
    scanAbi(obj);
    if(obj.chain&&obj.chain.length){for(var i=0;i<obj.chain.length;i++){scanAbi(obj.chain[i]);}}
    pick('item',obj.item);
    if(Array.isArray(obj.moves)){for(var m=0;m<obj.moves.length;m++){pick('move',obj.moves[m]&&obj.moves[m].move);}}
    var x={};
    if(Object.keys(extras.ability).length)x.ability=extras.ability;
    if(Object.keys(extras.move).length)x.move=extras.move;
    if(Object.keys(extras.item).length)x.item=extras.item;
    if(Object.keys(x).length)payload.x=x;
  }
  var enc=diyEncode(JSON.stringify(payload));
  if(!enc){diyMsg('生成分享码失败');return;}
  var code=diyLabel(type)+':'+name+'|'+enc;
  clearBack();
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">分享'+esc(diyLabel(type))+'：'+esc(name)+'</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row block"><span class="k">分享码（对方粘贴导入即可）</span><span class="v" style="word-break:break-all;user-select:all">'+esc(code)+'</span></div><div class="action-btns" style="margin-top:10px"><button class="act-btn" data-copy-code="'+esc(code)+'">📋 复制分享码</button></div></div></div>';
  overlay.classList.add('open');
}
function diyImportHTML(){
  return '<div class="info-frame plain-frame"><div class="info-inner"><div class="info-title">导入分享码</div><div style="display:flex;gap:6px"><input type="text" id="diy-import-code" placeholder="粘贴分享码，自动加入自创并写入世界书" style="flex:1;min-width:0;box-sizing:border-box;padding:6px 10px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none"><button class="btn-small" data-diy-import>导入</button></div></div></div>';
}
function diyImport(){
  var code=diyVal('diy-import-code');
  if(!code){diyMsg('请先粘贴分享码');return;}
  var c=String(code),ci=c.lastIndexOf('|');if(ci>=0){c=c.slice(ci+1);}
var raw=diyDecode(c);
  if(!raw){diyMsg('分享码无效或格式错误');return;}
  var o=null;
  try{o=JSON.parse(raw);}catch(e){o=null;}
  if(!o||typeof o!=='object'||!o.t||!o.n||!o.d||typeof o.d!=='object'){diyMsg('分享码内容不完整');return;}
  if(['move','ability','item','pokemon'].indexOf(o.t)<0){diyMsg('分享码类型不受支持');return;}
  var t=o.t,n=String(o.n);
  diyData[t]=diyData[t]||{};
  diyData[t][n]=o.d;
  var bundledNames=[];
  ['ability','move','item'].forEach(function(kind){
    if(o.x&&o.x[kind]&&typeof o.x[kind]==='object'){
      diyData[kind]=diyData[kind]||{};
      var ks=Object.keys(o.x[kind]);
      for(var i2=0;i2<ks.length;i2++){
        var n2=ks[i2],v2=o.x[kind][n2];
        if(v2&&typeof v2==='object'){bundledNames.push({type:kind,name:n2});if(!diyData[kind][n2]){diyData[kind][n2]=v2;}}
      }
    }
  });
  diySave();
  diyEditingName='';
  diyType=t;
  var f=document.getElementById('diy-form');if(f)f.innerHTML=diyFormHTML(diyType);
  var l=document.getElementById('diy-list');if(l)l.innerHTML=diyListHTML(diyType);
  var tabs=document.querySelectorAll('[data-diy-tab]');
  for(var i=0;i<tabs.length;i++){tabs[i].classList.toggle('active',tabs[i].getAttribute('data-diy-tab')===t);}
  var inp=document.getElementById('diy-import-code');if(inp)inp.value='';
  
  diyWriteLorebook(t,n);
  var bundledDelay=600;
  for(var k=0;k<bundledNames.length;k++){
    (function(row,d){hudScope.setTimeout(function(){diyWriteLorebook(row.type,row.name,'',true);},d);})(bundledNames[k],bundledDelay);
    bundledDelay+=600;
  }
  diyRefreshTeam();
}
function diyChainText(obj){
  var c=obj.chain;
  if(!c||c.length<=1)return '';
  var s='';
  for(var i=0;i<c.length;i++){
    var st=c[i];
    s+='\n  '+(i+1)+'. '+st.name+'（属性：'+(st.types&&st.types.length?st.types.join('/'):'-')+'，特性：'+(st.ability||'-')+'，种族值：'+diyStatsText(st.stats)+'）';
    if(st.desc){s+='　外观描述：'+st.desc;}
    if(st.evos&&st.evos.length){s+='　进化分支：'+st.evos.map(function(e){return (e.cond||'?')+'→'+(e.to||'?');}).join('、');}
  }
  return s;
}
function diyEvoTypesHTML(p){
  var n=diyEvoTypeCounts[p]||2;
  var opts='<option value="">无</option>'+TYPE_LIST.map(function(t){return '<option value="'+t+'">'+t+'</option>';}).join('');
  var selStyle='flex:1;min-width:0;box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none';
  var h='';
  for(var i=1;i<=n;i++){h+='<select id="evo-type-'+p+'-'+i+'" style="'+selStyle+'">'+opts+'</select>';}
  h+='<button class="btn-small" data-diy-evo-add-type="'+p+'" style="background:rgba(43,74,111,.7)">＋ 添加属性</button>';
  return h;
}
function diyEvoAddType(p){
  p=parseInt(p,10);
  var cnt=diyEvoTypeCounts[p]||2;
  var vals=[];
  for(var i=1;i<=cnt;i++){var e=document.getElementById('evo-type-'+p+'-'+i);vals.push(e?e.value:'');}
  diyEvoTypeCounts[p]=cnt+1;
  var tc=document.getElementById('evo-types-'+p);
  if(tc){tc.innerHTML=diyEvoTypesHTML(p);}
  for(var j=0;j<vals.length;j++){var e2=document.getElementById('evo-type-'+p+'-'+(j+1));if(e2)e2.value=vals[j];}
}
function diyEvoAbiWrapHTML(p){
  var cat=diyEvoAbiCats[p]||'';
  if(cat==='diy'){
    var diy=Object.keys(diyData.ability||{}).sort();
    var diyHtml=diy.length?diy.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>暂无DIY特性</option>';
    return '<select id="evo-abi-'+p+'" style="'+DIY_INPUT_STYLE+'"><option value="">无</option>'+diyHtml+'</select>';
  }
  if(cat==='orig'){
    var orig=abiListCache||[];
    var origHtml=orig.length?orig.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>加载中...</option>';
    return '<input id="evo-abi-search-'+p+'" placeholder="搜索原有特性" style="'+DIY_INPUT_STYLE+'"><select id="evo-abi-'+p+'" style="'+DIY_INPUT_STYLE+'"><option value="">无</option>'+origHtml+'</select>';
  }
  return '';
}
function diyEvoAbiHTML(p){
  var cat=diyEvoAbiCats[p]||'';
  var sel='<option value="">选择特性类型</option><option value="orig"'+(cat==='orig'?' selected':'')+'>原有特性</option><option value="diy"'+(cat==='diy'?' selected':'')+'>DIY特性</option>';
  return '<select id="evo-abi-cat-'+p+'" style="'+DIY_INPUT_STYLE+'">'+sel+'</select><div id="evo-abi-wrap-'+p+'">'+diyEvoAbiWrapHTML(p)+'</div>';
}
function diyStageFallbackLabel(p){return '形态'+(p+1);}
function diyMoveSelOpts(sel){
  var diy=Object.keys(diyData.move||{}).sort();
  var opts='<option value="">无</option>';
  for(var k=0;k<diy.length;k++){var n=diy[k];opts+='<option value="'+esc(n)+'"'+(n===sel?' selected':'')+'>'+esc(n)+'</option>';}
  return opts;
}
function diyMoveFormOptions(sel){
  var h='';
  for(var p=0;p<diyEvoCount;p++){
    h+='<option value="'+p+'"'+(String(p)===String(sel)?' selected':'')+'>'+esc(diyStageFallbackLabel(p))+'</option>';
  }
  return h;
}
function diyMoveFormLabelOptions(sel){
  var h='';
  for(var p=0;p<diyEvoCount;p++){
    var nm=diyVal('evo-name-'+p);
    var label=nm||diyStageFallbackLabel(p);
    h+='<option value="'+p+'"'+(String(p)===String(sel)?' selected':'')+'>'+esc(label)+'</option>';
  }
  return h;
}
function diyMoveRowHTML(i){
  var r=diyMoveRows[i]||{};
  var st='box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none';
  var form='<select id="diy-move-form-'+i+'" style="flex:1 1 0;min-width:0;'+st+'">'+diyMoveFormOptions(r.form)+'</select>';
  var lv='<input type="text" id="diy-move-level-'+i+'" placeholder="等级" value="'+esc(r.level||'')+'" style="flex:0 0 auto;width:52px;'+st+'">';
  var sel='<select id="diy-move-'+i+'" style="flex:1 1 0;min-width:0;'+st+'">'+diyMoveSelOpts(r.move)+'</select>';
  return '<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center">'+form+lv+sel+'<button class="btn-small" data-diy-move-del="'+i+'" style="background:rgba(43,74,111,.7);flex:0 0 auto">✕</button></div>';
}
function diyMovesHTML(){
  if(!diyMoveCount)return '<div class="dim" style="font-size:.72rem;margin-bottom:6px">暂无专属技能（点下方＋添加）</div>';
  var h='';
  for(var i=0;i<diyMoveCount;i++){h+=diyMoveRowHTML(i);}
  return h;
}
function diyMoveCapture(){
  diyMoveRows=[];
  for(var i=0;i<diyMoveCount;i++){
    diyMoveRows[i]={form:diyVal('diy-move-form-'+i),level:diyVal('diy-move-level-'+i),move:diyVal('diy-move-'+i)};
  }
}
function diyMoveAdd(){
  diyMoveCapture();
  diyMoveRows.push({form:'0',level:'',move:''});
  diyMoveCount=diyMoveRows.length;
  var c=document.getElementById('diy-moves');
  if(c){c.innerHTML=diyMovesHTML();diyMoveFormRefresh();}
}
function diyMoveDel(i){
  i=parseInt(i,10);
  diyMoveCapture();
  if(i>=0&&i<diyMoveRows.length)diyMoveRows.splice(i,1);
  diyMoveCount=diyMoveRows.length;
  var c=document.getElementById('diy-moves');
  if(c){c.innerHTML=diyMovesHTML();diyMoveFormRefresh();}
}
function diyMoveFormRefresh(){
  for(var i=0;i<diyMoveCount;i++){
    var sel=document.getElementById('diy-move-form-'+i);
    if(!sel)continue;
    var cur=sel.value;
    sel.innerHTML=diyMoveFormLabelOptions(cur);
  }
}
function diyMoveFormLabel(p,names){
  var nm=(names&&names[p])||'';
  return nm||diyStageFallbackLabel(p);
}
function diyMoveText(m){
  var s='';
  if(m&&m.form)s+='【'+m.form+'】';
  if(m&&m.level)s+='Lv.'+m.level+' ';
  return s+(m?m.move:'');
}
function diyMovesText(obj){
  if(!obj||!Array.isArray(obj.moves)||!obj.moves.length)return '';
  return obj.moves.map(diyMoveText).join('、');
}
function diyMoveTextLore(m){
  var s='';
  if(m&&m.form)s+='【'+m.form+'】';
  if(m&&m.level)s+='Lv.'+m.level+' 可习得 ';
  return s+(m?m.move:'');
}
function diyMovesTextLore(obj){
  if(!obj||!Array.isArray(obj.moves)||!obj.moves.length)return '';
  return obj.moves.map(diyMoveTextLore).join('、');
}
function diyPkmItemHTML(){
  var diy=Object.keys(diyData.item||{}).sort();
  var opts='<option value="">无</option>';
  for(var k=0;k<diy.length;k++){var n=diy[k];opts+='<option value="'+esc(n)+'">'+esc(n)+'</option>';}
  return '<select id="diy-pkm-item" style="'+DIY_INPUT_STYLE+'">'+opts+'</select>';
}
function diyEvoFilterAbility(p){
  var q=(document.getElementById('evo-abi-search-'+p)||{}).value||'';
  q=q.trim().toLowerCase();
  var sel=document.getElementById('evo-abi-'+p);
  if(!sel)return;
  var opts=sel.querySelectorAll('option');
  for(var i=0;i<opts.length;i++){
    var o=opts[i];
    if(!o.value){o.hidden=false;continue;}
    o.hidden=(q&&o.value.toLowerCase().indexOf(q)<0);
  }
}
function diyEvoLoadAbiOptions(p){
  fetchAbiList(function(list){
    if(diyEvoAbiCats[p]!=='orig')return;
    var sel=document.getElementById('evo-abi-'+p);
    if(!sel)return;
    var cur=sel.value;
    sel.innerHTML='<option value="">无</option>'+(list&&list.length?list.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>加载失败</option>');
    sel.value=cur;
  });
}
function diyEvoLoadAbi(){
  fetchAbiList(function(list){
    if(!list||!list.length)return;
    for(var p=0;p<diyEvoCount;p++){
      if(diyEvoAbiCats[p]==='orig'){
        var sel=document.getElementById('evo-abi-'+p);
        if(sel){var cur=sel.value;sel.innerHTML='<option value="">无</option>'+list.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join('');sel.value=cur;}
      }
    }
  });
}
function diyEvoBranchesHTML(p){
  var n=diyEvoBranchCounts[p]||0;
  var st='flex:1;min-width:0;box-sizing:border-box;padding:6px 10px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none';
  if(!n)return '<div class="dim" style="font-size:.72rem">暂无进化分支（可进化为多个形态）</div>';
  var h='';
  for(var b=0;b<n;b++){
    h+='<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center"><input type="text" id="evo-cond-'+p+'-'+b+'" placeholder="进化条件，如 水之石 / 亲密度" style="'+st+'"><input type="text" id="evo-to-'+p+'-'+b+'" placeholder="进化成（精灵名）" style="'+st+'"><button class="btn-small" data-diy-evo-delbranch="'+p+'|'+b+'">✕</button></div>';
  }
  return h;
}
function diyEvoAddBranch(p){
  p=parseInt(p,10);
  if(!diyEvoBranchCounts[p])diyEvoBranchCounts[p]=0;
  diyEvoBranchCounts[p]++;
  var c=document.getElementById('evo-branches-'+p);
  if(c){c.innerHTML=diyEvoBranchesHTML(p);}
}
function diyEvoDelBranch(p,b){
  p=parseInt(p,10);b=parseInt(b,10);
  var n=diyEvoBranchCounts[p]||0;
  var keep=[];
  for(var i=0;i<n;i++){if(i===b)continue;keep.push({cond:diyVal('evo-cond-'+p+'-'+i),to:diyVal('evo-to-'+p+'-'+i)});}
  diyEvoBranchCounts[p]=keep.length;
  var c=document.getElementById('evo-branches-'+p);
  if(c){c.innerHTML=diyEvoBranchesHTML(p);}
  for(var j=0;j<keep.length;j++){
    var c1=document.getElementById('evo-cond-'+p+'-'+j);if(c1)c1.value=keep[j].cond;
    var c2=document.getElementById('evo-to-'+p+'-'+j);if(c2)c2.value=keep[j].to;
  }
}
function diyEvoDescHTML(p){
  if(!diyEvoDescShow[p])return '';
  var v=diyEvoDescCache[p]||'';
  var st='width:100%;box-sizing:border-box;padding:8px 10px;font-family:inherit;font-size:.85rem;line-height:1.6;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none;min-height:140px;resize:vertical';
  return '<textarea id="evo-desc-'+p+'" placeholder="外观描述，如 全身覆盖蓝色鳞片…" style="'+st+'">'+esc(v)+'</textarea>';
}
function diyEvoDescAutosize(p){
  var ta=document.getElementById('evo-desc-'+p);
  if(!ta)return;
  ta.style.height='auto';
  var h=Math.max(140,Math.min(ta.scrollHeight+2,420));
  ta.style.height=h+'px';
}
function diyEvoToggleDesc(p){
  p=parseInt(p,10);
  if(diyEvoDescShow[p]){
    var e=document.getElementById('evo-desc-'+p);
    if(e)diyEvoDescCache[p]=e.value;
  }
  diyEvoDescShow[p]=!diyEvoDescShow[p];
  var c=document.getElementById('evo-desc-wrap-'+p);
  if(c){c.innerHTML=diyEvoDescHTML(p);if(diyEvoDescShow[p])diyEvoDescAutosize(p);}
  var btn=document.getElementById('evo-desc-btn-'+p);
  if(btn){btn.textContent=diyEvoDescShow[p]?'✕ 收起外观描述':'＋ 外观描述';}
}
function diyEvoSyncNext(){
  for(var p=0;p<diyEvoCount-1;p++){
    var next=document.getElementById('evo-name-'+(p+1));
    var sp=document.getElementById('evo-next-'+p);
    if(sp&&next){sp.textContent='进化为：'+(next.value.trim()||'（请填下一页精灵名）');}
  }
}
function diyEvoAddPage(){
  var vals={};
  for(var p=0;p<diyEvoCount;p++){
    var ids=['name','abi','img'];
    for(var a=0;a<ids.length;a++){vals['evo-'+ids[a]+'-'+p]=diyVal('evo-'+ids[a]+'-'+p);}
    var tc=diyEvoTypeCounts[p]||2;
    for(var ti=1;ti<=tc;ti++){vals['evo-type-'+p+'-'+ti]=diyVal('evo-type-'+p+'-'+ti);}
    var st=['hp','atk','def','spa','spd','spe'];
    for(var b2=0;b2<st.length;b2++){vals['evo-'+st[b2]+'-'+p]=diyVal('evo-'+st[b2]+'-'+p);}
    var bn=diyEvoBranchCounts[p]||0;
    for(var b=0;b<bn;b++){
      vals['evo-cond-'+p+'-'+b]=diyVal('evo-cond-'+p+'-'+b);
      vals['evo-to-'+p+'-'+b]=diyVal('evo-to-'+p+'-'+b);
    }
    if(diyEvoDescShow[p]){var de=document.getElementById('evo-desc-'+p);if(de)diyEvoDescCache[p]=de.value;}
  }
  var pitemVal=diyVal('diy-pkm-item');
  diyMoveCapture();
  diyEvoCount++;
  var f=document.getElementById('diy-form');
  if(f){f.innerHTML=diyPkmFormHTML()+diyBtnsHTML();}
  for(var id in vals){var el=document.getElementById(id);if(el)el.value=vals[id];}
  var itSel=document.getElementById('diy-pkm-item');if(itSel)itSel.value=pitemVal;
  for(var q=0;q<diyEvoCount;q++){if(diyEvoDescShow[q])diyEvoDescAutosize(q);}
  diyEvoSyncNext();
  diyMoveFormRefresh();
  diyEvoLoadAbi();
}
function diyBtnsHTML(){
  return '<div style="display:flex;gap:8px;margin-top:4px"><button class="btn-small" style="background:#2e7d32;border-color:#4ade80;color:#fff" data-diy-add>✔ 确认</button><button class="btn-small" style="background:#b71c1c;border-color:#f05060;color:#fff" data-diy-clear>✖ 清空</button></div>';
}
function diyPkmFormHTML(){
  var cn=['一','二','三','四','五','六','七','八','九','十'];
  var h='<div class="set-title" style="margin-left:8px">新增精灵</div><div style="display:flex;align-items:center;gap:8px;margin:0 0 8px 8px"><button class="btn-small" data-diy-evo-add>＋ 进化链</button><span class="dim" style="font-size:.72rem">请按页数填写精灵信息（当前 '+diyEvoCount+' 页）</span></div>';
  for(var p=0;p<diyEvoCount;p++){
    if(!diyEvoTypeCounts[p])diyEvoTypeCounts[p]=2;
    if(!diyEvoBranchCounts[p])diyEvoBranchCounts[p]=0;
    var title=diyEvoCount===1?'精灵信息':'第'+(cn[p]||(p+1))+'页'+(p===0?'（基础形态）':'（进化形态）');
    h+='<div class="fold-box" style="margin-bottom:8px"><div class="fold-head" style="cursor:default">'+title+'</div><div class="fold-inner">';
    h+=diyInput('evo-name-'+p,'精灵名称（必填）');
    h+='<div class="set-title" style="margin-left:0;font-size:.78rem">属性</div><div id="evo-types-'+p+'" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">'+diyEvoTypesHTML(p)+'</div>';
    h+='<div class="set-title" style="margin-left:0;font-size:.78rem">特性</div><div style="margin-bottom:6px">'+diyEvoAbiHTML(p)+'</div>';
    h+='<div class="set-title" style="margin-left:0;font-size:.78rem">种族值</div><div style="display:flex;gap:6px;margin-bottom:6px">'+diyStatInput('evo-hp-'+p,'HP')+diyStatInput('evo-atk-'+p,'攻击')+diyStatInput('evo-def-'+p,'防御')+'</div><div style="display:flex;gap:6px;margin-bottom:6px">'+diyStatInput('evo-spa-'+p,'特攻')+diyStatInput('evo-spd-'+p,'特防')+diyStatInput('evo-spe-'+p,'速度')+'</div>';
    h+='<div class="set-title" style="margin-left:0;font-size:.78rem">图片</div>';
    h+=diyInput('evo-img-'+p,'图片链接（可选，或点下方上传本地图片/GIF）');
    h+='<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap"><button type="button" class="btn-small" data-diy-evo-upload="'+p+'" style="background:rgba(43,74,111,.7)">📁 上传本地图/GIF</button><button type="button" class="btn-small" data-diy-evo-vision="'+p+'" style="background:rgba(43,74,111,.7)">🤖 AI识图填入外观</button><span class="dim" style="font-size:.7rem">支持 PNG/JPG/GIF，建议 ≤2MB</span></div>';
    h+='<input type="file" id="evo-img-file-'+p+'" accept="image/*" style="display:none">';
    h+='<div class="set-title" style="margin-left:0;font-size:.78rem">外观描述</div><button id="evo-desc-btn-'+p+'" class="btn-small" data-diy-evo-adddesc="'+p+'" style="background:rgba(43,74,111,.7);margin-bottom:6px">'+(diyEvoDescShow[p]?'✕ 收起外观描述':'＋ 外观描述')+'</button><div id="evo-desc-wrap-'+p+'" style="margin-bottom:6px">'+diyEvoDescHTML(p)+'</div>';
    h+='<div class="set-title" style="margin-left:0;font-size:.78rem">进化分支</div><div id="evo-branches-'+p+'">'+diyEvoBranchesHTML(p)+'</div><button class="btn-small" data-diy-evo-addbranch="'+p+'" style="background:rgba(43,74,111,.7);margin-bottom:6px">＋ 进化分支</button>';
    h+='</div></div>';
  }
  h+='<div class="fold-box" style="margin-bottom:8px"><div class="fold-head" style="cursor:default">专属技能与相关道具（整只精灵通用）</div><div class="fold-inner">';
  h+='<div class="set-title" style="margin-left:0;font-size:.78rem">专属技能（填写等级并选择DIY技能，点＋可添加多个）</div><div id="diy-moves">'+diyMovesHTML()+'</div><button class="btn-small" data-diy-move-add style="background:rgba(43,74,111,.7);margin-bottom:6px">＋ 添加技能</button>';
  h+='<div class="set-title" style="margin-left:0;font-size:.78rem">相关道具（选已DIY的道具，可不选）</div><div style="margin-bottom:6px">'+diyPkmItemHTML()+'</div>';
  h+='</div></div>';
  return h;
}
function diyListHTML(type){
  var t=diyData[type]||{},ks=Object.keys(t);
  var head='<div class="set-title" style="margin-left:8px">已自创的'+diyLabel(type)+(ks.length?'（'+ks.length+'）':'')+'</div>';
  if(!ks.length)return head+'<div class="empty">暂无</div>';
  return head+ks.map(function(name){
    return '<div class="nearby-item" style="cursor:default"><div class="nearby-info"><div class="nearby-name" data-diy-view="'+esc(name)+'" style="cursor:pointer;color:#7cc4f8">'+esc(name)+'</div></div><button class="btn-small" data-diy-share="'+esc(name)+'" style="display:none" aria-hidden="true">分享</button><button class="btn-small" data-diy-del="'+esc(name)+'">✕</button></div>';
  }).join('');
}
function diyHTML(){
  var tabs=['move','ability','item','pokemon'].map(function(t){
    return '<button class="bag-tab'+(diyType===t?' active':'')+'" data-diy-tab="'+t+'">'+diyLabel(t)+'</button>';
  }).join('');
  return diyLorebookHTML()+diyVisionBtnHTML()+frameP('DIY 自创','<div class="bag-tabs">'+tabs+'</div><div id="diy-form">'+diyFormHTML(diyType)+'</div><div id="diy-list">'+diyListHTML(diyType)+'</div>')+diyImportHTML();
}
function diyBuildObj(type,name){
  var obj;
  if(type==='move'){
    obj={name:name,type:diyVal('diy-type'),cat:diyVal('diy-cat'),power:diyVal('diy-power'),acc:diyVal('diy-acc'),desc:diyVal('diy-desc'),eff:diyVal('diy-eff')};
  }else if(type==='ability'){
    obj={name:name,text:diyVal('diy-effect'),detail:diyVal('diy-detail')};
  }else if(type==='item'){
    obj={name:name,text:diyVal('diy-effect'),img:diyVal('diy-img')};
  }else{
    var chain=[];
    for(var p=0;p<diyEvoCount;p++){
      var pn=diyVal('evo-name-'+p);
      if(!pn)continue;
      var pts=[];
      var tcn=diyEvoTypeCounts[p]||2;for(var ti=1;ti<=tcn;ti++){var tv=diyVal('evo-type-'+p+'-'+ti);if(tv)pts.push(tv);}
      var st={name:pn,types:pts,ability:diyVal('evo-abi-'+p),stats:{hp:diyVal('evo-hp-'+p),atk:diyVal('evo-atk-'+p),def:diyVal('evo-def-'+p),spa:diyVal('evo-spa-'+p),spd:diyVal('evo-spd-'+p),spe:diyVal('evo-spe-'+p)},img:diyVal('evo-img-'+p)};
      var _dv=(diyEvoDescShow[p]?diyVal('evo-desc-'+p):(diyEvoDescCache[p]||'')).trim();
      if(_dv)st.desc=_dv;
      var evs=[];
var bn=diyEvoBranchCounts[p]||0;
for(var b=0;b<bn;b++){var cond=diyVal('evo-cond-'+p+'-'+b),to=diyVal('evo-to-'+p+'-'+b);if(cond||to)evs.push({cond:cond,to:to});}
if(evs.length)st.evos=evs;
      chain.push(st);
    }
    var stageNames=[];
    for(var sp=0;sp<diyEvoCount;sp++){stageNames.push(diyVal('evo-name-'+sp));}
    var moves=[];
    for(var m=0;m<diyMoveCount;m++){
      var mv2=diyVal('diy-move-'+m);
      if(mv2){
        var fi=parseInt(diyVal('diy-move-form-'+m),10);
        if(isNaN(fi)||fi<0)fi=0;
        moves.push({form:diyMoveFormLabel(fi,stageNames),level:diyVal('diy-move-level-'+m),move:mv2});
      }
    }
    var pitem=diyVal('diy-pkm-item');
    var base=chain[0]||{name:name,types:[],ability:'',stats:{},img:'',desc:''};
    obj={name:base.name,types:base.types,ability:base.ability,stats:base.stats,img:base.img,desc:base.desc,chain:chain};
    if(moves.length)obj.moves=moves;
    if(pitem)obj.item=pitem;
  }
  return obj;
}
function diyAdd(type){
  var name=diyVal(type==='pokemon'?'evo-name-0':'diy-name');
  if(!name){diyMsg('名字不能为空');return;}
  var obj=diyBuildObj(type,name);
  diyData[type]=diyData[type]||{};
  var editing=diyEditingName;
  if(editing && diyData[type][editing]){
    if(name!==editing){delete diyData[type][editing];}
    diyData[type][name]=obj;
    diySave();
    diyEditingName='';
    var f=document.getElementById('diy-form');if(f)f.innerHTML=diyFormHTML(type);
    var l=document.getElementById('diy-list');if(l)l.innerHTML=diyListHTML(type);
    diyWriteLorebook(type,name,editing);
    diyRefreshTeam();
    return;
  }
  diyData[type][name]=obj;
  diySave();
  var f2=document.getElementById('diy-form');if(f2)f2.innerHTML=diyFormHTML(type);
  var l2=document.getElementById('diy-list');if(l2)l2.innerHTML=diyListHTML(type);
  diyWriteLorebook(type,name);
  diyRefreshTeam();
}
function diyMsg(t){
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">DIY</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">'+esc(t)+'</span></div></div></div>';
  overlay.classList.add('open');
}
function diyDoneMsg(){
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">DIY</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">请自行添加世界书信息</span></div><div class="action-btns"><button class="act-btn" data-close>我知道了</button></div></div></div>';
  overlay.classList.add('open');
}
function diyView(type,name){
  var obj=diyGet(type,name);
  if(!obj)return;
  var body='';
  if(type==='move'){
    body=infoRow('属性',esc(obj.type||'-'))+infoRow('分类',esc(obj.cat||'-'))+infoRow('威力',esc(obj.power||'-'))+infoRow('命中',esc(obj.acc||'-'));
    if(obj.desc)body+='<div class="row block"><span class="k">描述</span><span class="v">'+esc(obj.desc).replace(/\n/g,'<br>')+'</span></div>';
    if(obj.eff)body+='<div class="row block"><span class="k">详细效果</span><span class="v">'+esc(obj.eff).replace(/\n/g,'<br>')+'</span></div>';
  }else if(type==='pokemon'){
  if(obj.img)body='<div style="text-align:center;margin-bottom:8px"><img '+hudDiyImgAttrs(obj.img)+' style="max-width:96px;max-height:96px;object-fit:contain;image-rendering:pixelated" onerror="this.remove()"></div>';
  var types=(obj.types&&obj.types.length)?obj.types:(obj.type?[obj.type]:[]);
  if(types.length)body+='<div class="row"><span class="k">属性</span><div class="types">'+types.map(function(t){return typeChipHTML(t);}).join('')+'</div></div>';
  body+=infoRow('特性',esc(obj.ability||'-'));
  if(obj.moves&&obj.moves.length)body+=infoRow('专属技能',esc(diyMovesText(obj)));
  if(obj.item)body+=infoRow('相关道具',esc(obj.item));
  if(obj.stats)body+='<div class="row block"><span class="k">种族值</span><span class="v">'+esc(diyStatsText(obj.stats))+'</span></div>';
  if(obj.desc)body+='<div class="row block"><span class="k">外观描述</span><span class="v">'+esc(obj.desc).replace(/\n/g,'<br>')+'</span></div>';
if(obj.chain&&obj.chain.length>1){body+='<div class="row block"><span class="k">进化链</span><span class="v">'+obj.chain.map(function(st,i){return esc((i+1)+'. '+st.name+'（属性：'+(st.types&&st.types.length?st.types.join('/'):'-')+'，特性：'+(st.ability||'-')+'，种族值：'+diyStatsText(st.stats)+'）'+(st.desc?('　外观描述：'+st.desc):'')+(st.evos&&st.evos.length?('　进化分支：'+st.evos.map(function(e){return (e.cond||'?')+'→'+(e.to||'?');}).join('、')):''));}).join('<br>')+'</span></div>';}
}else if(type==='ability'){
  body='<div class="row block"><span class="k">介绍</span><span class="v">'+esc(obj.text||'-').replace(/\n/g,'<br>')+'</span></div>'+((obj.detail&&obj.detail!==obj.text)?'<div class="row block"><span class="k">详细效果</span><span class="v">'+esc(obj.detail).replace(/\n/g,'<br>')+'</span></div>':'');
}else{
  if(obj.img){
    body='<div style="text-align:center;margin-bottom:8px"><img '+hudDiyImgAttrs(obj.img)+' style="max-width:96px;max-height:96px;object-fit:contain;image-rendering:pixelated" onerror="this.remove()"></div>';
  }
  body+='<div class="row block"><span class="k">介绍</span><span class="v">'+esc(obj.text||'-').replace(/\n/g,'<br>')+'</span></div>';
}
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(name)+'</div><button class="close" data-close>✕</button></div><div class="modal-body">'+body+'<div class="action-btns" style="margin-top:10px"><button class="act-btn" data-diy-copy="'+esc(name)+'" data-diy-copy-type="'+type+'">📋 一键复制</button><button class="act-btn" data-diy-edit="'+esc(name)+'" data-diy-edit-type="'+type+'">✏️ 编辑</button></div></div></div>';
  overlay.classList.add('open');
  hudResolvePkidbImages(overlay);
}
function diyEvoSetAbiAfterLoad(p,ability){
  fetchAbiList(function(list){
    var sel=document.getElementById('evo-abi-'+p);
    if(!sel)return;
    var h='<option value="">无</option>'+(list&&list.length?list.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''):'<option value="" disabled>加载失败</option>');
    sel.innerHTML=h;
    sel.value=ability;
  });
}
function diyEdit(type,name){
  var obj=diyGet(type,name);
  if(!obj){diyMsg('未找到该自创内容');return;}
  diyType=type;
  diyEditingName=name;
  overlay.classList.remove('open');
  var tabs=document.querySelectorAll('[data-diy-tab]');
  for(var i=0;i<tabs.length;i++){tabs[i].classList.toggle('active',tabs[i].getAttribute('data-diy-tab')===type);}
  var f=document.getElementById('diy-form');
  if(!f)return;
  if(type==='pokemon'){
    var chain=(obj.chain&&obj.chain.length)?obj.chain:[obj];
    diyEvoCount=chain.length;
    diyEvoTypeCounts=[];diyEvoBranchCounts=[];diyEvoAbiCats=[];diyEvoDescShow=[];diyEvoDescCache=[];
    for(var p=0;p<chain.length;p++){
      var st=chain[p]||{};
      diyEvoTypeCounts[p]=Math.max(2,(st.types&&st.types.length)?st.types.length:1);
      diyEvoBranchCounts[p]=(st.evos&&st.evos.length)?st.evos.length:0;
      diyEvoDescShow[p]=!!(st.desc&&String(st.desc).trim());
      diyEvoDescCache[p]=st.desc||'';
      var abi=st.ability||'';
      diyEvoAbiCats[p]=abi?(diyData.ability&&diyData.ability[abi]?'diy':'orig'):'';
    }
    var mvArr=Array.isArray(obj.moves)?obj.moves:[];
    diyMoveRows=mvArr.map(function(m){
      var formLabel=(m&&m.form)||'';
      var fi=0;
      for(var fp=0;fp<chain.length;fp++){
        var fname=(chain[fp]&&chain[fp].name)||'';
        var ffall=diyStageFallbackLabel(fp);
        if(formLabel===fname||formLabel===ffall){fi=fp;break;}
      }
      return {form:String(fi),level:(m&&m.level)||'',move:(m&&m.move)||''};
    });
    diyMoveCount=diyMoveRows.length;
    f.innerHTML=diyPkmFormHTML()+diyBtnsHTML();
    var itSel=document.getElementById('diy-pkm-item');if(itSel)itSel.value=obj.item||'';
    for(var q=0;q<chain.length;q++){
      var s=chain[q]||{};
      var nm=document.getElementById('evo-name-'+q);if(nm)nm.value=s.name||'';
      if(s.types){for(var ti=0;ti<s.types.length;ti++){var te=document.getElementById('evo-type-'+q+'-'+(ti+1));if(te)te.value=s.types[ti];}}
      var st2=s.stats||{};
      ['hp','atk','def','spa','spd','spe'].forEach(function(k){var e=document.getElementById('evo-'+k+'-'+q);if(e)e.value=st2[k]||'';});
      var im=document.getElementById('evo-img-'+q);if(im)im.value=s.img||'';
      if(s.desc){var de=document.getElementById('evo-desc-'+q);if(de)de.value=s.desc;}
      var cat=document.getElementById('evo-abi-cat-'+q);if(cat)cat.value=diyEvoAbiCats[q]||'';
      var abiSel=document.getElementById('evo-abi-'+q);
      if(abiSel){
        if(diyEvoAbiCats[q]==='diy'){abiSel.value=s.ability||'';}
        else if(diyEvoAbiCats[q]==='orig'&&s.ability){diyEvoSetAbiAfterLoad(q,s.ability);}
      }
      if(s.evos&&s.evos.length){for(var b=0;b<s.evos.length;b++){var ce=document.getElementById('evo-cond-'+q+'-'+b);if(ce)ce.value=s.evos[b].cond||'';var to=document.getElementById('evo-to-'+q+'-'+b);if(to)to.value=s.evos[b].to||'';}}
    }
    diyEvoSyncNext();
    diyMoveFormRefresh();
  }else{
    f.innerHTML=diyFormHTML(type);
    var set=function(id,v){var e=document.getElementById(id);if(e)e.value=v||'';};
    if(type==='move'){set('diy-name',obj.name);set('diy-type',obj.type);set('diy-cat',obj.cat);set('diy-power',obj.power);set('diy-acc',obj.acc);set('diy-desc',obj.desc);set('diy-eff',obj.eff);}
    else if(type==='ability'){set('diy-name',obj.name);set('diy-effect',obj.text);set('diy-detail',obj.detail);}
    else if(type==='item'){set('diy-name',obj.name);set('diy-effect',obj.text);set('diy-img',obj.img);}
  }
  var addBtn=document.querySelector('[data-diy-add]');
  if(addBtn)addBtn.textContent='✔ 保存修改';
  resizeFrame();
}
function diyCopy(type,name){
  var obj=diyGet(type,name);
  if(!obj)return;
  var txt='';
  if(type==='move'){
    txt='技能：'+name+'\n属性：'+(obj.type||'-')+'\n分类：'+(obj.cat||'-')+'\n威力：'+(obj.power||'-')+'\n命中：'+(obj.acc||'-');
    if(obj.desc)txt+='\n描述：'+obj.desc;
    if(obj.eff)txt+='\n详细效果：'+obj.eff;
  }else if(type==='ability'){
  txt='特性：'+name+'\n介绍：'+(obj.text||'-');
  if(obj.detail)txt+='\n详细效果：'+obj.detail;
}else if(type==='item'){
  txt='道具：'+name+'\n介绍：'+(obj.text||'-');
}else{
  var types=(obj.types&&obj.types.length)?obj.types:(obj.type?[obj.type]:[]);
  txt='精灵：'+name+'\n属性：'+(types.length?types.join('/'):'-')+'\n特性：'+(obj.ability||'-');
  if(obj.moves&&obj.moves.length)txt+='\n专属技能：'+diyMovesTextLore(obj);
  if(obj.item)txt+='\n相关道具：'+obj.item;
  if(obj.stats)txt+='\n种族值：'+diyStatsText(obj.stats);
  if(obj.desc)txt+='\n外观描述：'+obj.desc;
if(obj.chain&&obj.chain.length>1)txt+='\n进化链：'+diyChainText(obj);
}
  function done(ok){var b=document.querySelector('[data-diy-copy]');if(b)b.textContent=ok?'✔ 已复制':'复制失败';}
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){done(true);},function(){diyCopyFallback(txt,done);});
    }else{diyCopyFallback(txt,done);}
  }catch(e){diyCopyFallback(txt,done);}
}
function diyCopyFallback(txt,done){
  try{
    var ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();var ok=document.execCommand('copy');document.body.removeChild(ta);done(!!ok);
  }catch(e){done(false);}
}
function diyDelStart(type,name){
  diyDelType=type;diyDelName=name;diyDelStep=1;
  diyConfirmModal();
}
function diyConfirmModal(){
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">确认删除（'+diyDelStep+'/2）</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">确认删除自创'+diyLabel(diyDelType)+'「'+esc(diyDelName)+'」？</span></div><div class="action-btns"><button class="act-btn" data-diy-confirm>✔ 确认（第 '+diyDelStep+' 次）</button><button class="act-btn" data-close>取消</button></div></div></div>';
  overlay.classList.add('open');
}
function diyDelConfirm(){
  diyDelStep++;
  if(diyDelStep>=3){
    var type=diyDelType, name=diyDelName;
    var t=diyData[type]||{};
    if(t[name]){delete t[name];diySave();}
    if(diyEditingName===name&&diyType===type){diyEditingName='';}
    diyDisableLorebook(type,name);
    overlay.classList.remove('open');
    var l=document.getElementById('diy-list');if(l)l.innerHTML=diyListHTML(diyType);
    diyRefreshTeam();
  }else{
    diyConfirmModal();
  }
}
function diyClearStart(){
  diyClearStep=1;
  diyClearConfirmModal();
}
function diyClearConfirmModal(){
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">确认清空（'+diyClearStep+'/2）</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">确认清空当前填写的'+diyLabel(diyType)+'内容？</span></div><div class="action-btns"><button class="act-btn" data-diy-clear-confirm>✔ 确认（第 '+diyClearStep+' 次）</button><button class="act-btn" data-close>取消</button></div></div></div>';
  overlay.classList.add('open');
}
function diyClearConfirm(){
  diyClearStep++;
  if(diyClearStep>=3){
    diyEditingName='';
    var f=document.getElementById('diy-form');
    if(f)f.innerHTML=diyFormHTML(diyType);
    overlay.classList.remove('open');
  }else{
    diyClearConfirmModal();
  }
}

var TYPE_COLORS={};
var TYPE_CN={};
var MOVE_TYPE={};
var PKM_ITEM_SEREBII_BASE='https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/item-sprites/';
var pkmItemSource='serebii';
function toHalfWidth(s){return String(s==null?'':s).replace(/[！-～]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248);});}
function normItemName(s){return toHalfWidth(String(s==null?'':s)).replace(/[\s\u3000]+/g,'');}
/* 名字归一：把各种中点/横杠/空格/下划线全剥掉，用来兜底比对。
   卡璞・蝶蝶（U+30FB）和卡璞·蝶蝶（U+00B7）屏幕上一样、码位不同，光靠精确比对查不到。 */
function normNameKey(s){return String(s==null?'':s).toLowerCase().replace(/[\s\u3000\u00b7\u30fb\u2022\u2027\u2219\u22c5\uff0e.\-_\u2014\uff0d\u2212]/g,'');}
function serebiiItemSlug(s){return String(s==null?'':s).toLowerCase().replace(/\.(png|gif|jpe?g|webp)$/,'').replace(/[^a-z0-9.]+/g,'');}
function serebiiItemSlugAlt(s){return String(s==null?'':s).toLowerCase().replace(/\.(png|gif|jpe?g|webp)$/,'').replace(/[^a-z0-9.]+/g,'.');}
function serebiiItemUrl(slug){var s=serebiiItemSlug(slug);return s?pkmRepoFirst(PKM_ITEM_SEREBII_BASE+s+'.png'):'';}
function itemSlugOf(name,iconField){
  var n=String(name||'');
  var s=String(iconField||'').trim();
  if(!s){s=itemIconName(n);}
  return serebiiItemSlug(s);
}
function itemIconName(name){
  var slug=normSlug(String(name||''));
  return /berry$/.test(slug)?slug:'';
}
var ITEM_IMG={
  'Mega手镯':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/Mega手镯.png'),
  'Z强力手环':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/Z强力手环.png'),
  'Z手环':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/Z手环.png'),
  '阿尔宙斯手机':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/阿尔宙斯手机.png'),
  '手机':pkmRepoFirst(PKM_DATA_BASE+'phone-cases/手机.webp'),
  '太晶珠':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/太晶珠.png'),
  '钥石':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/钥石.png'),
  '极巨腕带':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/极巨腕带.png'),
  '宝可梦图鉴':pkmRepoFirst(PKM_DATA_BASE+'UI/ui/图鉴.png')
};
var ITEM_TEXT={'宝可梦图鉴':'宝可梦图鉴'};
function itemImgOf(name){
  if(!name)return undefined;
  var n=String(name);
  var hn=normItemName(n);
  if(ITEM_IMG[hn]!==undefined)return ITEM_IMG[hn];
  if(ITEM_IMG[n]!==undefined)return ITEM_IMG[n];
  var ks=Object.keys(ITEM_IMG).sort(function(a,b){return b.length-a.length;});
  for(var i=0;i<ks.length;i++){
    if(ITEM_IMG[ks[i]]&&hn.indexOf(ks[i])>=0)return ITEM_IMG[ks[i]];
  }
  for(var j=0;j<ks.length;j++){
    if(ITEM_IMG[ks[j]]&&n.indexOf(ks[j])>=0)return ITEM_IMG[ks[j]];
  }
  return undefined;
}
function normSlug(s){return String(s==null?'':s).toLowerCase().replace(/é/g,'e').replace(/\.(png|gif|jpe?g|webp)$/,'').replace(/'/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
function psItemUrl(slug,kind){
  var raw=String(slug==null?'':slug).toLowerCase().replace(/\.(png|gif|jpe?g|webp)$/,'');
  if(/^(tm|tr|hm)-/.test(raw)){var s=raw.replace(/^(tm|tr|hm)-/,'');return pkmRepoFirst(PKM_ITEM_SEREBII_BASE+'tm-'+s+'.png');}
  var ss=serebiiItemSlug(raw);
  return ss?pkmRepoFirst(PKM_ITEM_SEREBII_BASE+ss+'.png'):'';
}
function itemImgErr(el){
  var src=String(el.getAttribute('src')||'');
  if(el.hasAttribute('data-fallback')){el.outerHTML='<span class="item-icon placeholder">?</span>';return;}
  var _m=pkmRepoMirror(src);
  if(_m&&_m!==src){el.setAttribute('data-fallback',src);el.src=_m;return;}
  el.outerHTML='<span class="item-icon placeholder">?</span>';
}

var NAME_EN={'蛋':'egg'};
var NAME_EN_DEX={'蛋':0};
function pkmEnName(n){if(!n)return '';var b=baseName(String(n).trim());return NAME_EN[b]||'';}
var pkmSlugCache={};
var pkmDexCache={};
var pkmSpriteCache={};
function spriteCacheKey(name,shiny){var p=pkmFormParse(name),b=(p&&p.base)||'';if(!b)return '';return (pkmSource||'pk')+':'+(shiny?'s2:':'n2:')+(p.form?p.form+'|':'')+b;}
function cachedSpriteCss(name,shiny){
  var k=spriteCacheKey(name,shiny);
  if(!k)return '';
  if(pkmSpriteCache[k]!==undefined)return pkmSpriteCache[k];
  try{
    var v=lsGet('pk_sprite_'+k,'');
    if(v){pkmSpriteCache[k]=v;return v;}
  }catch(e){}
  return '';
}
function setCachedSprite(name,shiny,url){
  var k=spriteCacheKey(name,shiny);
  if(!k||!url)return;
  var css="url('"+url+"')";
  pkmSpriteCache[k]=css;
  try{lsSet('pk_sprite_'+k,css);}catch(e){}
}

var pkmIconCache={};
function cachedIconCss(icon,shiny){
  var k=(pkmSource||'pk')+':'+(shiny?'is:':'in:')+String(icon||'').trim().toLowerCase();
  if(!k)return '';
  if(pkmIconCache[k]!==undefined)return pkmIconCache[k];
  try{var v=lsGet('pk_icon_'+k,'');if(v){pkmIconCache[k]=v;return v;}}catch(e){}
  return '';
}
function setCachedIcon(icon,shiny,url){
  var k=(pkmSource||'pk')+':'+(shiny?'is:':'in:')+String(icon||'').trim().toLowerCase();
  if(!k||!url)return;
  var css="url('"+url+"')";
  pkmIconCache[k]=css;
  try{lsSet('pk_icon_'+k,css);}catch(e){}
}
function pkImgSmart(species,icon,shiny){
  var diyRef=diyPokemonImageRef(species);
  if(diyRef){
    if(diyRef.indexOf(HUD_DIY_SCHEME)===0){var du=hudDiyAssetResolveSync(diyRef);if(du)return {img:du};return {imgRef:diyRef};}
    return {img:diyRef};
  }
  if(diyHas('pokemon',species))return null;
  var rawIcon=String(icon||'').trim();
  if(rawIcon.indexOf(HUD_DIY_SCHEME)===0){var ru=hudDiyAssetResolveSync(rawIcon);if(ru)return {img:ru};return {imgRef:rawIcon};}
  if(/^(?:https?:\/\/|data:image\/)/i.test(rawIcon)){return {img:rawIcon};}
  if(pkmSource==='pokeos'){
    if(/^[a-z0-9-]+\.gif$/i.test(rawIcon)){var ic=cachedIconCss(rawIcon,shiny);if(ic)return {bg:ic};return {icon:rawIcon};}
    var c=cachedSpriteCss(species,shiny);if(c)return {bg:c};
    return null;
  }
  if(/^[a-z0-9-]+\.(gif|png)$/i.test(rawIcon)){var ic2=cachedIconCss(rawIcon,shiny);if(ic2)return {bg:ic2};return {icon:rawIcon};}
  var c2=cachedSpriteCss(species,shiny);if(c2)return {bg:c2};
  return null;
}

function pkImgHTML(species,icon,shiny,cls){
  cls=cls||'';
  var r=pkImgSmart(species,icon,shiny);
  if(r&&r.img){
    return '<div class="pk-img '+cls+'"><img src="'+esc(r.img)+'" referrerpolicy="origin" alt="" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated" onerror="var p=this.parentNode;this.remove();if(p){p.classList.add(\'no-img\');p.textContent=\'?\';}"></div>';
  }
  if(r&&r.imgRef){
    return '<div class="pk-img '+cls+'"><img data-pkidb="'+esc(r.imgRef)+'" alt="" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated"></div>';
  }
  if(r&&r.bg){
    return '<div class="pk-img '+cls+'" style="background-image:'+r.bg+'"></div>';
  }
  if(r&&r.icon){
    return '<div class="pk-img '+cls+' no-img" data-icon="'+esc(r.icon)+'" data-shiny="'+(shiny?'1':'0')+'">?</div>';
  }
  return '<div class="pk-img '+cls+' no-img" data-pkm="'+esc(species)+'" data-shiny="'+(shiny?'1':'0')+'">?</div>';
}
function diyPokemonImageRef(name){
  if(!name)return '';
  try{diySyncFromStorage(false);}catch(e){}
  var hit=hudDiyLookup(name);
  if(hit){var root=hit.root||{},stage=hit.stage||root,img=String(stage.img||root.img||'').trim();if(!img&&Array.isArray(root.chain)){for(var i=0;i<root.chain.length;i++){if(root.chain[i]&&root.chain[i].img){img=String(root.chain[i].img);break;}}}if(img)return img;}
  return '';
}
function diyPokemonSprite(name){
  var ref=diyPokemonImageRef(name);if(!ref)return '';
  if(ref.indexOf(HUD_DIY_SCHEME)===0)return hudDiyAssetResolveSync(ref);
  return ref;
}
function pkmDexAvailable(name,en,cb){
  name=String(name==null?'':name).trim();
  if(!name){cb(false);return;}
  name=pkmHideNamePrefix(name);
  var own=false;
  try{diySyncFromStorage(false);own=diyHas('pokemon',name);}catch(e){}
  if(own){cb(false);return;}
  pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
    if(!store||!store.data){cb(true);return;}
    var b=pkmFormParse(name).base||name;
    var hit=pkmDbLookup('dex',b)||pkmDbLookupPrefix('dex',b);
    if(!hit&&en)hit=pkmDbLookup('dex',String(en).trim());
    cb(!!hit);
  });
}
function pkmDexBtnResolve(root){
  var scope=root||document;
  if(!scope||!scope.querySelectorAll)return;
  var list=scope.querySelectorAll('[data-dex-check]');
  for(var i=0;i<list.length;i++){
    (function(el){
      if(el.getAttribute('data-dex-done')==='1')return;
      el.setAttribute('data-dex-done','1');
      pkmDexAvailable(el.getAttribute('data-dex-check'),el.getAttribute('data-dex-en')||'',function(ok){
        if(!ok)el.style.display='none';
      });
    })(list[i]);
  }
}
function fetchPkmSlug(name,cb){
  if(!name){cb&&cb('');return;}
  var b=pkmFormParse(name).base;
  if(!b){cb&&cb('');return;}
  if(NAME_EN[b]){if(NAME_EN_DEX[b]){pkmDexCache[b]=String(NAME_EN_DEX[b]);lsSet('pk_ndex_'+b,String(NAME_EN_DEX[b]));}cb&&cb(NAME_EN[b]);return;}
  if(pkmSlugCache[b]){cb&&cb(pkmSlugCache[b]);return;}
  var _c=lsGet('pk_slug_'+b,'');
  if(_c){pkmSlugCache[b]=_c;cb&&cb(_c);return;}
  function finish(slug){
    pkmSlugCache[b]=slug;
    if(slug)lsSet('pk_slug_'+b,slug);
    cb&&cb(slug);
  }
  pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
    var hit=store&&(pkmDbLookup('dex',b)||pkmDbLookupPrefix('dex',b));
    if(hit&&hit.en){
      pkmDexCache[b]=String(hit.no);
      lsSet('pk_ndex_'+b,String(hit.no));
      finish(hit.en);
      return;
    }
    finish('');
  });
}
function resolvePkmImgs(scope){
  pkmDexBtnResolve(scope);
  var els=(scope||document).querySelectorAll('.pk-img[data-pkm],.pk-img[data-icon]');
  for(var i=0;i<els.length;i++){
    (function(el){
      if(el.getAttribute('data-icon')){resolvePkmIcon(el,el.getAttribute('data-icon'),el.getAttribute('data-shiny')==='1');return;}
      var name=el.getAttribute('data-pkm');
      var shiny=el.getAttribute('data-shiny')==='1';
      if(diyHas('pokemon',name))return;
var c=cachedSpriteCss(name,shiny);
if(c){el.style.backgroundImage=c;el.classList.remove('no-img');el.textContent='';el.removeAttribute('data-pkm');return;}
fetchPkmSlug(name,function(slug){
        if(slug){resolvePkmBg(el,slug,shiny,name);}
      });
    })(els[i]);
  }
}
var SLUG_FIX_MAP={};
var slugFixPromise=null;
function ensureSlugFix(){
  if(slugFixPromise)return slugFixPromise;
  slugFixPromise=hudFetch(PKM_DATA_BASE+'slug-fix.json')
    .then(function(r){return r.ok?r.json():null;})
    .then(function(j){
      if(!j||typeof j!=='object'){slugFixPromise=null;return SLUG_FIX_MAP;}
      var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});
      for(var k in m){if(m[k])SLUG_FIX_MAP[String(k).toLowerCase()]=String(m[k]).toLowerCase();}
      return SLUG_FIX_MAP;
    })
    .catch(function(){slugFixPromise=null;return SLUG_FIX_MAP;});
  return slugFixPromise;
}
function fixSlug(n){return SLUG_FIX_MAP[n]||n;}
function normMegaLetter(n){return String(n||'').toLowerCase().replace(/^(.*?)-?(megax|megay|megaz)$/,function(_,a,b){return a+'-mega-'+b.slice(-1);});}
/* 性别后缀：仓库里的图是 -f / -m，别处常写成 -female / -male */
function normGenderSlug(n){
  var s=String(n||'').toLowerCase();
  if(/-female$/.test(s))return s.replace(/-female$/,'-f');
  if(/-male$/.test(s))return s.replace(/-male$/,'-m');
  return s;
}
function slugCandidates(n){
  var out=[n=normMegaLetter(n)];
  var _mx=n.match(/^(.*?)-?(megax|megay|megaz)$/);
  if(_mx)out.push(_mx[1]+'-mega-'+_mx[2].slice(-1));
  var noH=n.replace(/[-:]/g,'');
  if(noH!==n)out.push(noH);
  var m=n.match(/^([a-z]+)(\d+)$/);
  if(m)out.push(m[1]+'-'+m[2]);
  if(/oo$/.test(n)&&n.length>3)out.push(n.slice(0,-1)+'-'+n.slice(-1));
  var sf=['galar','alola','hisui','paldea','mega','primal','gmax','complete','attack','defense','speed','zen','school','busted','dawn','dusk','ultra','origin','sky','therian','crowned','white','black','ice','shadow','hero','stellar','terastal','rapid','single','resolute','wash','heat','mow','frost','fan','pau','sensu','baile','sunny','rainy','snowy','amped','low-key','pom-pom'];
  for(var i=0;i<sf.length;i++){
    var idx=n.indexOf(sf[i]);
    if(idx>0&&n.charAt(idx-1)!=='-'){out.push(n.slice(0,idx)+'-'+n.slice(idx));}
  }
  var seen={},res=[];
  for(var j=0;j<out.length;j++){if(!seen[out[j]]){seen[out[j]]=1;res.push(out[j]);}}
  return res;
}
function pkmDefaultFormBase(n){
  var s=String(n||'');
  if(/^nidoran-(male|m)$/i.test(s))return '';
  var m=s.match(/^(.+?)-(shield|normal|altered|land|confined|ordinary|aria|disguised|solo|standard|incarnate|neutral|amped|midday|male|m)$/);
  return m?m[1]:'';
}
var SPRITE_MAP={};
var spriteMapPromise=null;
function ensureSpriteMap(){
  if(spriteMapPromise)return spriteMapPromise;
  spriteMapPromise=hudFetch(PKM_DATA_BASE+'sprite-map.json')
    .then(function(r){return r.ok?r.json():null;})
    .then(function(j){
      if(!j||typeof j!=='object'){spriteMapPromise=null;return SPRITE_MAP;}
      var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});
      for(var k in m){if(m[k])SPRITE_MAP[String(k).toLowerCase()]=String(m[k]).toLowerCase();}
      return SPRITE_MAP;
    })
    .catch(function(){spriteMapPromise=null;return SPRITE_MAP;});
  return spriteMapPromise;
}
function spriteMapBase(n){
  n=String(n||'').toLowerCase().replace(/\.(gif|png)$/,'');
  if(!n)return '';
  if(SPRITE_MAP[n])return SPRITE_MAP[n];
  return pkmDefaultFormBase(n);
}
var PKM_SPRITE_BASE='https://play.pokemonshowdown.com/sprites/';
var PA_POKE_MIRRORS=[
  'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/',
  'https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/',
  'https://raw.gitmirror.com/PokeAPI/sprites/master/sprites/pokemon/',
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/'
];

var PKM_POKEOS_W=128;
var PKM_POKEOS_S3='s3.pokeos.com/pokeos-uploads/assets/pokemon/home/';
var PKM_POKEOS_PROXY='https://wsrv.nl/?url=';
var pkmSource='pokeos';
try{var _psrc=localStorage.getItem('pk_source');pkmSource=(_psrc==='showdown')?'showdown':'pokeos';}catch(e){}function pkmFormParse(name){
  var t=String(name||'').trim(),form='';
  /* 雌雄：只有少数物种公母长得不一样，仓库里的图是 -f / -m 后缀；雄性大部分仍是裸名 */
  var gs='';
  if(/雌性|[（(]\s*female\s*[）)]|\bfemale\b/i.test(t))gs='-f';
  if(/雌性|雄性|[（(]\s*(female|male)\s*[）)]|\b(female|male)\b/i.test(t))t=t.replace(/雌性|雄性|female|male/gi,'');
  /* 先剥掉「搭档／霸主／头目／闪光」这类非形态前缀，不然它们挡在前面，后面认形态全落空 */
  t=t.replace(/^(?:(?:搭檔|搭档|霸主|頭目|头目|閃光|闪光)[\s·・:：、,，\-—_~～]*)+/,'');
  if(/^(超极巨化|超极巨)/.test(t)){form='-gmax';t=t.replace(/^(超极巨化|超极巨)/,'');}
  else if(/^(原始回归|原始)/.test(t)){form='-primal';t=t.replace(/^(原始回归|原始)/,'');}
  else if(/^(Mega|mega|超级)/.test(t)){form='-mega';t=t.replace(/^(Mega|mega|超级)/,'');}
  else if(/(阿罗拉|阿羅拉)/.test(t)){form='-regional-a';t=t.replace(/^(阿罗拉|阿羅拉)/,'');}
  else if(/(伽勒尔|伽勒爾)/.test(t)){form='-regional-g';t=t.replace(/^(伽勒尔|伽勒爾)/,'');}
  else if(/(洗翠)/.test(t)){form='-regional-h';t=t.replace(/^(洗翠)/,'');}
  else if(/(帕底亚|帕底亞)/.test(t)){form='-regional-p';t=t.replace(/^(帕底亚|帕底亞)/,'');}
  if(form==='-mega'){
    if(/[XxＸ]$/.test(t)){form='-mega-x';t=t.replace(/[XxＸ]$/,'');}
    else if(/[YyＹ]$/.test(t)){form='-mega-y';t=t.replace(/[YyＹ]$/,'');}
    else if(/[ZzＺ]$/.test(t)){form='-mega-z';t=t.replace(/[ZzＺ]$/,'');}
  }else if(form==='-regional-p'){
    if(/斗战/.test(t)){form='-regional-p-combat';t=t.replace(/斗战(种)?/,'');}
    else if(/火炽/.test(t)){form='-regional-p-blaze';t=t.replace(/火炽(种)?/,'');}
    else if(/水澜/.test(t)){form='-regional-p-aqua';t=t.replace(/水澜(种)?/,'');}
  }
  /* 名字本身带形态字母、没写 Mega 前缀（如「喷火龙X」）也要认出基名 */
  if(!form&&t.length>2&&/[\u4e00-\u9fff]/.test(t)&&!/^(多边兽|多邊獸|3D龙|3D龍)[ZzＺ]$/.test(t)){
    if(/[XxＸ]$/.test(t)){form='-mega-x';t=t.replace(/[XxＸ]$/,'');}
    else if(/[YyＹ]$/.test(t)){form='-mega-y';t=t.replace(/[YyＹ]$/,'');}
    else if(/[ZzＺ]$/.test(t)){form='-mega-z';t=t.replace(/[ZzＺ]$/,'');}
  }
  if(!form&&/肯泰罗|肯泰羅/.test(t)){
    if(/斗战/.test(t)){form='-regional-p-combat';t=t.replace(/斗战(种)?/,'');}
    else if(/火炽/.test(t)){form='-regional-p-blaze';t=t.replace(/火炽(种)?/,'');}
    else if(/水澜/.test(t)){form='-regional-p-aqua';t=t.replace(/水澜(种)?/,'');}
  }
  if(!form){
    var keys=[['原始回归','-primal'],['黄昏之鬃','-dusk'],['拂晓之翼','-dawn'],['灵兽形态','-therian'],['起源形态','-origin'],['天空形态','-sky'],['解放形态','-unbound'],['完全体','-complete'],['觉悟形态','-resolute'],['舞步形态','-pirouette'],['攻击形态','-attack'],['防御形态','-defense'],['速度形态','-speed'],['白昼形态','-midday'],['黑夜形态','-midnight'],['黄昏形态','-dusk'],['太阳形态','-sunny'],['雨水形态','-rainy'],['雪云形态','-snowy'],['晴天形态','-sunshine'],['全能形态','-hero'],['化身形态',''],['小智版','-ash'],['剑之王','-crowned'],['盾之王','-crowned'],['骑白马','-ice'],['骑黑马','-shadow'],['焰白','-white'],['暗黑','-black'],['究极','-ultra'],['灵兽','-therian'],['起源','-origin'],['天空','-sky'],['解放','-unbound'],['完全','-complete'],['觉悟','-resolute'],['舞步','-pirouette'],['攻击','-attack'],['防御','-defense'],['速度','-speed'],['白昼','-midday'],['黑夜','-midnight'],['黄昏','-dusk'],['晴天','-sunshine'],['全能','-hero'],['小智','-ash'],['加热','-heat'],['清洗','-wash'],['结冰','-frost'],['旋转','-fan'],['切割','-mow'],['鱼群','-school'],['10%形态','-10'],['50%形态','-50'],['10％形态','-10'],['50％形态','-50'],['10%','-10'],['50%','-50'],['10％','-10'],['50％','-50']];
    keys.sort(function(a,b){return b[0].length-a[0].length;});
    for(var i=0;i<keys.length;i++){var k=keys[i][0];if(t.indexOf(k)>=0){t=t.replace(k,'');form=keys[i][1];break;}}
  }
  t=t.replace(/[（(][^）)]*[）)]/g,'').replace(/(的)?样子/g,'');
  var base=baseName(t);if(!base)base=t;
  return {base:base,form:form||gs};
}
/* 形态提示 → forms[] / dex 条目下标：名字、解析出的形态后缀、英文名、图片文件名（lycanroc-midnight）、
   52poke 式提示词（midnight745 / rapidstrike892 / sandy413）都能认，认不出回 -1 */
function pkmFormHintIdx(list,hint){
  if(!list||!list.length)return -1;
  var h=String(hint==null?'':hint).trim();
  if(!h)return -1;
  var i;
  function np(s){return String(s==null?'':s).replace(/（/g,'(').replace(/）/g,')').trim();}
  var hn=np(h);
  for(i=0;i<list.length;i++){if(np(list[i]&&list[i].name)===hn)return i;}
  var hp=pkmFormParse(h).form;
  if(hp){for(i=0;i<list.length;i++){if(pkmFormParse(String(list[i]&&list[i].name||'')).form===hp)return i;}}
  var hs=normSlug(h.replace(/\.(gif|png)$/i,''));
  if(hs){
    for(i=0;i<list.length;i++){
      var fe=String(list[i]&&list[i].en||'').toLowerCase();
      var fu=String(list[i]&&list[i].suffix||'').toLowerCase();
      if(fe&&normSlug(fe)===hs)return i;
      if(fu&&fu==='-'+hs)return i;
      if(fu&&hs.length>fu.length&&hs.slice(-fu.length)===fu)return i;
    }
  }
  var hm=h.toLowerCase().match(/^([a-z][a-z_]*?)(\d+)([a-z]*)$/);
  if(hm){
    var tok=((hm[1]==='a'?'':hm[1].replace(/_+$/,''))+(hm[3]||'')).replace(/-/g,'');
    if(tok){
      for(i=0;i<list.length;i++){
        var en=String(list[i]&&list[i].en||'').toLowerCase().replace(/-/g,'');
        var su=String(list[i]&&list[i].suffix||'').toLowerCase().replace(/^-/,'').replace(/-/g,'');
        if(su&&su===tok)return i;
        if(en&&en.indexOf(tok)>=0)return i;
      }
    }
  }
  return -1;
}

var PKM_EN_DEX={};function resolvePkmIconRepo(el,icon,shiny){
  Promise.all([ensureSpriteMap(),ensureSlugFix()]).then(function(){
  var fn=String(icon||'').toLowerCase().replace(/\.(gif|png)$/,'');
  if(!fn){el.classList.add('no-img');el.style.backgroundImage='none';el.textContent='?';el.removeAttribute('data-icon');return;}
  fn=normGenderSlug(normMegaLetter(fixSlug(fn)));
  fn=fn.replace(/-(regional-a|regional-g|regional-h|regional-p)(?=$|-)/,function(_,x){
    return ({'regional-a':'-alola','regional-g':'-galar','regional-h':'-hisui','regional-p':'-paldea'})[x];
  });
  var sel=(pkmSource==='showdown')?'showdown':'pokeos';
  var other=(sel==='showdown')?'pokeos':'showdown';
  var order=[['animated',sel],['animated',other],['static',sel],['static',other]];
  var base=spriteMapBase(fn)||(!/^nidoran-[fm]$/.test(fn)&&/-(f|m)$/.test(fn)?fn.replace(/-(f|m)$/,''):'');
  var useBase=false,si=0,ci=0,cands=null;
  function candsFor(src){
    var s=useBase?base:fn;
    return src==='pokeos'?[s]:slugCandidates(s);
  }
  cands=candsFor(order[0][1]);
  function apply(u){el.style.backgroundImage="url('"+u+"')";el.classList.remove('no-img');el.textContent='';el.removeAttribute('data-icon');setCachedIcon(icon,shiny,u);}
  function fail(){el.classList.add('no-img');el.style.backgroundImage='none';el.textContent='?';el.removeAttribute('data-icon');}
  function next(){
    if(!cands||ci>=cands.length){ci=0;cands=null;si++;}
    if(si>=order.length){
      if(base&&base!==fn&&!useBase){useBase=true;si=0;ci=0;cands=null;}
      else{fail();return;}
    }
    if(!cands){cands=candsFor(order[si][1]);}
    var o=order[si];
    var u=pkmRepoFirst(pkmRepoUrl(o[0],o[1],cands[ci],shiny));
    ci++;
    var mu=pkmRepoMirror(u);
    var im=noRefImg();
    im.onload=function(){apply(u);};
    im.onerror=function(){if(mu){var im2=noRefImg();im2.onload=function(){apply(mu);};im2.onerror=next;im2.src=mu;}else{next();}};
    im.src=u;
  }
  next();
  });
}
function resolvePkmIcon(el,icon,shiny){
  resolvePkmIconRepo(el,icon,shiny);
}function hudSpriteProviders(){
  var sb=String(PKM_SPRITE_BASE||'https://play.pokemonshowdown.com/sprites/');
  var pm=(PA_POKE_MIRRORS&&PA_POKE_MIRRORS.length)?PA_POKE_MIRRORS.slice():[
    'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/',
    'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/'
  ];
  var pkosEnc=encodeURIComponent(PKM_POKEOS_S3+'animated/');
  var pkosEncS=encodeURIComponent(PKM_POKEOS_S3+'animated/shiny/');
  var out=[
    {id:'hud-pokeos-home128',name:'HUD · pokeos HOME 动图 128px',site:'pokeos',kind:'gif',dynamic:true,normalTemplate:PKM_POKEOS_PROXY+pkosEnc+'{id}.gif&w='+PKM_POKEOS_W+'&n=-1',shinyTemplate:PKM_POKEOS_PROXY+pkosEncS+'{id}.gif&w='+PKM_POKEOS_W+'&n=-1',baseUrl:'https://assets.pokeos.com/pokemon/home/animated/'},
    {id:'hud-showdown-ani',name:'HUD · Pokémon Showdown 动态 GIF',site:'Pokémon Showdown',kind:'gif',dynamic:true,normalTemplate:sb+'ani/{slug}.gif',shinyTemplate:sb+'ani-shiny/{slug}.gif',baseUrl:sb},
    {id:'hud-showdown-gen5',name:'HUD · Pokémon Showdown Gen5 PNG',site:'Pokémon Showdown',kind:'png',dynamic:false,normalTemplate:sb+'gen5/{slug}.png',shinyTemplate:sb+'gen5-shiny/{slug}.png',baseUrl:sb}
  ];
  for(var i=0;i<pm.length;i++){
    var id=i===0?'hud-pokeapi-jsdelivr':(i===1?'hud-pokeapi-fastly':(i===2?'hud-pokeapi-gitmirror':'hud-pokeapi-raw'));
    var nm=i===0?'HUD · PokeAPI jsDelivr':(i===1?'HUD · PokeAPI Fastly':(i===2?'HUD · PokeAPI GitMirror':'HUD · PokeAPI Raw GitHub'));
    out.push({id:id,name:nm,site:'PokeAPI sprites',kind:'png',dynamic:false,normalTemplate:pm[i]+'{id}.png',shinyTemplate:pm[i]+'shiny/{id}.png',baseUrl:pm[i]});
  }
  return out;
}
function hudBuildPokemonSpriteUrls(opt){
  opt=opt&&typeof opt==='object'?opt:{};
  return ensureSlugFix().then(function(){
  var providerId=String(opt.providerId||'hud-showdown-ani');
  var rawSlug=String(opt.slug||opt.pokemonSlug||opt.englishName||opt.name||'').trim();
  var slug=fixSlug(normSlug(rawSlug));
  var cands=slug?slugCandidates(slug):[];
  if(!cands.length&&slug)cands=[slug];
  var id=parseInt(opt.pokemonApiId||opt.id||opt.speciesDex||opt.dex||0,10)||0;
  var providers=hudSpriteProviders(),p=null;
  for(var i=0;i<providers.length;i++){if(providers[i].id===providerId){p=providers[i];break;}}
  if(!p)p=providers[0];
  function fill(tpl,s){return String(tpl||'').replace(/\{slug\}/g,s||'').replace(/\{id\}/g,String(id||''));}
  var primarySlug=cands[0]||slug,normal=fill(p.normalTemplate,primarySlug),shiny=fill(p.shinyTemplate,primarySlug);
  var normalCandidates=[],shinyCandidates=[];
  if(String(p.normalTemplate||'').indexOf('{slug}')>=0){
    for(var j=0;j<cands.length;j++){normalCandidates.push(fill(p.normalTemplate,cands[j]));shinyCandidates.push(fill(p.shinyTemplate,cands[j]));}
  }else if(id){normalCandidates=[normal];shinyCandidates=[shiny];}
  return {providerId:p.id,providerName:p.name,site:p.site||'',kind:p.kind||'',dynamic:!!p.dynamic,slug:primarySlug,pokemonApiId:id,normal:normal,shiny:shiny,normalCandidates:normalCandidates,shinyCandidates:shinyCandidates};
  });
}
function noRefImg(){var im=new Image();try{im.referrerPolicy='no-referrer';}catch(e){}return im;}
var PKM_SPRITE_REPO_BASE='https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/pokemon-sprites/';
function pkmRepoFormSuf(f){
  return String(f||'').replace(/^-regional-(a|g|h|p)(?=$|-)/,function(_,x){
    return ({a:'-alola',g:'-galar',h:'-hisui',p:'-paldea'})[x];
  });
}
function pkmRepoUrl(kind,src,slug,shiny){
  return PKM_SPRITE_REPO_BASE+kind+'/'+src+'/'+(shiny?'shiny':'normal')+'/'+slug+(kind==='animated'?'.gif':'.png');
}
function pkmSrcSlugs(src,slug,form){
  if(src==='pokeos'){return [slug+form];}
  return slugCandidates(slug+(form||''));
}
function resolvePkmBgRepo(el,slug,shiny,name){
  Promise.all([ensureSpriteMap(),ensureSlugFix()]).then(function(){
  var p=name?pkmFormParse(name):{base:'',form:''};
  var paSuf=pkmRepoFormSuf(p.form);
  var rawSlug=normGenderSlug(normMegaLetter(fixSlug(String(slug||'').toLowerCase())));
  var baseSlug=(paSuf&&pkmDefaultFormBase(rawSlug))||rawSlug;
  var effSuf=(paSuf&&baseSlug.slice(-paSuf.length)===paSuf)?'':paSuf;
  var full=normGenderSlug(normMegaLetter(fixSlug(baseSlug+effSuf)));
  var sel=(pkmSource==='showdown')?'showdown':'pokeos';
  var other=(sel==='showdown')?'pokeos':'showdown';
  var order=[['animated',sel],['animated',other],['static',sel],['static',other]];
  var fallback=spriteMapBase(full);
  if((!fallback||fallback===full)){var fb2=spriteMapBase(rawSlug);if(fb2&&fb2!==full)fallback=fb2;}
  if((!fallback||fallback===full)&&effSuf)fallback=baseSlug;
  var useBase=false,si=0,ci=0,cands=pkmSrcSlugs(order[0][1],full,'');
  function apply(url){
    el.style.backgroundImage="url('"+url+"')";
    el.classList.remove('no-img');
    el.textContent='';
    el.removeAttribute('data-pkm');
    if(name){setCachedSprite(name,shiny,url);}
  }
  function fail(){el.classList.add('no-img');el.style.backgroundImage='none';el.textContent='?';}
  function next(){
    if(!cands||ci>=cands.length){ci=0;cands=null;si++;}
    if(si>=order.length){
      if(fallback&&!useBase){useBase=true;si=0;ci=0;cands=null;}
      else{fail();return;}
    }
    if(!cands){cands=useBase?pkmSrcSlugs(order[si][1],fallback,''):pkmSrcSlugs(order[si][1],full,'');}
    var o=order[si];
    var u=pkmRepoFirst(pkmRepoUrl(o[0],o[1],cands[ci],shiny));
    ci++;
    var mu=pkmRepoMirror(u);
    var im=noRefImg();
    im.onload=function(){apply(u);};
    im.onerror=function(){if(mu){var im2=noRefImg();im2.onload=function(){apply(mu);};im2.onerror=next;im2.src=mu;}else{next();}};
    im.src=u;
  }
  next();
  });
}function resolvePkmBg(el,slug,shiny,name){
  resolvePkmBgRepo(el,slug,shiny,name);
}

var BADGE_DIR={};
var BADGE_MAP={};
var badgeRulesPromise=null;
function ensureBadgeRules(){if(badgeRulesPromise)return badgeRulesPromise;badgeRulesPromise=hudFetch(PKM_DATA_BASE+'badge-rules.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){badgeRulesPromise=null;return BADGE_MAP;}var d=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});BADGE_DIR={};BADGE_MAP={};for(var k in d){var it=d[k];if(!it||typeof it!=='object')continue;if(it.dir)BADGE_DIR[k]=String(it.dir);if(Array.isArray(it.badges))BADGE_MAP[k]=it.badges;}try{pkmHudRenderCurrent();}catch(e){}return BADGE_MAP;}).catch(function(){badgeRulesPromise=null;return BADGE_MAP;});return badgeRulesPromise;}
var badgeSel=null;
var badgeMinHCache=0;
function badgeMinH(){if(badgeMinHCache)return badgeMinHCache;var d=document.createElement('div');d.className='badge-grid';d.style.cssText='position:absolute;visibility:hidden;left:-9999px;top:0;width:100%;';var tab=BADGE_MAP['合众']||[];var rec={region:'合众',list:[],cnt:0};d.innerHTML=tab.map(function(e,i){return badgeImg('合众',e,badgeGot(rec,e,i),true);}).join('');document.body.appendChild(d);badgeMinHCache=d.offsetHeight||0;if(d.parentNode)d.parentNode.removeChild(d);return badgeMinHCache;}
function cityKey(s){var t=String(s||'').trim();if(t.length>1&&'市镇岛村町山'.indexOf(t.charAt(t.length-1))>=0)t=t.slice(0,-1);var A=TYPE_ALIAS;if(A[t])t=A[t];return t;}
function badgeCands(e){var out=[];String(e[1]).split('/').forEach(function(t){out.push(cityKey(t));});var nm=String(e[2]);out.push(cityKey(nm));out.push(cityKey(nm.replace('徽章','')));out.push(cityKey(nm.replace(/Ｚ/g,'Z')));out.push(cityKey(nm.replace(/Z/g,'Ｚ')));out.push(cityKey(e[3]));return out;}
function badgeUrl(region,no){var d=BADGE_DIR[region];return d?pkmRepoFirst(PKM_REPO_RAW+'badges/'+d+'/'+no+'.png'):'';}
function badgeImgErr(el){
  var src=String(el.getAttribute('src')||'');
  if(el.hasAttribute('data-fallback')){el.style.visibility='hidden';return;}
  var _m=pkmRepoMirror(src);
  if(_m&&_m!==src){el.setAttribute('data-fallback',src);el.src=_m;return;}
  el.style.visibility='hidden';
}
try{WIN.badgeImgErr=badgeImgErr;WIN.itemImgErr=itemImgErr;WIN.mapImgErr=mapImgErr;}catch(e){}
if(WIN!==window){try{window.badgeImgErr=badgeImgErr;window.itemImgErr=itemImgErr;window.mapImgErr=mapImgErr;}catch(e){}}
function parseBadges(){var raw=String((stat_data.训练家&&stat_data.训练家.徽章)||''),out=[];raw.split('｜').join('|').split('|').forEach(function(seg){seg=String(seg).trim();if(!seg)return;var i=seg.indexOf(':');if(i<0)i=seg.indexOf('：');var region=(i<0?seg:seg.slice(0,i)).trim();var body=(i<0?'':seg.slice(i+1)).trim();var list=[],cnt=0;body.split('，').join(',').split('、').join(',').split(',').forEach(function(x){x=String(x).trim();if(!x)return;if(!isNaN(Number(x))){cnt=Number(x);}else{list.push(x);}});if(region)out.push({region:region,list:list,cnt:cnt});});return out;}
function badgeGot(r,e,idx){if(r.list.length){var c=badgeCands(e);for(var i=0;i<r.list.length;i++){if(c.indexOf(cityKey(r.list[i]))>=0)return true;}return false;}return idx<r.cnt;}
function badgeCount(r){var t=BADGE_MAP[r.region]||[];if(r.list.length)return r.list.length;return t.length?Math.min(r.cnt,t.length):r.cnt;}
function badgeTotal(rs){var n=0;rs.forEach(function(r){n+=badgeCount(r);});return n;}
function pickRegion(rs){if(!rs.length)return '';var saved=null;try{saved=JSON.parse(localStorage.getItem('pk_badge_sel')||'null');}catch(e){}if(saved&&saved.region){for(var i=0;i<rs.length;i++){if(rs[i].region===saved.region)return saved.region;}}return rs[rs.length-1].region;}
function badgeImg(region,e,got,big){var u=badgeUrl(region,e[0]),cls=got?'':' off';if(!u)return '<span class="badge-cell'+cls+'">·</span>';if(big)return '<div class="badge-item'+cls+'"><img src="'+esc(u)+'" onerror="badgeImgErr(this)"><span class="badge-name">'+esc(e[2])+'<br>'+esc(e[3])+'</span></div>';return '<span class="badge-cell'+cls+'" title="'+esc(e[2]+' · '+e[3]+' · '+e[1])+'"><img src="'+esc(u)+'" onerror="badgeImgErr(this)"></span>';}
function badgeRowHTML(){var rs=parseBadges();if(!rs.length)return '<div class="info-row" id="badge-entry"><span class="k">徽章</span><span class="v"><span class="dim">尚无徽章</span></span></div>';var reg=pickRegion(rs),cur=rs[0],i;for(i=0;i<rs.length;i++){if(rs[i].region===reg)cur=rs[i];}var tab=BADGE_MAP[cur.region]||[],cells='';if(tab.length){for(i=0;i<tab.length;i++){cells+=badgeImg(cur.region,tab[i],badgeGot(cur,tab[i],i),false);}}else{cells='<span class="dim">'+esc(cur.list.join(' '))+'</span>';}return '<div class="info-row block" id="badge-entry"><span class="k">徽章 <span class="badge-region" id="badge-cycle" title="点击切换地区">'+esc(cur.region)+(rs.length>1?' ⇄':'')+'<span class="badge-cnt"> '+badgeCount(cur)+'/'+(tab.length||badgeCount(cur))+'</span></span></span><span class="v"><div class="badge-line"><span class="badge-row">'+cells+'</span></div></span></div>';}
function parseAura(raw){raw=String(raw||'').trim();var out={slots:[],active:1,raw:raw};if(!raw||raw==='无'||raw==='-')return out;var segs=raw.split('‖');var last=(segs[segs.length-1]||'').trim();var m=last.match(/^启用\s*([1-5])\s*$/);if(m){out.active=parseInt(m[1],10)||1;segs.pop();}segs.forEach(function(s){s=String(s||'').trim();if(!s)return;var n=out.slots.length+1;var body=s;var bm=s.match(/^\s*([1-5])\s*[.．、]\s*([\s\S]*)$/);if(bm){n=parseInt(bm[1],10)||n;body=(bm[2]||'').trim();}var empty=!body||/^(空|无|-)$/.test(body);out.slots.push({n:n,text:empty?'':body,empty:empty});});return out;}
function auraActiveSlot(ap){for(var i=0;i<ap.slots.length;i++){if(ap.slots[i].n===ap.active)return ap.slots[i];}return null;}
function auraNonEmptyCount(ap){var c=0;ap.slots.forEach(function(s){if(!s.empty)c++;});return c;}
function auraRebuild(ap,active){var slots=[];for(var n=1;n<=5;n++){var found=null;for(var i=0;i<ap.slots.length;i++){if(ap.slots[i].n===n){found=ap.slots[i];break;}}if(found&&!found.empty)slots.push(n+'.'+found.text);else slots.push(n+'.空');}return slots.join('‖')+'‖启用'+active;}
function btHasText(v){var s=String(v==null?'':v).trim();return !!s&&s!=='无'&&s!=='-';}
function btSideHasContent(v){
  var segs=String(v||'').split(/[｜|]/).map(function(x){return x.trim();}).filter(Boolean);
  for(var i=0;i<segs.length;i++){
    var s=segs[i];
    if(/^活力\s*[：:]/.test(s)){var _vv=s.replace(/^活力\s*[：:]\s*/,'').trim();if(_vv&&!/^(无|-)$/.test(_vv))return true;continue;}
    if(/^气场\s*[：:]/.test(s)){var _va=s.replace(/^气场\s*[：:]\s*/,'').trim();if(_va&&!/^(无|-)$/.test(_va))return true;continue;}
    if(/^战术\s*[：:]/.test(s)){var _vt=s.replace(/^战术\s*[：:]\s*/,'').trim();if(_vt&&!/^(无|-)$/.test(_vt))return true;continue;}
    if(/^队列\s*\d+\s*[.．、]/.test(s))return true;
    if(/^(后备|已换下|已?倒下|机制)/.test(s)){if(!/^(已换下|已?倒下)\s*[：:]\s*(无|-)\s*$/.test(s)&&!/^(后备|机制)\s*[：:]?\s*(0|无|-)\s*$/.test(s))return true;continue;}
  }
  return false;
}
function inBattle(){var b=stat_data.战场||{};if(!b)return false;if(btHasText(b.规则)||btHasText(b.场景))return true;var f=b.场上||{},fk=Object.keys(f);for(var i=0;i<fk.length;i++){if(btHasText(f[fk[i]]))return true;}var s=b.各方||{},sk=Object.keys(s);for(var j=0;j<sk.length;j++){if(btSideHasContent(s[sk[j]]))return true;}return false;}
function auraRowHTML(){var ap=parseAura((stat_data.训练家||{}).气场||'');var cnt=auraNonEmptyCount(ap);if(!cnt)return '<div class="info-row block" id="aura-entry"><span class="k">气场</span><span class="v"><span class="dim">无</span></span></div>';var act=auraActiveSlot(ap);var actEmpty=!act||act.empty;var cycle='';if(cnt>1||actEmpty){cycle=inBattle()?' <span class="badge-region" id="aura-busy" title="战斗中无法切换气场">战斗中</span>':' <span class="badge-region" id="aura-cycle" title="点击切换气场">'+esc(actEmpty?'未启用':(ap.active+' 号'))+' ⇄</span>';}var body=!actEmpty?'<div class="aura-line">'+esc(act.text)+'</div>':'<span class="dim">无</span>';return '<div class="info-row block" id="aura-entry"><span class="k">气场'+cycle+'</span><span class="v">'+body+'</span></div>';}
function auraPickerHTML(){var ap=parseAura((stat_data.训练家||{}).气场||'');var rows=ap.slots.map(function(s){var cls='aura-slot'+(s.n===ap.active?' active':'')+(s.empty?' empty':'');var body=s.empty?'<span class="dim">空</span>':esc(s.text);var dot=s.n===ap.active?'●':'○';return '<div class="'+cls+'" data-aura="'+s.n+'"><span class="aura-n">'+dot+' '+s.n+' 号</span><div class="aura-body">'+body+'</div></div>';}).join('');return '<div class="modal"><div class="modal-head"><div class="modal-name">选择气场</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="aura-list">'+rows+'</div><div class="dim" style="font-size:.72rem;margin-top:8px">点击气场即启用（当前 ● 为生效气场）</div></div></div>';}
function openAuraPicker(){if(inBattle()){hudMsg('战斗中无法切换气场');return;}clearBack();overlay.innerHTML=auraPickerHTML();overlay.classList.add('open');}
function setActiveAura(n){if(inBattle()){hudMsg('战斗中无法切换气场');return;}n=parseInt(n,10);if(!n||n<1||n>5)return;var tr=stat_data.训练家||{};var ap=parseAura(tr.气场||'');var targetSlot=null;for(var ai=0;ai<ap.slots.length;ai++){if(ap.slots[ai].n===n){targetSlot=ap.slots[ai];break;}}if(!targetSlot||targetSlot.empty){hudMsg('该气场槽位为空');return;}if(ap.active===n){overlay.classList.remove('open');clearBack();return;}tr.气场=auraRebuild(ap,n);overlay.classList.remove('open');clearBack();pkmHudPersistStatData().then(function(){pkmHudRenderCurrent();},function(){pkmHudRenderCurrent();});}
function milestoneHTML(){
  var tr=stat_data.训练家||{},raw=String(tr.里程碑||'').trim();
  if(!raw||raw==='无'||raw==='-')return frameP('履历','<div class="empty">还没有留下能在世上传开的事迹</div>');
  var items=raw.split(/[｜|]/).map(function(x){return x.trim();}).filter(function(x){return x&&x!=='无'&&x!=='-';});
  if(!items.length)return frameP('履历','<div class="empty">还没有留下能在世上传开的事迹</div>');
  var html=items.map(function(it){
    var m=it.match(/^([^:：]{1,8})[:：]\s*([\s\S]+)$/);
    var reg=m?m[1]:'',body=m?m[2]:it;
    return '<div class="event-item" style="padding:6px 0;border-bottom:1px dashed rgba(170,204,255,.22)"><span class="event-type" style="font-size:.72rem;opacity:.72">'+(reg?('📜 '+esc(reg)):'📜 事迹')+'</span><p style="font-size:.86rem;line-height:1.6;margin:3px 0 0">'+esc(body).split(/[；;]/).join('<br>')+'</p></div>';
  }).join('');
  return frameP('履历',html);
}
function badgePageHTML(){var rs=parseBadges(),regions=Object.keys(BADGE_MAP);var cur=badgeSel||pickRegion(rs)||regions[0];if(regions.indexOf(cur)<0)cur=regions[0];var tabs=regions.map(function(r){return '<button class="badge-tab'+(r===cur?' active':'')+'" data-bregion="'+esc(r)+'">'+esc(r)+'</button>';}).join('');var rec=null;rs.forEach(function(r){if(r.region===cur)rec=r;});if(!rec)rec={region:cur,list:[],cnt:0};var tab=BADGE_MAP[cur]||[],cells=tab.map(function(e,i){return badgeImg(cur,e,badgeGot(rec,e,i),true);}).join('');var mh=badgeMinH();return frame('徽章盒 '+esc(cur)+' '+badgeCount(rec)+'/'+tab.length,'<div class="badge-tabs">'+tabs+'</div><div class="badge-grid" style="min-height:'+mh+'px">'+cells+'</div>');}
function pkmHideNamePrefix(s){var t=String(s==null?'':s).trim(),pre=['霸主','頭目','头目','搭檔','搭档','閃光','闪光'],go=true;while(go){go=false;for(var k=0;k<pre.length;k++){var p=pre[k];if(t.indexOf(p)===0&&t.length>p.length){var rest=t.slice(p.length).replace(/^[\s·・:：、,，\-—_~～]+/,'').trim();if(rest){t=rest;go=true;break;}}}}return t;}
var PKM_PARTNER_TRENDS=['攻速','双刀','坦克','均衡'];
function partnerTrendIcon(v){var t=String(v==null?'':v).trim();if(!t||PKM_PARTNER_TRENDS.indexOf(t)<0)return '';return '<img class="mega-ic" style="height:14px" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/搭档倾向/'+encodeURIComponent(t)+'.png')+'" alt="'+esc(t)+'" title="搭档倾向：'+esc(t)+'" onerror="this.remove()">';}
function partnerIcon(size){var s=size||'clamp(.74rem,2.8vw,.88rem)';return '<img class="mega-ic" style="font-size:'+s+'" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/搭档.png')+'" alt="搭档" title="搭档" onerror="this.remove()">';}
function baseName(s){var t=String(s||'').trim();var pre=['搭档','头目','霸主','闪光','原始回归','原始','超极巨化','超极巨','极巨化','极巨','太晶化','太晶','阿罗拉','伽勒尔','洗翠','帕底亚','Mega','mega'],go=true;function trimSep(x){return String(x||'').replace(/^[\s·・:：、,，\-—_~～]+/,'').trim();}while(go){go=false;for(var k=0;k<pre.length;k++){if(t.indexOf(pre[k])===0&&t.length>pre[k].length){var _r=trimSep(t.slice(pre[k].length));if(_r){t=_r;go=true;break;}}}}var _i=t.indexOf('-');if(_i>0)t=t.slice(0,_i).trim();return trimSep(t);}
function addSpecies(o,n){n=baseName(n);if(n)o[n]=1;}
function ownedSpecies(){var o={},t=stat_data.队伍||{},k;for(k in t){if(t[k]&&t[k].名字&&t[k].名字!=='空')addSpecies(o,t[k].名字);}var b=stat_data.盒子||{};for(var bx in b){var sl=b[bx]||{};for(var p in sl){if(sl[p]&&sl[p].名字&&sl[p].名字!=='空')addSpecies(o,sl[p].名字);}}return o;}
function chatKey(){try{var w=WIN,ST=w&&w.SillyTavern,ctx=ST&&ST.getContext?ST.getContext():null;var cid=(ctx&&ctx.chatId)||'';return String(cid).replace(/[^a-zA-Z0-9_-]/g,'_');}catch(e){return '';}}
function seenKey(){return 'pk_seen_'+String((stat_data.训练家&&stat_data.训练家.名字)||'default')+'_'+chatKey();}
function loadSeen(){try{var o=JSON.parse(localStorage.getItem(seenKey())||'{}');return (o&&typeof o==='object')?o:{};}catch(e){return {};}}
function seenFullKey(){return 'pk_seenfull2_'+String((stat_data.训练家&&stat_data.训练家.名字)||'default')+'_'+chatKey();}
function loadSeenFull(){try{var o=JSON.parse(localStorage.getItem(seenFullKey())||'{}');return (o&&typeof o==='object')?o:{};}catch(e){return {};}}
function addFull(o,n,ic){
  var t=t2s(String(n||'').trim());
  var pre=['搭档','头目','霸主','闪光','太晶化','太晶','极巨化','极巨'],go=true;
  while(go){go=false;for(var k=0;k<pre.length;k++){if(t.indexOf(pre[k])===0&&t.length>pre[k].length){t=t.slice(pre[k].length).trim();go=true;}}}
  if(t)o[t]=1;var _fk2=seenFormKey(n);if(_fk2)o[_fk2]=1;
  var _ifk=pkmIconFormKey(ic);if(_ifk)o[_ifk]=1;
  var si=String(ic||'').toLowerCase(),rg='';
  if(si.indexOf('-alola')>=0||t.indexOf('阿罗拉')>=0||t.indexOf('阿羅拉')>=0)rg='阿罗拉';
  else if(si.indexOf('-galar')>=0||t.indexOf('伽勒尔')>=0||t.indexOf('伽勒爾')>=0)rg='伽勒尔';
  else if(si.indexOf('-hisui')>=0||t.indexOf('洗翠')>=0)rg='洗翠';
  else if(si.indexOf('-paldea')>=0||t.indexOf('帕底亚')>=0||t.indexOf('帕底亞')>=0)rg='帕底亚';
  if(rg){var b=baseName(t);if(b&&b!==t)o[b+'-'+rg]=1;}
}
function ownedFull(){
  var o={},t=stat_data.队伍||{},k;
  for(k in t){if(t[k]&&t[k].名字&&t[k].名字!=='空')addFull(o,t[k].名字,t[k].图标);}
  var b=stat_data.盒子||{};
  for(var bx in b){var sl=b[bx]||{};for(var p in sl){if(sl[p]&&sl[p].名字&&sl[p].名字!=='空')addFull(o,sl[p].名字,sl[p].图标);}}
  return o;
}
function recordSeen(){
  var s=loadSeen(),sf=loadSeenFull(),o=ownedSpecies(),of=ownedFull(),k;
  for(k in o){s[k]=1;}
  for(k in of){sf[k]=1;}
  var nb=stat_data.附近宝可梦||{};
  for(k in nb){if(nb[k]&&nb[k].名字){addSpecies(s,nb[k].名字);addFull(sf,nb[k].名字,nb[k].图标);}}
  var f=(stat_data.战场&&stat_data.战场.场上)||{};
  for(k in f){var sg=String(k).split('·');if(sg.length>1){var n=sg[1].split('(')[0].split('（')[0];addSpecies(s,n);addFull(sf,n,'');}}
  try{localStorage.setItem(seenKey(),JSON.stringify(s));}catch(e){}
  try{localStorage.setItem(seenFullKey(),JSON.stringify(sf));}catch(e){}
}
function hitSpecies(set,name){if(!name)return false;if(set[name])return true;if(name.length<2)return false;for(var k in set){if(k.indexOf(name)===0&&k.length>name.length){if(!/[\u4e00-\u9fff]/.test(k.slice(name.length)))return true;}}return false;}
function seenFormKey(n){try{var p=pkmFormParse(String(n||''));if(!p||!p.base)return '';return p.base+'|'+(p.form||'-base');}catch(e){return '';}}
/* 图标文件名 → 形态条目名：名字里没写形态（只写「鬃岩狼人」）时，靠 lycanroc-midnight 这种图标认出是黑夜 */
var PKM_ICON_FORM_MAP=null;
function pkmIconFormKey(ic){
  var si=String(ic||'').toLowerCase().replace(/\.(gif|png)$/,'').trim();
  if(!si)return '';
  if(!PKM_ICON_FORM_MAP){
    var store=PKM_DB['dex'];if(!store||!store.data)return '';
    var m={},i,d,k,fk;
    for(i=0;i<store.data.length;i++){
      d=store.data[i];if(!d||!d.en||!d.name)continue;
      k=String(d.en).toLowerCase().replace(/\.(gif|png)$/,'');
      fk=String(d.name);
      if(k&&fk&&!m[k])m[k]=fk;
    }
    PKM_ICON_FORM_MAP=m;
  }
  return PKM_ICON_FORM_MAP[si]||'';
}
function formSeen(set,f,base){
  if(f.base===1)return true;
  if(!set)return false;
  if(f.name&&set[f.name])return true;
  var _fk=seenFormKey(f.name);
  if(_fk&&set[_fk])return true;
  if(f.region){
    var rk={'alola':'阿罗拉','galar':'伽勒尔','hisui':'洗翠','paldea':'帕底亚'}[f.region]||'';
    var rt={'alola':'阿羅拉','galar':'伽勒爾','hisui':'洗翠','paldea':'帕底亞'}[f.region]||'';
    if(rk){
      for(var k in set){
        if((k.indexOf(rk)>=0||(rt&&k.indexOf(rt)>=0))&&base&&k.indexOf(base)>=0)return true;
      }
    }
    return false;
  }
  if(f.label&&set[f.label])return true;
  return false;
}
function num(v,d){var n=parseInt(v,10);return isNaN(n)?d:n;}
function esc(s){s=String(s==null?'':s);s=s.replace(/&/g,'&amp;');s=s.replace(/</g,'&lt;');s=s.replace(/>/g,'&gt;');s=s.replace(/"/g,'&quot;');s=s.replace(/'/g,'&#39;');return s;}
function parseHP(s){var p=String(s||'0/0').split('/');return{cur:num(p[0],0),max:num(p[1],0)};}
function genderOf(g){var s=String(g||'');if(s==='♂'||s==='雄性'||s==='男'||s==='公'||s==='M'||s==='m'||s==='male')return{sym:'♂',cls:'m'};if(s==='♀'||s==='雌性'||s==='女'||s==='母'||s==='F'||s==='f'||s==='female')return{sym:'♀',cls:'f'};return{sym:'',cls:'none'};}
function btNameHTML(n){var s=String(n||''),tera='';var m=s.match(/^(.*?)[（(]\s*([^（）()]*?)\s*[)）]\s*$/);if(m){var _t=btTeraParse(m[2]);if(_t&&!_t.rest){tera=_t.type;s=m[1].trim();}}return esc(pkmHideNamePrefix(s))+(tera?teraTagHTML(tera,''):'');}function btTeraParse(s){var m=String(s||'').match(/^太晶\s*[：:]?\s*/);if(!m)return null;var tail=String(s).slice(m[0].length);for(var len=Math.min(4,tail.length);len>=1;len--){var t=tail.slice(0,len),nt=(typeof btNormType==='function')?btNormType(t):t;if(typeSlug(nt))return {type:nt,rest:tail.slice(len).replace(/^[\s\-\uff0d\u2014\u2013\u00b7\u3001,\uff0c/\uff0f]+/,'')};}return null;}function teraTagHTML(tp,rest){var sl=typeSlug(tp);var ic=sl?'<img src="'+esc(pkmRepoFirst(PKM_DATA_BASE+'UI/tera/'+sl+'.png'))+'" alt="" onerror="this.remove()">':'';return '<span class="ailment tera" style="background:'+typeColor(tp)+'">'+ic+esc(tp)+(rest?'<span class="tera-rest">'+esc(rest)+'</span>':'')+'</span>';}function statusTag(s){s=String(s||'').trim();if(!s||s==='无'||s==='正常')return '';var _tp=btTeraParse(s);if(_tp)return teraTagHTML(_tp.type,_tp.rest);var m={'麻痹':'par','剧毒':'psn','中毒':'psn','灼伤':'brn','烧伤':'brn','睡眠':'slp','冰冻':'frz','混乱':'cnf','畏缩':'cnf'},c='bad';for(var k in m){if(s.indexOf(k)>=0){c=m[k];break;}}return '<span class="ailment '+c+'">'+esc(s)+'</span>';}
function battleStatusFor(pkm){
  try{
    var field=(stat_data.战场&&stat_data.战场.场上)||{};
    var name=String(pkm.名字||'').trim();
    if(!name)return '';
    var bare=pkmHideNamePrefix(name);
    var nick=String(pkm.昵称||'').trim();
    for(var key in field){
      if(key.indexOf('我方')<0)continue;
      var kClean=String(key).replace(/[（(]我方[)）]/g,'').trim();
      var di=kClean.indexOf('·');
      var kNameRaw=(di>=0?kClean.slice(di+1):kClean).trim();
      var kName=kNameRaw.replace(/[（(][^（）()]*[)）]\s*$/,'').trim();
      var kBare=pkmHideNamePrefix(kName);
      var kRawBare=pkmHideNamePrefix(kNameRaw);
      if(kNameRaw!==name&&kRawBare!==bare&&kName!==name&&kName!==bare&&kBare!==bare&&(!nick||(kName!==nick&&kNameRaw!==nick)))continue;
      var segs=String(field[key]||'').split(/[｜|]/);
      for(var j=0;j<segs.length;j++){
        var s=segs[j].trim();
        if(s.indexOf('状态')===0){
          var st=s.replace(/^状态[：:\s]*/,'').trim();
          return (st&&st!=='无')?st:'';
        }
      }
      return '';
    }
  }catch(e){}
  return '';
}
function relFavOf(name){
  var nm=String(name||'').trim();if(!nm)return null;
  var nms=t2s(nm);
  var rel=stat_data.人际关系||{};
  var keys=Object.keys(rel),i,k,kk;
  for(i=0;i<keys.length;i++){
    k=keys[i];
    kk=String(k||'').replace(/[（(][^）)]*[）)]/g,'').trim();
    if(kk===nm||t2s(kk)===nms)return num(rel[k]&&rel[k].好感度,0);
  }
  for(i=0;i<keys.length;i++){
    k=keys[i];
    var ks=String(k||'').trim(),kss=t2s(ks);
    var rest=ks.indexOf(nm)===0?ks.slice(nm.length):(kss.indexOf(nms)===0?kss.slice(nms.length):null);
    if(rest!==null&&(!rest||/^[\s（(·・\-—:：]/.test(rest)))return num(rel[k]&&rel[k].好感度,0);
    var kb=ks.replace(/[（(][^）)]*[）)]/g,'').trim(),kbs=t2s(kb);
    if(!kb)continue;
    var rest2=nm.indexOf(kb)===0?nm.slice(kb.length):(nms.indexOf(kbs)===0?nms.slice(kbs.length):null);
    if(rest2!==null&&rest2&&/^[\s（(·・\-—:：]/.test(rest2))return num(rel[k]&&rel[k].好感度,0);
  }
  return null;
}
function companionRowsHTML(){
  var raw=String(stat_data.同行||'').trim();
  if(!raw||raw==='无'||raw==='-')return '';
  var people=raw.split(/[｜|]/).map(function(x){return x.trim();}).filter(function(x){return x&&x!=='无'&&x!=='-';});
  if(!people.length)return '';
  return people.map(function(p){
    var segs=p.split(/[·・]\s*(?=(?:目标|眼下)\s*[：:])/).map(function(x){return x.trim();}).filter(Boolean);
    var name=segs.shift()||'';
    var goal='',now='';
    segs.forEach(function(sg){
      var m=sg.match(/^目标\s*[：:]\s*([\s\S]*)$/);if(m){goal=m[1].trim();return;}
      var n=sg.match(/^眼下\s*[：:]\s*([\s\S]*)$/);if(n){now=n[1].trim();return;}
    });
    var fav=relFavOf(name);
    return '<div class="nearby-item rival-item"><div class="nearby-info"><div class="nearby-name">👥 '+esc(name)+(fav!==null?' <span style="font-size:.72rem;color:#ff9ab5">❤'+fav+'</span>':'')+'</div><div class="nearby-sub">'+(goal?('目标：'+esc(goal)):'')+(goal&&now?'<br>':'')+(now?('眼下：'+esc(now)):'')+'</div></div></div>';
  }).join('');
}
function cardFromPkm(p,slot,where,boxName){var hp=parseHP(p.HP),w=where||'team';return{slot:slot||'',where:w,boxName:boxName||'',empty:false,name:p.昵称||p.名字,species:p.名字,enname:p.英文名||'',level:num(p.等级,1),hpCur:hp.cur,hpMax:hp.max,gender:p.性别||'',shiny:nearbyTruthy(p.是否闪光)||/闪光|閃光/.test(String(p.名字||'')),status:(w==='team'?battleStatusFor(p):''),icon:p.图标||'',exp:p.经验||'',attr1:p.属性1||'',attr2:p.属性2||'',skills:p.技能||'',nature:p.性格||'',ability:p.特性||'',item:p.携带道具||'',itemEn:p.携带道具英文||'',iv:p.个体值||'',ball:p.精灵球||'',ballEn:p.精灵球英文||'',partner:p.搭档倾向||'',evo:p.进化||'',intimacy:(p.亲密度==null?'':p.亲密度),hatch:p.孵化剩余||''};}
function buildCards(){var out=[];for(var i=1;i<=6;i++){var p=(stat_data.队伍&&stat_data.队伍[String(i)])||{名字:'空'};if(p.名字&&p.名字!=='空'){out.push(cardFromPkm(p,i,'team',''));}else{out.push({slot:i,empty:true});}}return out;}

var svgFrame='<svg class="card-bg-svg" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="7,1.5 98.5,1.5 98.5,74 93,98.5 1.5,98.5 1.5,26" fill="rgba(127,116,232,0.25)" stroke="#7d95b5" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>';

function cardHTML(c){
  if(c.empty){return '<div class="empty-frame">'+svgFrame+'<div class="empty-inner"><span class="empty-txt">空位 '+c.slot+'</span></div></div>';}
  var gi=genderOf(c.gender);var ail=statusTag(c.status);var pct=c.hpMax>0?Math.max(0,Math.min(100,c.hpCur/c.hpMax*100)):0;var hpCls=pct>=50?'hp-high':pct>=20?'hp-mid':'hp-low';
  var dead=c.hpMax>0&&c.hpCur<=0;
  var fnt=dead?'<span class="ailment fnt">圈圈眼</span>':'';
  var ex=parseHP(c.exp);var expPct=ex.max>0?Math.max(0,Math.min(100,ex.cur/ex.max*100)):0;
  var img=pkImgHTML(c.species,c.icon,c.shiny,(dead?'fainted':''));
  var itName=(c.item&&c.item!=='无')?c.item:'';
  var isMega=/mega|超级|超进化|超級|超進化/i.test(c.name+' '+c.species);
  var isGmax=/极巨|極巨|gmax|dynamax/i.test(c.name+' '+c.species);
  var isGigantamax=/超极巨|超極巨|gmax|gigantamax/i.test(c.name+' '+c.species);
  var isTotem=/霸主|头目|頭目/i.test(c.name+' '+c.species);
var diyIt=itName?diyGet('item',itName):null;
var diyImg=(diyIt&&diyIt.img)?String(diyIt.img).trim():'';
var diyImgOk=diyImg&&(diyImg.indexOf(HUD_DIY_SCHEME)===0||/^data:image\//i.test(diyImg)||/^https?:\/\//i.test(diyImg)||/^blob:/i.test(diyImg));
var ov=itemImgOf(itName);
var itemImg;
if(!itName){itemImg='';}
else if(diyImgOk){itemImg=hudDiyImgTag(diyImg,'class="item-badge" onerror="itemImgErr(this)"');}
else if(ov!==undefined){itemImg=ov?'<img class="item-badge" src="'+esc(ov)+'" onerror="itemImgErr(this)">':'<span class="item-badge">?</span>';}
else{itemImg='<span class="item-badge item-wiki" data-item="'+esc(itName)+'" data-item-en="'+esc(c.itemEn||'')+'" data-cls="item-badge">?</span>';}
  return '<div class="card-frame" data-slot="'+c.slot+'">'+(isGmax?'<svg class="card-bg-svg" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="7,1.5 98.5,1.5 98.5,74 93,98.5 1.5,98.5 1.5,26" fill="#D70645" fill-opacity="0.65" stroke="#7d95b5" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>':svgFrame)+'<div class="card-inner"><div class="pk-top"><div class="pk-side">'+img+'</div><div class="pk-info"><div class="name-row"><span class="pk-left"><span class="pk-name">'+esc(pkmHideNamePrefix(c.name))+'</span>'+'<span class="pt-dot" data-pt-dot="'+esc(c.slot)+'" style="display:none"></span></span><span class="gender-side">'+(ail||'')+fnt+(isMega?'<img class="mega-ic" style="font-size:clamp(.74rem,2.8vw,.88rem)" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/超进化.png')+'" onerror="this.remove()">':'')+(isGigantamax?'<img class="mega-ic" style="font-size:clamp(.74rem,2.8vw,.88rem)" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/超极巨化.png')+'" onerror="this.remove()">':'')+(isTotem?'<img class="mega-ic" style="font-size:clamp(.74rem,2.8vw,.88rem)" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/头目.png')+'" alt="头目/霸主" onerror="this.remove()">':'')+(pkmPartnerEligible(c)?partnerIcon():'')+'<span class="gender-sym '+gi.cls+'">'+gi.sym+'</span></span></span></div><div class="bar-row"><span class="hp-label">HP</span><div class="bar-stack"><div class="hp-bar"><div class="hp-fill '+hpCls+'" style="width:'+pct+'%"></div></div><div class="exp-bar"><div class="exp-fill" style="width:'+expPct+'%"></div></div></div></div></div></div><div class="bottom-row"><span class="pk-lv-wrap"><span class="pk-level">Lv.'+c.level+'</span>'+itemImg+'</span><span class="hp-num">'+c.hpCur+'/'+c.hpMax+'</span></div></div></div>';
}
function frame(title,content){return '<div class="info-frame plain-frame"><div class="info-inner"><div class="info-title">'+title+'</div>'+content+'</div></div>';}function frameP(title,content){return '<div class="info-frame plain-frame"><div class="info-inner"><div class="info-title">'+title+'</div>'+content+'</div></div>';}
function infoRow(k,v){return '<div class="info-row"><span class="k">'+k+'</span><span class="v">'+v+'</span></div>';}

function teamHTML(){var cards=buildCards();var left=cards.slice(0,3).map(cardHTML).join('');var right=cards.slice(3,6).map(cardHTML).join('');return '<div class="grid"><div class="col col-left">'+left+'</div><div class="col col-right">'+right+'</div></div>';}
function trainerHTML(){var tr=stat_data.训练家||{};var hearts='';for(var i=0;i<num(tr.活力上限,3);i++){hearts+='<span class="heart'+(i<num(tr.活力,3)?'':' empty')+'">♥</span>';}var content=infoRow('名字',esc(tr.名字||'???')+' '+hearts)+infoRow('金钱','¥'+num(tr.金钱,0).toLocaleString())+badgeRowHTML()+infoRow('身份',esc(tr.身份||'-'))+(tr.出身&&!/^(无|-)$/.test(String(tr.出身).trim())?infoRow('出身',esc(tr.出身)):'')+infoRow('声望',esc(tr.声望||'-'))+auraRowHTML()+'<div class="info-row cmd"><span class="k">可命令等级</span><span class="v">Lv.'+num(tr.可命令等级,0)+'</span></div>'+(tr.服装&&!/^(无|-)$/.test(String(tr.服装).trim())?infoRow('服装',esc(tr.服装)):'');var ev=stat_data.环境||{},en='';if(ev.当前地点)en+='<span>📍 '+esc(ev.当前地点)+'</span>';if(ev.日期||ev.时间)en+='<span>🕐 '+esc(ev.日期||'')+(ev.日期&&ev.时间?' ':'')+esc(ev.时间||'')+'</span>';return '<div class="info-frame trainer-frame"><div class="info-inner"><div class="info-title"><span>个人信息</span>'+refreshBtnHTML()+'<span class="tr-right">'+(en?'<span class="tr-env">'+en+'</span>':'')+'</span></div>'+content+'</div></div>';}
function tripStripHTML(){
  var e=stat_data.环境||{},raw=String(e.行程||'').trim();
  if(!raw||raw==='无'||raw==='-')return '';
  var m=raw.match(/剩\s*([\d.]+)\s*天\s*[\/／]\s*共\s*([\d.]+)\s*天/);
  var left=m?parseFloat(m[1]):0,total=m?parseFloat(m[2]):0;
  var pct=total>0?Math.max(0,Math.min(100,(total-left)/total*100)):0;
  var bar=total>0?'<div style="height:4px;border-radius:2px;background:rgba(170,204,255,.18);overflow:hidden;margin-top:2px"><div style="width:'+pct.toFixed(1)+'%;height:100%;background:var(--pk-blue,#4a8fd4)"></div></div>':'';
  return '<div class="env-line"><span class="env-item">🚶 '+esc(raw)+'</span></div>'+bar;
}
function unitStripHTML(){
  var e=stat_data.环境||{},raw=String(e.单元剧||'').trim();
  if(!raw||raw==='无'||raw==='-')return '';
  var rest=raw.match(/^余韵\s*[·・：:]?\s*剩\s*(\d+)\s*回合/);
  if(rest)return '<div class="env-strip" style="padding:4px 10px;display:block"><div class="env-line"><span class="env-item" style="opacity:.78">🎬 余韵 · 剩 '+esc(rest[1])+' 回合</span></div></div>';
  var mu=raw.match(/幕\s*[：:]\s*([起承转合])\s*[（(]\s*第?\s*(\d+)\s*回合\s*[)）]/);
  var mz=raw.match(/总历\s*[：:]\s*(\d+)/);
  var mf=raw.match(/焦点\s*[：:]\s*([^｜|]+)/);
  var title='🎬 单元剧'+(mu?(' · 幕'+mu[1]+'（第'+mu[2]+'回合）'):'')+(mz?(' · 总历'+mz[1]):'')+(mf?('<span style="opacity:.72"> · '+esc(mf[1].trim())+'</span>'):'');
  var full=esc(raw).split(/[｜|]/).join('<br>');
  return '<details class="env-strip" style="padding:4px 10px;display:block"><summary style="cursor:pointer;font-size:.74rem;line-height:1.7;list-style:none">'+title+' <span style="opacity:.5">展开</span></summary><div style="margin-top:5px;font-size:.74rem;line-height:1.8">'+full+'</div></details>';
}
function envStripHTML(){var e=stat_data.环境||{};var rows='';var sc=String(e.赛程||'').trim();if(sc&&sc!=='无'&&sc!=='-')rows+='<div class="env-line"><span class="env-item">🏁 '+esc(sc)+'</span></div>';rows+=tripStripHTML();if(!rows)return '';return '<div class="env-strip">'+rows+'</div>';}

function nearbyLookup(str){var o={};String(str||'').split('|').forEach(function(x){x=String(x||'').trim();if(x)o[x]=1;});return o;}


var nearbyTypeCache={},nearbyTypePending={};
function typeTableReady(){for(var _tk in TYPE_COLORS){if(TYPE_COLORS[_tk])return true;}return false;}
function nearbyCleanType(v){
  var s=String(v==null?'':v).trim();
  if(!s)return '';
  s=t2s(s);
  if(TYPE_COLORS[s])return s;
  s=s.replace(/\[|\]|\{|\}/g,'').replace(/\|.*$/,'').replace(/\s+/g,'').trim();
  if(TYPE_COLORS[s])return s;
  if(!typeTableReady())return s;
  var ks=Object.keys(TYPE_COLORS).sort(function(a,b){return b.length-a.length;});
  for(var i=0;i<ks.length;i++){if(s.indexOf(ks[i])>=0)return ks[i];}
  return '';
}
function nearbyTypeChipsHTML(t1,t2){
  return (t1?typeChipHTML(t1):'')+(t2?typeChipHTML(t2):'');
}
function nearbyTypeBarHTML(m){
  var out=(m.type1?typeChipHTML(m.type1):'')+(m.type2?typeChipHTML(m.type2):'');
  if(!m.type1)out+='<span data-nb-type="'+esc(m.name)+'" data-nb-en="'+esc((m.pokemon&&m.pokemon.英文名)||'')+'" data-nb-cn="'+esc((m.pokemon&&m.pokemon.名字)||'')+'" data-nb-type-mode="chip"></span>';
  return out;
}
function nearbyTypeCacheKeyOf(p){
  var cn=String((p&&p.名字)||'').trim();
  if(cn)return cn;
  var en=nearbyEnSlug((p&&p.英文名)||'');
  if(en)return 'en:'+en;
  return '';
}
function nearbyEnSlug(en){
  var s=String(en||'').toLowerCase();
  s=s.replace(/['‘’`]/g,'').replace(/[.·]/g,'-').replace(/♀/g,'-f').replace(/♂/g,'-m');
  s=s.replace(/[éèêë]/g,'e').replace(/[áàâä]/g,'a').replace(/[íìîï]/g,'i').replace(/[óòôö]/g,'o').replace(/[úùûü]/g,'u').replace(/[ñ]/g,'n').replace(/[ç]/g,'c');
  s=s.replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  return s;
}
function nearbyPickForm(d,cn,en){
  if(!d||!d.forms||!d.forms.length)return null;
  var forms=d.forms;
  if(forms.length===1)return forms[0];
  var s=t2s(String(cn||'')+' '+String(en||'')).toLowerCase();
  s=s
    .replace(/\bmega\b/g,' 超级 ')
    .replace(/\bgigantamax\b|\bgmax\b|\bg-max\b/g,' 超极巨 ')
    .replace(/\bprimal\b/g,' 原始 ')
    .replace(/\balolan\b|\balola\b/g,' 阿罗拉 ')
    .replace(/\bgalarian\b|\bgalar\b/g,' 伽勒尔 ')
    .replace(/\bhisuian\b|\bhisui\b/g,' 洗翠 ')
    .replace(/\bpaldean\b|\bpaldea\b/g,' 帕底亚 ')
    .replace(/dusk\s*mane/g,' 黄昏之鬃 ')
    .replace(/dawn\s*wings/g,' 拂晓之翼 ')
    .replace(/ice\s*rider/g,' 骑白马 ')
    .replace(/shadow\s*rider/g,' 骑黑马 ')
    .replace(/crowned\s*sword/g,' 剑之王 ')
    .replace(/crowned\s*shield/g,' 盾之王 ')
    .replace(/\bsky\s*forme\b/g,' 天空形态 ')
    .replace(/zen\s*mode/g,' 达摩模式 ');
  var best=null,bestScore=0,i;
  for(i=1;i<forms.length;i++){
    var nm=t2s(String(forms[i].name||''));
    var score=0;
    if(forms[i].region){
      if(forms[i].region==='alola'&&s.indexOf('阿罗拉')>=0)score+=3;
      else if(forms[i].region==='galar'&&s.indexOf('伽勒尔')>=0)score+=3;
      else if(forms[i].region==='hisui'&&s.indexOf('洗翠')>=0)score+=3;
      else if(forms[i].region==='paldea'&&s.indexOf('帕底亚')>=0)score+=3;
    }
    var kw=['超级','原始','超极巨','加热','清洗','结冰','旋转','切割','热辣','啪滋','呼拉','轻盈','黄昏之鬃','拂晓之翼','究极','骑白马','骑黑马','剑之王','盾之王','天空','舞步','斗战','火炽','水澜','达摩模式'];
    for(var k=0;k<kw.length;k++){if(s.indexOf(kw[k])>=0&&nm.indexOf(kw[k])>=0)score+=4;}
    var cnT=String(cn||''),enL=String(en||'').toLowerCase();
    if(/[ＸXx]$/.test(cnT)&&/[ＸXx]$/.test(nm))score+=2;
    if(/[ＹYy]$/.test(cnT)&&/[ＹYy]$/.test(nm))score+=2;
    if(/(^|\s)x$/.test(enL)&&/[ＸXx]$/.test(nm))score+=2;
    if(/(^|\s)y$/.test(enL)&&/[ＹYy]$/.test(nm))score+=2;
    if(score>bestScore){bestScore=score;best=forms[i];}
  }
  return bestScore>0?best:forms[0];
}
function nearbyFetchTypes(name,en,cn,cb){
  name=String(name==null?'':name).trim();
  en=String(en==null?'':en).trim();
  cn=String(cn==null?'':cn).trim();
  if(!name&&!en){cb&&cb('','');return;}
  var cacheKey=nearbyTypeCacheKeyOf({名字:cn||name,英文名:en})||name;
  if(nearbyTypeCache[cacheKey]){var c=nearbyTypeCache[cacheKey];cb&&cb(c.type1,c.type2);return;}
  var key='nbtype_v9_'+cacheKey;
  try{var raw=lsGet(key,'');if(raw){var o=JSON.parse(raw);if(o&&typeof o==='object'){o={type1:String(o.type1||''),type2:String(o.type2||'')};nearbyTypeCache[cacheKey]=o;cb&&cb(o.type1,o.type2);return;}}}catch(e){}
  if(nearbyTypePending[cacheKey]){nearbyTypePending[cacheKey].push(cb);return;}
  nearbyTypePending[cacheKey]=cb?[cb]:[];
  function fin(t1,t2){
    var o={type1:t1||'',type2:t2||''};
    if(t1||t2||typeTableReady())nearbyTypeCache[cacheKey]=o;
    if(t1||t2){try{lsSet(key,JSON.stringify(o));}catch(e){}}
    var q=nearbyTypePending[cacheKey]||[];nearbyTypePending[cacheKey]=null;
    for(var i=0;i<q.length;i++){try{q[i]&&q[i](o.type1,o.type2);}catch(e){}}
  }
  function viaName(nm,next){
    if(!nm){next();return;}
    try{
      fetchPokemon(nm,function(d){
        var f=nearbyPickForm(d,cn,en);
        if(!f){next();return;}
        var a=nearbyCleanType(f.type1),b=nearbyCleanType(f.type2);
        if(a||b){fin(a,b);}else{next();}
      });
    }catch(e){next();}
  }
  var tries=[en,cn,name],seen={},uniq=[];
  for(var z=0;z<tries.length;z++){var t=tries[z];if(t&&!seen[t]){seen[t]=1;uniq.push(t);}}
  var ti=0;
  function step(){if(ti>=uniq.length){fin('','');return;}viaName(uniq[ti++],step);}
  function viaRepo(next){
    pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
      var hit=null;
      var es=nearbyEnSlug(en);
      // 表里写了什么名字就查哪个形态；卡里的英文名常常只写基础种（伽勒尔急冻鸟也写 articuno），拿它先查会落到普通形态上
      var full=String(cn||name||'').trim();
      if(full)hit=pkmDbLookup('dex',full);
      if(!hit&&es)hit=pkmDbLookup('dex',es);
      if(!hit&&name)hit=pkmDbLookup('dex',name);
      if(hit&&hit.types&&hit.types.length){fin(nearbyCleanType(hit.types[0]),nearbyCleanType(hit.types[1]||''));}
      else{next();}
    });
  }
  viaRepo(step);
}
function resolveNearbyTypes(scope){
  var root=scope||document;if(!root.querySelectorAll)return;
  var els=root.querySelectorAll('[data-nb-type]');
  for(var i=0;i<els.length;i++){(function(el){
    if(el._nbTypeDone)return;el._nbTypeDone=1;
    var name=el.getAttribute('data-nb-type');
    var en=el.getAttribute('data-nb-en')||'';
    var cn=el.getAttribute('data-nb-cn')||'';
    nearbyFetchTypes(name,en,cn,function(t1,t2){
      if(!t1&&!t2){if(el.parentNode)el.parentNode.removeChild(el);return;}
      el.innerHTML=nearbyTypeChipsHTML(t1,t2);
      var card=el.closest?el.closest('.nb-primary-normal,.nb-primary-legendary'):null;
      if(card){
        var isLeg=card.classList&&card.classList.contains('nb-primary-legendary');
        var c1=nearbyTypeColor(t1||(isLeg?'龙':'一般')),c2=t2?nearbyTypeColor(t2):c1,g1=nearbyHexToRgba(c1,.38);
        card.style.setProperty('--nb-accent1',c1);card.style.setProperty('--nb-accent2',c2);
        card.style.setProperty('--nb-soft1',nearbyHexToRgba(c1,.28));card.style.setProperty('--nb-soft2',nearbyHexToRgba(c2,.20));
        card.style.setProperty('--nb-glow1',g1);card.style.setProperty('--nb-glow2',nearbyHexToRgba(c2,.28));
        if(isLeg){var lp=card.querySelector('.nb-pill.legendary');if(lp){lp.style.setProperty('--nb-pill1',c1);lp.style.setProperty('--nb-pill2',c2);lp.style.setProperty('--nb-pill-soft',g1);}}
      }
    });
  })(els[i]);}
}
var NEARBY_SPECIAL=Object.create(null);
var nearbySpecialPromise=null;
var NEARBY_SPECIAL_NORM=null;
function nearbySpecialNormKey(s){return String(s==null?'':s).toLowerCase().replace(/[\s·・•：:（）()\-—_~～.。]/g,'');}
function nearbySpecialRawGet(k){return (k&&Object.prototype.hasOwnProperty.call(NEARBY_SPECIAL,k))?NEARBY_SPECIAL[k]:'';}
function nearbySpecialIndex(){if(NEARBY_SPECIAL_NORM)return NEARBY_SPECIAL_NORM;var m=Object.create(null),any=false;for(var k in NEARBY_SPECIAL){if(!Object.prototype.hasOwnProperty.call(NEARBY_SPECIAL,k))continue;var nk=nearbySpecialNormKey(k);if(nk&&!m[nk]){m[nk]=NEARBY_SPECIAL[k];any=true;}}if(any)NEARBY_SPECIAL_NORM=m;return m;}
/* 稀有分类：中文名 → 英文名 → 图标名（articuno-galar / galarian-articuno 都能认出 articuno），中文名写错不影响 */
function nearbySlugSpecialClass(slug){
  if(!slug)return '';
  var s=String(slug).toLowerCase(),segs=s.split(/[-_\s]+/).filter(Boolean),n=segs.length,st,len,idx=nearbySpecialIndex();
  for(len=n;len>=1;len--){
    for(st=0;st+len<=n;st++){
      var key=segs.slice(st,st+len).join('-');
      if(!key)continue;
      var hit=nearbySpecialRawGet(key)||idx[nearbySpecialNormKey(key)];
      if(hit)return hit;
    }
  }
  return idx[nearbySpecialNormKey(s)]||'';
}
function nearbySpecialClass(p){
  if(!p)return '';
  var keys=[];
  function add(v){v=String(v==null?'':v).trim();if(v&&keys.indexOf(v)<0)keys.push(v);}
  function addCn(v){var t=String(v==null?'':v).trim();if(!t)return;try{t=nearbyNormName(t);}catch(e){}add(t);var t2=t.replace(/^(?:(?:超级进化|超进化|超级|异色|mega|mage)[\s·・:：\-—_]*)+/i,'').trim();if(t2&&t2!==t){try{t2=nearbyNormName(t2);}catch(e){}add(t2);t=t2;}if(/[\u4e00-\u9fff]{2,}[\s·・\-—_]*[xyzＸＹＺｘｙｚ]$/i.test(t))add(t.replace(/[\s·・\-—_]*[xyzＸＹＺｘｙｚ]$/i,''));}
  if(p.名字){addCn(p.名字);try{if(typeof t2s==='function'){var _sn=t2s(p.名字);if(_sn&&_sn!==p.名字)addCn(_sn);}}catch(e){}}
  var en=String(p.英文名||'').trim();
  if(en){try{add(nearbyEnSlug(en));}catch(e){}}
  var rawIcon=String(p.图标||'').trim();
  var icon=(rawIcon&&!/^(?:data:|pkidb:|blob:)/i.test(rawIcon))?rawIcon.replace(/[?#].*$/,'').replace(/^.*[\/\\]/,''):'';
  if(icon){try{icon=decodeURIComponent(icon);}catch(e){}icon=icon.toLowerCase().replace(/\.(gif|png|webp|jpe?g|svg)$/,'');try{icon=normGenderSlug(normMegaLetter(icon));}catch(e){}add(icon);}
  var idx=nearbySpecialIndex();
  for(var i=0;i<keys.length;i++){
    var k=keys[i],c=nearbySpecialRawGet(k)||idx[nearbySpecialNormKey(k)];
    if(c)return c;
    if(/[a-z]/i.test(k)){c=nearbySlugSpecialClass(k);if(c)return c;}
  }
  return '';
}
function ensureNearbySpecial(){if(nearbySpecialPromise)return nearbySpecialPromise;nearbySpecialPromise=hudFetch(PKM_DATA_BASE+'nearby-special.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){nearbySpecialPromise=null;return NEARBY_SPECIAL;}var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});NEARBY_SPECIAL=Object.create(null);NEARBY_SPECIAL_NORM=null;for(var k in m){if(m[k])NEARBY_SPECIAL[k]=String(m[k]);}try{pkmHudRenderCurrent();}catch(e){}try{if(pageOverlay&&pageOverlay.classList.contains('open')&&pageOverlay.querySelector('.nearby-page'))openNearbyPage();}catch(e){}return NEARBY_SPECIAL;}).catch(function(){nearbySpecialPromise=null;return NEARBY_SPECIAL;});return nearbySpecialPromise;}
function nearbyTruthy(v){if(v===true||v===1)return true;if(v===false||v===0||v==null)return false;var s=String(v).trim().toLowerCase();if(!s)return false;if(/^(?:否|false|0|no|n|普通|非闪光|非異色|非异色)$/.test(s))return false;return /^(?:是|true|1|yes|y|闪光|異色|异色|shiny)$/.test(s)||/闪光|異色|异色|shiny/.test(s);}
function nearbyList(v){if(v==null)return [];if(Array.isArray(v))return v.map(function(x){return String(x||'').trim();}).filter(Boolean);if(typeof v==='object')return Object.keys(v).filter(function(k){return v[k];});return String(v).split(/[\/、,，|;+；]+/).map(function(x){return x.trim();}).filter(Boolean);}
function nearbyNormalizeEntry(raw){raw=(raw&&typeof raw==='object')?raw:{};var p=Object.assign({},raw),nm=String(p.名字||p.名称||p.name||p.species||'').trim(),en=String(p.英文名||p.EnglishName||p.englishName||p.name_en||'').trim(),types=[];[p.属性1,p.类型1].some(function(x){if(String(x||'').trim()){types.push(String(x).trim());return true;}return false;});[p.属性2,p.类型2].some(function(x){if(String(x||'').trim()&&String(x).trim()!=='无'){types.push(String(x).trim());return true;}return false;});if(!types.length){var mixed=nearbyList(p.属性||p.类型||p.types);types=mixed.slice(0,2);}var tags=[];[p.状态,p.标签,p.特征,p.稀有度,p.分类,p.形态,p.特殊形态,p.form,p.tags].forEach(function(v){nearbyList(v).forEach(function(x){if(tags.indexOf(x)<0)tags.push(x);});});p.名字=nm;p.英文名=en;p.数量=Math.max(1,parseInt(p.数量||p.count||p.数量上限||1,10)||1);p.是否闪光=nearbyTruthy(p.是否闪光!=null?p.是否闪光:(p.闪光!=null?p.闪光:p.shiny));p.状态=String(p.状态||p.status||'普通');p.图标=String(p.图标||p.图片||p.icon||p.img||'');p.属性1=types[0]||'';p.属性2=types[1]||'无';p._nearbyTags=tags;return p;}
function nearbyNormName(name){var t=String(name||'').trim();try{if(typeof baseName==='function')t=baseName(t);}catch(e){}t=t.replace(/[（(][^（）()]*[）)]/g,'').trim();var sp=t.indexOf(' ');if(sp>0)t=t.slice(0,sp).trim();return t;}
function nearbyTypeColor(tp){return TYPE_COLORS[String(tp||'').trim()]||'#7d95b5';}
function nearbyHexToRgba(hex,a){hex=String(hex||'').replace('#','');if(hex.length===3)hex=hex.replace(/(.)/g,'$1$1');var n=parseInt(hex,16);if(!isFinite(n))return 'rgba(125,149,181,'+(a||1)+')';var r=(n>>16)&255,g=(n>>8)&255,b=n&255;return 'rgba('+r+','+g+','+b+','+(a==null?1:a)+')';}
function nearbyAllText(p){p=(p&&Array.isArray(p._nearbyTags))?p:nearbyNormalizeEntry(p);return [p.名字,p.英文名,p.状态,(p._nearbyTags||[]).join(' ')].join(' ');}
function nearbyCategoryMeta(raw){var p=nearbyNormalizeEntry(raw),nm=nearbyNormName(p.名字),txt=nearbyAllText(p),_spc=nearbySpecialClass(p),shiny=p.是否闪光||/闪光|閃光|shiny/i.test(txt),boss=/霸主|头目|頭目|首领|首領|boss|alpha/i.test(txt),mega=/(?:^|[\s·_-])mega(?:[\s·_-]|$)|\bmage\b|mega进化|mega進化|超级进化|超級進化|超进化|超進化/i.test(txt)||/^(?:Mega|mega|MAGE|mage)/.test(String(p.名字||'')),dynamax=/超极巨|超極巨|极巨化|極巨化|极巨|極巨|dynamax|gigantamax|g-max/i.test(txt),ultra=/异兽|異獸|究极异兽|究極異獸|ultra\s*beast|\bUB\b/i.test(txt)||_spc==='ultra',mythical=/幻兽|幻獸|mythical/i.test(txt)||_spc==='mythical',legendary=!mythical&&!ultra&&(/神兽|神獸|传说宝可梦|傳說寶可夢|legendary/i.test(txt)||_spc==='legendary'),t1=String(p.属性1||'').trim(),t2=String(p.属性2||'').trim();if(t2==='无')t2='';if(!t1){var _nt=nearbyTypeCache[nearbyTypeCacheKeyOf(p)];if(_nt){t1=_nt.type1||'';if(!t2)t2=_nt.type2||'';}}var c1=nearbyTypeColor(t1||(legendary?'龙':'一般')),c2=t2?nearbyTypeColor(t2):c1,primary=legendary?'legendary':mythical?'mythical':ultra?'ultra':boss?'boss':mega?'mega':dynamax?'dynamax':shiny?'shiny':'normal';if(primary==='mythical'){c1='#ff78a9';c2='#b98cff';}else if(primary==='ultra'){c1='#00e5ff';c2='#7c3aed';}else if(primary==='boss'){c1='#ff9a3d';c2='#dc2626';}else if(primary==='mega'){c1='#58c8ff';c2='#8b5cf6';}else if(primary==='dynamax'){c1='#ff5cac';c2='#e11d48';}else if(primary==='shiny'){c1='#ffe47a';c2='#e6b800';}return {pokemon:p,name:nm,text:txt,legendary:legendary,mythical:mythical,ultra:ultra,boss:boss,mega:mega,dynamax:dynamax,shiny:shiny,type1:t1,type2:t2,primary:primary,accent1:c1,accent2:c2,soft1:nearbyHexToRgba(c1,.28),soft2:nearbyHexToRgba(c2,.20),glow1:nearbyHexToRgba(c1,.38),glow2:nearbyHexToRgba(c2,.28)};}
function nearbyCardPriority(raw){var m=nearbyCategoryMeta(raw),s=0;if(m.legendary)s+=700;if(m.mythical)s+=640;if(m.ultra)s+=580;if(m.boss)s+=440;if(m.mega)s+=360;if(m.dynamax)s+=300;if(m.shiny)s+=240;s+=(Number(m.pokemon&&m.pokemon.数量)||0);return s;}
function nearbySortedKeys(obj){return Object.keys(obj||{}).map(function(k){return {key:k,score:nearbyCardPriority(obj[k])};}).sort(function(a,b){return b.score-a.score;}).map(function(x){return x.key;});}
function nearbyMarkHTML(kind,label,text,style){return '<span class="nb-mark '+kind+'"'+(style?' style="'+style+'"':'')+' title="'+esc(label)+'"><span>'+text+'</span></span>';}
function nearbyPillHTML(kind,label,text,style){return '<span class="nb-pill '+kind+'"'+(style?' style="'+style+'"':'')+'><span class="nb-pill-ic">'+text+'</span><span class="nb-pill-tx">'+esc(label)+'</span></span>';}
function nearbyNameIconsHTML(m){var a=[];if(m.mega)a.push('<img class="mega-ic" style="height:14px" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/超进化.png')+'" alt="Mega" onerror="this.remove()">');if(m.dynamax)a.push('<img class="mega-ic" style="height:14px" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/超极巨化.png')+'" alt="超极巨化" onerror="this.remove()">');if(m.boss)a.push('<img class="mega-ic" style="height:14px" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/头目.png')+'" alt="头目/霸主" onerror="this.remove()">');if(m.shiny)a.push('<img class="mega-ic" style="height:14px" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/闪光.png')+'" alt="闪光" onerror="this.remove()">');return a.join('');}
function nearbyPillsHTML(m){var a=[];if(m.legendary)a.push(nearbyPillHTML('legendary','神兽','✦','--nb-pill1:'+m.accent1+';--nb-pill2:'+m.accent2+';--nb-pill-soft:'+m.glow1+';'));if(m.mythical)a.push(nearbyPillHTML('mythical','幻兽','◇'));if(m.ultra)a.push(nearbyPillHTML('ultra','异兽','UB'));return a.join('');}
function nearbyCellClasses(m){var cls=['nb-primary-'+m.primary];if(m.legendary)cls.push('is-legendary');if(m.mythical)cls.push('is-mythical');if(m.ultra)cls.push('is-ultra');if(m.boss)cls.push('is-boss');if(m.mega)cls.push('is-mega');if(m.dynamax)cls.push('is-dynamax');if(m.shiny)cls.push('is-shiny');return cls.join(' ');}
function nearbyCellStyle(m){return '--nb-accent1:'+m.accent1+';--nb-accent2:'+m.accent2+';--nb-soft1:'+m.soft1+';--nb-soft2:'+m.soft2+';--nb-glow1:'+m.glow1+';--nb-glow2:'+m.glow2+';';}
function nearbyCardHTML(key,raw,mode){var m=nearbyCategoryMeta(raw),p=m.pokemon,img=pkImgHTML(p.名字,p.图标,m.shiny,mode==='page'?'box-icon nearby-pic':'nb-icon nearby-pic'),attr=(mode==='page'?'data-nearby':'data-nearby-open')+'="'+esc(key)+'"',cls=(mode==='page'?'box-cell nearby-cell ':'nb-cell ')+nearbyCellClasses(m),sub='×'+num(p.数量,1),title=esc(pkmHideNamePrefix(p.名字)||'未知宝可梦');return '<div class="'+cls+'" style="'+nearbyCellStyle(m)+'" '+attr+'><div class="nb-aura"></div><div class="nb-edge"></div><div class="nb-thumb-wrap">'+img+'</div><div class="nb-name-row"><span class="nb-name" title="'+title+'">'+title+'</span><span class="nb-name-icons">'+nearbyNameIconsHTML(m)+'</span></div><div class="nb-pillbar">'+nearbyPillsHTML(m)+'</div><div class="nb-typebar">'+nearbyTypeBarHTML(m)+'</div><div class="nb-cnt">'+sub+'</div></div>';}
function nearbyDiagnostics(){var obj=stat_data.附近宝可梦||{},out=[];Object.keys(obj).forEach(function(key){var raw=obj[key],m=nearbyCategoryMeta(raw),p=m.pokemon,w=[];if(!p.名字)w.push('缺少名字');if((m.legendary||m.mythical||m.ultra)&&!p.属性1)w.push('稀有宝可梦未提供属性，将自动联网补齐（52poke 英文名重定向优先，中文名兜底）');var rv=(raw&&raw.是否闪光);if(typeof rv==='string'&&!/^(?:是|否|true|false|1|0|yes|no|y|n|闪光|异色|異色)$/i.test(rv.trim()))w.push('是否闪光字段不是推荐布尔/是/否格式');if(!p.图标)w.push('未提供图标，将依赖 HUD 在线图片解析');out.push({key:key,normalized:{名字:p.名字,英文名:p.英文名,数量:p.数量,是否闪光:p.是否闪光,状态:p.状态,属性1:p.属性1,属性2:p.属性2,图标:p.图标,标签:p._nearbyTags},detected:{神兽:m.legendary,幻兽:m.mythical,异兽:m.ultra,霸主:m.boss,Mega:m.mega,极巨化:m.dynamax,闪光:m.shiny,primary:m.primary},warnings:w});});return out;}
function nearbyHTML(){var obj=stat_data.附近宝可梦||{};var keys=nearbySortedKeys(obj);if(!keys.length)return frame('附近宝可梦','<div class="empty">暂无</div>');var show=nearbyOpen?keys:keys.slice(0,6);var cells=show.map(function(key){return nearbyCardHTML(key,obj[key],'strip');}).join('');var rare=keys.filter(function(k){var m=nearbyCategoryMeta(obj[k]);return m.legendary||m.mythical||m.ultra||m.boss||m.mega||m.dynamax||m.shiny;}).length;var more=keys.length>6?'<span class="nb-toggle" data-nearby-toggle>'+(nearbyOpen?'收起 ▲':'展开全部('+keys.length+') ▼')+'</span>':'';var rareText=rare?'<span class="nb-rare-count">✦ '+rare+' 特殊</span>':'';return '<div class="info-frame nearby-frame"><div class="info-inner"><div class="info-title"><span>附近宝可梦</span>'+rareText+more+'</div><div class="nb-grid">'+cells+'</div></div></div>';}
function nearbyPageHTML(){var obj=stat_data.附近宝可梦||{};var keys=nearbySortedKeys(obj);if(!keys.length)return '<div class="nearby-wrap"><div class="nearby-title">附近宝可梦</div><div class="empty">暂无</div></div>';var cells=keys.map(function(key){return nearbyCardHTML(key,obj[key],'page');}).join('');return '<div class="nearby-wrap"><div class="nearby-title">附近宝可梦 <span class="nb-page-count">'+keys.length+' 个目标</span></div><div class="nearby-grid">'+cells+'</div></div>';}
function openNearbyPage(){pageOverlayPopout(false);pageOverlay.innerHTML='<div class="page nearby-page"><div class="page-head"><button class="page-close" data-page-close>✕</button></div><div class="page-body nearby-body">'+nearbyPageHTML()+'</div></div>';pageOverlay.classList.add('open');bindPageInteractions();resolvePkmImgs(pageOverlay);resolveNearbyTypes(pageOverlay);hudResolvePkidbImages(pageOverlay);}

var BAG_CATS=[
{key:'回复',icon:'回复.png',color:'#ffa6c4'},
{key:'精灵球',icon:'精灵球.png',color:'#ff9494'},
{key:'战斗道具',icon:'战斗道具.png',color:'#ffb98b'},
{key:'树果',icon:'树果.png',color:'#86c270'},
{key:'道具',icon:'道具.png',color:'#94c8ff'},
{key:'招式学习器',icon:'招式学习器.png',color:'#c49dff'},
{key:'重要物品',icon:'重要物品.png',color:'#ffdf94'},
{key:'食材',icon:'食材.png',color:'#7fd4c0'}
];
var BAG_CAT_KEYS=BAG_CATS.map(function(c){return c.key;});
var ITEM_CAT_MAP={};
var itemCatPromise=null;
function ensureItemCategories(){if(itemCatPromise)return itemCatPromise;itemCatPromise=hudFetch(PKM_DATA_BASE+'item-categories.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){itemCatPromise=null;return ITEM_CAT_MAP;}var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});ITEM_CAT_MAP={};for(var k in m){if(m[k])ITEM_CAT_MAP[k]=String(m[k]);}try{refreshBagLists();}catch(e){}return ITEM_CAT_MAP;}).catch(function(){itemCatPromise=null;return ITEM_CAT_MAP;});return itemCatPromise;}
function bagCatIconURL(c){return pkmRepoFirst(PKM_DATA_BASE+'UI/背包分类/'+c.icon);}
function bagCatIcon(c){return '<img class="bag-cat-icon" src="'+esc(bagCatIconURL(c))+'" alt="'+esc(c.key)+'" title="'+esc(c.key)+'" style="width:20px;height:20px;object-fit:contain;display:block">';}
function itemCategoryOf(name,aiType){var n=String(name||'').trim();if(!n)return '道具';if(/技能机|招式学习器|招式记录|秘传学习器/.test(n))return '招式学习器';var hw=normItemName(n);if(ITEM_CAT_MAP[hw])return ITEM_CAT_MAP[hw];if(ITEM_CAT_MAP[n])return ITEM_CAT_MAP[n];var t=String(aiType||'').trim();if(BAG_CAT_KEYS.indexOf(t)>=0)return t;return '道具';}
function refreshBagLists(){var lists=document.querySelectorAll('#bag-list');for(var i=0;i<lists.length;i++){lists[i].innerHTML=bagItemsHTML();}if(pageOverlay){try{resolveItemImgs(pageOverlay);}catch(e){}}var app=document.getElementById(winMode==='0'?'pkm-hud-inline':'pkm-hud-slot');if(app){try{resolveItemImgs(app);}catch(e){}}}
function bagCategories(){var cats=BAG_CATS.map(function(c){return {key:c.key,label:c.key,icon:c.icon,color:c.color,items:[]};});var bag=stat_data.背包||{};Object.keys(bag).forEach(function(name){var it=bag[name];if(!it||typeof it!=='object'||!(('类型')in it))return;var cat=itemCategoryOf(name,it.类型);var c=cats.find(function(x){return x.key===cat;});if(c)c.items.push({name:name,count:Number(it.数量)||0,icon:String(it.图标||'')});});return cats;}
var activeBag='道具';
var bagCatEdit=false;
var bagDiscardMode=false;
function bagItemsHTML(){var cats=bagCategories();var cur=cats.find(function(c){return c.key===activeBag;})||cats[0];if(!cur.items.length)return '<div class="empty">这里什么都没有...</div>';return cur.items.map(function(it){var isTM=(it.name.indexOf('技能机')>=0||it.name.indexOf('招式学习器')>=0||it.name.indexOf('招式记录')>=0||it.name.indexOf('秘传学习器')>=0);var tmMove=isTM?tmMoveName(it.name):'';var icon;if(tmMove){var iconSlug=String(it.icon||'').toLowerCase().replace(/\.(png|gif|jpe?g|webp)$/,'');icon=iconSlug?'<span class="item-icon-wrap"><img class="item-icon" src="'+esc(psItemUrl(iconSlug,'bag'))+'" onerror="itemImgErr(this)"></span>':'<span class="item-icon-wrap"><span class="item-icon placeholder tm-wiki" data-tm="'+esc(tmMove)+'">?</span></span>';}else if(isTM){var iconName=(itemIconName(it.name)||String(it.icon||'')).toLowerCase();if(iconName.slice(-4)==='.png'){iconName=iconName.slice(0,-4);}icon=iconName?'<span class="item-icon-wrap"><img class="item-icon" src="'+esc(psItemUrl(iconName,'bag'))+'" onerror="itemImgErr(this)"></span>':'<span class="item-icon-wrap"><span class="item-icon placeholder">?</span></span>';}else if(pkmItemSource==='serebii'){var ov2=bagPhoneIcon(it.name)||itemImgOf(it.name);if(ov2!==undefined){icon=ov2?'<span class="item-icon-wrap"><img class="item-icon" src="'+esc(ov2)+'" referrerpolicy="origin" onerror="itemImgErr(this)"></span>':'<span class="item-icon-wrap"><span class="item-icon placeholder">?</span></span>';}else{icon='<span class="item-icon-wrap"><span class="item-icon placeholder item-wiki" data-item="'+esc(it.name)+'" data-item-en="'+esc(it.icon||'')+'" data-cls="item-icon">?</span></span>';}}else{var ov=bagPhoneIcon(it.name)||itemImgOf(it.name);if(ov!==undefined){icon=ov?'<span class="item-icon-wrap"><img class="item-icon" src="'+esc(ov)+'" referrerpolicy="origin" onerror="itemImgErr(this)"></span>':'<span class="item-icon-wrap"><span class="item-icon placeholder">?</span></span>';}else{icon='<span class="item-icon-wrap"><span class="item-icon placeholder item-wiki" data-item="'+esc(it.name)+'" data-cls="item-icon">?</span></span>';}}var click=tmMove?' data-tm="'+esc(tmMove)+'" style="cursor:pointer"':((!isTM&&itemClickEnabled)?' data-bag-item="'+esc(it.name)+'" data-bag-icon="'+esc(it.icon||'')+'"':'');var actionBtn=bagCatEdit?'<button class="btn-small" data-bag-recat="'+esc(it.name)+'">分类</button>':(bagDiscardMode?'<button class="btn-small" data-bag-discard="'+esc(it.name)+'">丢弃</button>':'');
return '<div class="item-entry"'+click+'>'+icon+'<span class="item-name">'+esc(it.name)+'</span><span class="item-count">×'+it.count+'</span>'+actionBtn+'</div>';}).join('');}
function bagHTML(){var tabs=bagCategories().map(function(c){return '<button class="bag-tab'+(c.key===activeBag?' active':'')+'" data-bag="'+c.key+'" title="'+esc(c.key)+'">'+bagCatIcon(c)+'</button>';}).join('');var editBtn='<button class="btn-small" data-bag-cat-edit style="margin-left:6px;padding:2px 8px;font-size:.7rem;line-height:1.3;'+(bagCatEdit?'background:rgba(99,179,237,.32);border-color:rgba(99,179,237,.7);color:#fff;':'')+'">分类</button><button class="btn-small" data-bag-discard-mode style="margin-left:4px;padding:2px 8px;font-size:.7rem;line-height:1.3;'+(bagDiscardMode?'background:rgba(224,80,80,.32);border-color:rgba(224,80,80,.7);color:#fff;':'')+'">丢弃</button>';return frame('背包'+editBtn,'<div class="bag-tabs">'+tabs+'</div><div class="bag-list" id="bag-list">'+bagItemsHTML()+'</div>');}

var MAPS_DATA=[];
var MAPS=[];
var mapLocationsPromise=null;
function ensureMapLocations(){if(mapLocationsPromise)return mapLocationsPromise;mapLocationsPromise=hudFetch(PKM_DATA_BASE+'map-locations.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){mapLocationsPromise=null;return null;}var maps=(j.maps&&Array.isArray(j.maps))?j.maps:[];maps.forEach(function(m){if(m&&m.img)m.img=pkmRepoFirst(PKM_DATA_BASE+m.img);if(m&&m.islands)m.islands.forEach(function(is){if(is&&is.img)is.img=pkmRepoFirst(PKM_DATA_BASE+is.img);});});MAPS_DATA=maps;MAPS=pkmHudClone(MAPS_DATA);LOC_REGION=(j.regions&&typeof j.regions==='object')?j.regions:{};try{pkmHudRenderCurrent();}catch(e){}return MAPS_DATA;}).catch(function(){mapLocationsPromise=null;return MAPS_DATA;});return mapLocationsPromise;}

/* 地图图片直接走 URL + 浏览器 HTTP 缓存（图床返回 Cache-Control max-age=28 天），不再写入 IndexedDB，省约 30MB 空间与内存。 */
function mapImgSrc(url){return url||'';}
function mapImgErr(el){var src=String(el.getAttribute('src')||'');if(el.hasAttribute('data-fallback')){el.style.display='none';return;}var _m=pkmRepoMirror(src);if(_m&&_m!==src){el.setAttribute('data-fallback',src);el.src=_m;return;}el.style.display='none';}
/* 升级清理：删除旧版地图 IndexedDB 缓存库，释放其占用空间。 */
(function(){
  try{
    var idb=WIN.indexedDB||window.indexedDB;
    if(!idb||!idb.deleteDatabase)return;
    var rq=idb.deleteDatabase('pkm_hud_mapcache');
    rq.onblocked=rq.onerror=function(){};
    rq.onsuccess=function(){hudDiagInc('mapCacheLegacyCleared',1);};
  }catch(e){}
})();
var activeMap='';
var alolaIsland=-1;
var mapSpotOn=false;
var mapFilter={town:true,road:false,special:false};
try{var _mfRaw=localStorage.getItem('pk_mapfilter');if(_mfRaw){var _mf=JSON.parse(_mfRaw);if(_mf&&typeof _mf==='object'){mapFilter={town:!!_mf.town,road:!!_mf.road,special:!!_mf.special};}}}catch(e){}
function saveMapFilter(){try{localStorage.setItem('pk_mapfilter',JSON.stringify(mapFilter));}catch(e){}}
var mapLabelSize=10;
var mapManualControlsOpen=false;
var mapViewerResizeObserver=null,mapViewerWindowResizeHandler=null,mapViewerVisualViewportHandler=null,mapViewerVisualViewport=null;
try{var _mls=parseInt(localStorage.getItem('pk_maplabelsize'),10);if(_mls>=6&&_mls<=24)mapLabelSize=_mls;}catch(e){}
function updateMapLabels(wrap){
  if(!wrap)return;
  var scale=wrap._mapScale||1;
  var tx=wrap._mapTx||0;
  var ty=wrap._mapTy||0;
  var stage=wrap.querySelector('.map-stage');
  var sw=(stage&&stage.offsetWidth)||wrap.clientWidth||1;
  var sh=(stage&&stage.offsetHeight)||1;
  var els=wrap.querySelectorAll('[data-x][data-y]');
  for(var i=0;i<els.length;i++){
    var el=els[i];
    var x=parseFloat(el.getAttribute('data-x'))||0;
    var y=parseFloat(el.getAttribute('data-y'))||0;
    el.style.left=(x/100*sw*scale+tx)+'px';
    el.style.top=(y/100*sh*scale+ty)+'px';
  }
  var lbls=wrap.querySelectorAll('.map-spot-label,.map-pin-label');
for(var j=0;j<lbls.length;j++){lbls[j].style.fontSize=mapLabelSize+'px';}
}
function mapAllSpots(map){
  var out=[];
  var cats=[['towns','town'],['roads','road'],['specials','special']];
  function pushList(list,cat,island){
    if(!list)return;
    for(var j=0;j<list.length;j++){
      var s=list[j];
      var o={name:s.name,x:s.x,y:s.y,cat:cat};
      if(island){o.island=island.idx;o.islandName=island.name;}
      out.push(o);
    }
  }
  if(map.islands){
    for(var i=0;i<map.islands.length;i++){
      var is=map.islands[i];
      for(var ci=0;ci<cats.length;ci++){
        pushList(is[cats[ci][0]],cats[ci][1],{idx:i,name:is.name});
      }
    }
    return out;
  }
  for(var ci2=0;ci2<cats.length;ci2++){
    pushList(map[cats[ci2][0]],cats[ci2][1],null);
  }
  return out;
}

function cnNumToInt(s){
  s=String(s||'').trim();
  if(!s)return null;
  if(/^\d+$/.test(s))return parseInt(s,10);
  if(!/^[零〇一二两三四五六七八九十百千万]+$/.test(s))return null;
  var m={零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  var u={十:10,百:100,千:1000,万:10000};
  var total=0,section=0,number=0;
  for(var i=0;i<s.length;i++){
    var c=s[i];
    if(m[c]!==undefined){number=m[c];}
    else if(u[c]!==undefined){
      if(u[c]===10000){section=(section+number)*10000;total+=section;section=0;number=0;}
      else{if(number===0)number=1;section+=number*u[c];number=0;}
    }
  }
  return total+section+number;
}
function cnNumNormalize(s){
  s=String(s||'');
  return s.replace(/[零〇一二两三四五六七八九十百千万]+/g,function(x){var v=cnNumToInt(x);return (v===null)?x:String(v);});
}
function normLoc(s){return cnNumNormalize(t2s(String(s||'').trim()));}
function normLocParts(s){
  var t=String(s||'').split(/[|｜、/／]+/);
  var out=[];
  for(var i=0;i<t.length;i++){
    var v=normLoc(t[i]);
    if(v&&out.indexOf(v)<0)out.push(v);
  }
  return out;
}
/* 地点名是否真的出现在 loc 里：整段包含不算数，从数字中间切开的也不算（"关都11号道路"里没有"1号道路"） */
function locNameHit(base,sub){
  if(!base||!sub)return false;
  var i=base.indexOf(sub);
  while(i>=0){
    var b=i>0?base.charAt(i-1):'';
    var a=i+sub.length<base.length?base.charAt(i+sub.length):'';
    var cutHead=(/\d/.test(sub.charAt(0))&&/\d/.test(b));
    var cutTail=(/\d/.test(sub.charAt(sub.length-1))&&/\d/.test(a));
    if(!cutHead&&!cutTail)return true;
    i=base.indexOf(sub,i+1);
  }
  return false;
}
function findSpot(map,loc){
  if(!map||!loc)return null;
  var l=normLoc(loc);
  if(!l)return null;
  var all=mapAllSpots(map);
  for(var i=0;i<all.length;i++){
    var parts=normLocParts(all[i].name);
    if(parts.indexOf(l)>=0)return all[i];
  }
  for(var j=0;j<all.length;j++){
    var parts=normLocParts(all[j].name);
    for(var p=0;p<parts.length;p++){
      var n=parts[p];
      if(n&&(locNameHit(l,n)||locNameHit(n,l)))return all[j];
    }
  }
  return null;
}
function regionOfLocation(loc){
  var s=String(loc||'').trim();
  if(!s)return '';
  var r=regionFromLocation(s);
  if(r)return r;
  var l=normLoc(s);
  var hits=[];
  for(var i=0;i<MAPS.length;i++){
    var all=mapAllSpots(MAPS[i]);
    for(var j=0;j<all.length;j++){
      var parts=normLocParts(all[j].name);
      if(parts.indexOf(l)>=0){hits.push(MAPS[i].name);break;}
    }
  }
  if(hits.length===1)return hits[0];
  if(!hits.length){
    var hits2=[];
    for(var i2=0;i2<MAPS.length;i2++){
      var all2=mapAllSpots(MAPS[i2]),matched2=false;
      for(var j2=0;j2<all2.length&&!matched2;j2++){
        var parts2=normLocParts(all2[j2].name);
        for(var p2=0;p2<parts2.length;p2++){
          var n=parts2[p2];
          if(n&&(locNameHit(l,n)||locNameHit(n,l))){hits2.push(MAPS[i2].name);matched2=true;break;}
        }
      }
    }
    if(hits2.length===1)return hits2[0];
  }
  return '';
}
function mapSpotLabelsHTML(all,curName){
  return all.map(function(sp){
    if(curName&&normLoc(sp.name)===curName)return '';
    return '<div class="map-spot-label" data-cat="'+esc(sp.cat)+'" data-x="'+sp.x+'" data-y="'+sp.y+'">'+esc(sp.name)+'</div>';
  }).join('');
}
function mapControlsHTML(){
  var filterBar='<div class="map-filter'+(mapSpotOn?' show':'')+'" data-map-filter>'+
  '<button class="map-tab'+(mapFilter.town?' active':'')+'" data-mcat="town">🏙 城镇</button>'+
  '<button class="map-tab'+(mapFilter.road?' active':'')+'" data-mcat="road">🛣 道路</button>'+
  '<button class="map-tab'+(mapFilter.special?' active':'')+'" data-mcat="special">✨ 特殊地点</button>'+
  '</div>';
  var sizeBtn='<button class="map-size-btn" data-map-size-btn>🔤 字号 '+mapLabelSize+'</button>';
  var sizePop='<div class="map-size-pop" data-map-size-pop><span class="dim">名称字号</span><input type="range" min="6" max="24" step="1" value="'+mapLabelSize+'" data-map-size><span class="dim" data-map-size-val>'+mapLabelSize+'px</span><button class="map-size-done" data-map-size-done>✓</button></div>';
  return '<div class="map-controls">'+sizeBtn+filterBar+sizePop+'</div>';
}
function mapToolbarHTML(tabs,extraRight){
  return '<div class="map-toolbar"><div class="map-tabs">'+tabs+'</div>'+(extraRight||'')+'</div>';
}
function mapManualControlsHTML(){
  return '<div class="map-manual-controls" data-map-manual-controls aria-hidden="'+(mapManualControlsOpen?'false':'true')+'">'+
    '<div class="map-dpad" aria-label="视角方向控制">'+
      '<button type="button" class="map-manual-btn" data-map-pan="up" title="视角向上移动" aria-label="视角向上移动">↑</button>'+
      '<button type="button" class="map-manual-btn" data-map-pan="left" title="视角向左移动" aria-label="视角向左移动">←</button>'+
      '<span class="map-dpad-core" aria-hidden="true"></span>'+
      '<button type="button" class="map-manual-btn" data-map-pan="right" title="视角向右移动" aria-label="视角向右移动">→</button>'+
      '<button type="button" class="map-manual-btn" data-map-pan="down" title="视角向下移动" aria-label="视角向下移动">↓</button>'+
    '</div>'+
    '<div class="map-zoom-pad" aria-label="地图缩放控制">'+
      '<button type="button" class="map-manual-btn" data-map-zoom="out" title="缩小地图" aria-label="缩小地图">−</button>'+
      '<button type="button" class="map-manual-btn" data-map-zoom="in" title="放大地图" aria-label="放大地图">＋</button>'+
    '</div>'+
  '</div>';
}
function mapViewerFrameHTML(wrapHtml){
  return '<div class="map-viewer-frame'+(mapManualControlsOpen?' manual-open':'')+'" data-map-viewer-frame>'+wrapHtml+mapManualControlsHTML()+'</div>';
}
function mapWrapHTML(v,spot,loc,pinNote){
  var all=mapAllSpots(v);
  var curName=spot?normLoc(spot.name):'';
  var spotLabels=mapSpotLabelsHTML(all,curName);
  var wrapCls='map-wrap';
  if(mapSpotOn){
    wrapCls+=' show-all';
    for(var k in mapFilter){if(mapFilter[k])wrapCls+=' show-'+k;}
  }
  if(v.img){
    var pin='';
    if(spot){
      pin='<div class="map-pin-label" data-x="'+spot.x+'" data-y="'+spot.y+'">'+esc(spot.name)+'</div><div class="map-pin" data-x="'+spot.x+'" data-y="'+spot.y+'"></div>';
    }
    var inner='<div class="'+wrapCls+'" data-mapwrap><div class="map-stage"><img class="map-img" data-src="'+esc(v.img)+'" src="'+esc(mapImgSrc(v.img))+'" draggable="false" onerror="mapImgErr(this)"></div><div class="map-labels">'+spotLabels+pin+'</div></div>';
    var framed=mapViewerFrameHTML(inner);
    if(!spot)framed+='<div class="map-no-loc">📍 当前位置：'+esc(loc||'未知')+(pinNote||'（本图未匹配到坐标）')+'</div>';
    return framed;
  }
  return '<div class="empty">该地图没配图片链接</div>';
}
function mapHTML(){
  if(!MAPS.length)return '<div class="map-page"><div class="empty">暂未配置地图</div></div>';
  if(!MAPS.some(function(x){return x.name===activeMap;}))activeMap=MAPS[0].name;
  var m=MAPS.filter(function(x){return x.name===activeMap;})[0]||MAPS[0];
  var loc=(stat_data.环境&&stat_data.环境.当前地点)||'';
  var locRegion=regionOfLocation(loc);
  var tabs=MAPS.map(function(x){return '<button class="map-tab'+(x.name===m.name?' active':'')+'" data-map="'+esc(x.name)+'">'+esc(x.name)+'</button>';}).join('');
  var hint='<div class="map-zoom-hint">👁 开启地点显示 · 城镇/道路/特殊地点可组合点选 · 点击「字号」弹出滑条 · 单指/鼠标拖动 · 双指/滚轮缩放 · 右上角「🎮」可展开方向/缩放按键 · 双击复位</div>';
  var eye='<button class="map-eye'+(mapSpotOn?' on':'')+'" data-map-eye title="点击显示/隐藏地点">👁</button>';

  if(m.islands){
    if(alolaIsland<0||!m.islands[alolaIsland]||!m.islands[alolaIsland].img){
      if(alolaIsland>=0)alolaIsland=-1;
      var spot=null,pinNote='';
      if(locRegion){
        if(m.name===locRegion)spot=findSpot(m,loc);
        else pinNote='（当前位置在'+esc(locRegion)+'，不在此图）';
      }else{spot=findSpot(m,loc);}
      var labels=m.islands.map(function(is,i){
        var hl=(spot&&spot.island===i);
        var cls='map-island-label'+(hl?' hl':'')+(is.img?'':' no-sub');
        var inner='<span class="il-dot"></span>'+esc(is.name)+(hl?' 📍':'');
        var tip=is.img?is.name:is.name+'（无子地图）';
        return '<div class="'+cls+'" data-island="'+i+'" data-x="'+is.x+'" data-y="'+is.y+'" title="'+esc(tip)+'">'+inner+'</div>';
      }).join('');
      var inner2='';
      if(m.img){
        inner2=mapViewerFrameHTML('<div class="map-wrap" data-mapwrap><div class="map-stage"><img class="map-img" data-src="'+esc(m.img)+'" src="'+esc(mapImgSrc(m.img))+'" draggable="false" onerror="mapImgErr(this)"></div><div class="map-labels">'+labels+'</div></div>');
      }else{
        inner2='<div class="empty">该地图没配图片链接</div>';
      }
      var status='';
      if(spot&&m.islands[spot.island])status='<div class="map-no-loc">📍 当前位置：'+esc(spot.name)+'（'+esc(m.islands[spot.island].name)+'）</div>';
      else if(pinNote)status='<div class="map-no-loc">📍 当前位置：'+esc(loc||'未知')+pinNote+'</div>';
      else status='<div class="map-no-loc">📍 当前位置：'+esc(loc||'未知')+'（大图未匹配到坐标）</div>';
      return '<div class="map-page">'+mapToolbarHTML(tabs,'')+inner2+status+'<div class="map-zoom-hint">👆 点击岛屿进入该岛地图 · 发光的岛屿是当前所在 · 单指/鼠标拖动 · 双指/滚轮缩放 · 右上角「🎮」可展开方向/缩放按键 · 双击复位</div></div>';
    }
    var is=m.islands[alolaIsland];
    var v={name:is.name,img:is.img,towns:is.towns||[],roads:is.roads||[],specials:is.specials||[]};
    var spot2=null,pinNote2='';
    if(locRegion){
      if(m.name===locRegion)spot2=findSpot(v,loc);
      else pinNote2='（当前位置在'+esc(locRegion)+'，不在此图）';
    }else{spot2=findSpot(v,loc);}
    var backBtn='<button class="map-back-btn" data-map-back>← 返回阿罗拉大图</button>';
    return '<div class="map-page">'+mapToolbarHTML(tabs,backBtn+eye)+mapControlsHTML()+mapWrapHTML(v,spot2,loc,pinNote2)+hint+'</div>';
  }

  var spot3=null,pinNote3='';
  if(locRegion){
    if(m.name===locRegion)spot3=findSpot(m,loc);
    else pinNote3='（当前位置在'+esc(locRegion)+'，不在此图）';
  }else{spot3=findSpot(m,loc);}
  return '<div class="map-page">'+mapToolbarHTML(tabs,eye)+mapControlsHTML()+mapWrapHTML(m,spot3,loc,pinNote3)+hint+'</div>';
}
function bindMapViewer(wrap){
  if(!wrap||wrap._mapViewerBound)return;
  var stage=wrap.querySelector('.map-stage');
  if(!stage)return;
  wrap._mapViewerBound=true;
  var fitScale=1,scale=1,tx=0,ty=0,MAX=8,fitted=false;
  function computeFit(){
    var rw=wrap.clientWidth||1,rh=wrap.clientHeight||1;
    var sw=stage.offsetWidth||1,sh=stage.offsetHeight||1;
    var f=Math.min(rw/sw,rh/sh);
    if(!isFinite(f)||f<0.02)f=1;
    if(f>1)f=1;
    return f;
  }
  function apply(){
    var rw=wrap.clientWidth||1,rh=wrap.clientHeight||1;
    var sw=(stage.offsetWidth||rw)*scale,sh=(stage.offsetHeight||rh)*scale;
    if(sw<=rw){tx=(rw-sw)/2;}else{tx=Math.min(0,Math.max(tx,rw-sw));}
    if(sh<=rh){ty=(rh-sh)/2;}else{ty=Math.min(0,Math.max(ty,rh-sh));}
    stage.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
    wrap._mapScale=scale;wrap._mapTx=tx;wrap._mapTy=ty;
    updateMapLabels(wrap);
  }
  function zoomAt(factor,ox,oy){
    factor=Number(factor)||1;
    var ns=Math.max(fitScale,Math.min(MAX,scale*factor));
    if(Math.abs(ns-scale)<0.0001)return;
    ox=Number.isFinite(Number(ox))?Number(ox):(wrap.clientWidth||1)/2;
    oy=Number.isFinite(Number(oy))?Number(oy):(wrap.clientHeight||1)/2;
    var k=ns/scale;
    tx=ox-(ox-tx)*k;ty=oy-(oy-ty)*k;scale=ns;apply();
  }
  function zoomBy(factor){zoomAt(factor,(wrap.clientWidth||1)/2,(wrap.clientHeight||1)/2);}
  function panBy(dx,dy){tx+=Number(dx)||0;ty+=Number(dy)||0;apply();}
  function resetView(){scale=fitScale;tx=0;ty=0;apply();}
  var pts={},panStart=null,pinchStart=null;
  function npts(){return Object.keys(pts).length;}
  function dist(a,b){var dx=a.x-b.x,dy=a.y-b.y;return Math.sqrt(dx*dx+dy*dy);}
  function pointerDown(e){
    try{wrap.setPointerCapture(e.pointerId);}catch(err){}
    pts[e.pointerId]={x:e.clientX,y:e.clientY};
    if(npts()===1){panStart={x:e.clientX,y:e.clientY,tx:tx,ty:ty};pinchStart=null;wrap.classList.add('dragging');}
    else if(npts()===2){panStart=null;var ks=Object.keys(pts);pinchStart={d:dist(pts[ks[0]],pts[ks[1]]),scale:scale};}
    if(e.cancelable)e.preventDefault();
  }
  function pointerMove(e){
    if(!pts[e.pointerId])return;
    pts[e.pointerId]={x:e.clientX,y:e.clientY};
    if(npts()===1&&panStart){tx=panStart.tx+(e.clientX-panStart.x);ty=panStart.ty+(e.clientY-panStart.y);apply();}
    else if(npts()===2&&pinchStart){
      var ks=Object.keys(pts),d=dist(pts[ks[0]],pts[ks[1]]);
      if(pinchStart.d>0){
        var ns=Math.max(fitScale,Math.min(MAX,pinchStart.scale*d/pinchStart.d));
        var mid={x:(pts[ks[0]].x+pts[ks[1]].x)/2,y:(pts[ks[0]].y+pts[ks[1]].y)/2};
        var r=wrap.getBoundingClientRect(),ox=mid.x-r.left,oy=mid.y-r.top,k=ns/scale;
        tx=ox-(ox-tx)*k;ty=oy-(oy-ty)*k;scale=ns;apply();
      }
    }
    if(e.cancelable)e.preventDefault();
  }
  function rel(e){
    delete pts[e.pointerId];
    if(npts()===0){panStart=null;pinchStart=null;wrap.classList.remove('dragging');}
    else if(npts()===1){pinchStart=null;var k0=Object.keys(pts)[0];panStart={x:pts[k0].x,y:pts[k0].y,tx:tx,ty:ty};}
  }
  if('PointerEvent' in WIN||'onpointerdown' in wrap){
    wrap.addEventListener('pointerdown',pointerDown,{passive:false});
    wrap.addEventListener('pointermove',pointerMove,{passive:false});
    wrap.addEventListener('pointerup',rel);
    wrap.addEventListener('pointercancel',rel);
    wrap.addEventListener('lostpointercapture',rel);
  }else{
    var touchPan=null,touchPinch=null;
    wrap.addEventListener('touchstart',function(e){
      var ts=e.touches||[];
      if(ts.length===1){touchPan={x:ts[0].clientX,y:ts[0].clientY,tx:tx,ty:ty};touchPinch=null;wrap.classList.add('dragging');}
      else if(ts.length>=2){touchPan=null;touchPinch={d:dist({x:ts[0].clientX,y:ts[0].clientY},{x:ts[1].clientX,y:ts[1].clientY}),scale:scale};}
      if(e.cancelable)e.preventDefault();
    },{passive:false});
    wrap.addEventListener('touchmove',function(e){
      var ts=e.touches||[];
      if(ts.length===1&&touchPan){tx=touchPan.tx+(ts[0].clientX-touchPan.x);ty=touchPan.ty+(ts[0].clientY-touchPan.y);apply();}
      else if(ts.length>=2&&touchPinch&&touchPinch.d>0){
        var a={x:ts[0].clientX,y:ts[0].clientY},b={x:ts[1].clientX,y:ts[1].clientY},d=dist(a,b),ns=Math.max(fitScale,Math.min(MAX,touchPinch.scale*d/touchPinch.d));
        var r=wrap.getBoundingClientRect(),ox=(a.x+b.x)/2-r.left,oy=(a.y+b.y)/2-r.top,k=ns/scale;
        tx=ox-(ox-tx)*k;ty=oy-(oy-ty)*k;scale=ns;apply();
      }
      if(e.cancelable)e.preventDefault();
    },{passive:false});
    function touchEnd(e){var ts=e.touches||[];if(!ts.length){touchPan=null;touchPinch=null;wrap.classList.remove('dragging');}else if(ts.length===1){touchPinch=null;touchPan={x:ts[0].clientX,y:ts[0].clientY,tx:tx,ty:ty};}}
    wrap.addEventListener('touchend',touchEnd);wrap.addEventListener('touchcancel',touchEnd);
  }
  wrap.addEventListener('wheel',function(e){
    e.preventDefault();
    var r=wrap.getBoundingClientRect();
    zoomAt(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  wrap.addEventListener('dblclick',function(e){if(e)e.preventDefault();resetView();});
  var mapImgEl=wrap.querySelector('.map-img');
  
  function fitMap(reset){
    var vp=vpSize(),compact=Math.min(vp.w,vp.h)<=600;
    var page=wrap.closest('.page');
    var maxW=Math.min(Math.floor(vp.w*(compact?0.92:0.94)),compact?760:900);
    var availW=maxW-8;if(availW<120)availW=120;
    var availH=Math.floor(vp.h*(compact?0.90:0.82));
    if(page){
      var pr=page.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
      var hint=page.querySelector('.map-zoom-hint'),noLoc=page.querySelector('.map-no-loc');
      var manual=page.querySelector('[data-map-manual-controls]');
      var above=Math.max(0,wr.top-pr.top);
      var below=(hint?hint.offsetHeight:0)+(noLoc?noLoc.offsetHeight:0)+((manual&&mapManualControlsOpen)?manual.offsetHeight:0)+(compact?20:34);
      availH=Math.floor(vp.h*(compact?0.90:0.82))-above-below;
      if(availH<(compact?140:120))availH=compact?140:120;
    }
    var nw=mapImgEl&&mapImgEl.naturalWidth||0,nh=mapImgEl&&mapImgEl.naturalHeight||0;
    var imgW=availW,imgH=Math.round(availW*0.75);
    if(nw>0&&nh>0){var ar=nw/nh;imgH=Math.round(availW/ar);if(imgH>availH){imgH=availH;imgW=Math.round(imgH*ar);}if(imgW<40)imgW=40;if(imgH<40)imgH=40;}
    else if(imgH>availH)imgH=availH;
    wrap.style.width=imgW+'px';wrap.style.height=imgH+'px';wrap.style.margin='0 auto';
    var frame=wrap.closest('[data-map-viewer-frame]');if(frame){frame.style.width=imgW+'px';frame.style.maxWidth='100%';}
    fitScale=computeFit();
    if(!fitted||reset===true){scale=fitScale;tx=0;ty=0;fitted=true;}
    else{scale=Math.max(fitScale,Math.min(MAX,scale));}
    apply();
  }
  wrap._mapApi={panBy:panBy,zoomBy:zoomBy,reset:resetView,refit:function(reset){fitMap(reset===true);},getState:function(){return {scale:scale,fitScale:fitScale,tx:tx,ty:ty};}};
  if(mapImgEl){if(mapImgEl.complete&&mapImgEl.naturalWidth)fitMap(true);mapImgEl.addEventListener('load',function(){fitMap(true);});}
  fitMap(true);
  var _fitT=null;
  function _scheduleFit(){if(_fitT)return;_fitT=hudScope.setTimeout(function(){_fitT=null;try{hudSyncMapPopoutHeight();}catch(_e){}if(wrap&&wrap.isConnected!==false)fitMap(false);},100);}
  try{
    if(mapViewerResizeObserver){try{mapViewerResizeObserver.disconnect();}catch(e){}}
    var RO=(typeof ResizeObserver!=='undefined')?ResizeObserver:null;
    if(RO){var _ro=new RO(_scheduleFit),_pg=wrap.closest('.page');if(_pg)_ro.observe(_pg);mapViewerResizeObserver=_ro;hudScope.cleanup(function(){try{if(mapViewerResizeObserver===_ro){_ro.disconnect();mapViewerResizeObserver=null;}}catch(e){}});}
  }catch(e){}
  try{
    if(mapViewerWindowResizeHandler)WIN.removeEventListener('resize',mapViewerWindowResizeHandler);
    mapViewerWindowResizeHandler=_scheduleFit;WIN.addEventListener('resize',_scheduleFit);
    hudScope.cleanup(function(){try{if(mapViewerWindowResizeHandler===_scheduleFit){WIN.removeEventListener('resize',_scheduleFit);mapViewerWindowResizeHandler=null;}}catch(e){}});
  }catch(e2){}
  try{
    var vv=WIN.visualViewport||window.visualViewport;
    if(mapViewerVisualViewport&&mapViewerVisualViewportHandler){try{mapViewerVisualViewport.removeEventListener('resize',mapViewerVisualViewportHandler);}catch(e){}}
    if(vv&&vv.addEventListener){mapViewerVisualViewport=vv;mapViewerVisualViewportHandler=_scheduleFit;vv.addEventListener('resize',_scheduleFit);hudScope.cleanup(function(){try{if(mapViewerVisualViewport===vv&&mapViewerVisualViewportHandler===_scheduleFit){vv.removeEventListener('resize',_scheduleFit);mapViewerVisualViewport=null;mapViewerVisualViewportHandler=null;}}catch(e){}});}
  }catch(e3){}
}


var activeBox='1';var nearbyOpen=false;var foldState={};function foldHTML(key,label,fn){var open=!!foldState[key];return '<div class="fold-box"><div class="fold-head" data-fold="'+key+'"><span>'+label+'</span><span class="fold-arrow">'+(open?'▾':'▸')+'</span></div>'+(open?'<div class="fold-body">'+fn()+'</div>':'')+'</div>';}function bagPlainHTML(){var tabs=bagCategories().map(function(c){return '<button class="bag-tab'+(c.key===activeBag?' active':'')+'" data-bag="'+c.key+'" title="'+esc(c.key)+'">'+bagCatIcon(c)+'</button>';}).join('');return '<div class="fold-inner"><div class="bag-tabs">'+tabs+'</div><div class="bag-list" id="bag-list">'+bagItemsHTML()+'</div></div>';}function relPlainHTML(){var rel=stat_data.人际关系||{};var ks=Object.keys(rel);if(!ks.length)return '<div class="fold-inner"><div class="empty">暂无</div></div>';return '<div class="fold-inner">'+ks.map(function(k){var val=rel[k];var score=(typeof val==='object'&&val)?num(val.好感度,0):(typeof val==='number'?val:0);return '<div class="rel-item"><span class="rel-name'+(relHasPortrait(k)?' rel-click" data-rel="'+esc(k)+'"':'"')+'>'+esc(k)+'</span><div class="rel-bar"><div class="rel-fill" style="width:'+Math.max(0,Math.min(100,score))+'%"></div></div><span class="rel-val">'+score+'</span></div>';}).join('')+'</div>';}
function quickHTML(){var Q=[['box','q-box',pkmRepoFirst(PKM_DATA_BASE+'UI/ui/盒子.png'),'盒子'],['pokedex','q-pokedex',pkmRepoFirst(PKM_DATA_BASE+'UI/ui/图鉴.png'),'图鉴'],['breeding','q-breeding',pkmRepoFirst(PKM_DATA_BASE+'UI/ui/繁育.png'),'繁育'],['typechart','q-typechart','⚡','克制表'],['map','q-map',pkmRepoFirst(PKM_DATA_BASE+'UI/ui/地图.png'),'地图']];return '<div class="quick-bar">'+Q.map(function(q){var sz=getIconSize(q[1]);var ic=q[2].indexOf('http')===0?'<img src="'+esc(q[2])+'" referrerpolicy="origin" style="width:'+sz+'px;height:'+sz+'px;object-fit:contain;image-rendering:pixelated">':'<span class="quick-emoji" style="font-size:'+sz+'px">'+q[2]+'</span>';return '<span class="menu-item quick-chip" data-page="'+q[0]+'">'+ic+q[3]+'</span>';}).join('')+'</div>';}function homeFoldHTML(){return foldHTML('bagfold','<span style="display:inline-flex;align-items:center;gap:4px"><img src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/背包.png')+'" style="width:18px;height:18px;object-fit:contain;image-rendering:pixelated">背包</span>',bagPlainHTML)+foldHTML('relfold','💬 人际关系 <span class="rel-settings" data-rel-settings title="给角色配图">📷</span>',relPlainHTML);}function boxHTML(){var box=stat_data.盒子||{};var keys=Object.keys(box);if(!keys.length)return frame('<span>盒子</span><button class="btn-small" data-box-new style="display:inline-block;vertical-align:middle;margin-left:6px;padding:2px 7px;font-size:.7rem;line-height:1.3">＋ 新建盒子</button>','<div class="empty">这里是空的</div>');if(!box[activeBox])activeBox=keys[0];var sel='<select class="box-select" id="box-select" style="float:left;margin-bottom:5px;min-width:0;width:auto;max-width:100%">'+keys.map(function(k){return '<option value="'+esc(k)+'"'+(k===activeBox?' selected':'')+'>'+esc(String(k).replace(/^盒子/,''))+'</option>';}).join('')+'</select>';var pokemons=box[activeBox]||{};var entries=Object.keys(pokemons).filter(function(s){var p=pokemons[s];return p&&p.名字&&p.名字!=='空';}).map(function(s){return{slot:s,data:pokemons[s]};});var cells=entries.length?entries.map(function(e){var p=e.data;var img=pkImgHTML(p.名字,p.图标,(p.是否闪光||/闪光|閃光/.test(String(p.名字||''))),'box-icon');return '<div class="box-cell" data-box="'+esc(activeBox)+'" data-slot="'+esc(e.slot)+'">'+img+'<div class="box-name">'+esc(pkmHideNamePrefix(p.昵称||p.名字))+'</div></div>';}).join(''):'<div class="empty">这里是空的</div>';return frame('<span>盒子</span><button class="btn-small" data-box-new style="display:inline-block;vertical-align:middle;margin-left:6px;padding:2px 7px;font-size:.7rem;line-height:1.3">＋ 新建盒子</button><button class="btn-small" data-box-del style="display:inline-block;vertical-align:middle;margin-left:4px;padding:2px 7px;font-size:.7rem;line-height:1.3;background:rgba(150,50,50,.65);border-color:#c06060">删除盒子</button>',sel+'<div class="box-grid">'+cells+'</div>');}

function tasksHTML(){var t=stat_data.任务||{},html='';if(btHasText(t.主线))html+='<div class="task-item"><span class="task-tag main">主线</span><div class="task-text">'+esc(t.主线)+'</div></div>';if(btHasText(t.传说))html+='<div class="task-item"><span class="task-tag legend">传说</span><div class="task-text">'+esc(t.传说).split(/[；;\n]/).join('<br>')+'</div></div>';if(btHasText(t.支线))html+='<div class="task-item"><span class="task-tag random">支线</span><div class="task-text">'+esc(t.支线).split(/[；;\n]/).join('<br>')+'</div></div>';if(!html)html='<div class="empty">暂无任务</div>';return frameP('任务',html);}
function worldHTML(){var w=stat_data.世界事件||{},html='';function ln(v){return esc(String(v||'')).split(/[；;]/).join('<br>');}if(btHasText(w.附近遭遇))html+='<div class="event-item"><span class="event-type">📍 附近遭遇</span><p>'+ln(w.附近遭遇)+'</p></div>';if(btHasText(w.地区新闻))html+='<div class="event-item"><span class="event-type">📰 地区新闻</span><p>'+ln(w.地区新闻)+'</p></div>';if(btHasText(w.区域动态))html+='<div class="event-item"><span class="event-type">🌍 区域动态</span><p>'+ln(w.区域动态)+'</p></div>';if(!html)html='<div class="empty">暂无世界事件</div>';return '<div class="info-frame world-frame plain-frame"><div class="info-inner"><div class="info-title">世界动态</div>'+html+'</div></div>';}
function relHTML(){var rel=stat_data.人际关系||{};var entries=Object.entries(rel);if(!entries.length)return frame('人际关系','<div class="empty">暂无</div>');var html=entries.map(function(kv){var val=kv[1];var score=(typeof val==='object'&&val)?num(val.好感度,0):(typeof val==='number'?val:0);return '<div class="rel-item"><span class="rel-name'+(relHasPortrait(kv[0])?' rel-click" data-rel="'+esc(kv[0])+'"':'"')+'>'+esc(kv[0])+'</span><div class="rel-bar"><div class="rel-fill" style="width:'+Math.max(0,Math.min(100,score))+'%"></div></div><span class="rel-val">'+score+'</span></div>';}).join('');return frame('人际关系 <button class="btn-small" data-rel-del-open style="display:inline-block;vertical-align:middle;margin-left:8px;padding:2px 7px;font-size:.7rem;line-height:1.3;background:rgba(150,50,50,.65);border-color:#c06060">删除</button>',html);}
function relPortraitUrl(name){var s=relNormName(name);if(!s)return '';return pkmRepoFirst(PKM_DATA_BASE+'人物立绘/'+s+'/'+s+'.png');}
function showRelPortrait(name){var s=relNormName(name);if(!s)return;clearBack();var user=relUserPortrait(name);var img;if(user){img=hudDiyImgTag(user,'referrerpolicy="origin" alt="'+esc(name)+'" style="max-width:100%;max-height:72vh;object-fit:contain" onerror="this.style.display=\'none\';this.insertAdjacentHTML(\'afterend\',\'<div class=empty>图片加载失败</div>\')"');}else{var url=relPortraitUrl(name);var mirror=pkmRepoMirror(url);var mAttr=mirror?(' data-m="'+esc(mirror)+'"'):'';img='<img src="'+esc(url)+'"'+mAttr+' referrerpolicy="origin" alt="'+esc(name)+'" style="max-width:100%;max-height:72vh;object-fit:contain" onerror="if(this.dataset.m){var m=this.dataset.m;this.dataset.m=\'\';this.src=m;}else{this.style.display=\'none\';this.insertAdjacentHTML(\'afterend\',\'<div class=empty>暂无立绘</div>\')}">';}overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(name)+'</div><button class="close" data-close>✕</button></div><div class="modal-body" style="text-align:center;padding:14px">'+img+'</div></div>';overlay.classList.add('open');hudResolvePkidbImages(overlay);}
var PKM_PORTRAITS=null,PKM_PORTRAITS_LOADING=false,PKM_PORTRAITS_CBS=[];
function ensurePortraits(cb){
  if(PKM_PORTRAITS){cb&&cb(PKM_PORTRAITS);return;}
  if(PKM_PORTRAITS_LOADING){cb&&PKM_PORTRAITS_CBS.push(cb);return;}
  PKM_PORTRAITS_LOADING=true;
  function done(set){
    PKM_PORTRAITS=set;PKM_PORTRAITS_LOADING=false;
    var cbs=PKM_PORTRAITS_CBS.slice();PKM_PORTRAITS_CBS=[];
    for(var i=0;i<cbs.length;i++){try{cbs[i](set);}catch(e){}}
    if(cb){try{cb(set);}catch(e){}}
    refreshRelViews();
  }
  hudFetch(PKM_DATA_BASE+'人物立绘/_portraits-manifest.json')
    .then(function(r){return r.ok?r.json():Promise.reject(new Error('HTTP '+r.status));})
    .then(function(j){
      var set=Object.create(null);
      var chars=(j&&j.characters)||[];
      for(var i=0;i<chars.length;i++){var n=chars[i]&&chars[i].name;if(n)set[t2s(String(n).trim())]=true;}
      done(set);
    })
    .catch(function(){done(Object.create(null));});
}
function relNormName(name){
  var t=t2s(String(name==null?'':name).trim());
  t=t.replace(/[（(][^（）()]*[）)]/g,'').trim();
  return t;
}
function relUserMap(){
  try{var m=JSON.parse(WIN.localStorage.getItem('pk_rel_portraits')||'{}');return (m&&typeof m==='object')?m:{};}catch(e){return {};}
}
function relUserPortrait(name){
  var k=relNormName(name);
  if(!k)return '';
  return String(relUserMap()[k]||'');
}
function relSetUserPortrait(name,val){
  var k=relNormName(name);
  if(!k)return;
  var m=relUserMap();
  if(val){m[k]=String(val);}else{delete m[k];}
  try{WIN.localStorage.setItem('pk_rel_portraits',JSON.stringify(m));}catch(e){}
}
function relHasPortrait(name){
  if(relUserPortrait(name))return true;
  if(!PKM_PORTRAITS)return true;
  return !!PKM_PORTRAITS[relNormName(name)];
}
function refreshRelViews(){
  try{var hf=document.querySelector('#home-fold');if(hf){hf.innerHTML=homeFoldHTML();resolveItemImgs(hf);hudResolvePkidbImages(hf);}}catch(e){}
  try{if(pageOverlay&&pageOverlay.classList.contains('open')){var body=pageOverlay.querySelector('.page-body');if(body&&body.querySelector('.rel-item')){body.innerHTML=relHTML();}}}catch(e){}
}
function relSettingsUpload(name){
  var inp=document.getElementById('relset-file');
  if(!inp){
    inp=document.createElement('input');
    inp.type='file';inp.id='relset-file';inp.accept='image/*';inp.style.display='none';
    document.body.appendChild(inp);
    inp.addEventListener('change',function(){relSettingsFileChange(inp);});
  }
  inp.setAttribute('data-relset-name',String(name||''));
  inp.value='';
  try{inp.click();}catch(e){}
}
function relSettingsFileChange(input){
  if(!input.files||!input.files.length)return;
  var name=String(input.getAttribute('data-relset-name')||'');
  var file=input.files[0];
  if(!/^image\//.test(file.type||'')){hudMsg('请选择图片文件');return;}
  if(file.size>8*1024*1024){hudMsg('文件超过 8MB，请压缩后再上传');return;}
  hudDiyAssetStoreBlob(file).then(function(ref){
    relSetUserPortrait(name,ref);
    hudMsg('已为「'+name+'」配图');
    openRelSettings();
    refreshRelViews();
  }).catch(function(e){hudDiagError('rel portrait store',e);hudMsg('图片保存失败：'+String(e&&e.message||e));});
}
function relSettingsUrl(name){
  var cur=relUserPortrait(name);
  var def=/^(https?:\/\/|data:image\/)/i.test(cur)?cur:'';
  var v=WIN.prompt('为「'+name+'」填写图片链接（http/https/data:，留空则清除）:',def);
  if(v===null)return;
  v=String(v||'').trim();
  relSetUserPortrait(name,v);
  openRelSettings();
  refreshRelViews();
}
function relSettingsClear(name){
  relSetUserPortrait(name,'');
  hudMsg('已清除「'+name+'」的配图');
  openRelSettings();
  refreshRelViews();
}
function openRelSettings(){
  var rel=stat_data.人际关系||{};
  var ks=Object.keys(rel);
  if(!ks.length){hudMsg('暂无人际关系角色');return;}
  clearBack();
  var rows=ks.map(function(k){
    var user=relUserPortrait(k);
    var repo=!!(PKM_PORTRAITS&&PKM_PORTRAITS[relNormName(k)]);
    var status=user?'🖼 用户图':(repo?'✅ 有立绘':'— 无图');
    return '<div class="relset-row" data-relset-name="'+esc(k)+'"><span class="relset-name">'+esc(k)+'</span><span class="relset-status">'+status+'</span><span class="relset-btns"><button class="btn-small" data-relset-upload>📁 上传</button><button class="btn-small" data-relset-url>🔗 链接</button>'+(user?'<button class="btn-small" data-relset-clear style="background:rgba(150,50,50,.65)">清除</button>':'')+'</span></div>';
  }).join('');
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">人际关系配图</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="relset-list">'+rows+'</div><div class="dim" style="font-size:.72rem;margin-top:8px">上传本地图或填链接；配图后该角色即可点击查看，并优先显示你配的图。</div></div></div>';
  overlay.classList.add('open');
}
function deleteRel(name){
  name=String(name||'').trim();
  if(!name||!stat_data.人际关系||!stat_data.人际关系[name]){hudMsg('人物不存在');return;}
  var old=stat_data.人际关系[name];
  delete stat_data.人际关系[name];
  hudSend('请删除人际关系中的「'+name+'」条目，并更新状态栏。',function(){stat_data.人际关系[name]=old;},'删除人际关系中的'+name);
  if(overlay)overlay.classList.remove('open');
  render();resizeFrame();
  try{openPage('rel');}catch(e){}
  hudMsg('已删除人物「'+name+'」');
}
function deleteRelAsk(name){
  hudConfirm('删除人物','确定删除「'+name+'」吗？将静默发送指令让 AI 同步删除该条目。',function(){deleteRel(name);});
}
function openRelDelete(){
  var rel=stat_data.人际关系||{};
  var ks=Object.keys(rel);
  if(!ks.length){hudMsg('暂无人际关系人物');return;}
  clearBack();
  var rows=ks.map(function(k){
    return '<div class="relset-row"><span class="relset-name">'+esc(k)+'</span><span class="relset-btns"><button class="btn-small" data-reldel="'+esc(k)+'" style="background:rgba(150,50,50,.65)">删除</button></span></div>';
  }).join('');
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">删除人际关系人物</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="relset-list">'+rows+'</div><div class="dim" style="font-size:.72rem;margin-top:8px">点击删除后，会静默发送指令让 AI 删除对应变量条目。</div></div></div>';
  overlay.classList.add('open');
}
function rivalsHTML(){var r=stat_data.劲敌||{};var entries=Object.entries(r);var comp=companionRowsHTML();if(!entries.length&&!comp)return frameP('劲敌','<div class="empty">尚未遭遇劲敌</div>');var html='';if(comp)html+='<div style="font-size:.76rem;opacity:.72;margin:6px 0 2px">同行</div>'+comp;if(entries.length){if(comp)html+='<div style="font-size:.76rem;opacity:.72;margin:6px 0 2px">劲敌</div>';html+=entries.map(function(kv){return '<div class="nearby-item rival-item"><div class="nearby-info"><div class="nearby-name">'+esc(kv[0])+'</div><div class="nearby-sub">'+esc(kv[1]).split(/[｜|]/).join('<br>')+'</div></div></div>';}).join('');}return frameP('劲敌',html);}
function breedingHTML(){var b=stat_data.繁育||{};return frame('繁育',infoRow('蛋',esc(b.蛋||'无蛋'))+infoRow('剩余步数',num(b.剩余步数,0)+'步')+infoRow('存放',esc(b.存放||'-')));}
function abiLinksHTML(raw){var s=String(raw||'').trim();if(!s||s==='无'||s==='-')return esc(s);return s.split(/[｜|]/).map(function(part){var t=part.trim();if(!t)return '';var m=t.match(/^(原\s*[：:]\s*)?(.*?)(?:([（(]\s*非法\s*[)）]))?$/);var pre=(m&&m[1])||'',core=String((m&&m[2])||'').trim(),tag=(m&&m[3])||'';if(!core||core==='无'||core==='-')return esc(t);return esc(pre)+'<span class="abi-link" data-ability="'+esc(core)+'">'+esc(core)+'</span>'+esc(tag);}).filter(Boolean).join('｜');}function btAbiLink(n){return abiLinksHTML(n);}function btItemLink(n){n=String(n||'').trim();if(!n||n==='无')return esc(n);return '<span class="abi-link" data-item="'+esc(n)+'">'+esc(n)+'</span>';}function btNatureLink(n){n=String(n||'').trim();if(!n||n==='无')return esc(n);return '<span class="abi-link" data-nature="'+esc(n)+'">'+esc(n)+'</span>';}function btMoveLinks(t){return String(t||'').split(/[/\uff0f,，、]/).map(function(x){var n=x.trim();if(!n)return '';return '<span class="abi-link" data-move="'+esc(n)+'">'+esc(n)+'</span>';}).filter(Boolean).join(' | ');}function btCardLine(s){s=String(s||'').trim();if(!s)return '';var m=s.match(/^(招式|技能)\s*[：:]\s*(.*)$/);if(m&&m[2])return '<div class="bt-line bt-move"><span class="bt-k">招式</span>'+btMoveLinks(m[2])+'</div>';var mi=s.match(/^(携带物|携带道具|道具|持有物)\s*[：:]\s*(.+)$/);if(mi&&mi[2])return '<div class="bt-line"><span class="bt-k">道具</span>'+btItemLink(mi[2])+'</div>';var ma=s.match(/^(特性|能力)\s*[：:]\s*(.+)$/);if(ma&&ma[2])return '<div class="bt-line"><span class="bt-k">特性</span>'+btAbiLink(ma[2])+'</div>';var _btl=btTypeLine(s);if(_btl)return _btl;if(s.indexOf('·')>0){var ps=s.split('·').map(function(x){return x.trim();}).filter(Boolean);if(ps.length>=2){var out='<span style="white-space:nowrap"><span class="bt-k">特性</span>'+btAbiLink(ps[0])+'</span>';if(ps.length>=3){if(ps[1]&&ps[1]!=='无')out+=' <span style="white-space:nowrap"><span class="bt-k">性格</span>'+btNatureLink(ps[1])+'</span>';if(ps[2]&&ps[2]!=='无')out+=' <span style="white-space:nowrap"><span class="bt-k">道具</span>'+btItemLink(ps[2])+'</span>';}else{if(ps[1]&&ps[1]!=='无')out+=' <span style="white-space:nowrap"><span class="bt-k">道具</span>'+btItemLink(ps[1])+'</span>';}return '<div class="bt-line bt-ab">'+out+'</div>';}}return '<div class="bt-line">'+esc(s)+'</div>';}function sideOf(k){if(k.indexOf('敌方')>=0)return 'foe';if(k.indexOf('友方')>=0)return 'ally';if(k.indexOf('中立')>=0)return 'neu';return 'self';}function btCard(k,v){var side=sideOf(k),segs=String(v||'').split(/[｜|]/),nm=String(k).replace(/[（(](我方|友方|中立|敌方)[)）]/,'').trim(),tr='',pk=nm,di=nm.indexOf('·');if(di>0){tr=nm.slice(0,di);pk=nm.slice(di+1);}var lv='',hpc=0,hpm=0,rest=[],gd='',types=[],tera='';for(var i=0;i<segs.length;i++){var s=segs[i].trim();if(!s)continue;if(i===0){var lm=s.match(/Lv\.?\s*(\d+)/i);if(lm)lv=lm[1];var hm=s.match(/(\d+)\s*\/\s*(\d+)/);if(hm){hpc=parseInt(hm[1],10);hpm=parseInt(hm[2],10);}var gm=s.match(/([\u2642\u2640])/);if(gm)gd=gm[1];var ts=s.replace(/Lv\.?\s*\d+/i,'').replace(/HP\s*[：:]?\s*\d+\s*\/\s*\d+/gi,'').replace(/\d+\s*\/\s*\d+/,'').replace(/HP\s*[：:]?/gi,'').replace(/[\u2642\u2640]/g,'').trim();var _tsParts=ts.split(/[\s\u00b7\u3001,\uff0c/\uff0f]+/).filter(Boolean),_tl=[];for(var _ti=0;_ti<_tsParts.length;_ti++){var _tp2=btTeraParse(_tsParts[_ti]);if(_tp2&&!_tp2.rest&&!tera){tera=_tp2.type;continue;}_tl.push(_tsParts[_ti]);}if(_tl.length&&btKnownTypes(_tl))types=_tl.map(function(x){return btNormType(x);});else if(!tera){var _tp=btTeraParse(ts);if(_tp){tera=_tp.type;if(_tp.rest){var _rtl=_tp.rest.split(/[\s\u00b7\u3001,\uff0c/\uff0f]+/).filter(Boolean);if(btKnownTypes(_rtl))types=_rtl.map(function(x){return btNormType(x);});}}}continue;}if(s.indexOf('阶级')===0){var bd=s.replace(/^阶级[：:\s]*/,'').trim();if(bd&&bd!=='无')rest.push('<div class="bt-line"><span class="bt-k">阶级</span>'+esc(bd).replace(/([+\-\uff0b\uff0d])(\d)/g,function(a,g,n){var dn=(g==='-'||g==='\uff0d');return '<b class="'+(dn?'st-dn':'st-up')+'">'+(dn?'-':'+')+n+'</b>';})+'</div>');continue;}if(s.indexOf('状态')===0){var stx=s.replace(/^状态[：:\s]*/,'').trim();if(stx&&stx!=='无')rest.push('<div class="bt-line"><span class="bt-k">状态</span>'+stx.split(/[,，、\/\uff0f]/).map(function(x){return statusTag(x.trim());}).join(' ')+'</div>');continue;}if(/^(物攻|物防|特攻|特防|速度)\s*\d/.test(s)){rest.push('<div class="bt-line bt-stats">'+esc(s)+'</div>');continue;}rest.push(btCardLine(s));}var pct=hpm>0?Math.max(0,Math.min(100,hpc/hpm*100)):0;var hc=pct>=50?'hp-high':pct>=20?'hp-mid':'hp-low';var fnt=(hpm>0&&hpc<=0)?'<span class="ailment fnt">圈圈眼</span>':'';var _btTyp='';if(types.length){var _ta=types.map(function(t){return typeLabel(btNormType(t));}).join('|');_btTyp='<span class="bt-types">'+types.map(function(t){return typeWeakChipHTML(t,_ta);}).join('')+'</span>';}var _btTera=tera?teraTagHTML(tera,''):'';var _btGd=gd?'<span class="gender-sym '+(gd==='\u2642'?'m':'f')+'" style="font-size:.72rem;margin-left:3px">'+esc(gd)+'</span>':'';return '<div class="bt-card '+side+'"><div class="bt-head"><span class="bt-pk">'+btNameHTML(pk)+fnt+_btTera+_btTyp+_btGd+'</span>'+(lv?'<span class="bt-lv">Lv.'+esc(lv)+'</span>':'')+'</div>'+(tr?'<div class="bt-tr">'+esc(tr)+'</div>':'')+(hpm>0?'<div class="bt-hp"><div class="hp-bar"><div class="hp-fill '+hc+'" style="width:'+pct+'%"></div></div><span class="bt-hpn">'+hpc+'/'+hpm+'</span></div>':'')+rest.join('')+'</div>';}function btNormType(t){t=String(t||'').trim();var m={'飞':'飞行','超':'超能力','超能':'超能力','地':'地面','岩':'岩石','幽':'幽灵','普':'一般','格':'格斗','妖':'妖精'};return m[t]||t;}function btTypeLine(s){var raw=String(s||'').trim();var gs=(raw.match(/[\u2642\u2640]/g)||[]).join('');s=raw.replace(/[()\uff08\uff09]/g,'').replace(/[\u2642\u2640]/g,'').trim();var parts=s.split(/[\s\u00b7\u3001,\uff0c/\uff0f]+/).filter(Boolean);if(!parts.length)return '';var labels=[],known=TYPE_CHART.map(function(r){return r[0];});for(var i=0;i<parts.length;i++){var w=typeLabel(btNormType(parts[i]));if(known.indexOf(w)<0)return '';labels.push(w);}var all=labels.join('|');return '<div class="bt-line"><span class="bt-types">'+labels.map(function(t){return typeWeakChipHTML(t,all);}).join('')+(gs?'<span class="gender-sym '+(gs==='♂'?'m':'f')+'" style="font-size:.72rem;margin-left:3px">'+esc(gs)+'</span>':'')+'</span></div>';}function btKnownTypes(list){if(!list||!list.length)return false;var known=TYPE_CHART.map(function(r){return r[0];});if(!known.length)return false;for(var i=0;i<list.length;i++){if(known.indexOf(typeLabel(btNormType(list[i])))<0)return false;}return true;}function btQueueName(seg){var s=String(seg||'').replace(/^\u961f\u5217\s*\d+\s*[.\uff0e\u3001]\s*/,'').trim();var lv='';var lm=s.match(/Lv\.?\s*(\d+)/i);if(lm){lv=lm[1];s=s.replace(/Lv\.?\s*\d+/i,'').trim();}var types=[],gd='',tera='';var gm=s.match(/([\u2642\u2640])/);if(gm){gd=gm[1];s=s.replace(/[\u2642\u2640]/g,'').trim();}var m=s.match(/^(.*?)[\uff08(]\s*([^\uff08\uff09()]*?)\s*[)\uff09]\s*$/);if(m){var tl=m[2].split(/[\s\u00b7\u3001,\uff0c/\uff0f]+/).map(function(x){return btNormType(x.trim());}).filter(Boolean);if(btKnownTypes(tl)){s=m[1].trim();types=tl;}else{var _tp=btTeraParse(m[2]);if(_tp&&!_tp.rest){tera=_tp.type;s=m[1].trim();}}}return{name:s,types:types,gender:gd,tera:tera,lv:lv};}function btQueueLine(s){s=String(s||'').trim();if(!s)return '';var m=s.match(/^(招式|技能)\s*[：:]\s*(.*)$/);if(m&&m[2])return '<div class="bt-line bt-move"><span class="bt-k">招式</span>'+btMoveLinks(m[2])+'</div>';var _btl=btTypeLine(s);if(_btl)return _btl;if(s.indexOf('·')>0){var ps=s.split('·').map(function(x){return x.trim();}).filter(Boolean);if(ps.length){var out='<span style="white-space:nowrap"><span class="bt-k">特性</span>'+btAbiLink(ps[0])+'</span>';if(ps.length>=3){if(ps[1]&&ps[1]!=='无')out+=' <span style="white-space:nowrap"><span class="bt-k">性格</span>'+btNatureLink(ps[1])+'</span>';if(ps[2]&&ps[2]!=='无')out+=' <span style="white-space:nowrap"><span class="bt-k">道具</span>'+btItemLink(ps[2])+'</span>';}else if(ps[1]&&ps[1]!=='无'){out+=' <span style="white-space:nowrap"><span class="bt-k">道具</span>'+btItemLink(ps[1])+'</span>';}return '<div class="bt-line bt-ab">'+out+'</div>';}}return '<div class="bt-line">'+esc(s)+'</div>';}function btQueueCard(q){var chips='';if(q.types&&q.types.length){var _btAll=q.types.map(function(t){return typeLabel(btNormType(t));}).filter(Boolean).join('|');chips='<span class="bt-types">'+q.types.map(function(t){return typeWeakChipHTML(t,_btAll);}).join('')+'</span>';}var accent=(q.types&&q.types.length)?typeColor(q.types[0]):'';var lines=(q.parts||[]).map(btQueueLine).filter(Boolean).join('');return '<div class="bt-card bt-q"'+(accent?' style="--bt-accent:'+esc(accent)+'"':'')+'><div class="bt-head"><span class="bt-pk">'+esc(pkmHideNamePrefix(q.name))+(q.tera?teraTagHTML(q.tera,''):'')+chips+(q.gender?'<span class="gender-sym '+(q.gender==='♂'?'m':'f')+'" style="font-size:.72rem;margin-left:3px">'+esc(q.gender)+'</span>':'')+'</span>'+(q.lv?'<span class="bt-lv">Lv.'+esc(q.lv)+'</span>':'')+'</div>'+lines+'</div>';}function btSideHTML(k,v){
  var segs=String(v||'').split(/[｜|]/).map(function(x){return x.trim();}).filter(Boolean);
  var tactic='',cards=[],meta=[],hasActiveMeta=false,cur=null,vigor='',aura='';
  for(var i=0;i<segs.length;i++){
    var s=segs[i];
    if(/^活力\s*[：:]/.test(s)){var _vv=s.replace(/^活力\s*[：:]\s*/,'').trim();vigor=/^(无|-)$/.test(_vv)?'':_vv;continue;}
    if(/^气场\s*[：:]/.test(s)){var _va=s.replace(/^气场\s*[：:]\s*/,'').trim();aura=/^(无|-)$/.test(_va)?'':_va;continue;}
    if(/^战术\s*[：:]/.test(s)){var _vt=s.replace(/^战术\s*[：:]\s*/,'').trim();tactic=/^(无|-)$/.test(_vt)?'':_vt;continue;}
    if(/^队列\s*\d+\s*[.．、]/.test(s)){cur=btQueueName(s);cur.parts=[];cards.push(cur);continue;}
    if(/^(后备|已换下|已?倒下|机制)/.test(s)){if(!/^(已换下|已?倒下)\s*[：:]\s*(无|-)\s*$/.test(s)){meta.push(s);if(!/^(后备|机制)\s*[：:]?\s*(0|无|-)\s*$/.test(s))hasActiveMeta=true;}continue;}
    if(cur)cur.parts.push(s);
  }
  var head='';
  if(vigor){
    var vm=vigor.match(/(\d+)\s*\/\s*(\d+)/),vc=vm?parseInt(vm[1],10):0,vt=vm?parseInt(vm[2],10):0,hearts='';
    if(vt>0){for(var h=0;h<vt;h++)hearts+='<span style="color:'+(h<vc?'#ff7d9c':'rgba(170,204,255,.25)')+'">♥</span>';}
    head+='<div style="font-size:.74rem;line-height:1.7">活力 '+(hearts||'')+' <span style="opacity:.72">'+esc(vigor)+'</span></div>';
  }
  if(aura)head+='<div style="font-size:.74rem;line-height:1.7"><span class="bt-k">气场</span><span style="color:#ffd76e">'+esc(aura)+'</span></div>';
  if(!head&&!tactic&&!cards.length&&!hasActiveMeta)return '';
  var body=head;
  if(tactic)body+='<div class="bt-tactic"><span class="bt-k">战术</span>'+esc(tactic)+'</div>';
  if(cards.length)body+='<div class="bt-grid">'+cards.map(btQueueCard).join('')+'</div>';
  if(meta.length)body+='<div class="bt-meta">'+meta.map(function(m){return '<span>'+esc(m)+'</span>';}).join('')+'</div>';
  if(!body)return '';
  var trn=relNormName(k);
  var trc=trn&&relHasPortrait(trn);
  var trh=trc?'<span class="rel-click" data-rel="'+esc(trn)+'">'+esc(k)+'</span>':esc(k);
  return '<div class="bt-side"><div class="bt-side-h">📋 '+trh+'</div><div class="bt-side-b">'+body+'</div></div>';
}
var PKM_BT_SPEEDS=['1回合','2回合','3回合','快速'];
function btSpeedHTML(){
  var cur=String((stat_data.环境||{}).战斗推进||'1回合').trim();
  if(PKM_BT_SPEEDS.indexOf(cur)<0)cur='1回合';
  var btns=PKM_BT_SPEEDS.map(function(v){
    var on=v===cur;
    return '<button type="button" data-bt-speed="'+esc(v)+'" style="flex:1;padding:4px 0;font-size:.74rem;font-family:inherit;border-radius:5px;border:1px solid '+(on?'var(--pk-blue,#4a8fd4)':'var(--frame)')+';background:'+(on?'rgba(74,143,212,.4)':'rgba(43,74,111,.45)')+';color:var(--text);cursor:pointer">'+esc(v)+'</button>';
  }).join('');
  return '<div style="display:flex;gap:5px;align-items:center;margin-bottom:8px;padding:0 2px"><span style="font-size:.72rem;opacity:.72;white-space:nowrap">战斗推进</span>'+btns+'</div>';
}
function battleHTML(){
  var b=stat_data.战场||{},body='';
  function ln(v){return esc(String(v||'')).split(/[｜|]/).join('<br>');}
  var f=b.场上||{},fk=Object.keys(f).filter(function(k){return btHasText(f[k]);}),sy=b.各方||{},sk=Object.keys(sy);
  if(btHasText(b.规则))body+='<div class="bt-rule">'+ln(b.规则)+'</div>';
  if(btHasText(b.场景))body+='<div class="bt-scene">'+ln(b.场景)+'</div>';
  if(fk.length)body+='<div class="bt-grid">'+fk.map(function(k){return btCard(k,f[k]);}).join('')+'</div>';
  if(sk.length)body+=sk.map(function(k){return btSideHTML(k,sy[k]);}).filter(Boolean).join('');
  if(!body)body='<div class="bt-empty">当前没有正在进行的战斗</div>';
  return '<div class="info-frame battle-frame"><div class="info-inner"><div class="info-title">战场</div><div class="battle-list">'+btSpeedHTML()+body+'</div></div></div>';
}

function ivsHTML(s){if(!s)return '<span class="dim">-</span>';return '<div class="ivs">'+String(s).split(',').map(function(x){return '<span class="iv">'+esc(x.trim())+'</span>';}).join('')+'</div>';}
function movesHTML(s){if(!s)return '<span class="dim">-</span>';return '<div class="moves">'+String(s).split(/[,，/、]/).map(function(x){var p=x.split(':');var name=p[0]||'',type=p[1]||'',cat=p[2]||'';var color=TYPE_COLORS[type]||'#888';return '<div class="move-cell" style="border-color:'+color+';background:'+color+'22;cursor:pointer" data-move="'+esc(name)+'" data-mvtype="'+esc(type)+'" data-mvcat="'+esc(cat)+'"><div class="move-name">'+esc(name)+'</div><div class="move-meta"><span class="move-type" style="background:'+color+'">'+typeIconImg(type)+esc(type)+'</span><span class="move-cat">'+moveCatIcon(cat)+'</span></div></div>';}).join('')+'</div>';}
var moveCache={},moveLoading={},moveBackStack=[],preloadQueue=[],preloadTimer=null;
function pushBack(){try{if(overlay)moveBackStack.push({html:overlay.innerHTML,pkm:curPkm,forms:curPkmForms,form:curPkmForm,shiny:curPkmShiny,ndex:curPkmNdex,lv:pkmLvValue});}catch(e){}}
function popBack(){return (moveBackStack&&moveBackStack.length)?moveBackStack.pop():null;}
function restoreBack(st){
  if(!st||!overlay)return false;
  pkmInfoSeq++;pkmFormSeq++;
  overlay.innerHTML=(typeof st==='string')?st:(st.html||'');
  if(typeof st==='object'){curPkm=st.pkm;curPkmForms=st.forms||[];curPkmForm=st.form||0;curPkmShiny=!!st.shiny;curPkmNdex=st.ndex||0;if(st.lv!=null)pkmLvValue=st.lv;}
  var lv=document.getElementById('pkm-lv');if(lv){lv.setAttribute('data-val',String(Math.round(pkmLvValue)));bindPkmSlider(lv);updatePkmStats();}
  hudResolvePkidbImages(overlay);
  return true;
}
function clearBack(){moveBackStack=[];}
function cleanText(s){
  return String(s||'')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g,'')
    .replace(/<ref[^/>]*\/>/g,'')
    .replace(/\{\{[^}]*\}\}/g,'')
    .replace(/\u005B\u005B(?:[^\u005D|]*\|)?([^\u005D]*)\u005D\u005D/g,'$1')
    .replace(/'{2,}/g,'')
    .replace(/\n+/g,' ')
    .trim();
}
function effectText(move,tpl,param){
  var p=(param||'').split('|');
  var one=p[0].trim();
  switch(tpl){
    case '能力降低':return '令目标的'+one+'降低'+(p[1]?p[1].trim():'1')+'级';
    case '能力提升':return '令使用者的'+one+'提升'+(p[1]?p[1].trim():'1')+'级';
    case '麻痹':return move+'有'+one+'%的几率使目标陷入麻痹状态';
    case '灼伤':return move+'有'+one+'%的几率使目标灼伤';
    case '中毒':return move+'有'+one+'%的几率使目标中毒';
    case '睡眠':return move+'有'+one+'%的几率使目标睡眠';
    case '冰冻':return move+'有'+one+'%的几率使目标冰冻';
    case '混乱':return move+'有'+one+'%的几率使目标混乱';
    case '畏缩':return move+'有'+one+'%的几率使目标畏缩';
    case '反作用力伤害':return one?'使用者受到1/'+one+'的反作用力伤害':'使用者受到反作用力伤害';
    case '解冻':return '解除冰冻';
    case '必中':return '必定命中';
    default:return tpl+(one?'（'+one+'）':'');
  }
}
function renderEffect(s,name){
  var out=[];
  var lines=String(s||'').split('\n');
  for(var i=0;i<lines.length;i++){
    var line=lines[i].trim();
    if(!line)continue;
    line=line.replace(/\{\{\s*HP\s*\}\}/gi,'ＨＰ').replace(/\{\{\s*PP\s*\}\}/gi,'PP').replace(/\{\{\s*(?:a|s|m|tt|game2|game)\s*\|([^}|]+)(?:\|[^}]*)?\}\}/gi,function(all,txt){return txt.trim();});
    var re=/\{\{招式效果\/([^|}\/]+)(?:\|([^}]*))?\}\}/g;
    var lastIdx=0,m,seg='';
    while((m=re.exec(line))!==null){
      seg+=line.slice(lastIdx,m.index);
      seg+=effectText(name,m[1],m[2]||'');
      lastIdx=m.index+m[0].length;
    }
    seg+=line.slice(lastIdx);
    seg=seg.replace(/\{\{[^}]*\}\}/g,'');
    seg=seg.replace(/\u005B\u005B(?:[^\u005D|]*\|)?([^\u005D]*)\u005D\u005D/g,'$1');
    seg=seg.replace(/'{2,}/g,'').trim();
    if(seg)out.push(seg);
  }
  return out.join('\n');
}
function descFromWiki(wt){
  var vals=[];
  var re=/\{\{\s*动画招式\s*\|[^}]*?gen=([^|}\n]+)/g,m;
  while((m=re.exec(wt))!==null){vals.push(m[1].trim());}
  if(!vals.length)return '';
  var counts={},best=vals[0],bestN=0;
  for(var i=0;i<vals.length;i++){
    counts[vals[i]]=(counts[vals[i]]||0)+1;
    if(counts[vals[i]]>bestN){bestN=counts[vals[i]];best=vals[i];}
  }
  return best;
}
function descFromHtml(doc){
  var hs=doc.querySelectorAll('h2');
  for(var i=0;i<hs.length;i++){
    var h=hs[i];
    if(h.textContent.trim().indexOf('招式说明')!==0)continue;
    var wrap=h;
    var p=h.parentElement;
    if(p&&String(p.className||'').indexOf('mw-heading')>=0)wrap=p;
    var node=wrap.nextElementSibling;
    var flavors=[];
    while(node){
      var tag=node.tagName?node.tagName.toLowerCase():'';
      if(tag==='h2')break;
      if(node.querySelector&&node.querySelector('h2'))break;
      if(tag==='table'){
        var cells=node.querySelectorAll('td,th');
        for(var c=0;c<cells.length;c++){
          var t=(cells[c].innerText||cells[c].textContent||'').trim();
          if(t.indexOf('。')>=0&&t.length>=6)flavors.push(t);
        }
      }else{
        var t2=(node.innerText||node.textContent||'').trim();
        if(t2.indexOf('。')>=0&&t2.length>=6)flavors.push(t2);
      }
      node=node.nextElementSibling;
    }
    if(flavors.length){
  var good=[];
  for(var g=0;g<flavors.length;g++){
    if(flavors[g].indexOf('无法使用这个招式')<0)good.push(flavors[g]);
  }
  if(!good.length)good=flavors;
  var counts={},best=good[0],bestN=0;
  for(var k=0;k<good.length;k++){
    counts[good[k]]=(counts[good[k]]||0)+1;
    if(counts[good[k]]>bestN){bestN=counts[good[k]];best=good[k];}
  }
  return best;
}
    return '';
  }
  return '';
}
function effFromHtml(doc){
  function clean(el){
    var c=el.cloneNode(true);
    var sups=c.querySelectorAll?c.querySelectorAll('sup'):[];
    for(var s=0;s<sups.length;s++){try{sups[s].remove();}catch(e){}}
    return (c.innerText||c.textContent||'').replace(/\s+/g,' ').trim();
  }
  var hs=doc.querySelectorAll('h2');
  for(var i=0;i<hs.length;i++){
    var h=hs[i];
    var ht=(h.textContent||'').trim();
    if(ht.indexOf('招式附加效果')!==0 && ht.indexOf('附加效果')!==0)continue;
    var wrap=h;
    var p=h.parentElement;
    if(p&&String(p.className||'').indexOf('mw-heading')>=0)wrap=p;
    var node=wrap.nextElementSibling,parts=[];
    while(node){
      var tag=node.tagName?node.tagName.toLowerCase():'';
      if(tag==='h2')break;
      if(node.querySelector&&node.querySelector('h2'))break;
      if(tag==='table'){
        node.querySelectorAll('tr').forEach(function(tr){
          var cells=[];
          tr.querySelectorAll('th,td').forEach(function(td){cells.push(clean(td));});
          if(cells.length)parts.push(cells.join('：'));
        });
      }else{
        var t=clean(node);
        if(t)parts.push(t);
      }
      node=node.nextElementSibling;
    }
    return parts.join('\n');
  }
  return '';
}
function parseMove(wt,html){
  var d={power:'',acc:'',type:'',cat:'',desc:'',eff:''};
function grab(re){var m=wt.match(re);return m?m[1].trim():'';}
d.power=cleanText(grab(/\|power=([^\n|]+)/));
d.acc=cleanText(grab(/\|accuracy=([^\n|]+)/));
d.type=t2s(cleanText(grab(/\|type=([^\n|]+)/)||grab(/\|属性=([^\n|]+)/)));
d.cat=t2s(cleanText(grab(/\|damagecategory=([^\n|]+)/)||grab(/\|分类=([^\n|]+)/)));
  var name=t2s(grab(/\|name=([^\n|]+)/));
  if(html){
    var doc=new DOMParser().parseFromString(html,'text/html');
    d.desc=descFromHtml(doc);
    d.eff=effFromHtml(doc);
  }
  if(!d.eff){
    var em=wt.match(/==\s*招式附加效果\s*==\n([\s\S]*?)(?=\n==[^=]|$)/);
    if(em)d.eff=renderEffect(em[1],name);
  }
  if(!d.desc)d.desc=descFromWiki(wt);
  d.desc=t2s(d.desc||'');d.eff=t2s(d.eff||'');
  return d;
}
/* ==== GitHub 仓库数据源（特性/招式/道具效果）==== */
var PKM_DATA_REV='r20261211a';
var PKM_DB={abil:null,move:null,item:null,dex:null},PKM_DB_LOADING={abil:false,move:false,item:false,dex:false},PKM_DB_CBS={abil:[],move:[],item:[],dex:[]};
function pkmDbBuildIndex(data,fields){
  var idx={};
  for(var i=0;i<data.length;i++){
    for(var f=0;f<fields.length;f++){
      var v=data[i][fields[f]];
      if(v===undefined||v===null||v==='')continue;
      var k=String(v);if(!idx[k])idx[k]=data[i];
      if(fields[f]==='en'||fields[f]==='jp'){var lk=k.toLowerCase();if(!idx[lk])idx[lk]=data[i];}
      var hw=normItemName(k);if(hw!==k&&!idx[hw])idx[hw]=data[i];
      var nk=normNameKey(k);if(nk&&nk!==hw&&!idx[nk])idx[nk]=data[i];
    }
  }
  return idx;
}
function pkmDexEnFill(data){
  // 图鉴英文名映射：每个编号优先取不含连字符的基础形态，否则取该编号第一个 en（与原硬编码表逻辑一致）
  if(!data||!data.length||!PKM_EN_DEX)return;
  var byNo={};
  for(var i=0;i<data.length;i++){
    var d=data[i];if(!d)continue;
    var en=String(d.en||'').toLowerCase().trim();
    var no=parseInt(d.no,10)||0;
    if(!en||!no)continue;
    if(!byNo[no])byNo[no]=[];
    byNo[no].push(en);
  }
  var ch=false;
  for(var k in byNo){
    var ens=byNo[k],pick='';
    for(var j=0;j<ens.length;j++){if(ens[j].indexOf('-')<0){pick=ens[j];break;}}
    if(!pick)pick=ens[0];
    var n2=parseInt(k,10);
    if(pick&&PKM_EN_DEX[pick]!==n2){PKM_EN_DEX[pick]=n2;ch=true;}
  }
  if(ch){var r={};for(var e in PKM_EN_DEX){r[PKM_EN_DEX[e]]=e;}PKM_DEX_EN=r;}
}
function pkmDbEnsureFields(store,fields){
  if(!store||!store.data||!fields||!fields.length)return;
  var cur=store._fields||[];
  var miss=false;
  for(var i=0;i<fields.length;i++){if(cur.indexOf(fields[i])<0){miss=true;break;}}
  if(!miss)return;
  var merged=cur.slice();
  for(var j=0;j<fields.length;j++){if(merged.indexOf(fields[j])<0)merged.push(fields[j]);}
  store.idx=pkmDbBuildIndex(store.data,merged);
  store._fields=merged;
}
function pkmDbLoad(kind,file,fields,cb){
  var store=PKM_DB[kind];
  if(store){pkmDbEnsureFields(store,fields);if(kind==='dex')pkmDexEnFill(store.data);cb&&cb(store);return;}
  var _c=lsGet('pk_gh_'+kind,null);
  if(_c&&_c.rev===PKM_DATA_REV&&_c.data&&_c.data.length){store={data:_c.data,idx:pkmDbBuildIndex(_c.data,fields),_fields:(fields||[]).slice()};PKM_DB[kind]=store;if(kind==='dex')pkmDexEnFill(store.data);cb&&cb(store);return;}
  if(PKM_DB_LOADING[kind]){cb&&(PKM_DB_CBS[kind]=PKM_DB_CBS[kind]||[]).push(function(st){pkmDbEnsureFields(st,fields);cb(st);});return;}
  PKM_DB_LOADING[kind]=true;
  hudFetch(PKM_DATA_BASE+file)
    .then(function(r){return r.ok?r.json():Promise.reject(new Error('HTTP '+r.status));})
    .then(function(j){
      var data=(j&&j.data)||[];
      var st={data:data,idx:pkmDbBuildIndex(data,fields),_fields:(fields||[]).slice()};
      PKM_DB[kind]=st;PKM_DB_LOADING[kind]=false;if(kind==='dex')pkmDexEnFill(data);
      if(data.length){try{lsSet('pk_gh_'+kind,{rev:PKM_DATA_REV,data:data});}catch(e){}}
      var cbs=PKM_DB_CBS[kind]||[];PKM_DB_CBS[kind]=[];
      for(var i=0;i<cbs.length;i++){try{cbs[i](st);}catch(e){}}
      if(cb)cb(st);
    })
    .catch(function(){
      PKM_DB_LOADING[kind]=false;
      var cbs=PKM_DB_CBS[kind]||[];PKM_DB_CBS[kind]=[];
      for(var i=0;i<cbs.length;i++){try{cbs[i](null);}catch(e){}}
      if(cb)cb(null);
    });
}
function pkmDbLookup(kind,name){
  var store=PKM_DB[kind];if(!store)return null;
  var n=String(name==null?'':name).trim();if(!n)return null;
  if(store.idx[n])return store.idx[n];
  var low=n.toLowerCase();if(store.idx[low])return store.idx[low];
  var hw=normItemName(n);if(hw!==n&&store.idx[hw])return store.idx[hw];
  var nk=normNameKey(n);if(nk&&store.idx[nk])return store.idx[nk];
  return null;
}
function pkmDbLookupPrefix(kind,name){
  var store=PKM_DB[kind];if(!store||!store.data)return null;
  var n=String(name==null?'':name).trim();if(!n)return null;
  var nk=normNameKey(n);
  for(var i=0;i<store.data.length;i++){
    var d=store.data[i];var nm=d&&d.name;
    if(nm==null)continue;
    var p=String(nm).split('(')[0].split('（')[0].trim();
    if(p===n||(nk&&normNameKey(p)===nk))return d;
  }
  return null;
}
function pkmDbLookupAll(kind,no){
  var store=PKM_DB[kind];if(!store||!store.data)return [];
  var n=parseInt(no,10);if(isNaN(n))return [];
  var out=[];
  for(var i=0;i<store.data.length;i++){if(store.data[i].no===n)out.push(store.data[i]);}
  return out;
}
function pkmNoName(no){
  var store=PKM_DB['dex'];if(!store||!store.data)return '';
  var n=parseInt(no,10);if(isNaN(n))return '';
  for(var i=0;i<store.data.length;i++){
    var d=store.data[i];
    if(d.no===n&&d.name){var p=String(d.name).split('(')[0].split('（')[0].trim();if(p)return p;}
  }
  return '';
}
function moveById(id){
  var store=PKM_DB['move'];
  if(store&&store.data){for(var i=0;i<store.data.length;i++){if(store.data[i].id===id)return store.data[i];}}
  return null;
}
function moveNameById(id){var m=moveById(id);return m?m.name||'':'';}
function formRegionOf(nm,en){
  var s=(String(nm||'')+' '+(String(en||'').toLowerCase()));
  if(s.indexOf('阿罗拉')>=0||s.indexOf('阿羅拉')>=0||s.indexOf('-alola')>=0)return 'alola';
  if(s.indexOf('伽勒尔')>=0||s.indexOf('伽勒爾')>=0||s.indexOf('-galar')>=0)return 'galar';
  if(s.indexOf('洗翠')>=0||s.indexOf('-hisui')>=0)return 'hisui';
  if(s.indexOf('帕底亚')>=0||s.indexOf('帕底亞')>=0||s.indexOf('-paldea')>=0)return 'paldea';
  return '';
}
function fetchMove(name,cb){
  if(!name){cb&&cb(null);return;}
  var _diy=diyGet('move',name)||diyGet('move',moveKey(name));
  if(_diy){cb&&cb(_diy);return;}
  if(moveCache[name]&&moveCache[name].type!==undefined){cb&&cb(moveCache[name]);return;}
  var _c=lsGet('pk_mv_'+name,null);if(_c&&_c.type!==undefined){moveCache[name]=_c;cb&&cb(_c);return;}
  pkmDbLoad('move','moves.json',['name','en','jp'],function(store){
    var hit=store&&pkmDbLookup('move',moveKey(name));
    if(hit){
      var d={type:hit.type,cat:hit.cat,power:hit.power,acc:hit.acc,desc:hit.desc,eff:hit.effect};
      moveCache[name]=d;
      if(d.type!==undefined){try{lsSet('pk_mv_'+name,d);}catch(e){}}
      cb&&cb(d);return;
    }
    cb&&cb(null);
  });
}
function preloadMoves(skills){
  if(!skills)return;
  String(skills).split(/[,，/、]/).forEach(function(x){
    var p=x.split(':');
    var name=p[0]||'';
    if(name&&!moveCache[name]&&!moveLoading[name]&&preloadQueue.indexOf(name)<0)preloadQueue.push(name);
  });
  if(!preloadTimer){
    preloadTimer=hudScope.setInterval(function(){
      if(!preloadQueue.length){hudScope.clearInterval(preloadTimer);preloadTimer=null;return;}
      var name=preloadQueue.shift();
      if(name&&!moveCache[name]&&!moveLoading[name])fetchMove(name);
    },300);
  }
}
function showMoveInfo(name,type,cat){
  function rows(d){
    var t=(d&&d.type)?d.type:type;
    var c=(d&&d.cat)?d.cat:cat;
    var out='';
    if(d&&d.power)out+='<div class="row"><span class="k">威力</span><span class="v">'+esc(d.power)+'</span></div>';
    if(d&&d.acc)out+='<div class="row"><span class="k">命中</span><span class="v">'+esc(d.acc)+'</span></div>';
    out+='<div class="row"><span class="k">属性</span><span class="v">'+typeIconImg(t)+esc(t||'-')+'</span></div>';
    out+='<div class="row"><span class="k">分类</span><span class="v">'+esc(c||'-')+'</span></div>';
    if(d&&d.desc)out+='<div class="row block"><span class="k">描述</span><span class="v">'+esc(d.desc).replace(/\n/g,'<br>')+'</span></div>';
    if(d&&d.eff)out+='<div class="row block"><span class="k">详细效果</span><span class="v">'+esc(d.eff).replace(/\n/g,'<br>')+'</span></div>';
    return out;
  }
  subOverlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(name)+'</div><button class="close" data-sub-close>✕</button></div><div class="modal-body" id="move-body">'+rows(null)+(name?'<div class="empty">技能数据加载中...</div>':'')+'</div></div>';
  subOverlay.classList.add('open');
  if(!name)return;
  fetchMove(name,function(d){
    var b=document.querySelector('#move-body');
    if(!b)return;
    b.innerHTML=rows(d)+(d?'':'<div class="empty">技能数据获取失败</div>');
  });
}
var dexCache=null,dexLoading=false,dexCbs=[];
function fetchDex(cb){
  if(dexCache){cb&&cb(dexCache);return;}
  var _d=lsGet('pk_dexlist',null);if(_d&&_d.length){dexCache=_d;cb&&cb(dexCache);return;}
  if(dexLoading){cb&&dexCbs.push(cb);return;}
  dexLoading=true;
  pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
    var data=store&&store.data?store.data:[];
    var list=[],seen={};
    for(var i=0;i<data.length;i++){
      var d=data[i];
      var no=String(d.no||'');
      if(!no)continue;
      var id=('000'+no).slice(-4);
      if(seen[id])continue;
      seen[id]=1;
      list.push({id:id,name:String(d.name||'').trim()});
    }
    dexCache=list;dexLoading=false;
    if(list.length){lsSet('pk_dexlist',list);}
    var cbs=dexCbs;dexCbs=[];
    for(var i=0;i<cbs.length;i++){try{cbs[i](list);}catch(e){}}
    if(cb)cb(list);
  });
}
var PKM_DEX_EN={};
function dexCellSlug(ndex,name){
  var n=parseInt(ndex,10);
  var slug='';
  if(name){
    var hit=pkmDbLookup('dex',name);
    if(hit&&hit.en)slug=String(hit.en).toLowerCase();
    if(!slug&&n>0){
      var forms=pkmDbLookupAll('dex',n);
      if(forms.length>1){
        var fi=pkmFormHintIdx(forms,name);
        if(fi>=0&&forms[fi]&&forms[fi].en)slug=String(forms[fi].en).toLowerCase();
      }
      if(!slug){
        var p=pkmFormParse(name);
        var paSuf=pkmRepoFormSuf(p.form);
        var baseEn=PKM_DEX_EN[n]||'';
        if(paSuf&&baseEn){
          var b0=pkmDefaultFormBase(baseEn)||baseEn;
          slug=(b0.slice(-paSuf.length)===paSuf)?b0:(b0+paSuf);
        }
      }
    }
  }
  if(!slug&&n>0)slug=PKM_DEX_EN[n]||'';
  if(!n||!slug)return '';
  return normGenderSlug(normMegaLetter(fixSlug(normSlug(slug))));
}
function dexCellImgUrl(ndex,name){
  var slug=dexCellSlug(ndex,name);
  if(!slug)return '';
  var full=pkmRepoUrl('static','pokeos',slug,false);
  return PKM_POKEOS_PROXY+encodeURIComponent(full)+'&w='+PKM_POKEOS_W;
}
var dexLazyObs=null;
var dexThumbCache={},dexThumbFetching={};
function dexThumbGet(ndex){
  // 缩略图不再转 base64 存缓存（曾导致 IndexedDB 膨胀、重启爆内存），统一走图片 URL + 浏览器 HTTP 缓存
  return '';
}
function dexThumbSet(ndex,dataUrl){
  // 不再写缩略图缓存
}
function dexThumbFetch(ndex,url){
  // 不再拉取缩略图转 base64
}
function dexLoadImg(img){
  var u=img.getAttribute('data-dexsrc');
  if(!u)return;
  img.removeAttribute('data-dexsrc');
  var fbs=[];
  try{
    var m=u.match(/url=([^&]+)/);
    var raw=m?decodeURIComponent(m[1]):u;
    var sm=raw.match(/\/([^\/]+)\.png$/i);
    var sl=sm?sm[1].toLowerCase():'';
    var bs=sl?spriteMapBase(sl):'';
    if(bs&&bs!==sl){
      var bRaw=pkmRepoUrl('static','pokeos',bs,false);
      fbs.push(PKM_POKEOS_PROXY+encodeURIComponent(bRaw)+'&w='+PKM_POKEOS_W);
    }
    var mir=pkmRepoMirror(raw);
    if(mir)fbs.push(mir);
    if(bs&&bs!==sl){
      var bMir=pkmRepoMirror(pkmRepoUrl('static','pokeos',bs,false));
      if(bMir)fbs.push(bMir);
    }
    if(sl){
      var sd=pkmRepoMirror(pkmRepoUrl('static','showdown',sl,false));
      if(sd)fbs.push(sd);
    }
  }catch(e){}
  var fi=0;
  img.onerror=function(){
    if(fi<fbs.length){this.src=fbs[fi++];return;}
    try{this.style.display='none';}catch(e){}
  };
  img.src=u;
}
function setupDexLazy(){
  var g=document.getElementById('pokedex-grid');
  if(!g)return;
  if(dexLazyObs){try{dexLazyObs.disconnect();}catch(e){}dexLazyObs=null;}
  var imgs=g.querySelectorAll('img[data-dexsrc]');
  if(!imgs.length)return;
  var Obs=WIN.IntersectionObserver||(typeof IntersectionObserver!=='undefined'?IntersectionObserver:null);
  if(!Obs){
    for(var i=0;i<imgs.length;i++)dexLoadImg(imgs[i]);
    return;
  }
  var obs=new Obs(function(entries){
    for(var i=0;i<entries.length;i++){
      var en=entries[i];
      if(en.isIntersecting){dexLoadImg(en.target);obs.unobserve(en.target);}
    }
  },{root:g,rootMargin:'400px'});
  hudScope.observe(obs);
  dexLazyObs=obs;
  for(var j=0;j<imgs.length;j++)obs.observe(imgs[j]);
}
function clearDexGrid(){
  if(dexLazyObs){try{dexLazyObs.disconnect();}catch(e){}dexLazyObs=null;}
  var g=document.getElementById('pokedex-grid');
  if(!g)return;
  var imgs=g.querySelectorAll('img');
  for(var i=0;i<imgs.length;i++){
    var im=imgs[i];
    try{im.removeAttribute('src');im.removeAttribute('srcset');im.removeAttribute('data-dexsrc');}catch(e){}
  }
  g.innerHTML='';
}
function dexThumbsEnabled(){try{return localStorage.getItem('pk_dex_thumbs')!=='0';}catch(e){return true;}}
function dexThumbsToggle(){
  var now=!dexThumbsEnabled();
  try{localStorage.setItem('pk_dex_thumbs',now?'1':'0');}catch(e){}
  var b=pageOverlay.querySelector('[data-dex-thumb]');
  if(b)b.textContent=now?'🖼️ 缩略图':'📃 仅列表';
  renderDexRegion();
  dexSearch();
}
function renderDexGrid(list,cSet,sSet,owned){
  var g=document.getElementById('pokedex-grid');
  if(!g)return;
  g.classList.toggle('list-only',!dexThumbsEnabled());
  var t=document.getElementById('dex-total');
  if(!list){g.innerHTML='<div class="empty">图鉴数据加载失败</div>';if(t)t.textContent='—';return;}
  if(t)t.textContent=list.length;
  var showThumbs=dexThumbsEnabled();
  var html='';
  list.forEach(function(p){
    var id=p.id||'',ndex=p.ndex||id,name=p.name||'';
var bn=name.split('（')[0].split('(')[0].trim();
var caught=devUnlocked()||hitSpecies(owned,bn);
var seen=!caught&&hitSpecies(sSet,bn);
var known=caught||seen;
var cls=caught?'caught':(seen?'seen':'unknown');
var label=known?bn:'？？？';
var attr=known?' data-name="'+esc(name)+'"':' data-noclick="1"';
var imgHtml='';
if(showThumbs){var img=dexCellImgUrl(ndex,name);if(img){var sil=(label==='？？？')?' style="filter:brightness(0) opacity(.45) !important"':'';imgHtml='<span class="dex-img"><img decoding="async" data-dexsrc="'+esc(img)+'" referrerpolicy="origin" alt=""'+sil+'></span>';}}
html+='<div class="dex-cell '+cls+'" data-id="'+esc(ndex)+'" data-rdex="'+esc(id)+'"'+attr+'><span class="dex-no">#'+esc(id)+'</span>'+imgHtml+'<span class="dex-name">'+esc(label)+'</span></div>';
  });
  g.innerHTML=html;
  setupDexLazy();
}
var dexTimer=null;
function dexApplyFilter(){
  var q=document.getElementById('dex-search-input');
  var v=q?q.value.trim():'';
  var cells=document.querySelectorAll('#pokedex-grid .dex-cell');
  for(var i=0;i<cells.length;i++){
    var c=cells[i];
    var okF=(dexFilter==='all')||c.classList.contains(dexFilter);
    var okS=true;
    if(v){
      var nm=c.getAttribute('data-name')||'';
      var id=c.getAttribute('data-id')||'';
      var rd=c.getAttribute('data-rdex')||'';
      okS=!!(nm&&(nm.indexOf(v)>=0||id.indexOf(v)>=0||rd.indexOf(v)>=0));
    }
    c.style.display=(okF&&okS)?'':'none';
  }
}
function dexSearch(){
  hudScope.clearTimeout(dexTimer);
  dexTimer=hudScope.setTimeout(dexApplyFilter,150);
}
var REGIONAL_DEX={};
var regionalDexPromise=null;
function ensureRegionalDex(){
  if(regionalDexPromise)return regionalDexPromise;
  regionalDexPromise=hudFetch(PKM_DATA_BASE+'regional-dex.json').then(function(r){return r.ok?r.json():null;}).then(function(j){
    if(!j||typeof j!=='object'){regionalDexPromise=null;return regionalDexCache;}
    for(var k in j){if(Array.isArray(j[k])&&j[k].length){regionalDexCache[k]=j[k];REGIONAL_DEX[k]=1;}}
    try{pkmHudRenderCurrent();}catch(e){}
    return regionalDexCache;
  }).catch(function(){regionalDexPromise=null;return regionalDexCache;});
  return regionalDexPromise;
}
var LOC_REGION={};
function regionFromLocation(loc){
  var s=t2s(String(loc||'').trim());
  if(!s)return '';
  if(LOC_REGION[s])return LOC_REGION[s];
  
  var head=String(s).split(/[-－—|｜]/)[0];
  if(head){head=head.trim();}
  if(head&&head!==s){
    if(LOC_REGION[head])return LOC_REGION[head];
    var hh=t2s(head);
    for(var k0 in LOC_REGION){if(t2s(k0)===hh)return LOC_REGION[k0];}
  }
  var sfx=['地区','地方','市','镇','岛','村','町','山','冻土','原野','湿地','海岸','山麓','洞窟','遗迹','森林','道路'];
  var key=s;
  for(var i=0;i<sfx.length;i++){
    if(key.length>sfx[i].length&&key.slice(-sfx[i].length)===sfx[i]){key=key.slice(0,-sfx[i].length);break;}
  }
  for(var k in LOC_REGION){var kk=t2s(k);if(kk===key)return LOC_REGION[k];}
  for(var k2 in LOC_REGION){if(s.indexOf(k2)>=0)return LOC_REGION[k2];}
  return '';
}
var dexFilter='all';
var dexRegion='全国';
var dexRegionCache={};
var regionalDexCache={};
function fetchRegionalDex(region,cb){
  if(!REGIONAL_DEX[region]){cb&&cb(null);return;}
  if(regionalDexCache[region]){cb&&cb(regionalDexCache[region]);return;}
  ensureRegionalDex().then(function(){var list=regionalDexCache[region];cb&&cb(list&&list.length?list:null);});
}
function loadDexList(region,cb){
  if(region==='全国'){
    if(dexCache){cb&&cb(dexCache);return;}
    fetchDex(cb);return;
  }
  var cached=dexRegionCache[region]||lsGet('pk_dexlist4_'+region,null);
if(cached&&cached.length){dexRegionCache[region]=cached;cb&&cb(cached);return;}
fetchRegionalDex(region,function(list){
  if(list&&list.length){dexRegionCache[region]=list;lsSet('pk_dexlist4_'+region,list);}
  cb&&cb(list);
});
}
function dexRegionTabsHTML(){
  var regs=['全国'].concat(Object.keys(REGIONAL_DEX));
  return '<div class="dex-tabs-scroll"><div class="dex-tabs-grid">'+regs.map(function(r){return '<button class="badge-tab'+(dexRegion===r?' active':'')+'" data-dexregion="'+esc(r)+'">'+esc(r)+'</button>';}).join('')+'</div></div>';
}
function dexCountHTML(list,owned,sSet){
  if(!list)return '<div class="dex-count">加载失败</div>';
  var caught=0,seenC=0;
  list.forEach(function(p){
    var bn=p.name.split('（')[0].split('(')[0].trim();
    if(devUnlocked()||hitSpecies(owned,bn))caught++;
    else if(hitSpecies(sSet,bn))seenC++;
  });
  if(devUnlocked())return '<div class="dex-count">✨ 已解锁全部图鉴 · 总数 '+list.length+'</div>';
  return '<div class="dex-count">捕捉 '+caught+' · 见过 '+seenC+' · 总数 '+list.length+'</div>';
}
function renderDexRegion(){
  var owned=ownedSpecies(),sSet=loadSeen();
  var c=document.getElementById('dex-count');
  if(c)c.innerHTML='<div class="dex-count">加载中…</div>';
  var reqRegion=dexRegion;
  function go(list){
    if(reqRegion!==dexRegion)return;
    renderDexGrid(list,null,sSet,owned);
    var c2=document.getElementById('dex-count');
    if(c2)c2.innerHTML=dexCountHTML(list,owned,sSet);
    dexApplyFilter();
  }
  loadDexList(reqRegion,function(list){
    if(reqRegion!==dexRegion)return;
    if(!list||PKM_DB['dex']){go(list);return;}
    pkmDbLoad('dex','dex-list.json',['en','name'],function(){go(list);});
  });
}
function dexFilterHTML(){
  var opts=[['all','全部'],['caught','已捕捉'],['seen','已见过'],['unknown','未见过']];
  return '<div class="dex-filter-bar">'+opts.map(function(o){return '<button class="dex-filter-btn'+(dexFilter===o[0]?' active':'')+'" data-dexfilter="'+o[0]+'" data-f="'+o[0]+'">'+o[1]+'</button>';}).join('')+'</div>';
}
function pokedexHTML(){
  var on=dexThumbsEnabled();
  var toggle='<button class="dex-thumb-btn" data-dex-thumb>'+(on?'🖼️ 缩略图':'📃 仅列表')+'</button>';
  var gridCls='pokedex'+(on?'':' list-only');
  var html=frame('图鉴 '+toggle,dexRegionTabsHTML()+'<div class="dex-search"><input id="dex-search-input" placeholder="搜索宝可梦名或编号" autocomplete="off"></div>'+dexFilterHTML()+'<div id="dex-count"><div class="dex-count">加载中…</div></div><div class="'+gridCls+'" id="pokedex-grid"><div class="empty">图鉴加载中...</div></div>');
  hudScope.setTimeout(function(){renderDexRegion();},0);
  return html;
}
var pkmCache={},pkmLoading={};
function parsePkmn(wt){
  var d={name:'',enname:'',species:'',ndex:'',egg1:'',egg2:'',catchrate:'',forms:[]};
  var m=wt.match(/\{\{\s*[^{}\n]*信息框[\s\S]*?\n\}\}/);
  if(!m)return d;
  var box=m[0];
  function g(key){var r=box.match(new RegExp('\\|'+key+'=([^|\\n]+)'));return r?r[1].trim():'';}
  function g0(key){var r=box.match(new RegExp('\\|'+key+'=([^\\n]*)'));return r?r[1].trim():null;}
  var bms=[];
var bmre=/\{\{\s*种族值\s*[\s\S]*?\n\}\}/g;
var bmm;
while((bmm=bmre.exec(wt))!==null){bms.push(bmm[0]);}
function gs2(key,src){var r=src?src.match(new RegExp('\\|'+key+'=([0-9]+)')):null;return r?r[1]:'';}
function statsOf(src){return {hp:gs2('HP',src),atk:gs2('攻击',src),def:gs2('防御',src),spa:gs2('特攻',src),spd:gs2('特防',src),spe:gs2('速度',src)};}
var bs=bms.length?statsOf(bms[0]):{hp:'',atk:'',def:'',spa:'',spd:'',spe:''};
  d.name=g('name');d.enname=g('enname');d.species=g('species');
  d.ndex=g('ndex');
  d.egg1=g('egggroup1');d.egg2=g('egggroup2');
  d.catchrate=g('catchrate');
  d.forms.push({name:t2s(d.name),label:'普通',region:'',type1:t2s(g('type1')),type2:t2s(g('type2')),ability1:t2s(g('ability1')),ability2:t2s(g('ability2')),abilityd:t2s(g('abilityd')),height:g('height'),weight:g('weight'),stats:bs});
  var n=2;
  while(true){
    var t1=g('type1-'+n);
    var nm=g('form'+n)||'';
    if(!t1&&!nm)break;
    var region='';
    if(nm.indexOf('阿罗拉')>=0||nm.indexOf('阿羅拉')>=0)region='alola';
    else if(nm.indexOf('伽勒尔')>=0||nm.indexOf('伽勒爾')>=0)region='galar';
    else if(nm.indexOf('洗翠')>=0)region='hisui';
    else if(nm.indexOf('帕底亚')>=0||nm.indexOf('帕底亞')>=0)region='paldea';
    var lb=region==='alola'?'阿罗拉的样子':region==='galar'?'伽勒尔的样子':region==='hisui'?'洗翠的样子':region==='paldea'?'帕底亚的样子':nm||('形态'+n);
    var t1v=g0('type1-'+n);if(t1v===null)t1v=g('type1');
    var t2v=g0('type2-'+n);if(t2v===null)t2v=g('type2');
    var a1v=g0('ability1-'+n);if(a1v===null)a1v=g('ability1');
    d.forms.push({name:t2s(nm),label:lb,region:region,type1:t2s(t1v),type2:t2s(t2v),ability1:t2s(a1v),ability2:t2s(g('ability2-'+n)),abilityd:t2s(g('abilityd'+n)),height:g('height'+n)||g('height'),weight:g('weight'+n)||g('weight'),stats:bms[n-1]?statsOf(bms[n-1]):bs});
    n++;
  }
  return d;
}
function genFileOf(no){
  var n=parseInt(no,10);
  if(n>=1&&n<=151)return 'gen-01.json';
  if(n>=152&&n<=251)return 'gen-02.json';
  if(n>=252&&n<=386)return 'gen-03.json';
  if(n>=387&&n<=493)return 'gen-04.json';
  if(n>=494&&n<=649)return 'gen-05.json';
  if(n>=650&&n<=721)return 'gen-06.json';
  if(n>=722&&n<=809)return 'gen-07.json';
  if(n>=810&&n<=905)return 'gen-08.json';
  if(n>=906&&n<=1025)return 'gen-09.json';
  return 'gen-10.json';
}
function genToPkmAll(entries,baseEn,no){
  var arr=entries||[];
  if(!arr.length)return null;
  var base=null;
  for(var i=0;i<arr.length;i++){if(String(arr[i].en||'').toLowerCase()===baseEn){base=arr[i];break;}}
  if(!base)base=arr[0];
  var ab=base.abilities||[],eg=base.eggGroups||[];
  var d={name:base.name||'',enname:baseEn||String(base.en||'').toLowerCase(),species:base.species||'',
    ndex:(base.no!=null?String(base.no):String(no||'')),
    jp:base.jp||'',gen:base.gen||'',color:base.color||'',
    genderRatio:(base.genderRatio!=null?base.genderRatio:-1),
    hatchSteps:(base.hatchSteps!=null?base.hatchSteps:''),
    baseFriendship:(base.baseFriendship!=null?base.baseFriendship:''),
    evolveChainId:(base.evolveChainId!=null?base.evolveChainId:''),
    desc:base.desc||'',
    egg1:eg[0]||'',egg2:eg[1]||'',catchrate:(base.catchRate!=null?String(base.catchRate):''),
    forms:[]};
  for(var j=0;j<arr.length;j++){
    var g=arr[j];
    var isBase=(g===base);
    var region=formRegionOf(g.name,g.en);
    var ab2=g.abilities||[],ty2=g.types||[],st2=g.stats||{};
    d.forms.push({name:g.name||'',en:g.en||'',label:isBase?'普通':(g.name||''),region:region,base:isBase?1:0,
      suffix:g.suffix||'',
      species:g.species||base.species||'',
      desc:g.desc||'',
      type1:ty2[0]||'',type2:ty2[1]||'',
      ability1:ab2[0]||'',ability2:ab2[1]||'',abilityd:ab2[2]||'',
      height:(g.height!=null?String(g.height):''),weight:(g.weight!=null?String(g.weight):''),
      stats:{hp:(st2.hp!=null?String(st2.hp):''),atk:(st2.atk!=null?String(st2.atk):''),def:(st2.def!=null?String(st2.def):''),spa:(st2.spa!=null?String(st2.spa):''),spd:(st2.spd!=null?String(st2.spd):''),spe:(st2.spe!=null?String(st2.spe):'')}});
  }
  return d;
}
var PKM_PM_VER=2;/* 详情缓存结构版本：2 起 forms[] 带 species */
function fetchPokemon(name,ndex,cb){
  if(typeof ndex==='function'){cb=ndex;ndex=0;}
  if(!name){cb&&cb(null);return;}
  var key=name;
  if(pkmCache[key]){cb&&cb(pkmCache[key]);return;}
  var _c2=lsGet('pk_pm_'+key,null);if(_c2&&_c2.pkmv===PKM_PM_VER){pkmCache[key]=_c2;cb&&cb(pkmCache[key]);return;}
  if(pkmLoading[key]){pkmLoading[key].push(cb);return;}
  pkmLoading[key]=[];
  if(cb)pkmLoading[key].push(cb);
  function done(d){
    pkmCache[key]=d||null;
    if(d){d.pkmv=PKM_PM_VER;lsSet('pk_pm_'+key,d);}
    var cbs=pkmLoading[key]||[];
    pkmLoading[key]=null;
    for(var i=0;i<cbs.length;i++){try{cbs[i](d);}catch(e){}}
  }
  function localLookup(){
    var b=pkmFormParse(key).base;
    var no=parseInt(ndex,10)||0;
    var baseEn=(no&&PKM_DEX_EN[no])?PKM_DEX_EN[no]:'';
    if(!b&&!baseEn){done(null);return;}
    pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
      var hit=store&&pkmDbLookup('dex',b);
      if(!hit&&baseEn)hit=store&&pkmDbLookup('dex',baseEn);
      if(!hit&&store)hit=pkmDbLookupPrefix('dex',b);
      var dexNo=(hit&&hit.no!=null)?(parseInt(hit.no,10)||0):no;
      if(!dexNo){done(null);return;}
      if(!baseEn)baseEn=(PKM_DEX_EN[dexNo]||'');
      var gf=genFileOf(dexNo);
      pkmDbLoad('pkm_'+gf,'pokemon/'+gf,['en','name','no'],function(gstore){
        var entries=gstore?pkmDbLookupAll('pkm_'+gf,dexNo):[];
        var d=entries.length?genToPkmAll(entries,baseEn,dexNo):null;
        if(d&&d.forms&&d.forms.length){done(d);}else{done(null);}
      });
    });
  }
  localLookup();
}
var curPkm=null,curPkmForm=0,curPkmForms=[],curPkmShiny=false,curPkmNdex=0,pkmInfoSeq=0,pkmFormSeq=0;
var FORM_CRY_MAP={},formCryPromise=null;
function ensureFormCryMap(){
  if(formCryPromise)return formCryPromise;
  formCryPromise=hudFetch(PKM_DATA_BASE+'form-cry-map.json')
    .then(function(r){return r.ok?r.json():null;})
    .then(function(j){
      if(!j||typeof j!=='object'||Array.isArray(j)){formCryPromise=null;return FORM_CRY_MAP;}
      for(var k in j){if(j[k])FORM_CRY_MAP[String(k).toLowerCase()]=j[k];}
      if(curPkm&&typeof renderPkmForm==='function'){try{renderPkmForm(curPkmForm);}catch(e){}}
      return FORM_CRY_MAP;
    })
    .catch(function(){formCryPromise=null;return FORM_CRY_MAP;});
  return formCryPromise;
}
function pkmCryId(f,d){
  var nd=parseInt(d&&d.ndex,10)||0;
  if(f&&f.en){var fid=FORM_CRY_MAP[String(f.en).toLowerCase()];if(fid)return fid;}
  return nd;
}
function pkmPreviewFallback(el,shiny){
  var cur=String(el.getAttribute('src')||'');
  if(!cur){el.style.display='none';return;}
  var sh=(shiny===undefined)?curPkmShiny:!!shiny;
  if(!el._pkmFbList){
    var list=[],seen={};
    seen[cur]=1;
    function pushU(u){
      if(u&&!seen[u]){seen[u]=1;list.push(u);}
      var mu=pkmRepoMirror(u);
      if(mu&&!seen[mu]){seen[mu]=1;list.push(mu);}
    }
    var m0=pkmRepoMirror(cur);
    if(m0&&!seen[m0]){seen[m0]=1;list.push(m0);}
    var sm=cur.match(/\/([^\/]+)\.png$/i);
    var curSlug=sm?sm[1].toLowerCase():'';
    var bs=curSlug?spriteMapBase(curSlug):'';
    if(bs&&bs!==curSlug){pushU(pkmRepoFirst(pkmRepoUrl('static','pokeos',bs,sh)));}
    if(curSlug){pushU(pkmRepoFirst(pkmRepoUrl('static','showdown',curSlug,sh)));}
    if(curPkm&&curPkm.enname){
      var _en=normGenderSlug(normMegaLetter(fixSlug(normSlug(String(curPkm.enname).toLowerCase()))));
      if(_en){
        pushU(pkmRepoFirst(pkmRepoUrl('static','pokeos',_en,sh)));
        var _eb=spriteMapBase(_en);
        if(_eb&&_eb!==_en)pushU(pkmRepoFirst(pkmRepoUrl('static','pokeos',_eb,sh)));
      }
    }
    el._pkmFbList=list;
    el._pkmFbIdx=0;
  }
  if(el._pkmFbIdx<el._pkmFbList.length){el.src=el._pkmFbList[el._pkmFbIdx++];return;}
  el.style.display='none';
}
var pkmLvValue=50;
function bindPkmSlider(el){
  if(!el)return;
  var min=0,max=100;
  pkmLvValue=parseFloat(el.getAttribute('data-val'))||50;
  el._pkmFill=el.querySelector('.pkm-fill');
  el._pkmThumb=el.querySelector('.pkm-thumb');
  function paint(){
    var pct=Math.max(0,Math.min(100,(pkmLvValue-min)/(max-min)*100));
    if(el._pkmFill)el._pkmFill.style.width=pct+'%';
    if(el._pkmThumb)el._pkmThumb.style.left='calc('+pct+'% - 9px)';
  }
  el._pkmPaint=paint;
  function setFromClientX(cx,rect){
    if(!rect||rect.width<=0)return;
    var pct=Math.max(0,Math.min(1,(cx-rect.left)/rect.width));
    var v=min+pct*(max-min);
    if(v!==pkmLvValue){pkmLvValue=v;el.setAttribute('data-val',String(Math.round(v)));pkmScheduleRender();}
  }
  paint();
  el._pkmDrag=false;el._pkmRect=null;
  el.addEventListener('pointerdown',function(e){el._pkmDrag=true;el._pkmRect=el.getBoundingClientRect();try{el.setPointerCapture(e.pointerId);}catch(err){}setFromClientX(e.clientX,el._pkmRect);e.preventDefault();});
  el.addEventListener('pointermove',function(e){if(el._pkmDrag)setFromClientX(e.clientX,el._pkmRect);});
  el.addEventListener('pointerup',function(){el._pkmDrag=false;el._pkmRect=null;});
  el.addEventListener('pointercancel',function(){el._pkmDrag=false;el._pkmRect=null;});
}
var pkmStatsRaf=0;
function pkmScheduleRender(){
  if(pkmStatsRaf)return;
  pkmStatsRaf=requestAnimationFrame(function(){
    pkmStatsRaf=0;
    var sl=document.getElementById('pkm-lv');
    if(sl&&sl._pkmPaint)sl._pkmPaint();
    updatePkmStatsNow();
  });
}
function updatePkmStats(){
  pkmScheduleRender();
}
function updatePkmStatsNow(){
  var d=curPkm;if(!d)return;
  var list=curPkmForms&&curPkmForms.length?curPkmForms:d.forms;
  var f=list[curPkmForm]||list[0]||{};
  if(!f||!f.stats)return;
  var lvEl=document.getElementById('pkm-lv');
  var stEl=document.getElementById('pkm-stats');
  var numEl=document.getElementById('pkm-lv-num');
  if(!lvEl||!stEl)return;
  var lv=Math.round(pkmLvValue)||0;
  if(numEl)numEl.textContent=lv+'级';
  var isShed=(curPkmNdex===292)||(f.name&&f.name.indexOf('脱壳忍者')>=0)||(d.name&&d.name.indexOf('脱壳忍者')>=0);
  function range(b,isHp){
    var bb=parseInt(b,10);if(isNaN(bb))return '—~—';
    var mn=Math.floor((2*bb)*lv/100)+(isHp?lv+10:5);
    var mx=Math.floor((2*bb+31+63)*lv/100)+(isHp?lv+10:5);
    if(!isHp){mn=Math.floor(mn*0.9);mx=Math.floor(mx*1.1);}
    return mn+'~'+mx;
  }
  var rows=[['HP',f.stats.hp,1],['物攻',f.stats.atk,0],['物防',f.stats.def,0],['特攻',f.stats.spa,0],['特防',f.stats.spd,0],['速度',f.stats.spe,0]];
  var key=curPkmNdex+'|'+curPkmForm;
  if(stEl.getAttribute('data-stats-key')!==key){
    var h='',total=0;
    for(var i=0;i<rows.length;i++){
      var b=parseInt(rows[i][1],10);
      if(isNaN(b))continue;
      total+=b;
      h+='<div style="display:flex;justify-content:space-between;gap:8px"><span>'+rows[i][0]+' '+b+'</span><span data-st="'+i+'"></span></div>';
    }
    h+='<div style="margin-top:4px;font-weight:800"><span>总和 '+total+'</span></div>';
    stEl.innerHTML=h;
    stEl.setAttribute('data-stats-key',key);
  }
  for(var j=0;j<rows.length;j++){
    var cell=stEl.querySelector('[data-st="'+j+'"]');
    if(!cell)continue;
    var bb=parseInt(rows[j][1],10);
    if(isNaN(bb)){cell.textContent='—~—';continue;}
    cell.textContent=(j===0&&isShed)?'1':range(bb,rows[j][2]);
  }
}
function renderPkmForm(idx){
  var d=curPkm;if(!d)return;
  if(!document.getElementById('pkm-body')||(overlay&&overlay.classList&&!overlay.classList.contains('open')))return;
  curPkmForm=idx;
  pkmFormSeq++;
  var list=curPkmForms&&curPkmForms.length?curPkmForms:d.forms;
  var f=list[idx]||list[0]||{};
  var btns=document.querySelectorAll('#pkm-formbar .pkm-form-btn');
  for(var i=0;i<btns.length;i++){btns[i].classList.toggle('active',i===idx);}
  var _hd=overlay?overlay.querySelector('.modal-head .modal-name'):null;
  if(_hd)_hd.textContent=(f&&f.name)||(d&&d.name)||'';
  var big=document.getElementById('pkm-big');
if(big){
  var url=pickHomeImg(idx,curPkmShiny);
  var tag='<span class="pkm-shiny-tag'+(curPkmShiny?'':' off')+'">'+(curPkmShiny?'✦ 闪光':'普通')+'</span>';
  big.innerHTML=url?('<img class="pkm-big-img" src="'+url+'" referrerpolicy="origin">'+tag):'<div class="dim">图片加载中…</div>';
  var imgEl=big.querySelector('img.pkm-big-img');
  var _sh=curPkmShiny;
  if(imgEl){imgEl.addEventListener('error',function(){pkmPreviewFallback(imgEl,_sh);});}
}
  var b=document.getElementById('pkm-body');
  if(b){
    var out='';
    var _fdesc=(f&&f.desc)?f.desc:(d&&d.desc);
    if(_fdesc)out+='<div class="row block"><span class="k">介绍</span><span class="v">'+esc(_fdesc).replace(/\n/g,'<br>')+'</span></div>';
    var _fsp=(f&&f.species)||d.species;
    if(_fsp)out+='<div class="row"><span class="k">分类</span><span class="v">'+esc(_fsp)+'</span></div>';
    var types='';
    if(f.type1)types+=typeChipHTML(f.type1);
    if(f.type2)types+=typeChipHTML(f.type2);
    if(types)out+='<div class="row"><span class="k">属性</span><div class="types">'+types+'</div></div>';
    var abis=[];
    if(f.ability1)abis.push(f.ability1);
    if(f.ability2)abis.push(f.ability2);
    if(abis.length||f.abilityd){
      var abi='';
      for(var ai=0;ai<abis.length;ai++){abi+='<span class="abi-link" data-ability="'+esc(abis[ai])+'">'+esc(abis[ai])+'</span> ';}
      if(f.abilityd)abi+='<span class="dim">隐藏:</span><span class="abi-link" data-ability="'+esc(f.abilityd)+'">'+esc(f.abilityd)+'</span>';
      out+='<div class="row"><span class="k">特性</span><span class="v">'+abi+'</span></div>';
    }
    if(f.stats&&(f.stats.hp||f.stats.atk||f.stats.def||f.stats.spa||f.stats.spd||f.stats.spe)){out+='<div class="row block"><span class="k">种族值</span><span class="v" style="width:100%"><div style="display:flex;align-items:center;gap:8px;margin:2px 0"><span class="dim" style="font-size:.72rem">等级</span><div id="pkm-lv" data-val="50" style="flex:1;position:relative;height:24px;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer"><div class="pkm-rail" style="position:absolute;left:0;right:0;top:50%;height:4px;margin-top:-2px;background:rgba(0,0,0,.72);border-radius:999px;box-shadow:inset 0 1px 2px rgba(0,0,0,.6)"></div><div class="pkm-fill" style="position:absolute;left:0;top:50%;height:4px;margin-top:-2px;width:50%;background:linear-gradient(180deg,#7cc4f8,#4a9dd8);border-radius:999px"></div><div class="pkm-thumb" style="position:absolute;top:50%;left:calc(50% - 9px);width:18px;height:18px;margin-top:-9px;background:#fff;border:2px solid #7cc4f8;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.5)"></div></div><span id="pkm-lv-num" style="font-size:.8rem;font-weight:800">50级</span></div><div id="pkm-stats" style="font-size:.82rem;line-height:1.6"></div></span></div>';}
    if(d.ndex)out+='<div class="row"><span class="k">全国图鉴</span><span class="v">#'+esc(d.ndex)+'</span></div>';
    var nd=pkmCryId(f,d);
    if(nd>0)out+='<div class="row"><span class="k">叫声</span><span class="v"><button class="btn-small" data-cry="'+nd+'">🔊 播放</button></span></div>';
    if(f.height)out+='<div class="row"><span class="k">身高</span><span class="v">'+esc(f.height)+' m</span></div>';
    if(f.weight)out+='<div class="row"><span class="k">体重</span><span class="v">'+esc(f.weight)+' kg</span></div>';
    if(d.egg1||d.egg2)out+='<div class="row"><span class="k">蛋组</span><span class="v">'+esc(d.egg1)+(d.egg2?' / '+esc(d.egg2):'')+'</span></div>';
    if(d.catchrate){
      var rate=parseInt(d.catchrate,10);
      var ratePct=(!isNaN(rate)&&rate>0)?(rate/7.65).toFixed(1)+'%':'—';
      out+='<div class="row"><span class="k">捕获率</span><span class="v">'+ratePct+'</span></div>';
    }
    out+='<div class="row block" id="pkm-evo-row"><span class="k">进化链</span><span class="v" id="pkm-evo"><span class="dim">加载中…</span></span></div>';
    out+='<div class="row block" id="pkm-moves-row"><span class="k">可学招式</span><span class="v" id="pkm-moves"><span class="dim">加载中…</span></span></div>';
    b.innerHTML=out||'<div class="empty">没有数据</div>';var lv=document.getElementById('pkm-lv');if(lv){bindPkmSlider(lv);}updatePkmStats();
    renderEvoInto(d);renderMovesInto(d);
  }
}function dexStr(n){var s=String(n);while(s.length<3)s='0'+s;return s;}
function md5(str){
  function safeAdd(x,y){var lsw=(x&0xFFFF)+(y&0xFFFF);var msw=(x>>16)+(y>>16)+(lsw>>16);return (msw<<16)|(lsw&0xFFFF);}
  function bitRol(num,cnt){return (num<<cnt)|(num>>>(32-cnt));}
  function md5cmn(q,a,b,x,s,t){return safeAdd(bitRol(safeAdd(safeAdd(a,q),safeAdd(x,t)),s),b);}
  function md5ff(a,b,c,d,x,s,t){return md5cmn((b&c)|(~b&d),a,b,x,s,t);}
  function md5gg(a,b,c,d,x,s,t){return md5cmn((b&d)|(c&~d),a,b,x,s,t);}
  function md5hh(a,b,c,d,x,s,t){return md5cmn(b^c^d,a,b,x,s,t);}
  function md5ii(a,b,c,d,x,s,t){return md5cmn(c^(b|~d),a,b,x,s,t);}
  function binl2hex(binarray){var hexTab='0123456789abcdef';var out='';for(var i=0;i<binarray.length*4;i++){out+=hexTab.charAt((binarray[i>>2]>>((i%4)*8+4))&0xF)+hexTab.charAt((binarray[i>>2]>>((i%4)*8))&0xF);}return out;}
  function str2binl(s){var bin=[];var mask=(1<<8)-1;for(var i=0;i<s.length*8;i+=8){bin[i>>5]|=(s.charCodeAt(i/8)&mask)<<(i%32);}return bin;}
  function coreMD5(x,len){
    x[len>>5]|=0x80<<((len)%32);
    x[(((len+64)>>>9)<<4)+14]=len;
    var a=1732584193,b=-271733879,c=-1732584194,d=271733878;
    for(var i=0;i<x.length;i+=16){
      var olda=a,oldb=b,oldc=c,oldd=d;
      a=md5ff(a,b,c,d,x[i+0],7,-680876936);d=md5ff(d,a,b,c,x[i+1],12,-389564586);c=md5ff(c,d,a,b,x[i+2],17,606105819);b=md5ff(b,c,d,a,x[i+3],22,-1044525330);
      a=md5ff(a,b,c,d,x[i+4],7,-176418897);d=md5ff(d,a,b,c,x[i+5],12,1200080426);c=md5ff(c,d,a,b,x[i+6],17,-1473231341);b=md5ff(b,c,d,a,x[i+7],22,-45705983);
      a=md5ff(a,b,c,d,x[i+8],7,1770035416);d=md5ff(d,a,b,c,x[i+9],12,-1958414417);c=md5ff(c,d,a,b,x[i+10],17,-42063);b=md5ff(b,c,d,a,x[i+11],22,-1990404162);
      a=md5ff(a,b,c,d,x[i+12],7,1804603682);d=md5ff(d,a,b,c,x[i+13],12,-40341101);c=md5ff(c,d,a,b,x[i+14],17,-1502002290);b=md5ff(b,c,d,a,x[i+15],22,1236535329);
      a=md5gg(a,b,c,d,x[i+1],5,-165796510);d=md5gg(d,a,b,c,x[i+6],9,-1069501632);c=md5gg(c,d,a,b,x[i+11],14,643717713);b=md5gg(b,c,d,a,x[i+0],20,-373897302);
      a=md5gg(a,b,c,d,x[i+5],5,-701558691);d=md5gg(d,a,b,c,x[i+10],9,38016083);c=md5gg(c,d,a,b,x[i+15],14,-660478335);b=md5gg(b,c,d,a,x[i+4],20,-405537848);
      a=md5gg(a,b,c,d,x[i+9],5,568446438);d=md5gg(d,a,b,c,x[i+14],9,-1019803690);c=md5gg(c,d,a,b,x[i+3],14,-187363961);b=md5gg(b,c,d,a,x[i+8],20,1163531501);
      a=md5gg(a,b,c,d,x[i+13],5,-1444681467);d=md5gg(d,a,b,c,x[i+2],9,-51403784);c=md5gg(c,d,a,b,x[i+7],14,1735328473);b=md5gg(b,c,d,a,x[i+12],20,-1926607734);
      a=md5hh(a,b,c,d,x[i+5],4,-378558);d=md5hh(d,a,b,c,x[i+8],11,-2022574463);c=md5hh(c,d,a,b,x[i+11],16,1839030562);b=md5hh(b,c,d,a,x[i+14],23,-35309556);
      a=md5hh(a,b,c,d,x[i+1],4,-1530992060);d=md5hh(d,a,b,c,x[i+4],11,1272893353);c=md5hh(c,d,a,b,x[i+7],16,-155497632);b=md5hh(b,c,d,a,x[i+10],23,-1094730640);
      a=md5hh(a,b,c,d,x[i+13],4,681279174);d=md5hh(d,a,b,c,x[i+0],11,-358537222);c=md5hh(c,d,a,b,x[i+3],16,-722521979);b=md5hh(b,c,d,a,x[i+6],23,76029189);
      a=md5hh(a,b,c,d,x[i+9],4,-640364487);d=md5hh(d,a,b,c,x[i+12],11,-421815835);c=md5hh(c,d,a,b,x[i+15],16,530742520);b=md5hh(b,c,d,a,x[i+2],23,-995338651);
      a=md5ii(a,b,c,d,x[i+0],6,-198630844);d=md5ii(d,a,b,c,x[i+7],10,1126891415);c=md5ii(c,d,a,b,x[i+14],15,-1416354905);b=md5ii(b,c,d,a,x[i+5],21,-57434055);
      a=md5ii(a,b,c,d,x[i+12],6,1700485571);d=md5ii(d,a,b,c,x[i+3],10,-1894986606);c=md5ii(c,d,a,b,x[i+10],15,-1051523);b=md5ii(b,c,d,a,x[i+1],21,-2054922799);
      a=md5ii(a,b,c,d,x[i+8],6,1873313359);d=md5ii(d,a,b,c,x[i+15],10,-30611744);c=md5ii(c,d,a,b,x[i+6],15,-1560198380);b=md5ii(b,c,d,a,x[i+13],21,1309151649);
      a=md5ii(a,b,c,d,x[i+4],6,-145523070);d=md5ii(d,a,b,c,x[i+11],10,-1120210379);c=md5ii(c,d,a,b,x[i+2],15,718787259);b=md5ii(b,c,d,a,x[i+9],21,-343485551);
      a=safeAdd(a,olda);b=safeAdd(b,oldb);c=safeAdd(c,oldc);d=safeAdd(d,oldd);
    }
    return [a,b,c,d];
  }
  return binl2hex(coreMD5(str2binl(str),str.length*8));
}function pickHomeImg(idx,shiny){
  var d=curPkm;
  var f=null;
  if(d){var forms=curPkmForms&&curPkmForms.length?curPkmForms:d.forms;f=forms[idx]||forms[0];}
  var en=(d&&d.enname)?String(d.enname).toLowerCase():'';
  if(!en)return '';
  /* 形态自己的英文名已经带着形态后缀（tauros-paldea-combat），再拼一次 suffix 会 404，
     全退到基础形态那张去。所以优先用 f.en。 */
  var fen=(f&&f.en)?String(f.en).toLowerCase():'';
  var suf=(f&&f.suffix)||'';
  var slug=normGenderSlug(normMegaLetter(fixSlug(normSlug(fen)||normSlug(en+suf))));
  return pkmRepoFirst(pkmRepoUrl('static','pokeos',slug,shiny));
}
var evolutionCache=null,evolutionLoading=false,evolutionCbs=[];
function loadEvolution(cb){
  if(evolutionCache){cb&&cb(evolutionCache);return;}
  if(evolutionLoading){cb&&evolutionCbs.push(cb);return;}
  evolutionLoading=true;
  hudFetch(PKM_DATA_BASE+'evolution.json')
    .then(function(r){return r.ok?r.json():Promise.reject();})
    .then(function(j){evolutionCache=(j&&j.data)||[];evolutionLoading=false;var c=evolutionCbs;evolutionCbs=[];for(var i=0;i<c.length;i++){try{c[i](evolutionCache);}catch(e){}}cb&&cb(evolutionCache);})
    .catch(function(){evolutionLoading=false;var c=evolutionCbs;evolutionCbs=[];for(var i=0;i<c.length;i++){try{c[i](null);}catch(e){}}cb&&cb(null);});
}
var movesetCache={},movesetLoading={},movesetCbs={};
/* 形态有自己的招式表就按后缀取（如 pokemon-0479-heat.json），没有就退回基础表 */
function loadMoveset(no,suffix,cb){
  if(typeof suffix==='function'){cb=suffix;suffix='';}
  var sfx=String(suffix||'').toLowerCase();
  var key=String(no)+sfx;
  if(movesetCache[key]!==undefined){cb&&cb(movesetCache[key]);return;}
  if(movesetLoading[key]){if(cb)(movesetCbs[key]=movesetCbs[key]||[]).push(cb);return;}
  movesetLoading[key]=true;
  movesetCbs[key]=cb?[cb]:[];
  function fin(val){
    movesetLoading[key]=false;
    var c=movesetCbs[key]||[];movesetCbs[key]=[];
    for(var i=0;i<c.length;i++){try{c[i](val);}catch(e){}}
  }
  var file='movesets/pokemon-'+('000'+String(no)).slice(-4)+sfx+'.json';
  hudFetch(PKM_DATA_BASE+file)
    .then(function(r){return r.ok?r.json():Promise.reject();})
    .then(function(j){movesetCache[key]=j;fin(j);})
    .catch(function(){
      /* 失败不写缓存：网络抖一下或文件暂时 404，下次打开还要能重新请求；
         只有拿到基础表才把结果存给形态键，基础表也失败就保持未缓存。 */
      if(sfx){loadMoveset(no,'',function(fb){if(fb)movesetCache[key]=fb;fin(fb);});return;}
      fin(null);
    });
}
function evoName(no){var n=parseInt(no,10)||0;return pkmNoName(n)||PKM_DEX_EN[n]||('#'+n);}
/* 进化链点击用：按编号取 dex 条目，形态提示（fromImg/toImg 里的 paldea/alola/midnight…）和
   进化条件文字（白天/夜晚/黄昏/雌性/洗翠…）优先匹配 */
function evoNoMeta(no,img,cond,enHint){
  var store=PKM_DB['dex'];if(!store||!store.data)return null;
  var n=parseInt(no,10)||0;if(!n)return null;
  var list=[],i;
  for(i=0;i<store.data.length;i++){if(store.data[i].no===n)list.push(store.data[i]);}
  if(!list.length)return null;
  var eh=String(enHint||'').trim().toLowerCase();
  if(eh){for(i=0;i<list.length;i++){if(String(list[i].en||'').trim().toLowerCase()===eh)return list[i];}}
  if(list.length===1)return list[0];
  var hint=String(img||'').toLowerCase(),cnd=String(cond||''),want='';
  if(hint.indexOf('paldea')>=0||cnd.indexOf('帕底亚')>=0||cnd.indexOf('帕底亞')>=0)want='-paldea';
  else if(hint.indexOf('alola')>=0||cnd.indexOf('阿罗拉')>=0||cnd.indexOf('阿羅拉')>=0)want='-alola';
  else if(hint.indexOf('galar')>=0||cnd.indexOf('伽勒尔')>=0||cnd.indexOf('伽勒爾')>=0)want='-galar';
  else if(hint.indexOf('hisui')>=0||hint.indexOf('xicui')>=0||hint.indexOf('xiacui')>=0||cnd.indexOf('洗翠')>=0)want='-hisui';
  if(want){for(i=0;i<list.length;i++){if(String(list[i].en||'').toLowerCase().indexOf(want)>=0)return list[i];}}
  /* 条件文字里写明的形态名（黄昏、雌性、三节…） */
  for(i=0;i<list.length;i++){
    var mm=String(list[i].name||'').match(/[（(]([^）)]+)[）)]/);
    var fw=mm?mm[1]:'';
    if(fw&&fw.length>=2&&cnd.indexOf(fw)>=0)return list[i];
  }
  /* 图片提示里的形态词（midnight745 / rapidstrike892 / sandy413…） */
  var ha=hint.match(/^([a-z][a-z_]*?)\d+/);
  var alias={own:'黄昏',west:'西海',east:'东海',bs:'白条纹'};
  var aw=ha?alias[ha[1].replace(/_+$/,'')]:'';
  if(aw){for(i=0;i<list.length;i++){if(String(list[i].name||'').indexOf(aw)>=0)return list[i];}}
  var mi=pkmFormHintIdx(list,hint);
  if(mi>=0)return list[mi];
  var best=list[0];
  for(i=1;i<list.length;i++){if(String(list[i].en||'').length<String(best.en||'').length)best=list[i];}
  return best;
}
function evoNameHTML(no,img,cond,enHint,showForm){
  var n=parseInt(no,10)||0;
  if(!n)return esc(evoName(no));
  var meta=evoNoMeta(n,img,cond,enHint);
  var show=pkmNoName(n)||evoName(no);
  /* showForm：进化链左边那一格，认得出是哪一形态就写形态名（10％就10％，50％就50％）。
     先看数据层的 fromEn；没有就用「图名卡英文名」那套严格认法（不带条件文字，
     条件写的是怎么变、不是从哪来）；都认不出就退回基础名，不硬凑。
     右边的目标格仍写基础名，免得普通进化也拖一串括号。 */
  var disp=show;
  if(showForm){
    var fm=enHint?meta:evoFormMeta(n,img,'','',null,null);
    if(fm&&fm.name)disp=fm.name;
  }
  return '<span class="abi-link evo-pkm" data-evo-no="'+n+'" data-evo-name="'+esc((meta&&meta.name)||show)+'" data-evo-en="'+esc((meta&&meta.en)||'')+'">'+esc(disp)+'</span>';
}
/* 同号形态（超级进化、原始回归、地区形态、形态切换）的落点：
   0) 优先按数据层 toEn 精确直查；
   1-5) 兼容旧缓存的兜底：toImg 形态词（含 10 项历史拼音前缀映射）卡英文名结尾 → 条件括号词 → 显示名精确/形态词 → 英文名唯一包含；
   6) 仅 2 形态且 fromImg 可唯一认出起点时，反推另一条。认不出回 null，宁可不给链接也不点错形态。 */
function evoFormMeta(no,img,disp,cond,toEn,fromImg){
  var store=PKM_DB['dex'];if(!store||!store.data)return null;
  var n=parseInt(no,10)||0;if(!n)return null;
  var list=[],i;
  for(i=0;i<store.data.length;i++){if(store.data[i].no===n)list.push(store.data[i]);}
  if(list.length<2)return null;
  /* 0. 数据层 toEn 直查（最高优先级，精确无歧义） */
  var te=String(toEn||'').trim().toLowerCase();
  if(te){
    for(i=0;i<list.length;i++){if(String(list[i].en||'').trim().toLowerCase()===te)return list[i];}
  }
  function np(s){return String(s==null?'':s).replace(/（/g,'(').replace(/）/g,')').trim();}
  function en0(e){return String(e&&e.en||'').toLowerCase().replace(/-/g,'');}
  function segs(e){return String(e&&e.en||'').toLowerCase().split('-').filter(Boolean).length;}
  var pyMap={shui:'wellspring',huo:'hearthflame',yanshi:'cornerstone',tj:'terastal',xj:'stellar',baima:'ice',heima:'shadow',xiacui:'droopy',pingting:'stretchy',qiyuan:'origin'};
  function imgTok(s){
    var hm=String(s||'').toLowerCase().match(/^([a-z][a-z_]*?)\d+([a-z]*)$/);
    if(!hm)return '';
    var p=hm[1]==='a'?'':hm[1].replace(/_+$/,'');
    if(p&&pyMap[p])p=pyMap[p];
    return (p+(hm[2]||'')).replace(/-/g,'');
  }
  function isPure(t){
    if(!t)return 0;
    for(var k=0;k<list.length;k++){if(en0(list[k])===t)return 1;}
    return 0;
  }
  function matchTok(t){
    if(!t||isPure(t))return null;
    var M=[],k;
    for(k=0;k<list.length;k++){var en=en0(list[k]);if(en.length>t.length&&en.slice(-t.length)===t)M.push(list[k]);}
    if(M.length===1)return M[0];
    if(M.length>1){
      /* 多条命中时按英文名连字符段数最少且唯一裁决（如 magearna-mega 2段 < magearna-original-mega 3段），
         避免同级形态按字符长短误判（如 rapid-strike 误赢 single-strike） */
      var best=null,bestSeg=0,dup=0;
      for(k=0;k<M.length;k++){var sg=segs(M[k]);if(!best||sg<bestSeg){best=M[k];bestSeg=sg;dup=1;}else if(sg===bestSeg){dup++;}}
      if(best&&dup===1)return best;
    }
    return null;
  }
  var tok=imgTok(img);
  var pure=isPure(tok);
  /* 1. toImg 的形态词卡英文名结尾（a121mega / galar144 / primal382 / xiacui978mega…） */
  var m1=matchTok(tok);
  if(m1)return m1;
  /* 2. 条件里写明的形态名，如「超极巨化(连击流)」：按括号词挑，多于一条时用显示名的前缀（超极巨化/超级/原始）再筛一遍 */
  var words=String(cond||'').match(/[（(][^）)]{2,}[）)]/g)||[];
  for(var wi=0;wi<words.length;wi++){
    var wd=words[wi].replace(/^[（(]+|[）)]+$/g,'').trim();
    if(wd.length<2)continue;
    var cand=[];
    for(i=0;i<list.length;i++){if(String(list[i].name||'').indexOf(wd)>=0)cand.push(list[i]);}
    if(cand.length===1)return cand[0];
    if(cand.length>1){
      var pv='';
      if(disp.indexOf('超极巨化')>=0)pv='超极巨化';
      else if(disp.indexOf('超级')>=0)pv='超级';
      else if(disp.indexOf('原始')>=0)pv='原始';
      if(pv){
        var c2=[];
        for(i=0;i<cand.length;i++){if(String(cand[i].name||'').indexOf(pv)>=0)c2.push(cand[i]);}
        if(c2.length===1)return c2[0];
      }
    }
  }
  /* 3. 显示名正好是某个形态的全名 */
  var hn=np(disp);
  if(hn){for(i=0;i<list.length;i++){if(np(list[i].name)===hn)return list[i];}}
  /* 4. 显示名解析出的形态词只对上一条（灵兽、全能…） */
  var fp=pkmFormParse(disp).form;
  if(fp){
    var f1=[];
    for(i=0;i<list.length;i++){if(pkmFormParse(String(list[i].name||'')).form===fp)f1.push(list[i]);}
    if(f1.length===1)return f1[0];
  }
  /* 5. 英文名含图片形态词且只有一条（dusk800 / wings800 / ultra800 这种词在中间的）；同样受 !pure 守卫保护 */
  if(tok&&!pure){
    var C=[];
    for(i=0;i<list.length;i++){if(en0(list[i]).indexOf(tok)>=0)C.push(list[i]);}
    if(C.length===1)return C[0];
  }
  /* 6. 反向行兜底：该编号只有 2 个形态、且 fromImg 能唯一认出起点形态时，目标必为另一条 */
  if(list.length===2&&fromImg){
    var ft=imgTok(fromImg);
    var fm=matchTok(ft);
    if(!fm&&ft&&!isPure(ft)){
      var FC=[];
      for(i=0;i<list.length;i++){if(en0(list[i]).indexOf(ft)>=0)FC.push(list[i]);}
      if(FC.length===1)fm=FC[0];
    }
    if(fm)return list[0]===fm?list[1]:list[0];
  }
  return null;
}
function evoFormHTML(no,img,disp,cond,toEn,fromImg){
  var meta=evoFormMeta(no,img,disp,cond,toEn,fromImg);
  if(!meta)return esc(disp);
  return '<span class="abi-link evo-pkm" data-evo-no="'+(parseInt(no,10)||0)+'" data-evo-name="'+esc(meta.name||disp)+'" data-evo-en="'+esc(meta.en||'')+'">'+esc(meta.name||disp)+'</span>';
}
function evoFormName(cond,baseName){
  var s=String(cond||'');
  if(s.indexOf('超级进化')>=0)return '超级'+baseName;
  if(s.indexOf('超极巨化')>=0||s.indexOf('超極巨')>=0)return '超极巨化'+baseName;
  if(s.indexOf('原始回归')>=0)return '原始'+baseName;
  if(s.indexOf('起源')>=0)return '起源'+baseName;
  if(s.indexOf('伽勒尔')>=0)return '伽勒尔'+baseName;
  if(s.indexOf('洗翠')>=0)return '洗翠'+baseName;
  if(s.indexOf('阿罗拉')>=0)return '阿罗拉'+baseName;
  if(s.indexOf('现形')>=0)return '灵兽'+baseName;
  if(s.indexOf('惩戒')>=0)return '解放'+baseName;
  if(s.indexOf('达摩模式')>=0)return '达摩'+baseName;
  if(s.indexOf('太晶')>=0)return '太晶'+baseName;
  if(s.indexOf('星晶')>=0)return '星晶'+baseName;
  if(s.indexOf('全能')>=0)return '全能'+baseName;
  return baseName+'（形态变化）';
}
function evoChainRender(chain,selfNo){
  if(!chain||!chain.length)return '<span class="dim">暂无进化数据</span>';
  var selfN=parseInt(selfNo,10)||0,rows=[];
  for(var i=0;i<chain.length;i++){
    var c=chain[i];
    var cond=String(c.cond||'').replace(/\n/g,'；');
    var same=(c.from===c.to);
    if(same){
      cond=cond.replace(/[（(][^）)]*(超级进化|超极巨化|原始回归|形态变化)[^）)]*[）)]/g,'')
        .replace(/[；;]\s*$/,'');
    }
    var hlFrom=(c.from===selfN)?' style="color:var(--pk-blue);font-weight:700"':'';
    var hlTo=(c.to===selfN)?' style="color:var(--pk-blue);font-weight:700"':'';
    var toHtml='<span'+hlTo+'>'+(same?evoFormHTML(c.from,c.toImg,evoFormName(c.cond,evoName(c.from)),c.cond,c.toEn,c.fromImg):evoNameHTML(c.to,c.toImg,c.cond,c.toEn))+'</span>';
    rows.push('<div class="evo-row">'
      +'<span class="evo-from"'+hlFrom+'>'+evoNameHTML(c.from,c.fromImg,'',c.fromEn,1)+'</span>'
      +'<span class="evo-cond">'+(cond?esc(cond):'—')+'</span>'
      +'<span class="evo-to">'+toHtml+'</span>'
      +'</div>');
  }
  return rows.join('');
}
function renderEvoInto(d){
  var el=document.getElementById('pkm-evo');if(!el)return;
  var id=(d&&d.evolveChainId!=null)?d.evolveChainId:'';
  if(id===''||id==null){el.innerHTML='<span class="dim">暂无进化数据</span>';return;}
  var _seq=pkmInfoSeq,_fseq=pkmFormSeq;
  /* 名字要从 dex 表里取；详情走缓存时 dex 可能还没加载，先补上再画链子 */
  pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
    if(_seq!==pkmInfoSeq||_fseq!==pkmFormSeq)return;
    loadEvolution(function(list){
      if(_seq!==pkmInfoSeq||_fseq!==pkmFormSeq)return;
      var el2=document.getElementById('pkm-evo');if(!el2)return;
      if(!list){el2.innerHTML='<span class="dim">进化数据加载失败</span>';return;}
      var chain=null;
      for(var i=0;i<list.length;i++){if(String(list[i].id)===String(id)){chain=list[i].chain;break;}}
      el2.innerHTML=evoChainRender(chain,(d&&d.ndex)||0);
    });
  });
}
function mvRowHead(c1){
  return '<div class="mv-row mv-head"><span class="mv-c1">'+c1+'</span><span class="mv-c2">招式名</span><span class="mv-c3">属性</span></div>';
}
function mvRows(list,hasLevel,head1){
  var out=mvRowHead(head1);
  if(!list||!list.length){return out+'<div class="mv-row"><span class="mv-c1 dim" style="grid-column:1/-1;text-align:center">暂无</span></div>';}
  for(var i=0;i<list.length;i++){
    var mid=hasLevel?list[i][0]:list[i];
    var lvl=hasLevel?list[i][1]:'';
    var mv=moveById(mid);
    var nm=mv?mv.name:('#'+mid);
    var tp=mv?mv.type:'';
    var cat=mv?mv.cat:'';
    var c1=hasLevel?((lvl!==''&&lvl!=null&&lvl!==0)?lvl:'-'):'-';
    out+='<div class="mv-row">'
      +'<span class="mv-c1">'+c1+'</span>'
      +'<span class="mv-c2 mv-name" data-move="'+esc(nm)+'"'+(tp?' data-mvtype="'+esc(tp)+'"':'')+(cat?' data-mvcat="'+esc(cat)+'"':'')+'>'+esc(nm)+'</span>'
      +'<span class="mv-c3">'+(tp?typeChipHTML(tp):'<span class="dim">-</span>')+(cat?moveCatIcon(cat):'')+'</span>'
      +'</div>';
  }
  return out;
}
function movesetRender(ms){
  var gens=ms&&ms.allgen||[];
  var g=null,fb=null;
  for(var i=gens.length-1;i>=0;i--){var x=gens[i];if(x.levelup&&x.levelup.length){if(!fb)fb=x;if(x.gen!=='lgplge'){g=x;break;}}}
  if(!g)g=fb||gens[gens.length-1]||null;
  if(!g)return '<span class="dim">暂无招式数据</span>';
  var lv=(g.levelup||[]).slice().sort(function(a,b){return (a[1]-b[1])||(a[0]-b[0]);});
  var machine=(g.machine||[]).slice();
  var tabs='<div class="mv-tabs">'
    +'<button class="mv-tab active" data-mvtab="levelup">等级提升</button>'
    +'<button class="mv-tab" data-mvtab="machine">学习器</button>'
    +'</div>';
  return tabs
    +'<div class="mv-panel" data-mvpanel="levelup">'+mvRows(lv,true,'等级')+'</div>'
    +'<div class="mv-panel" data-mvpanel="machine" style="display:none">'+mvRows(machine,false,'-')+'</div>';
}
function renderMovesInto(d){
  var el=document.getElementById('pkm-moves');if(!el)return;
  var nd=parseInt(d&&d.ndex,10)||0;
  if(!nd){el.innerHTML='<span class="dim">暂无招式数据</span>';return;}
  var _seq=pkmInfoSeq,_fseq=pkmFormSeq;
  var _lst=(curPkmForms&&curPkmForms.length)?curPkmForms:(d.forms||[]);
  var _f=_lst[curPkmForm]||{};
  loadMoveset(nd,_f.suffix||'',function(ms){
    if(_seq!==pkmInfoSeq||_fseq!==pkmFormSeq)return;
    var el2=document.getElementById('pkm-moves');if(!el2)return;
    if(!ms){el2.innerHTML='<span class="dim">暂无招式数据</span>';return;}
    pkmDbLoad('move','moves.json',['name','en','jp'],function(){
      if(_seq!==pkmInfoSeq||_fseq!==pkmFormSeq)return;
      var el3=document.getElementById('pkm-moves');if(!el3)return;
      el3.innerHTML=movesetRender(ms);
    });
  });
}
function mvTabSwitch(tab){
  var wrap=document.getElementById('pkm-moves');if(!wrap)return;
  var tabs=wrap.querySelectorAll('.mv-tab');
  for(var i=0;i<tabs.length;i++){tabs[i].classList.toggle('active',tabs[i].getAttribute('data-mvtab')===tab);}
  var panels=wrap.querySelectorAll('.mv-panel');
  for(var j=0;j<panels.length;j++){panels[j].style.display=(panels[j].getAttribute('data-mvpanel')===tab)?'':'none';}
}
function showPokemonInfo(name,ndex,back,en,form){
  var _seq=++pkmInfoSeq;
  curPkmNdex=parseInt(ndex,10)||0;
  ensureFormCryMap();
  var _pbk=!!back;
  if(_pbk){pushBack();}else{clearBack();}
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(name)+'</div><button class="close" '+(_pbk?'data-move-back':'data-close')+'>✕</button></div><div class="modal-body"><div id="pkm-formbar"></div><div class="pkm-big" id="pkm-big" data-shiny-toggle title="点击切换普通/闪光"><div class="empty">加载中...</div></div><div id="pkm-body"></div></div></div>';
  overlay.classList.add('open');
  curPkm=null;curPkmForm=0;curPkmForms=[];curPkmShiny=false;
  function showDex(d){
    var bb=document.getElementById('pkm-body');
    if(!d){if(bb)bb.innerHTML='<div class="empty">宝可梦数据获取失败</div>';return;}
    curPkm=d;
    var seenFull=devUnlocked()?{}:loadSeenFull();
    var baseForms=[],otherForms=[];
    d.forms.forEach(function(f){
      if(!(devUnlocked()||formSeen(seenFull,f,name)))return;
      if(f.base===1)baseForms.push(f);else otherForms.push(f);
    });
    var shown=baseForms.concat(otherForms);
    /* 从进化链/卡片/图鉴格点进来的形态：按名字、英文名或图片名认出是哪一形态；
       图鉴里没记过的形态也先摆出来——入口明写着它，等于他已经知道了 */
    var _start=pkmFormHintIdx(shown,form);
    if(_start<0)_start=pkmFormHintIdx(shown,en);
    if(_start<0){
      var _af=pkmFormHintIdx(d.forms,form);
      if(_af<0)_af=pkmFormHintIdx(d.forms,en);
      if(_af>=0){shown.push(d.forms[_af]);_start=shown.length-1;}
    }
    if(_start<0)_start=0;
    if(!shown.length)shown=[d.forms[0]];
    curPkmForms=shown;
    var bar=document.getElementById('pkm-formbar');
    if(bar&&shown.length>1){
      bar.innerHTML='<div class="pkm-forms">'+shown.map(function(f,i){return '<button class="btn-small pkm-form-btn'+(i===_start?' active':'')+'" data-form="'+i+'">'+esc(f.name||f.label)+'</button>';}).join('')+'</div>';
    }
  renderPkmForm(_start);
  }
  fetchPokemon(name,curPkmNdex,function(d){
    if(_seq!==pkmInfoSeq)return;
    if(d||!en||String(en).toLowerCase()===String(name).toLowerCase()){showDex(d);return;}
    fetchPokemon(String(en).trim(),0,function(d2){
      if(_seq!==pkmInfoSeq)return;
      if(d2&&d2.ndex)curPkmNdex=parseInt(d2.ndex,10)||curPkmNdex;
      showDex(d2);
    });
  });
}
var T2S_MAP={};
var t2sReady=false;
var t2sPromise=null;
function ensureT2S(){if(t2sPromise)return t2sPromise;t2sPromise=hudFetch(PKM_DATA_BASE+'t2s-map.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){t2sPromise=null;return T2S_MAP;}var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});T2S_MAP={};for(var k in m){if(m[k])T2S_MAP[k]=String(m[k]);}t2sReady=true;try{pkmHudRenderCurrent();}catch(e){}try{if(pageOverlay&&pageOverlay.classList.contains('open')&&pageOverlay.querySelector('.nearby-page'))openNearbyPage();}catch(e){}return T2S_MAP;}).catch(function(){t2sPromise=null;return T2S_MAP;});return t2sPromise;}
function t2s(s){if(!t2sReady)return String(s||'');return String(s||'').split('').map(function(c){return T2S_MAP[c]||c;}).join('');}

var abiCache={},abiLoading={};
function parseAbi(wt,html){
  var d={name:'',enname:'',text:'',detail:''};
  var m=wt.match(/\{\{\s*[^{}\n]*信息框[\s\S]*?\n\}\}/);
  if(!m)return d;
  var box=m[0];
  function g(key){var r=box.match(new RegExp('\\|'+key+'=([^|\\n]*)'));return r?r[1].trim():'';}
  d.name=g('name');d.enname=g('enname');
  var raw=g('text')||g('效果')||g('effect');
  var z=raw.match(/zh-hans[：:]([^;}]+)/);
  d.text=cleanText(z?z[1]:raw);
  if(html){
    var doc=new DOMParser().parseFromString(html,'text/html');
    d.detail=abiDetailFromHtml(doc);
  }
  return d;
}
function cleanAbiText(s){
  return String(s||'')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g,'')
    .replace(/<ref[^/>]*\/>/g,'')
    .replace(/\{\{\s*(?:typelink|type)\s*\|([^}|]+)(?:\|[^}]*)?\}\}/g,'$1')
    .replace(/\{\{\s*m\s*\|([^}|]+)(?:\|[^}]*)?\}\}/g,'$1')
    .replace(/\{\{\s*a\s*\|([^}|]+)(?:\|[^}]*)?\}\}/g,'$1')
    .replace(/\{\{\s*i\s*\|([^}|]+)(?:\|[^}]*)?\}\}/g,'$1')
    .replace(/\{\{[^{}]*\}\}/g,'')
    .replace(/-?\{zh-hans:([^;}]*)[^}]*\}-?/g,'$1')
    .replace(/-?\{[^{}]*\}-?/g,'')
    .replace(/\u005B\u005B(?:[^\u005D|]*\|)?([^\u005D]*)\u005D\u005D/g,'$1')
    .replace(/<[^>]+>/g,'')
    .replace(/'{2,}/g,'')
    .split('\n').map(function(x){return x.trim();}).filter(function(x){return x;})
.join('\n');
}
function abiDetailFromHtml(doc){
  function stripBad(el){
    var bad=el.querySelectorAll('style,script,.mw-editsection');
    for(var i=0;i<bad.length;i++){if(bad[i].parentNode)bad[i].parentNode.removeChild(bad[i]);}
    return el;
  }
  function nodeText(el){
    var c=stripBad(el.cloneNode(true));
    return (c.textContent||'').replace(/\s+/g,' ').trim();
  }
  var hs=doc.querySelectorAll('h2');
  for(var i=0;i<hs.length;i++){
    var ht=nodeText(hs[i]);
    if(ht.indexOf('特性效果')!==0&&ht.indexOf('效果')!==0)continue;
    var wrap=hs[i];
    var p=wrap.parentElement;
    if(p&&String(p.className||'').indexOf('mw-heading')>=0)wrap=p;
    var node=wrap.nextElementSibling;
    var keep=[],cur=null;
    while(node){
      var tag=node.tagName?node.tagName.toLowerCase():'';
      if(tag==='h2')break;
      if(node.querySelector&&node.querySelector('h2'))break;
      if(tag==='style'||tag==='script'){node=node.nextElementSibling;continue;}
      var hSub=node.querySelector?node.querySelector('h3,h4,h5,h6'):null;
      if(/^h[3-6]$/.test(tag)||hSub){
        var sub=nodeText(hSub||node);
        cur=(sub==='对战中'||sub==='对战外')?sub:null;
        if(cur)keep.push(cur);
        node=node.nextElementSibling;
        continue;
      }
      if(!cur){node=node.nextElementSibling;continue;}
      var lis=node.querySelectorAll('li');
      if(lis&&lis.length){
        for(var k=0;k<lis.length;k++){
          var lt=nodeText(lis[k]);
          if(lt)keep.push('- '+lt);
        }
      }else{
        var t=nodeText(node);
        if(t)keep.push(t);
      }
      node=node.nextElementSibling;
    }
    if(!keep.length){
      node=wrap.nextElementSibling;
      while(node){
        var t2=node.tagName?node.tagName.toLowerCase():'';
        if(t2==='h2')break;
        if(node.querySelector&&node.querySelector('h2'))break;
        if(t2==='style'||t2==='script'){node=node.nextElementSibling;continue;}
        var tx=nodeText(node);
        if(tx)keep.push(tx);
        node=node.nextElementSibling;
      }
    }
    return keep.join('\n').replace(/[•·・●]/g,'-');
  }
  return '';
}
var ABI_ALIAS={};
var abilityAliasPromise=null;function ensureAbilityAlias(){if(abilityAliasPromise)return abilityAliasPromise;abilityAliasPromise=hudFetch(PKM_DATA_BASE+'ability-alias.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){abilityAliasPromise=null;return ABI_ALIAS;}var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});for(var k in m){if(m[k])ABI_ALIAS[k]=String(m[k]);}return ABI_ALIAS;}).catch(function(){abilityAliasPromise=null;return ABI_ALIAS;});return abilityAliasPromise;}
function abiCleanName(name){return String(name||'').trim().replace(/[（(]\s*非法\s*[)）]\s*$/,'').trim();}function abiKey(name){ensureAbilityAlias();var n=t2s(abiCleanName(name));return ABI_ALIAS[n]||n;}
function fetchAbility(name,cb){
  if(!name){cb&&cb(null);return;}
  var _diy=diyGet('ability',name);
  if(_diy){cb&&cb(_diy);return;}
  if(abiCache[name]){cb&&cb(abiCache[name]);return;}
  pkmDbLoad('abil','abilities.json',['name','en'],function(store){
    var hit=(store&&pkmDbLookup('abil',abiKey(name)))||(store&&pkmDbLookup('abil',name));
    if(hit){
      var d={name:name,text:hit.desc||hit.effect||'',detail:hit.effect||''};
      abiCache[name]=d;
      if(d.text){try{lsSet('pk_ab_'+name,d);}catch(e){}}
      cb&&cb(d);return;
    }
    cb&&cb(null);
  });
}
function showAbilityInfo(name){
  subOverlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(name)+'</div><button class="close" data-sub-close>✕</button></div><div class="modal-body" id="abi-body"><div class="empty">特性数据加载中...</div></div></div>';
  subOverlay.classList.add('open');
  fetchAbility(name,function(d){
    var b=document.getElementById('abi-body');
    if(!b)return;
    if(!d||!d.text){b.innerHTML='<div class="empty">特性数据获取失败</div>';return;}
b.innerHTML='<div class="row block"><span class="k">介绍</span><span class="v">'+esc(d.text)+'</span></div>'+((d.detail&&d.detail!==d.text)?'<div class="row block"><span class="k">详细效果</span><span class="v">'+esc(d.detail).replace(/\n/g,'<br>')+'</span></div>':'');
  });
}
var itemCache={},itemLoading={},itemSpriteCache={};
var ITEM_ALIAS={};
var itemAliasPromise=null;function ensureItemAlias(){if(itemAliasPromise)return itemAliasPromise;itemAliasPromise=hudFetch(PKM_DATA_BASE+'item-alias.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){itemAliasPromise=null;return ITEM_ALIAS;}var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});for(var k in m){if(m[k])ITEM_ALIAS[k]=String(m[k]);}return ITEM_ALIAS;}).catch(function(){itemAliasPromise=null;return ITEM_ALIAS;});return itemAliasPromise;}function itemKey(name){ensureItemAlias();var n=String(name||'').trim();return ITEM_ALIAS[n]||n;}
var MOVE_ALIAS={};
var moveAliasPromise=null;function ensureMoveAlias(){if(moveAliasPromise)return moveAliasPromise;moveAliasPromise=hudFetch(PKM_DATA_BASE+'move-alias.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){moveAliasPromise=null;return MOVE_ALIAS;}var m=(j.data&&typeof j.data==='object'&&!Array.isArray(j.data))?j.data:(!Array.isArray(j)?j:{});for(var k in m){if(m[k])MOVE_ALIAS[k]=String(m[k]);}return MOVE_ALIAS;}).catch(function(){moveAliasPromise=null;return MOVE_ALIAS;});return moveAliasPromise;}function normMidDot(s){return String(s==null?'':s).replace(/[\u00b7\u2022\u2027\uff65\u30fb]/g,'\u30fb');}function moveKey(name){ensureMoveAlias();var raw=t2s(String(name||'').trim());var n=normMidDot(raw);var v=MOVE_ALIAS[n]||MOVE_ALIAS[raw];return normMidDot(v||n);}
function tmMoveName(name){
  var n=String(name||'').trim();
  var m=n.match(/^(?:技能机|招式学习器|招式记录|秘传学习器|TM|TR|HM)\s*[·:：]?\s*(.+)$/i);
  if(!m){m=n.match(/^(.+?)\s*(?:技能机|招式学习器|招式记录|秘传学习器)$/);}
  if(!m)return '';
  var v=String(m[1]||'').trim();
  if(!v||/^\d+$/.test(v))return '';
  return v;
}
function itemCands(name){
  var n=String(name||'').trim();
  var keys=[n];
  var base=itemKey(n);
  if(base!==n)keys.push(base);
  var out=[];
  for(var i=0;i<keys.length;i++){
    var k=keys[i];
    if(out.indexOf(k)<0)out.push(k);
    var fw=k.replace(/[A-Za-z0-9]/g,function(c){return String.fromCharCode(c.charCodeAt(0)+65248);});
    if(out.indexOf(fw)<0)out.push(fw);
    var hw=k.replace(/[！-～]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248);});
    if(out.indexOf(hw)<0)out.push(hw);
  }
  return out;
}
var itemListCache=null,itemListLoading=false,itemListCbs=[];
function parseItemList(wt){
  var cn={},en={},cn2en={};
  var lines=wt.split('\n');
  var rows=[],curRow=null;
  for(var i=0;i<lines.length;i++){
    var line=lines[i].trim();
    if(line.indexOf('|-')===0){if(curRow){rows.push(curRow);}curRow={cells:[]};}
    else if(line.indexOf('|')===0&&curRow){curRow.cells.push(line);}
  }
  if(curRow){rows.push(curRow);}
  var pending='';
  for(var r=0;r<rows.length;r++){
    var cells=rows[r].cells;
    var name='',enName='';
    for(var c=0;c<cells.length;c++){
      var cell=cells[c].slice(1).trim();
      var m=cell.match(/\{\{\s*I\s*\|\s*([^|}]+)/);
      if(m){name=m[1].trim();break;}
      var m2=cell.match(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/);
      if(m2&&!/^File:|^文件:/.test(m2[1])){name=m2[1].trim();break;}
    }
    if(!name)continue;
    for(var c2=0;c2<cells.length;c2++){
      var cell2=cells[c2].slice(1).trim();
      if(cell2.indexOf('{{')===0||cell2.indexOf('[[')===0)continue;
      var cell3=cell2.replace(/^rowspan\s*=\s*"[^"]*"\s*\|\s*/i,'').replace(/^rowspan\s*=\s*\d+\s*\|\s*/i,'').trim();
      if(!cell3)continue;
      if(cell3.indexOf('-{')===0||cell3.indexOf('zh-hans')>=0)continue;
      if(/[\u4e00-\u9fff\u3040-\u30ff]/.test(cell3))continue;
      if(/&[a-z]+;/i.test(cell3))continue;
      if(/[A-Za-z]/.test(cell3)&&cell3.length<=40){enName=cell3.trim();break;}
    }
    var text='';
    var lastCell=cells[cells.length-1]?cells[cells.length-1].slice(1).trim():'';
    var raw=lastCell.replace(/\{\{[^}]*\}\}/g,'').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g,'$1').replace(/<[^>]*>/g,'').trim();
    if(/zh-hans[：:]/.test(lastCell)){
      var z=lastCell.match(/zh-hans[：:]([^;}]+)/);
      text=z?z[1].trim():raw;
    }else if(/rowspan/.test(lastCell)){
      var z2=lastCell.match(/zh-hans[：:]([^;}]+)/);
      text=z2?z2[1].trim():raw;
    }else if(/[\u4e00-\u9fff]/.test(raw)||raw===''){
      text=raw;
    }
    if(/rowspan/.test(lastCell)&&text){pending=text;}
    if(!text&&pending){text=pending;}
    if(name&&text){cn[name]=text;}
    if(name&&enName){cn2en[name]=enName;en[enNorm(enName)]=name;}
  }
  return {cn:cn,en:en,cn2en:cn2en};
}
function enNorm(s){
  return String(s==null?'':s).toLowerCase()
    .replace(/[\u00c0-\u00c5\u00e0-\u00e5]/g,'a')
    .replace(/[\u00c8-\u00cb\u00e8-\u00eb]/g,'e')
    .replace(/[\u00cc-\u00cf\u00ec-\u00ef]/g,'i')
    .replace(/[\u00d1\u00f1]/g,'n')
    .replace(/[\u00d2-\u00d6\u00f2-\u00f6]/g,'o')
    .replace(/[\u00d9-\u00dc\u00f9-\u00fc]/g,'u')
    .replace(/[\u00dd\u00fd\u00ff]/g,'y')
    .replace(/[\u00c7\u00e7]/g,'c')
    .replace(/['\u2019]/g,'')
    .trim();
}
function itemListMaps(raw){
  if(!raw)return {cn:{},en:{},cn2en:{}};
  if(raw.cn&&typeof raw.cn==='object')return raw;
  return {cn:raw,en:{},cn2en:{}};
}
function itemPageTitles(key){
  var k=String(key||'').trim();
  if(!k)return [];
  if(/[\u4e00-\u9fff]/.test(k))return [t2s(k)+'（道具）'];
  var titles=[t2s(k)];
  var acc=t2s(k).replace(/\bPoke\b/g,'Poké');
  if(acc!==titles[0]&&titles.indexOf(acc)<0)titles.push(acc);
  return titles;
}
function itemBagIconEn(name){
  try{
    var it=(stat_data&&stat_data.背包)?stat_data.背包[name]:null;
    if(it&&it.图标){
      var s=String(it.图标).trim().replace(/\.(png|gif|jpe?g|webp)$/i,'').trim();
      if(s){return s.replace(/[-_]+/g,' ').replace(/\b[a-z]/g,function(c){return c.toUpperCase();});}
    }
  }catch(e){}
  return '';
}
function itemEnCands(en){
  var out=[];
  var e=String(en||'').trim();
  if(!e)return out;
  if(out.indexOf(e)<0)out.push(e);
  var spaced=e.replace(/[-_]+/g,' ');
  if(spaced!==e&&out.indexOf(spaced)<0)out.push(spaced);
  var titled=spaced.replace(/\b[a-z]/g,function(c){return c.toUpperCase();});
  if(out.indexOf(titled)<0)out.push(titled);
  return out;
}
function itemDetailFromHtml(doc){
  function stripBad(el){
    var bad=el.querySelectorAll('style,script,.mw-editsection');
    for(var i=0;i<bad.length;i++){if(bad[i].parentNode)bad[i].parentNode.removeChild(bad[i]);}
    var sprites=Array.prototype.slice.call(el.querySelectorAll('.sprite-pm'));
    for(var j=0;j<sprites.length;j++){
      var sp=sprites[j];
      if(!sp.parentNode)continue;
      var wrap=sp.closest?sp.closest('a'):null;
      if(wrap){
        var txt=(wrap.textContent||'').trim();
        if(!txt){
          var nx=wrap.nextSibling;
          if(nx&&nx.nodeType===3){nx.textContent=String(nx.textContent||'').replace(/^\s+/,'');}
          if(wrap.parentNode)wrap.parentNode.removeChild(wrap);
          continue;
        }
      }
      if(sp.parentNode)sp.parentNode.removeChild(sp);
    }
    var sups=el.querySelectorAll('sup');
    for(var s=0;s<sups.length;s++){
      var su=sups[s];
      var nx=su.nextSibling;
      var isFrac=(nx&&nx.nodeType===3&&String(nx.textContent||'').indexOf('\u2044')>=0);
      if(!isFrac&&su.parentNode)su.parentNode.removeChild(su);
    }
    var subs=el.querySelectorAll('sub');
    for(var t=0;t<subs.length;t++){
      var sb=subs[t];
      var pv=sb.previousSibling;
      var isFrac2=(pv&&pv.nodeType===3&&String(pv.textContent||'').indexOf('\u2044')>=0);
      if(!isFrac2&&sb.parentNode)sb.parentNode.removeChild(sb);
    }
    return el;
  }
  function nodeText(el){
    var c=stripBad(el.cloneNode(true));
    return (c.textContent||'').replace(/\s+/g,' ').trim();
  }
  function hLvl(el){return parseInt((el.tagName||'h2').toLowerCase().replace('h',''),10);}
  var all=doc.querySelectorAll('h1,h2,h3,h4,h5,h6');
  var idx=-1,lvl=0;
  var wants=['效果','使用效果','游戏中'];
  for(var pass=0;pass<wants.length&&idx<0;pass++){
    for(var i=0;i<all.length;i++){
      if(hLvl(all[i])===2&&nodeText(all[i])===wants[pass]){idx=i;lvl=2;break;}
    }
  }
  if(idx<0){
    for(var j=0;j<all.length;j++){
      var _ht=nodeText(all[j]);
      if(_ht==='效果'||/效果$/.test(_ht)){idx=j;lvl=hLvl(all[j]);break;}
    }
  }
  if(idx<0)return '';
  var start=all[idx];
  var p=start.parentElement;
  if(p&&String(p.className||'').indexOf('mw-heading')>=0)start=p;
  var node=start.nextElementSibling;
  var keep=[];
  while(node){
    var t2=node.tagName?node.tagName.toLowerCase():'';
    var headEl=null;
    if(/^h[1-6]$/.test(t2))headEl=node;
    else if(node.querySelector){headEl=node.querySelector('h1,h2,h3,h4,h5,h6');}
    if(headEl){
      var hlvl=hLvl(headEl);
      if(hlvl<=lvl)break;
      var sub=nodeText(headEl);
      if(sub)keep.push(sub);
      node=node.nextElementSibling;
      continue;
    }
    if(t2==='style'||t2==='script'){node=node.nextElementSibling;continue;}
    if(t2==='table'){
      var trs=node.querySelectorAll('tr');
      for(var ri=0;ri<trs.length;ri++){
        var cells=trs[ri].querySelectorAll('th,td');
        var parts=[];
        for(var ci=0;ci<cells.length;ci++){
          var ct=nodeText(cells[ci]);
          if(ct)parts.push(ct);
        }
        if(parts.length)keep.push(parts.join(' | '));
      }
      node=node.nextElementSibling;
      continue;
    }
    var lis=[];
    var lisHost=null;
    if(t2==='ul'||t2==='ol')lisHost=node;
    else if(node.querySelector){lisHost=node.querySelector('ul,ol');}
    if(lisHost){
      var lc=lisHost.firstElementChild;
      while(lc){if(lc.tagName==='LI')lis.push(lc);lc=lc.nextElementSibling;}
    }
    if(lis.length){
      for(var k=0;k<lis.length;k++){
        var lt=nodeText(lis[k]);
        if(lt)keep.push('- '+lt);
      }
    }else{
      var tx=nodeText(node);
      if(tx)keep.push(tx);
    }
    node=node.nextElementSibling;
  }
  return keep.length?keep.join('\n').replace(/[•·・●]/g,'-'):'';
}
function itemWikiLineClean(s){
  return String(s||'')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g,'')
    .replace(/<ref[^/>]*\/>/g,'')
    .replace(/\{\{\s*(?:i|m|a|p|pkmn)\s*\|([^}|]+)\}\}/g,'$1')
    .replace(/\{\{\s*frac\s*\|\s*([^|}]+)\s*\|\s*([^|}]+)\s*\}\}/g,'$1/$2')
    .replace(/\{\{\s*MSP\s*\|[^}]*\}\}\s*/g,'')
    .replace(/\{\{[^}]*\}\}/g,'')
    .replace(/\u005B\u005B(?:[^\u005D|]*\|)?([^\u005D]*)\u005D\u005D/g,'$1')
    .replace(/'{2,}/g,'')
    .replace(/\s+/g,' ')
    .trim();
}
function itemDetailFromWiki(wt){
  var lines=wt.split('\n');
  var heads=[];
  for(var i=0;i<lines.length;i++){
    var hm=lines[i].trim().match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if(hm)heads.push({i:i,lvl:hm[1].length,txt:hm[2].trim()});
  }
  var start=-1,lvl=0;
  var wants=['效果','使用效果','游戏中'];
  for(var p=0;p<wants.length&&start<0;p++){
    for(var h=0;h<heads.length;h++){
      if(heads[h].lvl===2&&heads[h].txt===wants[p]){start=heads[h].i;lvl=heads[h].lvl;break;}
    }
  }
  if(start<0){
    for(var h2=0;h2<heads.length;h2++){
      if(heads[h2].txt==='效果'||/效果$/.test(heads[h2].txt)){start=heads[h2].i;lvl=heads[h2].lvl;break;}
    }
  }
  if(start<0)return '';
  var out=[];
  var inTable=false,rowCells=null;
  function flushRow(){
    if(rowCells&&rowCells.length)out.push(rowCells.join(' | '));
    rowCells=null;
  }
  function wikiCell(s){
    var c=String(s||'').trim().replace(/^[!|]\s*/,'');
    var idx=c.indexOf('|');
    if(idx>=0){
      var pre=c.slice(0,idx);
      if(/[=:]/.test(pre)||/^(?:class|style|colspan|rowspan|align|width|height|scope|bgcolor|title)\b/i.test(pre))c=c.slice(idx+1);
    }
    return itemWikiLineClean(c);
  }
  for(var i=start+1;i<lines.length;i++){
    var line=lines[i].trim();
    var hm=line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if(hm){
      var hlvl=hm[1].length;
      flushRow();
      if(hlvl<=lvl)break;
      out.push(hm[2].trim());
      continue;
    }
    if(/^\{\|/.test(line)){inTable=true;rowCells=[];continue;}
    if(inTable){
      if(/^\|\}/.test(line)){flushRow();inTable=false;continue;}
      if(/^\|-/.test(line)){flushRow();rowCells=[];continue;}
      if(line.indexOf('*')===0){
        flushRow();
        var rawLine=line.replace(/^\*+\s*/,'');
        var t=itemWikiLineClean(rawLine);
        if(t)out.push('- '+t);
        continue;
      }
      if(/^!/.test(line)){
        var hcells=line.split(/\s*!!\s*/);
        if(rowCells===null)rowCells=[];
        for(var hc=0;hc<hcells.length;hc++){
          var ct=wikiCell(hcells[hc]);
          if(ct)rowCells.push(ct);
        }
        continue;
      }
      if(/^\|/.test(line)){
        var dcells=line.split(/\s*\|\|\s*/);
        if(rowCells===null)rowCells=[];
        for(var dc=0;dc<dcells.length;dc++){
          var ct2=wikiCell(dcells[dc]);
          if(ct2)rowCells.push(ct2);
        }
        continue;
      }
      continue;
    }
    if(line.indexOf('*')===0){
      var rawLine=line.replace(/^\*+\s*/,'');
      var t=itemWikiLineClean(rawLine);
      if(t)out.push('- '+t);
    }
  }
  flushRow();
  return out.join('\n');
}
function parseItemDetail(wt,html){
  var det='';
  if(html){
    try{det=itemDetailFromHtml(new DOMParser().parseFromString(html,'text/html'));}catch(e){}
  }
  if(!det){det=itemDetailFromWiki(wt);}
  return det;
}
function itemIntroFromHtml(doc){
  var ps=doc.querySelectorAll('p');
  for(var i=0;i<ps.length;i++){
    var t=(ps[i].textContent||'').replace(/\s+/g,' ').trim();
    if(t.indexOf('日文')<0&&t.indexOf('英文')<0)continue;
    var cleaned=t.replace(/[（(][^（()）]*(?:日文|英文)[^（()）]*[)）]/g,'').replace(/\s+/g,' ').trim();
    if(cleaned&&/^[\u4e00-\u9fffA-Za-z0-9]{1,12}是一种/.test(cleaned))return cleaned;
  }
  return '';
}
function parseItemPage(wt,html,skipIntro){
  var d='';
  if(!skipIntro&&html){
    try{d=itemIntroFromHtml(new DOMParser().parseFromString(html,'text/html'));}catch(e){}
  }
  if(!d){
    var m=wt.match(/\|\s*text\s*=\s*([^\n|]+)/)||wt.match(/\|\s*效果\s*=\s*([^\n|]+)/)||wt.match(/\|\s*effect\s*=\s*([^\n|]+)/)||wt.match(/\|\s*说明\s*=\s*([^\n|]+)/)||wt.match(/\|\s*desc\s*=\s*([^\n|]+)/);
    if(m){
      var raw=m[1].trim();
      var z=raw.match(/zh-hans[：:]([^;}]+)/);
      if(z){d=cleanText(z[1]);}else{d=cleanText(raw);}
    }
  }
  if(!d){
    var z2=wt.match(/zh-hans[：:]([^;}]+)/);
    if(z2){d=cleanText(z2[1]);}
  }
  if(!d&&html){
    var doc=new DOMParser().parseFromString(html,'text/html');
    var ps=doc.querySelectorAll('p');
    for(var i=0;i<ps.length;i++){
      var t=(ps[i].innerText||ps[i].textContent||'').replace(/\s+/g,' ').trim();
      if(t.length>=6&&t.indexOf('。')>=0&&t.indexOf('日文')<0&&t.indexOf('英文')<0){d=t;break;}
    }
  }
  return d;
}
function fetchItem(name,enName,cb){
  if(typeof enName==='function'){cb=enName;enName='';}
  if(!name){cb&&cb(null);return;}
  var _diy=diyGet('item',name);
  if(_diy){cb&&cb(_diy);return;}
  if(itemCache[name]){cb&&cb(itemCache[name]);return;}
  pkmDbLoad('item','items.json',['name','en','jp'],function(store){
    var hit=(store&&pkmDbLookup('item',itemKey(name)))||(store&&pkmDbLookup('item',name))||(store&&enName&&pkmDbLookup('item',enName));
    if(hit){
      var text=hit.desc||hit.effect||'';
      var det=(hit.cat==='重要物品')?'':(hit.effect||'');
      var img=(pkmItemSource==='serebii'&&hit.en)?serebiiItemUrl(hit.en):'';
      var d={name:name,text:text,detail:det,img:img};
      itemCache[name]=d;
      if(d.text){try{lsSet('pk_item_'+name,d);}catch(e){}}
      cb&&cb(d);return;
    }
    cb&&cb(null);
  });
}
var phoneCasesPromise=null;
function loadPhoneCases(){
  if(phoneCasesPromise)return phoneCasesPromise;
  phoneCasesPromise=hudFetch(PKM_DATA_BASE+'phone-cases.json').then(function(r){return r&&r.ok?r.json():null;}).then(function(j){
    if(Array.isArray(j))return j;
    if(j&&Array.isArray(j.cases))return j.cases;
    return [];
  }).catch(function(){return [];});
  return phoneCasesPromise;
}
function phoneCaseIconURL(n){
  n=String(n||'').trim();
  if(!n)return '';
  if(n==='默认手机壳')return pkmRepoFirst(PKM_DATA_BASE+'phone-cases/手机.webp');
  if(/^https?:/i.test(n))return n;
  return pkmRepoFirst(PKM_DATA_BASE+'phone-cases/'+encodeURIComponent(n)+'.webp');
}
function phoneCurrentIconURL(){
  var it=(stat_data&&stat_data.背包)?stat_data.背包['手机']:null;
  var s=(it&&it.图标)?String(it.图标).trim():'';
  if(s)return phoneCaseIconURL(s);
  return itemImgOf('手机')||pkmRepoFirst(PKM_DATA_BASE+'phone-cases/手机.webp');
}
function bagPhoneIcon(name){
  if(name!=='手机')return undefined;
  var it=(stat_data&&stat_data.背包)?stat_data.背包['手机']:null;
  var s=(it&&it.图标)?String(it.图标).trim():'';
  if(!s)return undefined;
  return phoneCaseIconURL(s);
}
function openPhoneCasePicker(){
  loadPhoneCases().then(function(cases){
    if(!cases||!cases.length){hudMsg('手机壳数据加载失败');return;}
    var cur=(stat_data.背包&&stat_data.背包['手机']&&stat_data.背包['手机'].图标)?String(stat_data.背包['手机'].图标).trim():'';
    var isDefault=(cur===''||cur==='默认手机壳');
    var grid='<div class="phone-cell'+(isDefault?' on':'')+'" data-phone-pick=""><img src="'+esc(itemImgOf('手机')||pkmRepoFirst(PKM_DATA_BASE+'phone-cases/手机.webp'))+'" onerror="itemImgErr(this)"><span class="phone-cell-name">默认</span></div>';
    grid+=cases.map(function(n){
      var on=(cur===n)?' on':'';
      return '<div class="phone-cell'+on+'" data-phone-pick="'+esc(n)+'"><img src="'+esc(phoneCaseIconURL(n))+'" onerror="itemImgErr(this)"><span class="phone-cell-name">'+esc(n)+'</span></div>';
    }).join('');
    clearBack();
    overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">选择手机壳</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="phone-grid">'+grid+'</div></div></div>';
    overlay.classList.add('open');
  });
}
function openBagRecatPicker(name){
  name=String(name==null?'':name);
  if(!name)return;
  var cur=itemCategoryOf(name,(stat_data.背包&&stat_data.背包[name]&&stat_data.背包[name].类型)||'');
  var grid=BAG_CATS.map(function(c){
    var on=(c.key===cur)?' on':'';
    return '<div class="phone-cell'+on+'" data-bag-recat-pick="'+esc(c.key)+'" data-bag-recat-name="'+esc(name)+'"><img src="'+esc(bagCatIconURL(c))+'" onerror="itemImgErr(this)"><span class="phone-cell-name">'+esc(c.key)+'</span></div>';
  }).join('');
  clearBack();
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">改分类：'+esc(name)+'</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="phone-grid">'+grid+'</div></div></div>';
  overlay.classList.add('open');
}
function pickBagCat(name,cat){
  name=String(name==null?'':name);
  var bag=stat_data.背包=stat_data.背包||{};
  var it=bag[name];
  if(!it||typeof it!=='object'){hudMsg('找不到该道具');return;}
  it.类型=String(cat||'');
  var done=function(){
    overlay.classList.remove('open');
    clearBack();
    if(pageOverlay&&pageOverlay.classList.contains('open')){
      var list=pageOverlay.querySelector('#bag-list');
      if(list){list.innerHTML=bagItemsHTML();resolveItemImgs(pageOverlay);}
    }
    pkmHudRenderCurrent();
  };
  pkmHudPersistStatData().then(done,done);
}
function pickPhoneCase(name){
  name=String(name==null?'':name);
  var bag=stat_data.背包=stat_data.背包||{};
  var it=bag['手机']=bag['手机']||{类型:'重要物品',数量:1,图标:''};
  if(name===''){it.图标='默认手机壳';}
  else{it.图标=name;}
  var done=function(){
    overlay.classList.remove('open');
    clearBack();
    if(pageOverlay&&pageOverlay.classList.contains('open')){
      var list=pageOverlay.querySelector('#bag-list');
      if(list){list.innerHTML=bagItemsHTML();resolveItemImgs(pageOverlay);}
    }
    pkmHudRenderCurrent();
  };
  pkmHudPersistStatData().then(done,done);
}
function showItemInfo(name,back,enName){
  var toSub=!!(back&&subOverlay);
  var target=toSub?subOverlay:overlay;
  var closeAttr=toSub?'data-sub-close':'data-move-back';
  var isPhone=(name==='手机');
  if(!toSub){if(back){pushBack();}else{clearBack();}}
  target.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(name)+'</div>'+(isPhone?'<button class="btn-small" data-phone-case-btn>切换手机壳</button>':'')+'<button class="close" '+closeAttr+'>✕</button></div><div class="modal-body" id="item-body"><div class="empty">道具数据加载中...</div></div></div>';
  target.classList.add('open');
  fetchItem(name,enName,function(d){
    var b=document.getElementById('item-body');
    if(!b)return;
    if(!d||!d.text){b.innerHTML='<div class="empty">道具数据获取失败</div>';return;}
    var _body=(isPhone?'<div class="phone-preview"><img src="'+esc(phoneCurrentIconURL())+'" onerror="itemImgErr(this)"></div>':'')+'<div class="row block"><span class="k">介绍</span><span class="v">'+esc(d.text||'').replace(/\n/g,'<br>')+'</span></div>';
    if(d.detail&&d.detail!==d.text)_body+='<div class="row block"><span class="k">详细效果</span><span class="v">'+esc(d.detail).replace(/\n/g,'<br>')+'</span></div>';
    b.innerHTML=_body;
  });
}
function itemCleanTarget(v){
  return String(v||'')
    .replace(/^\[\[(?:File|文件|檔案):/i,'')
    .replace(/[\[\]]/g,'')
    .replace(/\{\{[^}]*\}\}/g,'')
    .replace(/\|\s*\d+\s*px\s*$/i,'')
    .replace(/\d+\s*px\s*$/i,'')
    .replace(/\s+/g,'_')
    .replace(/^_+|_+$/g,'');
}
var itemEnCache={};
function itemEnOf(name,cb){
  var n=String(name||'').trim();
  if(!n){cb&&cb('');return;}
  if(itemEnCache[n]!==undefined){cb&&cb(itemEnCache[n]);return;}
  pkmDbLoad('item','items.json',['name','en','jp'],function(store){
    var hit=(store&&pkmDbLookup('item',itemKey(n)))||(store&&pkmDbLookup('item',n));
    var en=hit?hit.en:'';
    if(store)itemEnCache[n]=en;
    cb&&cb(en);
  });
}
function fetchItemSprite(name,enName,cb){
  if(typeof enName==='function'){cb=enName;enName='';}
  if(!name){cb&&cb('');return;}
  itemEnOf(name,function(en){_fetchItemSprite(name,en||enName||'',cb);});
}
function _fetchItemSprite(name,enName,cb){
  if(itemSpriteCache[name]){cb&&cb(itemSpriteCache[name]);return;}
  var _c=lsGet('pk_itemimg_'+name,'');if(_c){itemSpriteCache[name]=_c;cb&&cb(_c);return;}
  var _diy=diyGet('item',name);
  if(_diy&&_diy.img){
    var _ref=String(_diy.img).trim();
    if(_ref.indexOf(HUD_DIY_SCHEME)===0){hudDiyAssetResolve(_ref).then(function(u){itemSpriteCache[name]=u;cb&&cb(u);});return;}
    if(/^(?:https?:|data:image\/|blob:)/i.test(_ref)){itemSpriteCache[name]=_ref;cb&&cb(_ref);return;}
  }
  var _ov=itemImgOf(name);if(_ov!==undefined){itemSpriteCache[name]=_ov;cb&&cb(_ov);return;}
  var _slug=itemSlugOf(name,enName);var _u=_slug?serebiiItemUrl(_slug):'';if(_u)itemSpriteCache[name]=_u;
  cb&&cb(_u);
}
var itemEnSlugCache=null;
function itemEnSlugIndex(store){
  if(!store||!store.data)return null;
  if(!itemEnSlugCache||itemEnSlugCache._store!==store){
    var m={};
    for(var i=0;i<store.data.length;i++){
      var d=store.data[i];
      var en=d&&d.en;
      if(en==null)continue;
      var s=serebiiItemSlug(en);
      if(s&&!m[s])m[s]=d;
      var a=serebiiItemSlugAlt(en);
      if(a&&!m[a])m[a]=d;
    }
    m._store=store;
    itemEnSlugCache=m;
  }
  return itemEnSlugCache;
}
function itemLookupByIcon(iconField,name,store){
  var idx=itemEnSlugIndex(store);
  if(!idx)return null;
  var c=String(iconField||'').trim();
  if(c){
    var h=idx[serebiiItemSlug(c)]||idx[serebiiItemSlugAlt(c)]||pkmDbLookup('item',c);
    if(h)return h;
  }
  var bn=itemIconName(name);
  if(bn){
    var h2=idx[serebiiItemSlug(bn)]||idx[serebiiItemSlugAlt(bn)]||pkmDbLookup('item',bn);
    if(h2)return h2;
  }
  return null;
}
function resolveBagItemClick(scope){
  var els=(scope||document).querySelectorAll('.item-entry[data-bag-item]');
  if(!els.length)return;
  var arr=Array.prototype.slice.call(els);
  var pending=[];
  for(var i=0;i<arr.length;i++){
    var el=arr[i];
    var name=el.getAttribute('data-bag-item');
    var _diy=diyGet('item',name);
    if(_diy){
      if(_diy.text||_diy.detail||_diy.effect){
        el.setAttribute('data-item',name);
        el.style.cursor='pointer';
      }else{
        el.classList.add('item-no-click');
      }
      el.removeAttribute('data-bag-item');
    }else{
      pending.push(el);
    }
  }
  if(!pending.length)return;
  pkmDbLoad('item','items.json',['name','en','jp'],function(store){
    for(var j=0;j<pending.length;j++){
      var el2=pending[j];
      var name2=el2.getAttribute('data-bag-item');
      var hit=(store&&pkmDbLookup('item',itemKey(name2)))||(store&&pkmDbLookup('item',name2));
      var has=!!(hit&&(hit.desc||hit.effect));
      var enAttr='';
      if(!has){
        var iconField=el2.getAttribute('data-bag-icon')||'';
        var byIcon=itemLookupByIcon(iconField,name2,store);
        if(byIcon&&(byIcon.desc||byIcon.effect)){
          hit=byIcon;
          has=true;
          enAttr=byIcon.en||'';
        }
      }
      if(has){
        el2.setAttribute('data-item',name2);
        if(enAttr)el2.setAttribute('data-item-en',enAttr);
        el2.style.cursor='pointer';
      }else{
        el2.classList.add('item-no-click');
      }
      el2.removeAttribute('data-bag-item');
    }
  });
}
function resolveItemImgs(scope){
  var els=(scope||document).querySelectorAll('.item-wiki[data-item]');
  for(var i=0;i<els.length;i++){
    (function(el){
      var name=el.getAttribute('data-item');
      var en=el.getAttribute('data-item-en')||'';
      fetchItemSprite(name,en,function(url){
        if(url){
          var img=document.createElement('img');
          img.className=el.getAttribute('data-cls')||'item-icon';
          img.referrerPolicy='origin';
          img.src=url;
          img.onerror=function(){var p=document.createElement('span');p.className='item-icon placeholder';p.textContent='?';this.parentNode.replaceChild(p,this);};
          el.parentNode.replaceChild(img,el);
        }
      });
    })(els[i]);
  }
  var tms=(scope||document).querySelectorAll('.tm-wiki[data-tm]');
  for(var j=0;j<tms.length;j++){
    (function(el){
      var move=el.getAttribute('data-tm');
      fetchMove(move,function(d){
        var slug=typeSlug(d&&d.type);
        if(slug){
          var img=document.createElement('img');
          img.className='item-icon';
          img.src=psItemUrl('tm-'+slug,'bag');
          img.onerror=function(){var p=document.createElement('span');p.className='item-icon placeholder';p.textContent='?';this.parentNode.replaceChild(p,this);};
          el.parentNode.replaceChild(img,el);
        }
      });
    })(tms[j]);
  }
  resolveBagItemClick(scope);
}
var TYPE_CHART=[];
var TYPE_ALIAS={};
var typeDataPromise=null;
function ensureTypeData(){
  if(typeDataPromise)return typeDataPromise;
  typeDataPromise=hudFetch(PKM_DATA_BASE+'types.json').then(function(r){return r.ok?r.json():null;}).then(function(j){
    if(!j){typeDataPromise=null;return null;}
    if(Array.isArray(j.types)&&j.types.length)TYPE_LIST=j.types;
    if(j.en&&typeof j.en==='object'){TYPE_CN={};for(var c in j.en){if(j.en[c])TYPE_CN[String(j.en[c])]=c;}}
    if(j.colors&&typeof j.colors==='object'){
      for(var k in j.colors){if(j.colors[k])TYPE_COLORS[k]=String(j.colors[k]);}
      for(var en in TYPE_CN){if(j.colors[TYPE_CN[en]])TYPE_COLORS[en]=j.colors[TYPE_CN[en]];}
    }
    if(j.alias&&typeof j.alias==='object'){for(var a in j.alias){if(j.alias[a])TYPE_ALIAS[a]=String(j.alias[a]);}}
    if(j.chart&&typeof j.chart==='object'){
      var arr=[];
      for(var atk in j.chart){
        var row=[atk,[],[],[]],mp=j.chart[atk]||{};
        for(var df in mp){var v=mp[df];if(v===2)row[1].push(df);else if(v===0.5)row[2].push(df);else if(v===0)row[3].push(df);}
        arr.push(row);
      }
      if(arr.length)TYPE_CHART=arr;
    }
    try{pkmHudRenderCurrent();}catch(e){}
    return j;
  }).catch(function(){typeDataPromise=null;return null;});
  return typeDataPromise;
}
function typeMul(atk,def){
  for(var i=0;i<TYPE_CHART.length;i++){
    if(TYPE_CHART[i][0]===atk){
      if(TYPE_CHART[i][3].indexOf(def)>=0)return 0;
      if(TYPE_CHART[i][1].indexOf(def)>=0)return 2;
      if(TYPE_CHART[i][2].indexOf(def)>=0)return 0.5;
      return 1;
    }
  }
  return 1;
}
function typeChartCalc(){
  var d1=document.getElementById('tc-def-1');
  var d2=document.getElementById('tc-def-2');
  var res=document.getElementById('tc-result');
  if(!d1||!res)return;
  var v1=d1.value,v2=d2?d2.value:'';
  var defs=[];
  if(v1)defs.push(v1);
  if(v2&&v2!==v1)defs.push(v2);
  if(!defs.length){res.innerHTML='<div class="empty">选择防御方属性后，自动显示克制它的属性</div>';return;}
  var o4=[],o2=[],o05=[],o025=[],o0=[];
  for(var i=0;i<TYPE_CHART.length;i++){
    var atk=TYPE_CHART[i][0];
    var mul=1;
    for(var j=0;j<defs.length;j++){
      var m=typeMul(atk,defs[j]);
      if(m===0){mul=0;break;}
      mul*=m;
    }
    if(mul>=4)o4.push(atk);
    else if(mul===2)o2.push(atk);
    else if(mul===0.5)o05.push(atk);
    else if(mul===0.25)o025.push(atk);
    else if(mul===0)o0.push(atk);
  }
  function row(lab,list){
    if(!list.length)return '';
    return '<div style="display:flex;align-items:flex-start;gap:6px;padding:4px 0"><span class="dim" style="font-size:.72rem;flex-shrink:0;min-width:52px">'+lab+'</span><span style="display:flex;flex-wrap:wrap;gap:4px">'+list.map(function(t){return typeChipHTML(t);}).join('')+'</span></div>';
  }
  var h='';
  h+=row('4× 克制',o4);
  h+=row('2× 克制',o2);
  h+=row('½× 抵抗',o05);
  h+=row('¼× 抵抗',o025);
  h+=row('0× 无效',o0);
  if(!h)h='<div class="empty">无克制/抵抗/免疫关系</div>';
  res.innerHTML=h;
}
function typeChartCalcAtk(){
  var a=document.getElementById('tc-atk-1');
  var res=document.getElementById('tc-atk-result');
  if(!a||!res)return;
  var v=a.value;
  if(!v){res.innerHTML='<div class="empty">选择攻击方属性后，自动显示它能克制/打不动的属性</div>';return;}
  var o2=[],o05=[],o0=[];
  for(var i=0;i<TYPE_CHART.length;i++){
    var def=TYPE_CHART[i][0];
    var m=typeMul(v,def);
    if(m===2)o2.push(def);
    else if(m===0.5)o05.push(def);
    else if(m===0)o0.push(def);
  }
  function row(lab,list){
    if(!list.length)return '';
    return '<div style="display:flex;align-items:flex-start;gap:6px;padding:4px 0"><span class="dim" style="font-size:.72rem;flex-shrink:0;min-width:52px">'+lab+'</span><span style="display:flex;flex-wrap:wrap;gap:4px">'+list.map(function(t){return typeChipHTML(t);}).join('')+'</span></div>';
  }
  var h='';
  h+=row('2× 克制',o2);
  h+=row('½× 抵抗',o05);
  h+=row('0× 无效',o0);
  if(!h)h='<div class="empty">无克制/抵抗/免疫关系</div>';
  res.innerHTML=h;
}
function typeChartSwitchMode(mode){
  var def=document.getElementById('tc-def-wrap');
  var atk=document.getElementById('tc-atk-wrap');
  var btns=document.querySelectorAll('.tc-mode-btn');
  for(var i=0;i<btns.length;i++){btns[i].classList.toggle('active',btns[i].getAttribute('data-tc-mode')===mode);}
  if(def)def.style.display=(mode==='def')?'':'none';
  if(atk)atk.style.display=(mode==='atk')?'':'none';
  if(mode==='atk')typeChartCalcAtk();else typeChartCalc();
}
function typeChartHTML(){
  var opts='<option value="">无</option>'+TYPE_LIST.map(function(t){return '<option value="'+t+'">'+t+'</option>';}).join('');
  var selStyle='flex:1;min-width:0;box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none';
  var h='<div class="set-title" style="margin-left:0">视角</div>';
  h+='<div style="display:flex;gap:6px;margin-bottom:8px"><button type="button" class="btn-small tc-mode-btn" data-tc-mode="def">作为防御方</button><button type="button" class="btn-small tc-mode-btn" data-tc-mode="atk">作为攻击方</button></div>';
  h+='<div id="tc-def-wrap" style="display:none"><div class="set-title" style="margin-left:0">防御方属性（最多选两个）</div>';
  h+='<div style="display:flex;gap:6px;margin-bottom:8px"><select id="tc-def-1" style="'+selStyle+'">'+opts+'</select><select id="tc-def-2" style="'+selStyle+'">'+opts+'</select></div>';
  h+='<div id="tc-result"><div class="empty">选择防御方属性后，自动显示克制它的属性</div></div></div>';
  h+='<div id="tc-atk-wrap" style="display:none"><div class="set-title" style="margin-left:0">攻击方属性</div>';
  h+='<div style="display:flex;gap:6px;margin-bottom:8px"><select id="tc-atk-1" style="'+selStyle+'">'+opts+'</select></div>';
  h+='<div id="tc-atk-result"><div class="empty">选择攻击方属性后，自动显示它能克制/打不动的属性</div></div></div>';
  h+='<div class="set-title" style="margin-left:0;margin-top:6px">完整克制表</div>';
  h+='<div style="text-align:center"><img src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/属性相克表.webp')+'" referrerpolicy="origin" data-tc-big="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/属性相克表.webp')+'" style="max-width:100%;height:auto;border-radius:6px;cursor:zoom-in" onerror="mapImgErr(this)"><div class="dim" style="font-size:.72rem;margin-top:4px">点击图片放大查看</div></div>';
  return frameP('属性克制表',h);
}
function typeColor(t){t=t2s(String(t||'').trim());return TYPE_COLORS[t]||TYPE_COLORS[TYPE_CN[t]]||'#888';}
function typeLabel(t){t=t2s(String(t||'').trim());return TYPE_CN[t]||t;}
function typeSlug(t){
  t=t2s(String(t||'').trim());
  if(!t)return '';
  if(t==='星晶'||t==='星晶属性')return 'stellar';
  if(/^[a-z]+$/i.test(t))return t.toLowerCase();
  for(var en in TYPE_CN){if(TYPE_CN[en]===t)return en;}
  return '';
}
function typeIconImg(t){
  var slug=typeSlug(t);
  if(!slug)return '';
  return '<img class="type-ic" src="'+esc(pkmRepoFirst(PKM_DATA_BASE+'type-icons-white/'+slug+'.png'))+'" alt="" onerror="this.remove()">';
}
function typeChipHTML(t){return '<span class="type-chip" style="background:'+typeColor(t)+'">'+typeIconImg(t)+esc(typeLabel(t))+'</span>';}
function typesHTML(a1,a2){var out='';if(a1)out+=typeChipHTML(a1);if(a2&&a2!=='无')out+=typeChipHTML(a2);if(!out)return '<span class="dim">-</span>';return '<div class="types">'+out+'</div>';}
function typeWeakChipHTML(t,allTypes){return '<span class="type-chip" style="background:'+typeColor(t)+';cursor:pointer" data-type-weak="'+esc(allTypes)+'" title="点击查看克制/抵抗">'+typeIconImg(t)+esc(typeLabel(t))+'</span>';}
function detailTypesHTML(a1,a2){var defs=[];if(a1&&a1!=='无')defs.push(typeLabel(a1));if(a2&&a2!=='无')defs.push(typeLabel(a2));var all=defs.join('|');var out='';if(a1)out+=typeWeakChipHTML(a1,all);if(a2&&a2!=='无')out+=typeWeakChipHTML(a2,all);if(!out)return '<span class="dim">-</span>';return '<div class="types">'+out+'</div>';}
function showTypeWeakness(typeStr){
  var _rawDefs=String(typeStr||'').split('|').map(function(t){return typeLabel(t);}).filter(function(t){return t&&t!=='无';});
  var defs=[];
  for(var _di=0;_di<_rawDefs.length;_di++){if(defs.indexOf(_rawDefs[_di])<0)defs.push(_rawDefs[_di]);}
  var shown=defs.join(' / ')||'未知属性';
  var o4=[],o2=[],o05=[],o025=[],o0=[];
  for(var i=0;i<TYPE_CHART.length;i++){
    var atk=TYPE_CHART[i][0];
    var mul=1;
    for(var j=0;j<defs.length;j++){
      var m=typeMul(atk,defs[j]);
      if(m===0){mul=0;break;}
      mul*=m;
    }
    if(mul>=4)o4.push(atk);
    else if(mul===2)o2.push(atk);
    else if(mul===0.5)o05.push(atk);
    else if(mul===0.25)o025.push(atk);
    else if(mul===0)o0.push(atk);
  }
  function row(lab,list){
    if(!list.length)return '';
    return '<div style="display:flex;align-items:flex-start;gap:6px;padding:4px 0"><span class="dim" style="font-size:.72rem;flex-shrink:0;min-width:52px">'+lab+'</span><span style="display:flex;flex-wrap:wrap;gap:4px">'+list.map(function(t){return typeChipHTML(t);}).join('')+'</span></div>';
  }
  var h='';
  h+=row('4× 克制',o4);
  h+=row('2× 克制',o2);
  h+=row('½× 抵抗',o05);
  h+=row('¼× 抵抗',o025);
  h+=row('0× 无效',o0);
  if(!h)h='<div class="empty">无克制/抵抗/免疫关系</div>';
  subOverlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(shown)+' · 克制与抵抗</div><button class="close" data-sub-close>✕</button></div><div class="modal-body">'+h+'</div></div>';
  subOverlay.classList.add('open');
}
function genderText(g){if(g==='♂')return '雄性';if(g==='♀')return '雌性';return '无性别';}
function movesArr(s){
  if(!s)return [];
  return String(s).split(/[,，/、]/).map(function(x){
    var p=x.split(':');
    return {name:(p[0]||'').trim(),type:(p[1]||'').trim(),cat:(p[2]||'').trim()};
  }).filter(function(m){return m.name;});
}
function moveCatIcon(cat){var m={'物理':'physical','特殊':'special','变化':'status'};var slug=m[cat];if(slug)return '<img class="move-cat-ic" src="'+pkmRepoFirst(PKM_DATA_BASE+'move-cat-icons/'+slug+'.png')+'" alt="'+esc(cat)+'" title="'+esc(cat)+'" onerror="itemImgErr(this)">';return esc(cat||'');}
function moveGridItemHTML(m){
  if(!m||!m.name)return '';
  var type=m.type||MOVE_TYPE[m.name]||'';
  var lb=typeLabel(type),cl=typeColor(type);
  var chip='<span class="move-type" style="background:'+(cl||'#6b7f99')+'">'+typeIconImg(type)+(lb?esc(lb):'?')+'</span>';
  return '<div class="dt-move-cell" data-move="'+esc(m.name)+'" data-mvtype="'+esc(type)+'" data-mvcat="'+esc(m.cat)+'">'+chip+'<span class="move-name">'+esc(m.name)+'</span></div>';
}
function moveCellHTML(m){
  if(!m||!m.name)return '';
  var type=m.type||MOVE_TYPE[m.name]||'';
  var color=typeColor(type);
  return '<div class="move-cell" style="border-color:'+color+';background:'+color+'22;cursor:pointer" data-move="'+esc(m.name)+'" data-mvtype="'+esc(type)+'" data-mvcat="'+esc(m.cat)+'"><div class="move-name">'+esc(m.name)+'</div><div class="move-meta"><span class="move-type" style="background:'+color+'">'+typeIconImg(type)+esc(typeLabel(type))+'</span><span class="move-cat">'+moveCatIcon(m.cat)+'</span></div></div>';
}
function moveGridHTML(s){
  if(!s)return '';
  var arr=movesArr(s);
  if(!arr.length)return '';
  var html='<div class="dt-move-grid">'+arr.slice(0,4).map(moveGridItemHTML).join('')+'</div>';
  if(arr.length>4){
    html+='<button type="button" class="dt-more-btn" data-dt-all="'+esc(s)+'">☰ 全部技能（'+arr.length+'）</button>';
  }
  return html;
}
function showAllMoves(s){
  var arr=movesArr(s);
  subOverlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">全部技能（'+arr.length+'）</div><button class="close" data-sub-close>✕</button></div><div class="modal-body"><div class="dt-move-grid">'+arr.map(moveGridItemHTML).join('')+'</div></div></div>';
  subOverlay.classList.add('open');
}
function resolveMoveTypes(scope){var els=(scope||document).querySelectorAll('.dt-move-cell[data-move]');for(var i=0;i<els.length;i++){(function(el){var name=el.getAttribute('data-move');if(!name)return;fetchMove(name,function(d){if(d&&d.type){var lb=typeLabel(d.type);var cl=typeColor(d.type);if(!lb)return;el.setAttribute('data-mvtype',d.type);var sp=el.querySelector('.move-type');if(!sp){sp=document.createElement('span');sp.className='move-type';el.insertBefore(sp,el.firstChild);}sp.style.background=cl;sp.innerHTML=typeIconImg(d.type)+esc(lb);}});})(els[i]);}}
function toggleDtPage(){var p1=document.querySelector('.dt-page[data-dt-page="1"]');var p2=document.querySelector('.dt-page[data-dt-page="2"]');var btn=document.querySelector('[data-dt-next]');if(!p1||!p2||!btn)return;if(p1.classList.contains('active')){p1.classList.remove('active');p2.classList.add('active');btn.classList.remove('right');btn.classList.add('left');btn.textContent='◀';}else{p2.classList.remove('active');p1.classList.add('active');btn.classList.remove('left');btn.classList.add('right');btn.textContent='▶';}}
var NATURES_DB=null;
var naturesPromise=null;
function ensureNatures(){if(naturesPromise)return naturesPromise;naturesPromise=hudFetch(PKM_DATA_BASE+'natures.json').then(function(r){return r.ok?r.json():null;}).then(function(j){if(!j||typeof j!=='object'){naturesPromise=null;return NATURES_DB||{byName:{},alias:{}};}var byName={},alias={};var list=(j.data&&Array.isArray(j.data))?j.data:[];for(var i=0;i<list.length;i++){var it=list[i];if(it&&it.name)byName[it.name]=it;}var al=(j.alias&&typeof j.alias==='object'&&!Array.isArray(j.alias))?j.alias:{};for(var k in al){if(al[k])alias[k]=String(al[k]);}NATURES_DB={byName:byName,alias:alias};return NATURES_DB;}).catch(function(){naturesPromise=null;NATURES_DB=NATURES_DB||{byName:{},alias:{}};return NATURES_DB;});return naturesPromise;}
function natureLookup(n){n=t2s(String(n||'').trim());var db=NATURES_DB;if(!db||!db.byName)return null;if(db.byName[n])return db.byName[n];var k=db.alias[n];return (k&&db.byName[k])?db.byName[k]:null;}
function natureEffectText(n){
  var e=natureLookup(n);
  if(!e)return '';
  if(!e.up&&!e.down)return '无能力值变化';
  return (e.up?'+'+e.up:'')+' '+(e.down?'-'+e.down:'');
}
function showNatureInfo(name){
  var shown=esc(name);
  var render=function(){
    var e=natureLookup(name),rows='<div class="row"><span class="k">能力变化</span><span class="v">'+esc(natureEffectText(name)||'-')+'</span></div>';
    if(e&&e.like)rows+='<div class="row"><span class="k">喜欢的口味</span><span class="v">'+esc(e.like)+'</span></div>';
    if(e&&e.dislike)rows+='<div class="row"><span class="k">讨厌的口味</span><span class="v">'+esc(e.dislike)+'</span></div>';
    subOverlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+shown+'</div><button class="close" data-sub-close>✕</button></div><div class="modal-body">'+rows+'</div></div>';
    subOverlay.classList.add('open');
  };
  render();
  ensureNatures().then(render);
}
/* ── 搭档加点：可加点 = 档位(按可命令等级) − 种族值合计 ── */
var PKM_PT_KEYS=[['hp','HP'],['atk','物攻'],['def','物防'],['spa','特攻'],['spd','特防'],['spe','速度']];
function ptLabelOf(s){s=String(s||'');return s==='HP'?'H P':s;}
function pkmPartnerTier(lv){var v=num(lv,0);if(v>=70)return 550;if(v>=55)return 540;if(v>=44)return 510;if(v>=29)return 480;return 440;}
function pkmPartnerBonus(lv){var v=num(lv,0);if(v>=70)return 50;if(v>=55)return 40;if(v>=44)return 30;if(v>=29)return 20;return 15;}
function ptSplitRaw(v){var s=String(v==null?'':v).trim(),m=s.match(/[｜|]/);if(!m){if(/^方向\s*[：:]/.test(s))return{stats:'',dir:s};return{stats:s,dir:''};}return{stats:s.slice(0,m.index).trim(),dir:s.slice(m.index+1).trim()};}
function ptDirOf(v){return ptSplitRaw(v).dir.replace(/^方向\s*[：:]\s*/,'').trim();}
function ptStatsOf(v){return ptSplitRaw(v).stats;}
function ptHasStats(v){var st=ptStatsOf(v);return !!(st&&/\d/.test(st));}
function ptJoin(stats,dir){var s=String(stats||'').trim(),d=String(dir||'').trim();if((s==='无'||s==='-')&&d)s='';if(!s&&!d)return '';if(!d)return s;return s+'|方向:'+d;}
function ptNormDirKey(x){
  var t=String(x||'').trim(),tl=t.toLowerCase();
  if(!t||t==='无'||t==='-')return '';
  if(tl==='hp'||t==='体力'||t==='血量')return 'HP';
  if(t==='物攻'||t==='攻击'||t==='攻')return '物攻';
  if(t==='物防'||t==='防御'||t==='防')return '物防';
  if(t==='特攻'||t==='特功')return '特攻';
  if(t==='特防')return '特防';
  if(t==='速度'||t==='速')return '速度';
  return t;
}
function ptDirNames(v){
  var d=ptDirOf(v);if(!d)return [];
  var out=[],seen={};
  d.split(/[,\s，、\/／+·｜|]+/).forEach(function(x){
    var k=ptNormDirKey(x);
    if(k&&!seen[k]){seen[k]=1;out.push(k);}
  });
  return out;
}
function pkmIsPartnerName(species){return /^(?:(?:霸主|頭目|头目|閃光|闪光)[\s·・:：、,，\-—_~～]*)*(?:搭档|搭檔)/.test(String(species||'').trim());}
function pkmPartnerEligible(c){return !!(c&&(pkmIsPartnerName(c.species)||ptHasStats(c.partner)));}
function pkmStatSum(s){s=s||{};return num(s.hp,0)+num(s.atk,0)+num(s.def,0)+num(s.spa,0)+num(s.spd,0)+num(s.spe,0);}
function pkmPartnerParse(str){
  var out={hp:0,atk:0,def:0,spa:0,spd:0,spe:0},s=ptStatsOf(str),m;
  var re=/(?:^|[,\s，;；｜|])(HP|物攻|物防|特攻|特防|速度|防御|攻击|速|攻|防)\s*([+\-]?)\s*(\d+)/gi;
  while((m=re.exec(s))){
    var k=m[1].toUpperCase()==='HP'?'hp':m[1]==='特攻'?'spa':m[1]==='特防'?'spd':(m[1]==='速'||m[1]==='速度')?'spe':(m[1]==='攻'||m[1]==='攻击'||m[1]==='物攻')?'atk':'def';
    out[k]=(m[2]==='-'?-1:1)*num(m[3],0);
  }
  return out;
}
function pkmPartnerObjOf(box){
  if(!box)return null;
  var slot=String(box.getAttribute('data-pt-slot')||''),where=String(box.getAttribute('data-pt-where')||'team'),bn=String(box.getAttribute('data-pt-box')||'');
  if(where==='box'&&bn){var bx=(stat_data.盒子||{})[bn];return (bx&&bx[slot])||null;}
  return ((stat_data.队伍||{})[slot])||null;
}
var __pkmPtZeroDirty=false;
var PKM_PT_ZERO=pkmPartnerFitStr({});
function pkmPartnerAutoZero(obj,info){
  /* 新版搭档倾向：加值段由 AI 按培育方向累计，HUD 不自动清/改数据（旧版这里会清零假数据，现已停用） */
  return false;
}
function pkmPartnerFitStr(o){var a=[];for(var i=0;i<PKM_PT_KEYS.length;i++){a.push(PKM_PT_KEYS[i][1]+'+'+num(o&&o[PKM_PT_KEYS[i][0]],0));}return a.join(',');}
function pkmPartnerFit(pts,cap){
  var order=['spe','spd','spa','def','atk','hp'],total=pkmStatSum(pts);
  for(var i=0;i<order.length&&total>cap;i++){
    var k=order[i],take=Math.min(pts[k],total-cap);
    if(take>0){pts[k]-=take;total-=take;}
  }
  return pts;
}
function pkmPartnerInputClamp(el){
  if(!el)return;
  var box=typeof el.closest==='function'?el.closest('[data-ptbox]'):null;
  if(!box)return;
  if(String(el.value)===''){pkmPartnerRecalc(box);return;}
  var cap=num(box.getAttribute('data-pt-cap'),0),ins=box.querySelectorAll('[data-pt]'),others=0,i;
  for(i=0;i<ins.length;i++)if(ins[i]!==el)others+=Math.max(0,Math.floor(num(ins[i].value,0)));
  var room=Math.max(0,cap-others);
  var v=Math.max(0,Math.floor(num(el.value,0)));
  if(v>room)v=room;
  if(String(el.value)!==String(v))el.value=v;
  pkmPartnerRecalc(box);
}
function pkmPartnerInfo(partnerStr,stats){
  var cmd=num((stat_data.训练家||{}).可命令等级,10);
  var tier=pkmPartnerTier(cmd),bonus=pkmPartnerBonus(cmd);
  var base=stats?pkmStatSum(stats):0;
  var over=base>0&&base>=tier;
  var cap=base>0?(over?bonus:Math.max(0,tier-base)):0;
  var pts=pkmPartnerParse(partnerStr);
  var used=pkmStatSum(pts);
  return {cmd:cmd,tier:tier,bonus:bonus,over:over,base:base,cap:cap,pts:pts,used:used,left:cap-used};
}
function pkmPartnerStats(name,cb,en,icon){
  name=String(name||'').trim();
  if(!name){cb(null);return;}
  var ds=null;
  try{
    diySyncFromStorage(false);
    var dh=hudDiyLookup(name);
    if(dh)ds=(dh.stage&&dh.stage.stats)||(dh.root&&dh.root.stats)||null;
  }catch(e){}
  if(ds&&pkmStatSum(ds)>0){cb(ds);return;}
  en=String(en||'').trim();
  var iconHint=String(icon||'').trim().replace(/^.*[\/\\]/,'').replace(/[?#].*$/,'');
  function isTempForm(f){
    if(!f)return false;
    var fn=String(f.name||''),fe=String(f.en||'').toLowerCase(),fu=String(f.suffix||'').toLowerCase();
    return /-(mega|gmax|primal|eternamax|ultra)(?=$|-)/.test(fe)||/-(mega|gmax|primal|eternamax|ultra)(?=$|-)/.test(fu)||/^(Mega|mega|超级|超极巨|原始)/.test(fn);
  }
  function pickStats(d){
    var stats=null;
    if(d&&d.forms&&d.forms.length){
      var hasBase=false,k;
      for(k=0;k<d.forms.length;k++){if(d.forms[k]&&d.forms[k].base){hasBase=true;break;}}
      function isBaseF(i){return hasBase?!!(d.forms[i]&&d.forms[i].base):(i===0);}
      function okForm(i){return i>=0&&d.forms[i]&&!isTempForm(d.forms[i])&&d.forms[i].stats&&pkmStatSum(d.forms[i].stats)>0;}
      var idx=-1,ti;
      if(pkmFormParse(name).form){ti=pkmFormHintIdx(d.forms,name);if(okForm(ti))idx=ti;}
      if(idx<0&&iconHint){ti=pkmFormHintIdx(d.forms,iconHint);if(okForm(ti)&&!isBaseF(ti))idx=ti;}
      if(idx<0&&en){ti=pkmFormHintIdx(d.forms,en);if(okForm(ti)&&!isBaseF(ti))idx=ti;}
      if(idx<0&&iconHint){ti=pkmFormHintIdx(d.forms,iconHint);if(okForm(ti))idx=ti;}
      if(idx<0&&en){ti=pkmFormHintIdx(d.forms,en);if(okForm(ti))idx=ti;}
      if(idx<0){ti=pkmFormHintIdx(d.forms,name);if(okForm(ti))idx=ti;}
      if(idx>=0)return d.forms[idx].stats;
      for(var i=0;i<d.forms.length;i++){if(d.forms[i]&&d.forms[i].base&&d.forms[i].stats){stats=d.forms[i].stats;break;}}
      if(!stats&&d.forms[0])stats=d.forms[0].stats;
    }
    return stats;
  }
  function query(n,done){
    pkmDbLoad('dex','dex-list.json',['en','name'],function(store){
      var b=pkmFormParse(n).base||n;
      var hit=(store&&pkmDbLookup('dex',n))||(store&&pkmDbLookup('dex',b))||(store&&pkmDbLookupPrefix('dex',b));
      var no=hit?(parseInt(hit.no,10)||0):0;
      fetchPokemon(n,no,function(d){done(pickStats(d));});
    });
  }
  query(name,function(stats){
    if(stats||!en||en.toLowerCase()===name.toLowerCase()){cb(stats);return;}
    query(en,cb);
  });
}
function partnerRowHTML(v,species){
  var raw=String(v==null?'':v).trim();
  if(!raw||raw==='无')return '';
  var dirs=ptDirNames(raw),has=ptHasStats(raw),o=pkmPartnerParse(raw),chips='';
  for(var j=0;j<PKM_PT_KEYS.length;j++){var n=num(o[PKM_PT_KEYS[j][0]],0);if(n>0)chips+='<span style="display:inline-block;margin-right:5px;padding:0 6px;border-radius:8px;background:rgba(74,143,212,.25);border:1px solid var(--frame);font-size:.76rem">'+ptLabelOf(PKM_PT_KEYS[j][1])+'+'+n+'</span>';}
  var d=dirs.length?dirs.map(function(x){return '<span style="display:inline-block;margin-right:4px;font-weight:600">'+esc(x)+'</span>';}).join(''):'<span class="dim">未设</span>';
  return '<div class="row"><span class="k">搭档倾向</span><span class="v"><span class="dim">方向</span> '+d+(has?(' <span class="dim">加点</span> '+(chips||'<span class="dim">全 +0</span>')):' <span class="dim">'+(pkmIsPartnerName(species)?'已觉醒·加点待写入':'未觉醒')+'</span>')+'</span></div>';
}
function evoRowHTML(c){
  if(!c||(c.where!=='team'&&c.where!=='box'))return '';
  var v=(c.evo==='拒绝')?'拒绝':'询问';
  return '<div class="row"><span class="k">进化</span><span class="v"><button class="act-btn" data-evo-toggle style="padding:2px 10px;font-size:.8rem;display:inline-block">'+v+' ⇄</button></span></div>';
}
function pkmObjOfCard(c){
  if(!c)return null;
  if(c.where==='box'&&c.boxName){var bx=(stat_data.盒子||{})[c.boxName];return (bx&&bx[String(c.slot)])||null;}
  return ((stat_data.队伍||{})[String(c.slot)])||null;
}
function pkmPartnerBlockHTML(c){
  return '<button class="act-btn" data-pt-open>搭档倾向<span class="pt-dot" data-pt-dot-btn style="display:none"></span></button>';
}
var pkmPartnerSeq=0;
function pkmPartnerOpen(card){
  if(!card||!overlay)return;
  var seq=++pkmPartnerSeq;
  var slot=String(card.slot||''),where=String(card.where||'team'),bn=String(card.boxName||'');
  var name=String(card.species||card.name||'');
  clearBack();
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">搭档倾向 · '+esc(pkmHideNamePrefix(name))+'</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row block" data-ptbox data-pt-slot="'+esc(slot)+'" data-pt-where="'+esc(where)+'" data-pt-box="'+esc(bn)+'"><span class="v dim">读取种族值…</span></div></div></div>';
  overlay.classList.add('open');
  pkmPartnerStats(pkmHideNamePrefix(name),function(stats){
    if(seq!==pkmPartnerSeq||!overlay||!overlay.classList.contains('open'))return;
    var box=overlay.querySelector('[data-ptbox]');
    if(!box)return;
    var obj=pkmPartnerObjOf(box);
    if(obj&&pkmPartnerAutoZero(obj,pkmPartnerInfo(obj.搭档倾向,stats))&&card)card.partner=obj.搭档倾向;
    pkmPartnerDraw(box,stats,card);
  },card&&card.enname,card&&card.icon);
}
function pkmPartnerDraw(box,stats,card){
  if(!box)return;
  var raw=String((card&&card.partner)||'');
  var info=pkmPartnerInfo(raw,stats);
  var validKeys=PKM_PT_KEYS.map(function(x){return x[1];});
  var dirs=ptDirNames(raw).filter(function(k){return validKeys.indexOf(k)>=0;}).slice(0,2),hasStat=ptHasStats(raw);
  box.setAttribute('data-pt-cap',String(info.cap));
  box.setAttribute('data-pt-dir',dirs.join(','));
  var btnOn='padding:6px 12px;border-radius:15px;border:1px solid var(--pk-blue,#4a8fd4);background:rgba(74,143,212,.38);color:var(--text);font-family:inherit;font-size:.85rem;cursor:pointer';
  var btnOff='padding:6px 12px;border-radius:15px;border:1px solid var(--frame);background:rgba(43,74,111,.5);color:var(--text);font-family:inherit;font-size:.85rem;cursor:pointer';
  var dirBtns='';
  for(var i=0;i<PKM_PT_KEYS.length;i++){
    var k=PKM_PT_KEYS[i][1],on=dirs.indexOf(k)>=0;
    dirBtns+='<button type="button" data-pt-dir-opt="'+k+'" style="'+(on?btnOn:btnOff)+'">'+ptLabelOf(k)+'</button>';
  }
  var o=pkmPartnerParse(raw),chips='';
  for(var j=0;j<PKM_PT_KEYS.length;j++){
    var n=num(o[PKM_PT_KEYS[j][0]],0);
    if(n>0)chips+='<span style="display:inline-block;margin:0 5px 4px 0;padding:1px 7px;border-radius:9px;background:rgba(74,143,212,.25);border:1px solid var(--frame);font-size:.78rem">'+ptLabelOf(PKM_PT_KEYS[j][1])+'+'+n+'</span>';
  }
  if(!hasStat)chips='<span class="dim" style="font-size:.78rem">'+(pkmIsPartnerName(card&&card.species)?'已觉醒，加点待 AI 写入':'未觉醒（加点由 AI 在觉醒/累计时写入）')+'</span>';
  else if(!chips)chips='<span class="dim" style="font-size:.78rem">全 +0</span>';
  var capLine=info.base?('档位上限 '+info.tier+'｜原种族值 '+info.base+'｜'+(info.over?((info.base>info.tier?'已超上限':'已达上限')+'·额外可加 '+info.cap):('可加 '+info.cap))+'<br>已用 <b data-pt-used>'+info.used+'</b>｜剩 <b data-pt-left style="'+(info.left<0?'color:#ff8a8a':'')+'">'+info.left+'</b>'):'<span class="dim">读不到这只的种族值，档位信息暂缺（不影响改方向）</span>';
  box.innerHTML='<div style="width:100%;text-align:center;font-size:.86rem;line-height:1.9">'+capLine+'</div>'
    +'<div style="width:100%;margin-top:14px;font-size:.82rem;opacity:.78;text-align:center">培育方向（最多选 2 项）</div>'
    +'<div style="width:100%;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:8px">'+dirBtns+'</div>'
    +'<div style="width:100%;margin-top:16px;text-align:center"><div style="font-size:.82rem;opacity:.78;margin-bottom:5px">当前加点</div><div>'+chips+'</div></div>'
    +'<div style="width:100%;display:flex;justify-content:center;margin-top:18px"><button class="act-btn" data-pt-save style="width:62%;max-width:240px;padding:11px 0;font-size:1rem">确定</button></div>';
  var btns=box.querySelectorAll('[data-pt-dir-opt]');
  for(var b=0;b<btns.length;b++)btns[b].addEventListener('click',function(e){
    e.stopPropagation();e.preventDefault();
    var cur=String(box.getAttribute('data-pt-dir')||'').split(',').filter(Boolean);
    var v=this.getAttribute('data-pt-dir-opt');
    var idx=cur.indexOf(v);
    if(idx>=0)cur.splice(idx,1);
    else{if(cur.length>=2)cur.shift();cur.push(v);}
    box.setAttribute('data-pt-dir',cur.join(','));
    var all=box.querySelectorAll('[data-pt-dir-opt]');
    for(var q=0;q<all.length;q++)all[q].setAttribute('style',cur.indexOf(all[q].getAttribute('data-pt-dir-opt'))>=0?btnOn:btnOff);
  });
  var ok=box.querySelector('[data-pt-save]');
  if(ok)ok.addEventListener('click',function(e){e.stopPropagation();e.preventDefault();pkmPartnerSave(box,card);});
}
function pkmPartnerRecalc(box){
  if(!box)return 0;
  var cap=num(box.getAttribute('data-pt-cap'),0),ins=box.querySelectorAll('[data-pt]'),used=0,i;
  for(i=0;i<ins.length;i++)used+=Math.max(0,Math.floor(num(ins[i].value,0)));
  var left=cap-used;
  var lv=box.querySelector('[data-pt-left]');if(lv){lv.textContent=left;lv.style.color=left<0?'#ff8a8a':'';}
  var ud=box.querySelector('[data-pt-used]');if(ud)ud.textContent=used;
  return left;
}
function pkmPartnerSave(box,card){
  var obj=pkmPartnerObjOf(box);if(!obj)return false;
  if(!hudAssertPokemonMutable(obj,'修改搭档倾向'))return false;
  var dirs=String(box.getAttribute('data-pt-dir')||'').split(',').filter(Boolean).slice(0,2);
  var v=ptJoin(ptStatsOf(obj.搭档倾向),dirs.join(','));
  obj.搭档倾向=v;
  if(card)card.partner=v;
  var done=function(){pkmPartnerBackDetail();};
  try{pkmHudPersistStatData().then(done,done);}catch(e){done();}
  return true;
}
function pkmPartnerBackDetail(){
  var c=currentDetailCard;
  if(c&&overlay){
    overlay.innerHTML=detailHTML(c);
    overlay.classList.add('open');
    resolvePkmImgs(overlay);resolveMoveTypes(overlay);resolveItemImgs(overlay);hudResolvePkidbImages(overlay);
    pkmPartnerDotsRefresh(overlay);
  }else if(overlay){overlay.classList.remove('open');clearBack();}
  pkmHudRenderCurrent();
}
function pkmPartnerDotsRefresh(scope){
  /* 新版搭档加点由 AI 写入且只读，不再在卡片/按钮上常亮无法消除的红点 */
  var root=scope||document;
  if(!root||!root.querySelectorAll)return;
  var list=root.querySelectorAll('[data-pt-dot],[data-pt-dot-btn]');
  for(var i=0;i<list.length;i++)list[i].style.display='none';
}
function detailHTML(c){var gi=genderOf(c.gender);var isTotem=/霸主|头目|頭目/i.test(c.name+' '+c.species);var sprite=pkImgHTML(c.species,c.icon,c.shiny,'dt-big');var ballIcon=c.ball?'<span class="item-icon placeholder item-wiki" data-item="'+esc(c.ball)+'" data-item-en="'+esc(c.ballEn||'')+'" data-cls="ball-icon dt-ball">?</span>':'';var itName=(c.item&&c.item!=='无')?c.item:'';
var hold=itName?('持有物：<span class="abi-link" data-item="'+esc(itName)+'" data-item-en="'+esc(c.itemEn||'')+'">'+esc(itName)+'</span>'):'持有物：无';var p1='<div class="dt-top">'+ballIcon+'<span class="dt-name">'+esc(pkmHideNamePrefix(c.name))+(isTotem?' <img class="mega-ic" style="font-size:clamp(.74rem,2.8vw,.88rem)" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/头目.png')+'" alt="头目/霸主" onerror="this.remove()">':'')+(c.shiny?' <img class="mega-ic" style="font-size:clamp(.74rem,2.8vw,.88rem)" src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/闪光.png')+'" alt="闪光" onerror="this.remove()">':'')+(pkmPartnerEligible(c)?' '+partnerIcon():'')+'&nbsp;<span class="gender-sym '+gi.cls+'">'+gi.sym+'</span></span></div><div class="dt-sprite">'+sprite+'</div><div class="dt-lv">Lv.'+c.level+'</div><div class="dt-hold">'+hold+'</div>'+moveGridHTML(c.skills);var p2='<div class="row"><span class="k">属性</span>'+detailTypesHTML(c.attr1,c.attr2)+'</div><div class="row"><span class="k">性格</span><span class="v">'+(c.nature?'<span class="abi-link" data-nature="'+esc(c.nature)+'">'+esc(c.nature)+'</span>':'-')+'</span></div>'+evoRowHTML(c)+'<div class="row"><span class="k">特性</span><span class="v">'+(c.ability?abiLinksHTML(c.ability):'-')+'</span></div>'+(c.status?'<div class="row"><span class="k">异常状态</span><span class="v">'+statusTag(c.status)+'</span></div>':'')+'<div class="row"><span class="k">HP</span><span class="v">'+c.hpCur+'/'+c.hpMax+'</span></div>'+(c.intimacy!==''?'<div class="row"><span class="k">亲密度</span><span class="v">'+esc(c.intimacy)+'/255</span></div>':'')+(c.hatch?'<div class="row"><span class="k">孵化剩余</span><span class="v">'+esc(c.hatch)+'</span></div>':'')+partnerRowHTML(c.partner,c.species)+'<div class="row"><span class="k">经验</span><span class="v">'+esc(c.exp||'-')+'</span></div><div class="row"><span class="k">个体值</span>'+ivsHTML(c.iv)+'</div>';var hudActions='';
if(c.where==='team') hudActions+='<button class="act-btn" data-pkm-store>存入盒子</button>';
if(c.where==='box' && c.boxName) hudActions+='<button class="act-btn" data-pkm-withdraw>取出到队伍</button>';
if(c.where==='box' && c.boxName) hudActions+='<button class="act-btn" data-pkm-movebox>切换盒子</button>';
if(c.item && c.item!=='无') hudActions+='<button class="act-btn" data-pkm-unequip>卸下道具</button>';
hudActions+='<button class="act-btn" data-pkm-equip>携带道具</button>';
hudActions+='<button class="act-btn" data-pkm-dex-info data-dex-check="'+esc(c.species||c.name||'')+'" data-dex-en="'+esc(c.enname||'')+'">图鉴</button>';
hudActions+=pkmPartnerBlockHTML(c);
if(hudActions) hudActions='<div class="action-btns" style="margin-top:10px">'+hudActions+'</div>';
return '<div class="modal detail-modal one"><div class="modal-head"><div class="modal-name">宝可梦详情</div><button class="close" data-close>✕</button></div><div class="modal-body">'+p1+'<div class="dt-sep"></div>'+p2+hudActions+'</div></div>';}

function actionHTML(raw,key){var m=nearbyCategoryMeta(raw),p=m.pokemon,img=pkImgHTML(p.名字,p.图标,m.shiny,'action-img'),badges=nearbyPillsHTML(m)+nearbyTypeBarHTML(m),marks=nearbyNameIconsHTML(m);return '<div class="modal"><div class="modal-head"><div class="modal-name">选择行动</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="action-pkm nearby-action-head '+nearbyCellClasses(m)+'" style="'+nearbyCellStyle(m)+'"><div class="nb-edge"></div><div class="nearby-action-img">'+img+'</div><div class="action-info"><div class="nearby-name nearby-action-name">'+esc(pkmHideNamePrefix(p.名字))+' <span class="nb-name-icons">'+marks+'</span></div><div class="nb-pillbar nearby-action-pills">'+badges+'</div><div class="nearby-sub">数量 ×'+num(p.数量,1)+'</div></div></div><div class="action-btns"><button class="act-btn" data-action="对战" data-key="'+esc(key)+'">⚔️ 对战</button><button class="act-btn" data-action="捕捉" data-key="'+esc(key)+'">🔴 捕捉</button><button class="act-btn" data-action="观察" data-key="'+esc(key)+'">👀 观察</button><button class="act-btn act-dex-btn" data-pkm-dex="1" data-key="'+esc(key)+'" data-dex-check="'+esc(p.名字||'')+'" data-dex-en="'+esc(p.英文名||'')+'">📖 图鉴</button></div></div></div>';}

function sendMessage(text){
  try{
    var w=WIN;
    var ta=w.document.querySelector('#send_textarea');
    var sb=w.document.querySelector('#send_but')||w.document.querySelector('button#send_but')||w.document.querySelector('[data-testid="send-button"]');
    if(ta&&sb){
      try{
        var proto=(WIN.HTMLTextAreaElement&&WIN.HTMLTextAreaElement.prototype)||(w.HTMLTextAreaElement&&w.HTMLTextAreaElement.prototype);
        var set=proto?Object.getOwnPropertyDescriptor(proto,'value'):null;
        if(set&&set.set){set.set.call(ta,text);}else{ta.value=text;}
      }catch(e){ta.value=text;}
      try{ta.dispatchEvent(new Event('input',{bubbles:true}));}catch(e){}
      try{ta.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){}
      sb.click();return;
    }
    w.postMessage({type:'send_message',message:text},'*');return;
  }catch(e){}
  alert('已生成指令：'+text);
}
function sendAction(pkm,action){var map={对战:'我要向'+pkm.名字+'发起对战。',捕捉:'我要收服'+pkm.名字+'。',观察:'我要观察'+pkm.名字+'的举动。'};var text=map[action]||('我'+action+pkm.名字+'。');var ov=document.querySelector('.overlay');if(ov)ov.classList.remove('open');if(!fillInput(text))sendMessage(text);}

function menuHTML(){return '<div class="menu-grid">'+MENU.map(function(m){var sz=getIconSize('m-'+m.key);var icon=m.img?'<span class="menu-icon-wrap"><img class="menu-icon" src="'+esc(m.img)+'" referrerpolicy="origin" style="width:'+sz+'px;height:'+sz+'px"></span>':'<span class="menu-icon-wrap"><span class="menu-emoji" style="font-size:'+sz+'px">'+esc(m.emoji)+'</span></span>';var badge=(m.key==='settings'&&pkHasUpdate)?'<span class="menu-badge">新</span>':'';return '<div class="menu-item" data-page="'+esc(m.key)+'"><div class="menu-item-inner">'+icon+'<span class="menu-label">'+esc(m.label)+badge+'</span></div></div>';}).join('')+'</div>';}

var clearTarget='all',clearStep=0;
var itemClickEnabled=true;
try{var _ic=localStorage.getItem('pk_itemclick');itemClickEnabled=(_ic==null)||(_ic==='1');}catch(e){itemClickEnabled=true;}
function devUnlocked(){try{return localStorage.getItem('pk_dev_unlock')==='1';}catch(e){return false;}}
function setDevUnlock(v){try{if(v)localStorage.setItem('pk_dev_unlock','1');else localStorage.removeItem('pk_dev_unlock');}catch(e){}}
function devPanelOn(){try{return localStorage.getItem('pk_dev_panel')==='1';}catch(e){return false;}}
function setDevPanelOn(v){try{if(v)localStorage.setItem('pk_dev_panel','1');else localStorage.removeItem('pk_dev_panel');}catch(e){}}
function devPanelHTML(errMsg){
  if(!devPanelOn()){
    return '<div id="dev-status" class="dim" style="font-size:.72rem;margin-top:6px">'+(errMsg?esc(errMsg):'未解锁（输入密码后出现「全图鉴」选项）')+'</div>';
  }
  var fullChk=devUnlocked()?' checked':'';
  return '<div class="dim" style="font-size:.72rem;margin-top:6px">✨ 开发者选项已解锁</div>'+
    '<div class="set-title" style="margin-top:10px">全图鉴</div>'+
    '<div class="set-opts"><label class="set-opt"><input type="checkbox" data-toggle="devfull"'+fullChk+'>解锁全部图鉴（图鉴里可见全宝可梦）</label></div>';
}
function bindDevPanel(){
  var df=pageOverlay.querySelector('input[data-toggle="devfull"]');
  if(df){df.addEventListener('change',function(){setDevUnlock(df.checked);});}
}
function bindRandomMode(container){
  container=container||pageOverlay;
  var rm=container.querySelector('input[data-toggle="randommode"]');
  if(rm){rm.addEventListener('change',function(){if(rm.checked){if(randomModeEnabled)return;randomModeOn();}else{if(!randomModeEnabled)return;randomModeOff();}});}
  var rmc=container.querySelector('#random-mode-content');
  if(rmc){rmc.addEventListener('input',function(){randomModeSaveContent(rmc.value);});}
  var rap=container.querySelector('[data-random-apply]');
  if(rap){rap.addEventListener('click',function(e){e.stopPropagation();randomModeApply();});}
  var rr=container.querySelector('[data-random-restore]');
  if(rr){rr.addEventListener('click',function(e){e.stopPropagation();randomModeRestore();});}
  randomModeSyncUI();
}
var ICON_CFG=[
  {id:'q-box',label:'快捷·盒子',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/盒子.png'),def:22},
  {id:'q-pokedex',label:'快捷·图鉴',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/图鉴.png'),def:16},
  {id:'q-breeding',label:'快捷·繁育',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/繁育.png'),def:16},
  {id:'q-typechart',label:'快捷·克制表',emoji:'⚡',def:15},
{id:'q-map',label:'快捷·地图',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/地图.png'),def:15},
  {id:'m-bag',label:'菜单·背包',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/背包.png'),def:30},
  {id:'m-box',label:'菜单·盒子',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/盒子.png'),def:30},
  {id:'m-breeding',label:'菜单·繁育',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/繁育.png'),def:20},
  {id:'m-pokedex',label:'菜单·图鉴',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/图鉴.png'),def:30},
  {id:'m-rel',label:'菜单·人际关系',emoji:'💬',def:22},
  {id:'m-rivals',label:'菜单·劲敌',emoji:'👥',def:22},
  {id:'m-badge',label:'菜单·徽章盒',emoji:'🏅',def:22},
  {id:'m-milestone',label:'菜单·履历',emoji:'📜',def:22},
  {id:'m-diy',label:'菜单·DIY',emoji:'🛠️',def:22},
  {id:'m-map',label:'菜单·地图',src:pkmRepoFirst(PKM_DATA_BASE+'UI/ui/地图.png'),def:22},
  {id:'m-settings',label:'菜单·设置',emoji:'⚙️',def:22}
];
function getIconSize(id){
  var c=ICON_CFG.find(function(x){return x.id===id;});
  var d=c?c.def:30;
  try{var m=JSON.parse(localStorage.getItem('pk_iconsize')||'{}');var v=m[id];return (v!=null&&!isNaN(Number(v)))?Number(v):d;}catch(e){return d;}
}
function iszIconHTML(c,sz){return c.src?'<img src="'+esc(c.src)+'" referrerpolicy="origin" style="width:'+sz+'px;height:'+sz+'px;object-fit:contain;image-rendering:pixelated">':'<span style="font-size:'+sz+'px;line-height:1">'+esc(c.emoji)+'</span>';}
function iconSizeListHTML(){
  var h='';
  for(var i=0;i<ICON_CFG.length;i++){
    var c=ICON_CFG[i],sz=getIconSize(c.id);
    h+='<div class="item-entry" style="align-items:center"><span id="isz-pv-'+esc(c.id)+'" style="width:64px;height:64px;flex-shrink:0;display:flex;align-items:center;justify-content:center;overflow:hidden">'+iszIconHTML(c,sz)+'</span><span class="item-name">'+esc(c.label)+'</span><span style="display:flex;align-items:center;gap:6px;flex-shrink:0"><button class="btn-small" data-isz-minus="'+esc(c.id)+'">－</button><input type="number" id="isz-'+esc(c.id)+'" value="'+sz+'" min="8" max="60" style="width:50px;box-sizing:border-box;padding:4px 6px;font-family:inherit;font-size:.82rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none;text-align:center"><button class="btn-small" data-isz-plus="'+esc(c.id)+'">＋</button></span></div>';
  }
  return h;
}
var fabSize=54;
try{var _fs=parseInt(localStorage.getItem('pk_fabsize'),10);if(_fs>=40&&_fs<=100)fabSize=_fs;}catch(e){}
var inlineH=500;
try{var _ih=parseInt(localStorage.getItem('pk_inline_h'),10);if(_ih>=320&&_ih<=900)inlineH=_ih;}catch(e){}
function applyInlineH(el){
  el=el||document.getElementById('pkm-hud-inline');
  if(el){try{el.style.setProperty('--pkm-inline-h',inlineH+'px');}catch(e){}}
}
var FAB_IMG_DEFAULT=pkmRepoFirst(PKM_DATA_BASE+'UI/ui/悬浮球.png');
var fabImg='';
try{fabImg=localStorage.getItem('pk_fabimg')||'';}catch(e){fabImg='';}
function applyFabSize(){
  var btn=document.getElementById('pkm-hud-btn');
  if(btn){
    btn.style.width=fabSize+'px';
    btn.style.height=fabSize+'px';
    btn.style.fontSize=Math.round(fabSize*0.48)+'px';
    var im=btn.querySelector('img');
    if(im){im.style.width=(fabSize-8)+'px';im.style.height=(fabSize-8)+'px';}
    try{
      var vw2=WIN.innerWidth||360, vh2=WIN.innerHeight||640;
      var l=parseFloat(btn.style.left)||0;
      var t=parseFloat(btn.style.top)||0;
      var nl=Math.max(0,Math.min(l,vw2-fabSize));
      var nt=Math.max(0,Math.min(t,vh2-fabSize));
      if(nl!==l||nt!==t){
        btn.style.left=nl+'px';
        btn.style.top=nt+'px';
        try{localStorage.setItem('pkm_fab_pos',JSON.stringify({l:nl,t:nt}));}catch(e){}
      }
    }catch(e){}
  }
  try{localStorage.setItem('pk_fabsize',String(fabSize));}catch(e){}
}
function openFabSize(){
  clearBack();
  overlay.innerHTML='<div class="modal" style="max-width:420px"><div class="modal-head"><div class="modal-name">悬浮球大小</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    '<div style="display:flex;align-items:center;justify-content:center;padding:14px 0"><span id="fab-pv" style="display:flex;align-items:center;justify-content:center;width:'+fabSize+'px;height:'+fabSize+'px;border-radius:50%;background:radial-gradient(circle at 30% 30%,#5a7db0,#2b4a6f);border:2px solid #7d95b5;box-shadow:0 4px 14px rgba(0,0,0,.5),0 0 12px rgba(124,196,248,.35);overflow:hidden;color:#fff;font-size:26px"><img src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/悬浮球.png')+'" onerror="this.outerHTML=\'⚪\'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;pointer-events:none"></span></div>'+
    '<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:10px 0"><button class="btn-small" data-fab-minus>－</button><input type="number" id="fab-size" value="'+fabSize+'" min="40" max="100" style="width:80px;box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.9rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none;text-align:center"><button class="btn-small" data-fab-plus>＋</button></div>'+
    '<div class="dim" style="font-size:.72rem;text-align:center;margin-bottom:4px">范围 40 ~ 100 px（默认 54）</div>'+
    '<div class="action-btns" style="margin-top:12px"><button class="act-btn" data-fab-apply>✔ 应用</button><button class="act-btn" data-fab-reset>↺ 恢复默认</button></div>'+
    '</div></div>';
  overlay.classList.add('open');
}
function fabStep(d){
  var v=Math.max(40,Math.min(100,fabSize+d));
  fabSize=v;
  var el=document.getElementById('fab-size');
  if(el)el.value=v;
  var pv=document.getElementById('fab-pv');
  if(pv){pv.style.width=v+'px';pv.style.height=v+'px';}
}
function fabApply(){
  var el=document.getElementById('fab-size');
  var v=el?parseInt(el.value,10):NaN;
  if(!isNaN(v))fabSize=Math.max(40,Math.min(100,v));
  applyFabSize();
  overlay.classList.remove('open');
  hudMsg('悬浮球大小已应用：'+fabSize+'px');
}
function fabReset(){
  fabSize=54;
  applyFabSize();
  overlay.classList.remove('open');
  hudMsg('悬浮球大小已恢复默认 54px');
}
function openInlineH(){
  clearBack();
  overlay.innerHTML='<div class="modal" style="max-width:420px"><div class="modal-head"><div class="modal-name">内嵌模式高度</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    '<div style="display:flex;align-items:center;justify-content:center;padding:10px 0"><span style="font-size:1rem;font-weight:800;color:var(--text)">内嵌内容区高度：<span id="inline-h-val2">'+inlineH+'</span> px</span></div>'+
    '<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:10px 0"><button class="btn-small" data-inline-h-minus>－</button><input type="number" id="inline-h-num" value="'+inlineH+'" min="320" max="900" step="10" style="width:90px;box-sizing:border-box;padding:6px 8px;font-family:inherit;font-size:.9rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none;text-align:center"><button class="btn-small" data-inline-h-plus>＋</button></div>'+
    '<div class="dim" style="font-size:.72rem;text-align:center;margin-bottom:4px">范围 320 ~ 900 px（默认 500；手机窄屏默认 400，手动设置后所有宽度都用此值）</div>'+
    '<div class="action-btns" style="margin-top:12px"><button class="act-btn" data-inline-h-apply>✔ 应用</button><button class="act-btn" data-inline-h-reset>↺ 恢复默认</button></div>'+
    '</div></div>';
  overlay.classList.add('open');
}
function inlineHStep(d){
  inlineH=Math.max(320,Math.min(900,inlineH+d));
  var el=document.getElementById('inline-h-num');
  if(el)el.value=inlineH;
  var v=document.getElementById('inline-h-val2');
  if(v)v.textContent=inlineH;
}
function inlineHApply(){
  var el=document.getElementById('inline-h-num');
  var v=el?parseInt(el.value,10):NaN;
  if(!isNaN(v))inlineH=Math.max(320,Math.min(900,v));
  applyInlineH();
  try{localStorage.setItem('pk_inline_h',String(inlineH));}catch(e){}
  overlay.classList.remove('open');
  hudMsg('内嵌模式高度已应用：'+inlineH+'px');
}
function inlineHReset(){
  inlineH=500;
  applyInlineH();
  try{localStorage.setItem('pk_inline_h',String(inlineH));}catch(e){}
  overlay.classList.remove('open');
  hudMsg('内嵌模式高度已恢复默认 500px');
}
function applyFabImg(){
  var btn=document.getElementById('pkm-hud-btn');
  if(btn){
    var src=fabImg||FAB_IMG_DEFAULT;
    var im=btn.querySelector('img');
    if(!im){
      btn.textContent='';
      im=document.createElement('img');
      im.style.width=(fabSize-8)+'px';
      im.style.height=(fabSize-8)+'px';
      im.style.objectFit='cover';
      im.style.borderRadius='50%';
      im.style.pointerEvents='none';
      im.onerror=function(){var p=this.parentNode;this.remove();if(p)p.textContent='⚪';};
      btn.appendChild(im);
    }
    im.src=src;
  }
  try{if(fabImg){localStorage.setItem('pk_fabimg',fabImg);}else{localStorage.removeItem('pk_fabimg');}}catch(e){}
}
function fabImgPreview(src){
  src=String(src||'').trim();
  var pv=document.getElementById('fab-img-pv');
  if(pv){pv.innerHTML='<img id="fab-img-pv-img" src="'+esc(src)+'" onerror="this.outerHTML=\'⚪\'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;pointer-events:none">';}
}
function openFabImg(){
  clearBack();
  var cur=fabImg||FAB_IMG_DEFAULT;
  overlay.innerHTML='<div class="modal" style="max-width:460px"><div class="modal-head"><div class="modal-name">悬浮球图片</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    '<div style="display:flex;align-items:center;justify-content:center;padding:14px 0"><span id="fab-img-pv" style="display:flex;align-items:center;justify-content:center;width:'+fabSize+'px;height:'+fabSize+'px;border-radius:50%;background:radial-gradient(circle at 30% 30%,#5a7db0,#2b4a6f);border:2px solid #7d95b5;box-shadow:0 4px 14px rgba(0,0,0,.5),0 0 12px rgba(124,196,248,.35);overflow:hidden;color:#fff;font-size:26px"><img id="fab-img-pv-img" src="'+esc(cur)+'" onerror="this.outerHTML=\'⚪\'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;pointer-events:none"></span></div>'+
    '<div class="set-title" style="margin-left:0;margin-top:4px">选择图片</div>'+
    '<input type="text" id="fab-img-url" placeholder="粘贴图片链接（http/https 或 data:image/...）" value="'+esc(fabImg)+'" style="'+DIY_INPUT_STYLE+'">'+
    '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><button class="btn-small" id="fab-img-upload" type="button">📁 上传本地图片</button><input type="file" id="fab-img-file" accept="image/*" style="display:none"><span class="dim" style="font-size:.7rem">建议 ≤800KB</span></div>'+
    '<div class="action-btns" style="margin-top:10px"><button class="act-btn" data-fab-img-apply>✔ 应用</button><button class="act-btn" data-fab-img-preview>👁 预览</button><button class="act-btn" data-fab-img-reset>↺ 恢复默认</button></div>'+
    '</div></div>';
  overlay.classList.add('open');
  var file=document.getElementById('fab-img-file');
  var up=document.getElementById('fab-img-upload');
  if(up&&file){
    up.addEventListener('click',function(){file.click();});
    file.addEventListener('change',function(){
      if(!file.files||!file.files.length)return;
      var f=file.files[0];
      if(f.size>800*1024){hudMsg('图片超过 800KB，请换一张更小的');return;}
      var rd=new FileReader();
      rd.onload=function(){
        var data=String(rd.result||'');
        var url=document.getElementById('fab-img-url');
        if(url)url.value=data;
        fabImgPreview(data);
      };
      rd.readAsDataURL(f);
    });
  }
}
function fabImgApply(){
  var url=document.getElementById('fab-img-url');
  var v=url?url.value.trim():'';
  fabImg=v;
  applyFabImg();
  overlay.classList.remove('open');
  hudMsg(fabImg?'悬浮球图片已应用':'已恢复默认悬浮球图片');
}
function fabImgReset(){
  fabImg='';
  try{localStorage.removeItem('pk_fabimg');}catch(e){}
  applyFabImg();
  overlay.classList.remove('open');
  hudMsg('悬浮球图片已恢复默认');
}
function hudReadWidth(){
  try{var v=parseInt(localStorage.getItem('pk_hud_width'),10);return (v>=420&&v<=1600)?v:600;}catch(e){return 600;}
}
function applyHudWidth(w){
  if(w==null)w=hudReadWidth();
  w=Math.max(420,Math.min(1600,w));
  var hud=document.querySelector('.hud');
  if(hud){hud.style.maxWidth=w+'px';}
  return w;
}
function openWidth(){
  var w=hudReadWidth();
  clearBack();
  overlay.innerHTML='<div class="modal" style="max-width:480px"><div class="modal-head"><div class="modal-name">调节面板宽度</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="set-opt" style="justify-content:space-between"><input type="range" id="hud-width-range" min="420" max="1600" step="20" value="'+w+'" data-width-range style="flex:1;accent-color:var(--pk-blue)"><span id="hud-width-val" class="dim" style="min-width:44px;text-align:right">'+w+'px</span></div><div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px">'+[600,700,800,900,1000,1200,1400].map(function(p){return '<button class="btn-small" data-width-preset="'+p+'">'+p+'</button>';}).join('')+'</div><div class="action-btns" style="margin-top:12px"><button class="act-btn" data-width-apply>✔ 应用</button><button class="act-btn" data-width-reset>↺ 恢复默认(600px)</button></div></div></div>';
  overlay.classList.add('open');
  var wr=overlay.querySelector('#hud-width-range');
  if(wr){wr.addEventListener('input',function(){var v=overlay.querySelector('#hud-width-val');if(v)v.textContent=this.value+'px';});}
}
function widthApply(){
  var el=document.getElementById('hud-width-range');
  var w=el?parseInt(el.value,10):hudReadWidth();
  if(isNaN(w))w=600;
  w=Math.max(420,Math.min(1600,w));
  try{localStorage.setItem('pk_hud_width',String(w));}catch(e){}
  applyHudWidth(w);
  overlay.classList.remove('open');
  resizeFrame();
}
function widthReset(){
  try{localStorage.removeItem('pk_hud_width');}catch(e){}
  applyHudWidth(600);
  overlay.classList.remove('open');
  resizeFrame();
}
function openIconSize(){
  clearBack();
  overlay.innerHTML='<div class="modal" style="max-width:480px"><div class="modal-head"><div class="modal-name">自定义图标大小</div><button class="close" data-close>✕</button></div><div class="modal-body">'+iconSizeListHTML()+'<div class="action-btns" style="margin-top:10px"><button class="act-btn" data-isz-apply>✔ 应用</button><button class="act-btn" data-isz-reset>↺ 恢复默认</button></div></div></div>';
  overlay.classList.add('open');
}
function iszStep(id,d){
  var el=document.getElementById('isz-'+id);
  if(!el)return;
  var v=(parseInt(el.value,10)||0)+d;
  v=Math.max(8,Math.min(60,v));
  el.value=v;
  var pv=document.getElementById('isz-pv-'+id);
  var c=ICON_CFG.find(function(x){return x.id===id;});
  if(pv&&c){pv.innerHTML=iszIconHTML(c,v);}
}
function iszApply(){
  try{
    var m={};
    for(var i=0;i<ICON_CFG.length;i++){
      var el=document.getElementById('isz-'+ICON_CFG[i].id);
      if(el){var v=parseInt(el.value,10);if(!isNaN(v)){v=Math.max(8,Math.min(60,v));m[ICON_CFG[i].id]=v;}}
    }
    localStorage.setItem('pk_iconsize',JSON.stringify(m));
  }catch(e){}
  overlay.classList.remove('open');
  render();
  resizeFrame();
}
function iszReset(){
  try{localStorage.removeItem('pk_iconsize');}catch(e){}
  overlay.classList.remove('open');
  render();
  resizeFrame();
}
function pokeosPxClearSpriteCache(){
  pkmSpriteCache={};pkmIconCache={};dexThumbCache={};
  try{for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k&&(k.indexOf('pk_sprite_')===0||k.indexOf('pk_icon_')===0||k.indexOf('pk_dexthumb_')===0)){localStorage.removeItem(k);}}}catch(e){}
}
function hudDiagSnapshot(){
  var lastErrors=(hudDiag.errors||[]).slice(-8).map(function(x){return {at:x.at,area:x.area,name:x.name,message:x.message};});
  return {
    version:PK_VER,
    uptimeMs:Date.now()-hudDiag.startedAt,
    activeRequests:hudDiag.activeRequests,
    maxActiveRequests:hudDiag.maxActiveRequests,
    timers:hudScope.timerCount,
    intervals:hudScope.intervalCount,
    observers:hudScope.observerCount,
    controllers:hudScope.controllerCount,
    cacheMemoryKeys:Object.keys(hudCacheMem||{}).length,
    diyObjectUrls:Object.keys(hudDiyBlobByRef||{}).length,
    locationIndex:(hudLocationIndex&&hudLocationIndex.size)||0,
    diyIndex:(hudDiyNameIndex&&hudDiyNameIndex.size)||0,
    stateRevision:hudStateRevision(),
    counters:pkmHudClone(hudDiag.counters||{}),
    errors:lastErrors,
    externalCount:Number((hudDiag.counters||{}).externalErrors||0),
    externalErrors:(hudDiag.external||[]).slice(-3).map(function(x){return {at:x.at,area:x.area,message:x.message};})
  };
}
try{WIN.__pkmHudDiagnostics=function(){return pkmHudClone(hudDiagSnapshot());};}catch(e){}
function diagInfo(){
  var d={cache:'?',runtime:hudDiagSnapshot()};
  try{
    var cnt=0,bytes=0;
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf('pk_')===0){cnt++;bytes+=String(localStorage.getItem(k)||'').length;}}
    d.cache='localStorage '+cnt+'项 / '+Math.round(bytes/1024)+'KB · IDB内存索引 '+Object.keys(hudCacheMem||{}).length+'项';
  }catch(e){}
  return d;
}
function diagHTML(){
  var d=diagInfo(),r=d.runtime||{},errs=r.errors||[],last=errs.length?errs[errs.length-1]:null,h='';
  h+='<div class="info-row info-row-click" data-cache-usage title="点击查看缓存明细"><span class="k">缓存占用</span><span class="v">'+esc(d.cache)+' 🔍</span></div>';
  h+='<div class="info-row"><span class="k">生命周期</span><span class="v">计时器 '+r.timers+' · 轮询 '+r.intervals+' · Observer '+r.observers+'</span></div>';
  h+='<div class="info-row"><span class="k">网络请求</span><span class="v">当前 '+r.activeRequests+' · 峰值 '+r.maxActiveRequests+'</span></div>';
  h+='<div class="info-row"><span class="k">索引</span><span class="v">精灵 '+r.locationIndex+' · DIY '+r.diyIndex+' · Rev '+esc(r.stateRevision||'-')+'</span></div>';
  h+='<div class="info-row"><span class="k">局部刷新</span><span class="v">'+Number((r.counters||{}).partialRenders||0)+' 次</span></div>';
  var ext=Number((r.counters||{}).externalErrors||0);
  h+='<div class="info-row"><span class="k">外部脚本</span><span class="v" style="color:'+(ext?'#94a3b8':'#4ade80')+'">'+(ext?ext+' 次（跨域报错，浏览器已隐藏细节，与 HUD 无关）':'无')+'</span></div>';
  h+='<div class="info-row"><span class="k">最近错误</span><span class="v" style="color:'+(last?'#fbbf24':'#4ade80')+'">'+(last?esc(last.area+': '+last.message):'无')+'</span></div>';
  h+='<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn-small" data-diag-refresh>🔍 重新检测</button><button class="btn-small" data-diag-copy>📋 复制诊断</button><button class="btn-small" data-diag-clear>🧹 清错误日志</button></div>';
  return h;
}
function hudFmtBytes(n){
  n=Math.max(0,Number(n)||0);
  if(n<1024)return n+' B';
  if(n<1048576)return (n/1024).toFixed(1)+' KB';
  if(n<1073741824)return (n/1048576).toFixed(1)+' MB';
  return (n/1073741824).toFixed(2)+' GB';
}
function hudUtf8Bytes(s){
  s=String(s==null?'':s);
  if(!s)return 0;
  try{var E=WIN.TextEncoder||(typeof TextEncoder!=='undefined'?TextEncoder:null);if(E)return new E().encode(s).length;}catch(e){}
  var b=0;
  for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);if(c<0x80)b+=1;else if(c<0x800)b+=2;else if(c>=0xd800&&c<=0xdbff){b+=4;i++;}else b+=3;}
  return b;
}
function hudCacheValBytes(v){
  var s;
  if(typeof v==='string')s=v;
  else{try{s=JSON.stringify(v);}catch(e){s=String(v);}}
  return hudUtf8Bytes(s);
}
var HUD_CACHE_USAGE_ORDER=['sprite','item','mv','pm','ab','dex','fid','nearby','other','diy','seen','legacy','settings'];
var HUD_CACHE_USAGE_LABELS={sprite:'精灵图缓存',item:'道具缓存（含道具图）',mv:'招式缓存',pm:'宝可梦预览缓存',ab:'特性缓存',dex:'图鉴列表',fid:'形态ID',nearby:'附近属性缓存',other:'其它数据缓存',diy:'DIY 图片库',seen:'图鉴收集进度',legacy:'本地残留缓存',settings:'设置与其它数据'};
function hudCacheUsageItems(){
  var buckets={};HUD_CACHE_USAGE_ORDER.forEach(function(k){buckets[k]={name:HUD_CACHE_USAGE_LABELS[k],count:0,bytes:0};});
  var memKeys=Object.keys(hudCacheMem||{});
  for(var i=0;i<memKeys.length;i++){
    var k=memKeys[i],b=hudCacheValBytes(hudCacheMem[k]),key='other';
    if(/^pk_(sprite_|icon_|slug_|ndex_|ps_|psf_)/.test(k))key='sprite';
    else if(/^pk_item_/.test(k)||k==='pk_itemlist'||/^pk_itemimg_/.test(k))key='item';
    else if(/^pk_mv_/.test(k))key='mv';
    else if(/^pk_pm_/.test(k))key='pm';
    else if(/^pk_ab_/.test(k)||k==='pk_abilist')key='ab';
    else if(k==='pk_dexlist')key='dex';
    else if(/^pk_fid_/.test(k))key='fid';
    else if(/^nbtype_/.test(k))key='nearby';
    buckets[key].count++;buckets[key].bytes+=b;
  }
  try{
    for(var li=0;li<localStorage.length;li++){
      var lk=localStorage.key(li);if(!lk)continue;
      if(lk.indexOf('pk_')!==0&&lk.indexOf('nbtype_')!==0)continue;
      var raw=localStorage.getItem(lk);var lb=hudUtf8Bytes(raw||'');var lkey;
      if(/^pk_seen_/.test(lk)||/^pk_seenfull2_/.test(lk))lkey='seen';
      else if(/^nbtype_/.test(lk))lkey='nearby';
      else if(/^pk_dexlist4_/.test(lk)||lk==='pk_dexlist')lkey='dex';
      else if(hudIsCacheKey(lk))lkey='legacy';
      else lkey='settings';
      buckets[lkey].count++;buckets[lkey].bytes+=lb;
    }
  }catch(e){}
  return buckets;
}
function hudCacheUsageSnapshot(){
  var buckets=hudCacheUsageItems();
  function scanStore(dbP,storeName){
    return dbP().then(function(db){
      return new Promise(function(res){
        var rows=[],tx=null,done=false,tm=0;
        function finish(){if(done)return;done=true;if(tm)WIN.clearTimeout(tm);res(rows);}
        try{
          tx=db.transaction(storeName,'readonly');
          var rq=tx.objectStore(storeName).openCursor();
          tm=WIN.setTimeout(finish,8000);
          rq.onsuccess=function(){var c=rq.result;if(!c){finish();return;}var v=c.value||{};rows.push({size:Number(v.size||(v.b&&v.b.size)||(v.blob&&v.blob.size)||0)});c.continue();};
          rq.onerror=finish;tx.onabort=finish;
        }catch(e){finish();}
      });
    }).catch(function(){return [];});
  }
  return scanStore(hudDiyAssetDb,'assets').then(function(diyRows){
    var i,diyBytes=0;
    for(i=0;i<diyRows.length;i++)diyBytes+=diyRows[i].size||0;
    buckets.diy.count=diyRows.length;buckets.diy.bytes=diyBytes;
    return buckets;
  });
}
function renderCacheUsage(buckets){
  var total=0,i,key;
  for(i=0;i<HUD_CACHE_USAGE_ORDER.length;i++)total+=buckets[HUD_CACHE_USAGE_ORDER[i]].bytes||0;
  var rows=[];
  for(i=0;i<HUD_CACHE_USAGE_ORDER.length;i++){
    key=HUD_CACHE_USAGE_ORDER[i];var c=buckets[key];
    if(c&&c.count>0)rows.push('<div class="row"><span class="k">'+esc(c.name)+'</span><span class="v">'+c.count+' 项 · '+hudFmtBytes(c.bytes)+'</span></div>');
  }
  var list=rows.length?rows.join(''):'<div class="row"><span class="v dim">暂无缓存</span></div>';
  var bar='';
  if(total>0){
    var colors=['#7cc4f8','#8b5cf6','#4ade80','#fbbf24','#f472b6','#38bdf8','#a3e635','#fb923c','#94a3b8','#f87171','#c084fc'];
    var grads=[],acc=0;
    for(i=0;i<HUD_CACHE_USAGE_ORDER.length;i++){
      key=HUD_CACHE_USAGE_ORDER[i];var cc=buckets[key];
      if(!cc||cc.bytes<=0)continue;
      var pct=Math.round(cc.bytes/total*1000)/10;
      var from=acc,to=acc+pct;
      grads.push(colors[i%colors.length]+' '+from+'% '+to+'%');
      acc=to;
    }
    bar='<div class="cu-bar"><i style="background:linear-gradient(90deg,'+grads.join(',')+')"></i></div>';
  }
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">📊 缓存占用明细</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    '<div class="cu-total"><span>总计</span><span>'+hudFmtBytes(total)+'</span></div>'+bar+
    list+
    '<div class="dim" style="font-size:.72rem;margin-top:10px;line-height:1.6">文字类缓存按文本字节数估算，DIY 图片为实际文件大小；可在「设置 → 清理缓存」按类别清理。</div>'+
    '<div class="action-btns" style="margin-top:10px"><button class="act-btn" data-cache-usage-refresh>🔄 重新扫描</button></div>'+
    '</div></div>';
}
function openCacheUsage(){
  if(!overlay)return;
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">📊 缓存占用明细</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v dim">正在扫描缓存…</span></div></div></div>';
  overlay.classList.add('open');
  hudCacheUsageSnapshot().then(function(buckets){
    if(!overlay.classList.contains('open'))return;
    renderCacheUsage(buckets);
  }).catch(function(){
    if(!overlay.classList.contains('open'))return;
    overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">📊 缓存占用明细</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">扫描失败，请重试。</span></div><div class="action-btns"><button class="act-btn" data-cache-usage-refresh>🔄 重试</button></div></div></div>';
  });
}
var PK_THEME_HUE_DEFAULT='#5b7cff',PK_THEME_LIGHT_DEFAULT='40';
function pkThemeReadHue(){try{var v=localStorage.getItem('pk_theme_hue');return v||PK_THEME_HUE_DEFAULT;}catch(e){return PK_THEME_HUE_DEFAULT;}}
function pkThemeReadLight(){try{var v=localStorage.getItem('pk_theme_light');return (v===null||v==='')?PK_THEME_LIGHT_DEFAULT:v;}catch(e){return PK_THEME_LIGHT_DEFAULT;}}
function pkThemeHexToHsl(hex){hex=String(hex||'').replace('#','');if(hex.length===3)hex=hex.replace(/(.)/g,'$1$1');var r=parseInt(hex.slice(0,2),16)/255,g=parseInt(hex.slice(2,4),16)/255,b=parseInt(hex.slice(4,6),16)/255;if(isNaN(r)){r=0.36;g=0.49;b=1;}var max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,h=0,s=0;if(max!==min){var d=max-min;s=l>0.5?d/(2-max-min):d/(max+min);switch(max){case r:h=(g-b)/d+(g<b?6:0);break;case g:h=(b-r)/d+2;break;case b:h=(r-g)/d+4;}h/=6;}return{h:Math.round(h*360),s:Math.round(s*100),l:Math.round(l*100)};}
function pkThemeApplyScheme(){var hue=pkThemeReadHue(),light=parseInt(pkThemeReadLight(),10);if(isNaN(light))light=parseInt(PK_THEME_LIGHT_DEFAULT,10);var hsl=pkThemeHexToHsl(hue);var baseL=Math.max(3,Math.min(27,3+light*0.24));var sBg=Math.min(hsl.s,42),sAcc=Math.max(hsl.s,58);var cols={'--pk-bg':'hsl('+hsl.h+','+sBg+'%,'+baseL+'%)','--pk-surface':'hsl('+hsl.h+','+sBg+'%,'+(baseL+3)+'%)','--pk-surface-2':'hsl('+hsl.h+','+sBg+'%,'+(baseL+6)+'%)','--pk-surface-3':'hsl('+hsl.h+','+sBg+'%,'+(baseL+9)+'%)','--pk-red':'hsl('+hsl.h+','+sAcc+'%,60%)','--pk-blue':'hsl('+hsl.h+','+sAcc+'%,66%)','--pk-yellow':'hsl('+hsl.h+','+sAcc+'%,72%)','--pk-green':'hsl('+hsl.h+','+sAcc+'%,63%)'};['pkm-hud-win','pkm-hud-inline'].forEach(function(id){var el=document.getElementById(id);if(el){for(var k in cols){el.style.setProperty(k,cols[k]);}}});}
function pkThemeSetHue(color){try{if(color)localStorage.setItem('pk_theme_hue',color);else localStorage.removeItem('pk_theme_hue');}catch(e){}pkThemeApplyScheme();}
function pkThemeSetLight(v){try{localStorage.setItem('pk_theme_light',String(v));}catch(e){}pkThemeApplyScheme();}
var PK_THEME_PRESETS={default:{name:'默认',hue:'#5b7cff'},gold:{name:'鎏金',hue:'#d4a24a'},cinnabar:{name:'朱砂',hue:'#e35a45'},jade:{name:'翡翠',hue:'#34d399'},violet:{name:'罗兰',hue:'#a78bfa'},ice:{name:'冰蓝',hue:'#38bdf8'}};
function pkThemeApplyPreset(key){var p=PK_THEME_PRESETS[key]||PK_THEME_PRESETS['default'];pkThemeSetHue(p.hue);var h=document.querySelector('#pk-theme-hue');if(h)h.value=p.hue;}
function settingsHTML(){
  var themeHue=pkThemeReadHue(),themeLight=pkThemeReadLight();
  var presetBtns=Object.keys(PK_THEME_PRESETS).map(function(k){var p=PK_THEME_PRESETS[k];return '<button type="button" class="badge-tab" data-theme-preset="'+k+'" style="display:inline-flex;align-items:center;gap:4px"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:'+p.hue+';box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)"></span>'+p.name+'</button>';}).join('');
  var opts=[['mv','招式缓存'],['pm','宝可梦预览缓存'],['sprite','队伍精灵图缓存'],['ab','特性缓存'],['dex','图鉴列表'],['fid','形态ID'],['item','道具缓存'],['seen','图鉴收集进度'],['all','全部缓存']];
  var radios=opts.map(function(o){return '<label class="set-opt"><input type="radio" name="pk-clear" value="'+o[0]+'"'+(clearTarget===o[0]?' checked':'')+' data-clear="'+o[0]+'">'+o[1]+'</label>';}).join('');
  var itemChk=itemClickEnabled?' checked':'';
var winChk=(winMode==='1')?' checked':'';
var inlineOpt=(winMode==='0')?'<label class="set-opt" style="cursor:default">内嵌模式高度：<b>'+inlineH+'</b> px</label><button class="act-btn" data-inline-h-open>📏 调整内嵌模式高度</button>':'';
var fabOpt=(winMode==='1')?'<button class="act-btn" data-fab-open>🔵 悬浮球大小</button><button class="act-btn" data-fab-img-open>🖼 悬浮球图片</button>':'';
return frame('设置','<div class="set-title">功能开关</div><div class="set-opts"><label class="set-opt"><input type="checkbox" data-toggle="itemclick"'+itemChk+'>点击道具查看效果</label></div>'+entertainmentModeHTML()+'<div class="set-title">界面模式</div><div class="set-opts"><label class="set-opt"><input type="checkbox" data-toggle="winmode"'+winChk+'>悬浮窗模式（关闭则显示在AI回复下方，刷新后生效）</label>'+inlineOpt+'<button class="act-btn" data-width-open>📐 调节面板宽度</button></div><div class="set-title">精灵图源</div><div class="set-opts"><label class="set-opt"><input type="radio" name="pk-source" value="pokeos"'+(pkmSource==='pokeos'?' checked':'')+' data-source="pokeos">PokeOS</label><label class="set-opt"><input type="radio" name="pk-source" value="showdown"'+(pkmSource==='showdown'?' checked':'')+' data-source="showdown">Showdown</label></div><div class="set-title">主题颜色</div><div class="set-opts"><div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:4px">'+presetBtns+'</div><label class="set-opt">主题色<input type="color" id="pk-theme-hue" value="'+themeHue+'" data-theme-hue style="margin-left:auto;width:42px;height:26px;border:1px solid var(--pk-line);border-radius:5px;background:transparent;cursor:pointer"></label><div class="set-opt" style="justify-content:space-between">深浅<button type="button" id="pk-theme-light-toggle" class="btn-small" data-theme-light-toggle style="margin-left:auto;min-width:46px">'+themeLight+'</button></div><div class="set-opt" id="pk-theme-light-wrap" style="display:none"><input type="range" id="pk-theme-light" min="0" max="100" value="'+themeLight+'" data-theme-light style="flex:1;accent-color:var(--pk-blue)"><span id="pk-theme-light-val" class="dim" style="min-width:28px;text-align:right">'+themeLight+'</span></div><button class="act-btn" data-theme-color-reset>↺ 恢复默认主题色</button></div><div class="set-title">图标</div><div class="set-opts"><button class="act-btn" data-isz-open>🎨 自定义图标大小</button>'+fabOpt+'</div><div class="set-title">清理缓存</div><div class="set-opts">'+radios+'</div><button class="act-btn" data-clear-start>清理所选缓存</button><div class="dim" style="font-size:.72rem;margin-top:8px">需连续确认 3 次；清理后缓存重新联网获取，图鉴进度只保留队伍和盒子里的</div><div class="set-title">运行诊断</div><div class="set-opts">'+diagHTML()+'</div><div class="set-title">脚本更新</div><div class="set-opts"><div class="info-row"><span class="k">当前版本</span><span class="v">v'+PK_VER+'</span></div>'+(pkHasUpdate?'<div class="info-row"><span class="k">新版本</span><span class="v" style="color:#ffe066">v'+esc(pkLatestVer||'')+' 可更新</span></div>':'')+'<button class="act-btn" data-pk-check-update>🔍 检查更新</button><button class="act-btn" data-pk-do-update style="display:none">⬆️ 更新到最新版</button><button class="act-btn" data-pk-show-content style="display:none">📋 复制脚本内容</button><button class="act-btn" data-pk-repair>🔧 修复（重新下载安装最新脚本）</button><div id="pk-update-msg" class="dim" style="font-size:.72rem;margin-top:4px"></div></div><div class="set-title">开发者选项</div><div class="set-opts"><div style="display:flex;gap:6px;align-items:center"><input type="password" id="dev-pwd" placeholder="输入开发者密码" style="flex:1;min-width:0;padding:6px 10px;font-family:inherit;font-size:.85rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:4px;color:var(--text);outline:none"><button class="btn-small" data-dev-unlock>解锁</button></div><div id="dev-panel">'+devPanelHTML()+'</div></div><details class="src-fold"><summary>资料来源</summary><div class="dim" style="font-size:.72rem;line-height:1.9;word-break:break-all;overflow-wrap:anywhere">图鉴、道具、招式、特性、种族值等文字数据及道具、精灵球图标图片：神奇宝贝百科（52poke）：<br>　　https://wiki.52poke.com<br>技能机（TM/TR/HM）图标：PokéSprite：<br>　　https://github.com/msikma/pokesprite<br>精灵图：<br>· Pokémon Showdown（像素小动图）：<br>　　https://play.pokemonshowdown.com<br>· PokeOS（高清HOME动图）：<br>　　https://www.pokeos.com/<br>搭档倾向图标：<br>· Material Design Icons（Pictogrammers，Apache 2.0）：<br>　　https://pictogrammers.com/library/mdi/</div></details>');
}

var pkLatestContent=null, pkLatestVer=null, pkLatestNotice='';
var pkHasUpdate=false;
function pkSetUpdateMsg(t){ try{ var m=document.getElementById('pk-update-msg'); if(m) m.textContent=t; }catch(e){} }
function applyFabUpdateBadge(){
  try{
    var btn=document.getElementById('pkm-hud-btn');
    if(!btn)return;
    var dot=btn.querySelector('.fab-update-dot');
    var show=(winMode==='1'&&pkHasUpdate);
    if(show){
      if(!dot){
        dot=document.createElement('span');
        dot.className='fab-update-dot';
        dot.title='发现新版本，点开悬浮窗可在设置里更新';
        btn.appendChild(dot);
      }
    }else if(dot&&dot.parentNode){
      dot.parentNode.removeChild(dot);
    }
  }catch(e){}
}
function pkReadUpdateCache(){
  try{
    var s=localStorage.getItem('pk_hasupdate')||'';
    var parts=s.split('>');
    if(parts.length===2&&parts[1]&&pkVerCompare(parts[1],PK_VER)>0){
      pkHasUpdate=true;
      pkLatestVer=parts[1];
    }
  }catch(e){}
}
function pkMarkHasUpdate(ver){
  pkHasUpdate=true;
  try{localStorage.setItem('pk_hasupdate',PK_VER+'>'+ver);}catch(e){}
  var items=document.querySelectorAll('.menu-item[data-page="settings"] .menu-label');
  for(var i=0;i<items.length;i++){
    if(!items[i].querySelector('.menu-badge')){
      var b=document.createElement('span');b.className='menu-badge';b.textContent='新';items[i].appendChild(b);
    }
  }
  applyFabUpdateBadge();
}
function pkAutoCheckUpdate(){
  try{
    hudFetch(PK_UPDATE_URL+'?t='+Date.now(), {cache:'no-store'})
      .then(function(r){ if(!r.ok) throw 0; return r.text(); })
      .then(function(txt){
        var m=txt.match(/PK_VER='([^']+)'/);
        var ver=m?m[1]:null;
        if(ver && pkVerCompare(ver,PK_VER)>0){
          pkLatestContent=txt;
          pkLatestVer=ver;
          var nm=txt.match(/\*PK_NOTICE_BEGIN([\s\S]*?)PK_NOTICE_END\*/);
          pkLatestNotice=nm?nm[1].replace(/^\s+|\s+$/g,''):'';
          pkMarkHasUpdate(ver);
        }
      })
      .catch(function(){});
  }catch(e){}
}
function showNoticeModal(ver,notice){
  var body='<div class="row"><span class="k">当前版本</span><span class="v">v'+PK_VER+'</span></div>'+
    '<div class="row"><span class="k">最新版本</span><span class="v">v'+esc(ver)+'</span></div>'+
    (notice?'<div class="row block"><span class="k">更新公告</span><span class="v" style="text-align:left;white-space:pre-wrap">'+esc(notice).replace(/\n/g,'<br>')+'</span></div>':'');
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">🎉 发现新版本 v'+esc(ver)+'</div><button class="close" data-close>✕</button></div><div class="modal-body">'+body+'<div class="action-btns" style="margin-top:10px"><button class="act-btn" data-notice-update>⬆️ 立即更新</button><button class="act-btn" data-close>稍后再说</button></div></div></div>';
  overlay.classList.add('open');
}
function openUpdateContent(){
  if(!pkLatestContent){ hudMsg('还没有检查到新版本'); return; }
  clearBack();
  var kb=Math.max(1,Math.round(pkLatestContent.length/1024));
  overlay.innerHTML='<div class="modal" style="max-width:480px"><div class="modal-head"><div class="modal-name">新版脚本内容 v'+esc(pkLatestVer||'?')+'</div><button class="close" data-close>✕</button></div><div class="modal-body">'+
    '<div class="row"><span class="k">内容大小</span><span class="v">约 '+kb+' KB</span></div>'+
    '<div class="dim" style="font-size:.72rem;margin-bottom:10px">内容较大，不再内嵌显示。点下面按钮复制后，到角色卡【扩展 → Tavern Helper 脚本】全选粘贴保存。</div>'+
    '<div class="action-btns"><button class="act-btn" data-pk-copy-content>📋 复制全部内容</button><button class="act-btn" data-pk-copy-content-close>📋 复制并关闭</button></div>'+
    '</div></div>';
  overlay.classList.add('open');
}
function pkCheckUpdate(){
  pkSetUpdateMsg('正在检查更新...');
  var updBtn=document.querySelector('[data-pk-do-update]');
  if(updBtn) updBtn.style.display='none';
  try{
    hudFetch(PK_UPDATE_URL+'?t='+Date.now(), {cache:'no-store'})
      .then(function(r){ if(!r.ok) throw 0; return r.text(); })
      .then(function(txt){
  pkLatestContent=txt;
  var m=txt.match(/PK_VER='([^']+)'/);
  pkLatestVer=m?m[1]:null;
  var nm=txt.match(/\*PK_NOTICE_BEGIN([\s\S]*?)PK_NOTICE_END\*/);
  pkLatestNotice=nm?nm[1].replace(/^\s+|\s+$/g,''):'';
  if(!pkLatestVer){ pkSetUpdateMsg('❌ 远程脚本里没有 PK_VER，请确认上传的是同一个脚本'); return; }
  if(pkVerCompare(pkLatestVer,PK_VER)<=0){ pkSetUpdateMsg('✅ 已是最新版本 v'+PK_VER); }
  else{ pkSetUpdateMsg('发现新版本 v'+pkLatestVer+'（当前 v'+PK_VER+'）'); if(updBtn) updBtn.style.display='block'; pkMarkHasUpdate(pkLatestVer); showNoticeModal(pkLatestVer,pkLatestNotice); }
})
      .catch(function(){ pkSetUpdateMsg('❌ 检查失败：网络问题或 PK_UPDATE_URL 地址不对'); });
  }catch(e){ pkSetUpdateMsg('❌ 检查失败：'+e.message); }
}
function pkTauriInvoke(cmd,args){
  var ti=(WIN&&WIN.__TAURI_INTERNALS__)||((typeof window!=='undefined')&&window.__TAURI_INTERNALS__);
  if(!ti||typeof ti.invoke!=='function')return Promise.reject(new Error('无 __TAURI_INTERNALS__.invoke'));
  try{return Promise.resolve(ti.invoke(cmd,args||{}));}catch(e){return Promise.reject(e);}
}
function pkTauriDesc(v){
  try{
    if(v===undefined)return 'undefined';
    if(v===null)return 'null';
    if(Array.isArray(v))return 'Array('+v.length+')['+JSON.stringify(v.slice(0,2)).slice(0,160)+']';
    if(typeof v==='object'){var ks=Object.keys(v);return '{'+ks.slice(0,10).join(',')+(ks.length>10?'…':'')+'}';}
    return String(v).slice(0,80);
  }catch(e){return '?';}
}
function pkTtStemGet(name){
  if(!name)return '';
  try{var m=JSON.parse(localStorage.getItem('pk_tt_stem')||'{}');return String(m[name]||'');}catch(e){return '';}
}
function pkTtStemSet(name,stem){
  if(!name||!stem||name===stem)return;
  try{var m=JSON.parse(localStorage.getItem('pk_tt_stem')||'{}');m[name]=stem;localStorage.setItem('pk_tt_stem',JSON.stringify(m));}catch(e){}
}
function pkTauriSanitize(name){
  var s=String(name==null?'':name);
  s=s.replace(/[\/?<>\\:*|"\u0000-\u001f\u007f-\u009f]/g,'');
  if(/^\.+$/.test(s)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s))s='';
  s=s.replace(/[. ]+$/,'');
  if(typeof TextEncoder!=='undefined'){
    var enc=new TextEncoder();
    while(s.length&&enc.encode(s).length>255)s=s.slice(0,-1);
  }
  return s;
}
function pkTauriErrText(e){
  if(e==null)return String(e);
  if(typeof e==='string')return e;
  if(e&&typeof e.message==='string'&&e.message)return e.message;
  try{var s=JSON.stringify(e);return (s&&s!=='{}')?s:String(e);}catch(x){return String(e);}
}
function pkTauriFindHud(char){
  function scan(o){
    if(!o||typeof o!=='object')return null;
    var th=(o.extensions&&o.extensions.tavern_helper)||(o.data&&o.data.extensions&&o.data.extensions.tavern_helper);
    if(th&&Array.isArray(th.scripts)){
      for(var i=0;i<th.scripts.length;i++){
        var s=th.scripts[i];
        if(s&&typeof s.content==='string'&&s.content.indexOf('pkm-hud-btn')>=0&&s.content.indexOf('PK_VER')>=0)return{scripts:th.scripts,idx:i};
      }
    }
    return null;
  }
  return scan(char)||scan(char&&char.data)||scan(char&&char.character);
}
function pkTauriGetCharacter(c,cb){
  var tries=[];
  if(c&&c.id!=null)tries.push({id:c.id});
  if(c&&c.characterId!=null)tries.push({characterId:c.characterId});
  if(c&&c.character_id!=null)tries.push({character_id:c.character_id});
  if(c&&c.name)tries.push({name:c.name});
  if(c&&c.ch_name)tries.push({ch_name:c.ch_name});
  var i=0;
  function t(){
    if(i>=tries.length){cb(null);return;}
    pkTauriInvoke('get_character',tries[i++]).then(function(full){cb(full);}).catch(function(){t();});
  }
  t();
}
function pkTauriUpdateScript(newContent){
  return new Promise(function(resolve){
    var diag=[];
    function done(ok,msg){resolve({ok:ok,msg:msg+(diag.length?'（诊断:'+diag.slice(-4).join(';')+'）':'')});}
    function modifySave(target,hit){
      hit.scripts[hit.idx].content=newContent;
      var tdata=(target&&target.data)||{};
      diag.push('target='+pkTauriDesc(target)+' ext='+pkTauriDesc(target&&(target.extensions||tdata.extensions)));
      var nm=String((target&&(target.name||target.ch_name))||(tdata&&(tdata.name||tdata.ch_name))||'').trim();
      var av=String((target&&target.avatar)||'');
      var avStem=/\.png$/i.test(av)?av.slice(0,-4):'';
      var cached=pkTtStemGet(nm);
      /* 卡里的名字和真实文件名不一定一样：TT 存盘用 sanitize 过的名字，读卡却拿原始名字拼路径。
         头像字段里存的是真实文件名，先信它——拿错名字去试会让 TT 弹「Character not found」 */
      function stems(){
        var out=[];
        function add(v){v=String(v==null?'':v);if(v&&out.indexOf(v)<0)out.push(v);}
        add(cached);add(avStem);add(nm);add(pkTauriSanitize(nm));
        return out;
      }
      function probe(list,i,cb){
        if(i>=list.length){diag.push('试过='+list.join('/'));cb('');return;}
        pkTauriInvoke('get_character',{name:list[i]}).then(function(){cb(list[i]);}).catch(function(){probe(list,i+1,cb);});
      }
      function saveWith(use,probed){
        use=String(use||nm||'');
        if(use&&use!==nm)diag.push('用文件名定位='+use);
        function tryCardData(){
          return new Promise(function(res,rej){
            var raw=target&&target.json_data;
            if(!raw||typeof raw!=='string')return rej(new Error('拿不到 json_data（原始卡 JSON）'));
            var obj;try{obj=JSON.parse(raw);}catch(err){return rej(new Error('json_data 不是合法 JSON'));}
            function pick(o){
              if(!o||typeof o!=='object')return null;
              var e=o.extensions&&o.extensions.tavern_helper;
              if(e&&Array.isArray(e.scripts))return e;
              return pick(o.data)||pick(o.character);
            }
            var th=pick(obj);
            if(!th)return rej(new Error('json_data 里找不到 tavern_helper.scripts'));
            var ok=false;
            for(var i=0;i<th.scripts.length;i++){
              var sc=th.scripts[i];
              if(sc&&typeof sc.content==='string'&&sc.content.indexOf('pkm-hud-btn')>=0&&sc.content.indexOf('PK_VER')>=0){sc.content=newContent;ok=true;break;}
            }
            if(!ok)return rej(new Error('json_data 里没找到 HUD 脚本'));
            res(pkTauriInvoke('update_character_card_data',{name:use,dto:{card_json:JSON.stringify(obj)}}));
          });
        }
        pkTauriInvoke('update_character',{name:use,dto:target})
          .then(function(){pkTtStemSet(nm,use);done(true,'TT 角色卡脚本已更新');})
          .catch(function(e){
            var m1=pkTauriErrText(e);
            tryCardData()
              .then(function(){pkTtStemSet(nm,use);done(true,'TT 角色卡脚本已更新（换了卡数据通道）');})
              .catch(function(e2){
                if(probed){done(false,'TT update_character 失败:'+m1+'；卡数据通道也失败:'+pkTauriErrText(e2));return;}
                probe(stems().filter(function(x){return x!==use;}),0,function(f){
                  if(f){saveWith(f,true);return;}
                  done(false,'TT update_character 失败:'+m1+'；卡数据通道也失败:'+pkTauriErrText(e2));
                });
              });
          });
      }
      saveWith(cached||avStem||nm,false);
    }
    function processList(arr){
      var j,hit;
      for(j=0;j<arr.length;j++){hit=pkTauriFindHud(arr[j]);if(hit){modifySave(arr[j],hit);return;}}
      var idx=0;
      function next(){
        if(idx>=arr.length){done(false,'TT 角色列表里没找到 HUD 脚本（共'+arr.length+'个）');return;}
        var c=arr[idx++];
        pkTauriGetCharacter(c,function(full){
          if(!full){next();return;}
          diag.push('get='+pkTauriDesc(full));
          var h=pkTauriFindHud(full);
          if(h){modifySave(full,h);}else{next();}
        });
      }
      next();
    }
    pkTauriInvoke('get_all_characters',{shallow:false}).then(function(res){

      var arr=null;
      if(Array.isArray(res))arr=res;
      else if(res&&Array.isArray(res.items))arr=res.items;
      else if(res&&Array.isArray(res.characters))arr=res.characters;
      else if(res&&Array.isArray(res.data))arr=res.data;
      else if(res&&Array.isArray(res.list))arr=res.list;
      if(!arr&&res&&typeof res==='object'){
        arr=Object.keys(res).map(function(k){var v=res[k];if(v&&typeof v==='object'){if(v.id==null&&v.name==null&&v.characterId==null)v.id=k;}return v;});
      }
      if(!arr||!arr.length){done(false,'TT get_all_characters 返回空或格式未识别');return;}
      processList(arr);
    }).catch(function(e){done(false,'TT get_all_characters 失败:'+(e&&e.message||e));});
  });
}
function pkUpdateScript(newContent){
  return new Promise(function(resolve){
    try{
      if(PK_IS_TAURI){ try{pkTauriUpdateScript(newContent).then(resolve);}catch(e){resolve({ok:false,msg:'TT 写回异常:'+(e&&e.message||e)});} return; }
      var ST = WIN.SillyTavern;
      var ctx = ST && ST.getContext ? ST.getContext() : null;
      if(!ctx || ctx.characterId===undefined || ctx.characterId===null || ctx.characterId===''){ resolve({ok:false, msg:'❌ 读不到酒馆上下文'}); return; }
var char = null;
if(ctx.characters) char = ctx.characters[ctx.characterId];
if(!char && ctx.getOneCharacter){ try{ char = ctx.getOneCharacter(ctx.characterId); }catch(e){} }
if(!char){ resolve({ok:false, msg:'❌ 读不到当前角色'}); return; }
      var ext = (char.data && char.data.extensions) || char.extensions;
      if(!ext || !ext.tavern_helper || !Array.isArray(ext.tavern_helper.scripts)){ resolve({ok:false, msg:'❌ 找不到 tavern_helper.scripts'}); return; }
      var scripts = ext.tavern_helper.scripts;
      var idx = -1;
      for(var i=0;i<scripts.length;i++){
        var s = scripts[i];
        if(s && typeof s.content==='string' && s.content.indexOf('PK_VER')>=0 && s.content.indexOf('pkm-hud-btn')>=0){ idx = i; break; }
      }
      if(idx<0){
        for(var j=0;j<scripts.length;j++){
          var s2 = scripts[j];
          if(s2 && typeof s2.content==='string' && s2.content.indexOf('pkm-hud-btn')>=0 && /hud/i.test(s2.name||'')){ idx = j; break; }
        }
      }
      if(idx<0){ resolve({ok:false, msg:'❌ 脚本列表里没找到 HUD 脚本（可能特征没匹配上）'}); return; }
      scripts[idx].content = newContent;
      pkSaveCharacter(char).then(function(saved){
  resolve(saved ? {ok:true, msg:'✅ 已更新到 v'+pkLatestVer+'，请刷新页面生效'} : {ok:false, msg:'❌ 保存角色卡失败（接口没返回成功）'});
}).catch(function(err){
  resolve({ok:false, msg:'❌ 保存失败：'+(err && err.message ? err.message : err)});
});
    }catch(e){ resolve({ok:false, msg:'❌ 异常: '+e.message}); }
  });
}

function pkGetCsrf(){
  return new Promise(function(resolve){
    var done=false;
    function fin(t){ if(!done){ done=true; resolve(t||''); } }
    getCsrfToken(fin);
    hudScope.setTimeout(function(){ fin(''); }, 3000);
  });
}
function pkSaveCharacter(char){
  try{
    var top = char || {};
    var data = (top.data && typeof top.data === 'object') ? top.data : top;
    var ext = data.extensions || top.extensions || {};
    var name = data.name || top.name || '';
    if(!name) return Promise.resolve(false);

    var fd = new WIN.FormData();
    fd.append('ch_name', name);
    fd.append('avatar_url', top.avatar || data.avatar || '');
    fd.append('description', data.description || '');
    fd.append('personality', data.personality || '');
    fd.append('scenario', data.scenario || '');
    fd.append('first_mes', data.first_mes || '');
    fd.append('mes_example', data.mes_example || '');
    fd.append('creator_notes', data.creator_notes || '');
    fd.append('creator', data.creator || '');
    fd.append('character_version', data.character_version || '');
    fd.append('system_prompt', data.system_prompt || '');
    fd.append('post_history_instructions', data.post_history_instructions || '');
    fd.append('alternate_greetings', JSON.stringify(data.alternate_greetings || []));
    fd.append('tags', JSON.stringify(data.tags || []));
    fd.append('character_book', JSON.stringify(data.character_book || null));
    fd.append('extensions', JSON.stringify(ext));
    fd.append('chat', top.chat || data.chat || '');
    fd.append('create_date', top.create_date || data.create_date || '');
    fd.append('talkativeness', (data.talkativeness != null) ? String(data.talkativeness) : '0.5');
    fd.append('fav', (top.fav || data.fav) ? 'true' : 'false');

    return pkGetCsrf().then(function(token){
      var headers = {};
      if(token){
        headers['X-CSRF-Token'] = token;
        fd.append('_csrf', token);
      }
      function post(url){
        return hudFetch(url, {method:'POST', body:fd, headers:headers}).then(function(r){
          if(r.ok) return true;
          return r.text().then(function(t){ throw new Error('HTTP '+r.status+(t?'：'+t:'')); });
        });
      }
      return post('/api/characters/edit').catch(function(){ return post('/editcharacter'); });
    });
  }catch(e){
    return Promise.resolve(false);
  }
}
function pkClearHasUpdate(){
  pkHasUpdate=false;
  try{localStorage.removeItem('pk_hasupdate');}catch(e){}
  try{
    var items=document.querySelectorAll('.menu-item[data-page="settings"] .menu-label .menu-badge');
    for(var i=0;i<items.length;i++){items[i].parentNode.removeChild(items[i]);}
  }catch(e){}
  applyFabUpdateBadge();
}
var pkUpdateBusy=false;
function pkValidateScriptText(txt){
  if(typeof txt!=='string'||txt.indexOf('PK_VER')<0||txt.indexOf('pkm-hud-btn')<0)return false;
  try{new Function(txt);return true;}catch(e){return false;}
}
function pkDoUpdate(){
  if(pkUpdateBusy){ pkSetUpdateMsg('正在更新中，请稍候...'); return; }
  if(!pkLatestContent){ pkSetUpdateMsg('请先检查更新'); return; }
  if(!pkLatestVer){ pkSetUpdateMsg('❌ 新版版本号缺失，无法安装'); return; }
  if(pkVerCompare(pkLatestVer,PK_VER)<=0){ pkSetUpdateMsg('✅ 已是 v'+PK_VER+' 或更高版本'); return; }
  if(!pkValidateScriptText(pkLatestContent)){ pkSetUpdateMsg('❌ 新版脚本完整性或语法校验未通过，已取消安装'); return; }
  pkUpdateBusy=true;
  pkSetUpdateMsg('正在清理缓存（保留 DIY 与图鉴进度）...');
  doClear('all');
  pkSetUpdateMsg('正在更新...');
  pkInstallRecord(pkLatestVer,pkLatestContent).then(function(){
    pkClearHasUpdate();
    var updBtn=document.querySelector('[data-pk-do-update]');
    if(updBtn)updBtn.style.display='none';
    try{
      return pkUpdateScript(pkLatestContent).then(function(res){
        if(res&&res.ok){
          pkSetUpdateMsg('✅ 已更新到 v'+pkLatestVer+'，缓存已清理，角色卡脚本内容也已更新，刷新页面生效。');
          var sc=document.querySelector('[data-pk-show-content]');
          if(sc)sc.style.display='block';
        }else{
          pkSetUpdateMsg('✅ 新版已保存到本地（下次刷新自动切换），缓存已清理；但角色卡脚本内容更新失败：'+(res&&res.msg?res.msg:'未知')+'。可点「复制新版内容」手动粘贴。');
          var sc=document.querySelector('[data-pk-show-content]');
          if(sc)sc.style.display='block';
        }
      }).catch(function(err){
        pkSetUpdateMsg('✅ 新版已保存到本地（下次刷新自动切换），缓存已清理；但角色卡脚本内容更新失败：'+(err&&err.message?err.message:err)+'。可点「复制新版内容」手动粘贴。');
        var sc=document.querySelector('[data-pk-show-content]');
        if(sc)sc.style.display='block';
      });
    }catch(e){
      pkSetUpdateMsg('✅ 新版已保存到本地（下次刷新自动切换），缓存已清理；但角色卡脚本内容更新失败。可点「复制新版内容」手动粘贴。');
      var sc=document.querySelector('[data-pk-show-content]');
      if(sc)sc.style.display='block';
    }
  }).catch(function(err){
    pkSetUpdateMsg('❌ 保存失败：'+(err&&err.message?err.message:err)+'。请点「复制新版内容」手动更新。');
    var sc=document.querySelector('[data-pk-show-content]');
    if(sc)sc.style.display='block';
  }).finally(function(){pkUpdateBusy=false;});
}

function pkRepair(){
  if(pkUpdateBusy){ pkSetUpdateMsg('正在更新/修复中，请稍候...'); return; }
  pkUpdateBusy=true;
  pkSetUpdateMsg('正在重新下载最新脚本...');
  try{
    hudFetch(PK_UPDATE_URL+'?t='+Date.now(), {cache:'no-store'})
      .then(function(r){ if(!r.ok) throw 0; return r.text(); })
      .then(function(txt){
        var m=txt.match(/PK_VER='([^']+)'/);
        var ver=m?m[1]:null;
        if(!ver){ pkSetUpdateMsg('❌ 远程脚本里没有 PK_VER，请确认上传的是同一个脚本'); return; }
        if(!pkValidateScriptText(txt)){ pkSetUpdateMsg('❌ 远程脚本完整性或语法校验未通过，已取消修复'); return; }
        pkLatestContent=txt;
        pkLatestVer=ver;
        var nm=txt.match(/\*PK_NOTICE_BEGIN([\s\S]*?)PK_NOTICE_END\*/);
        pkLatestNotice=nm?nm[1].replace(/^\s+|\s+$/g,''):'';
        pkSetUpdateMsg('正在清理缓存（保留 DIY 与图鉴进度）...');
        doClear('all');
        pkSetUpdateMsg('正在安装 v'+ver+' ...');
        return pkInstallRecord(ver,txt).then(function(){
          pkClearHasUpdate();
          var updBtn=document.querySelector('[data-pk-do-update]');
          if(updBtn)updBtn.style.display='none';
          try{
            return pkUpdateScript(txt).then(function(res){
              if(res&&res.ok){
                pkSetUpdateMsg('✅ 已重新安装 v'+ver+'，缓存已清理，角色卡脚本内容也已更新，刷新页面生效。');
                var sc=document.querySelector('[data-pk-show-content]');
                if(sc)sc.style.display='block';
              }else{
                pkSetUpdateMsg('✅ 已重新安装 v'+ver+' 到本地（下次刷新生效），缓存已清理；但角色卡脚本更新失败：'+(res&&res.msg?res.msg:'未知')+'。可点「复制新版内容」手动粘贴。');
                var sc=document.querySelector('[data-pk-show-content]');
                if(sc)sc.style.display='block';
              }
            }).catch(function(err){
              pkSetUpdateMsg('✅ 已重新安装 v'+ver+' 到本地（下次刷新生效），缓存已清理；但角色卡脚本更新失败：'+(err&&err.message?err.message:err)+'。可点「复制新版内容」手动粘贴。');
              var sc=document.querySelector('[data-pk-show-content]');
              if(sc)sc.style.display='block';
            });
          }catch(e){
            pkSetUpdateMsg('✅ 已重新安装 v'+ver+' 到本地（下次刷新生效），缓存已清理；但角色卡脚本更新失败。可点「复制新版内容」手动粘贴。');
            var sc=document.querySelector('[data-pk-show-content]');
            if(sc)sc.style.display='block';
          }
        }).catch(function(err){
          pkSetUpdateMsg('❌ 安装失败：'+(err&&err.message?err.message:err)+'。请点「复制新版内容」手动更新。');
          var sc=document.querySelector('[data-pk-show-content]');
          if(sc)sc.style.display='block';
        });
      })
      .catch(function(){ pkSetUpdateMsg('❌ 下载失败：网络问题或 PK_UPDATE_URL 地址不对'); })
      .finally(function(){pkUpdateBusy=false;});
  }catch(e){ pkUpdateBusy=false; pkSetUpdateMsg('❌ 修复失败：'+e.message); }
}

function recordOwnedOnly(){
  var s={},sf={},o=ownedSpecies(),of=ownedFull(),k;
  for(k in o){s[k]=1;}
  for(k in of){sf[k]=1;}
  try{localStorage.setItem(seenKey(),JSON.stringify(s));}catch(e){}
  try{localStorage.setItem(seenFullKey(),JSON.stringify(sf));}catch(e){}
}
function doClear(target){
  try{
    if(target==='seen'){recordOwnedOnly();setDevUnlock(false);var dp=document.querySelector('#dev-panel');if(dp){dp.innerHTML=devPanelHTML();bindDevPanel();}return;}
    if(target==='sprite'){
      pkmSpriteCache={};pkmIconCache={};pkmSlugCache={};pkmDexCache={};dexThumbCache={};hudCacheDeletePrefixes(['pk_sprite_','pk_icon_','pk_slug_','pk_ndex_','pk_dexthumb_','pk_ps_','pk_psf_']);
      var dels=[];for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&(/^(?:pk_sprite_|pk_icon_|pk_slug_|pk_ndex_|pk_dexthumb_|pk_ps_|pk_psf_)/).test(k))dels.push(k);}dels.forEach(function(k){try{localStorage.removeItem(k);}catch(e){}});return;
    }
    if(target==='item'){
      itemListCache=null;itemSpriteCache={};itemCache={};itemEnCache={};itemEnSlugCache=null;PKM_DB['item']=null;hudCacheDeletePrefixes(['pk_item_','pk_itemlist','pk_itemimg_','pk_gh_item']);
      var deli=[];for(var i2=0;i2<localStorage.length;i2++){var k2=localStorage.key(i2);if(k2&&(k2.indexOf('pk_item_')===0||k2==='pk_itemlist'||k2.indexOf('pk_itemimg_')===0||k2.indexOf('pk_gh_item')===0))deli.push(k2);}deli.forEach(function(k){try{localStorage.removeItem(k);}catch(e){}});return;
    }
    var map={mv:['pk_mv_','pk_gh_move'],pm:['pk_pm_','pk_gh_pkm_'],ab:['pk_ab_','pk_gh_abil','pk_abilist'],dex:['pk_dexlist','pk_gh_dex'],fid:['pk_fid_']};
    var pre=target==='all'?['pk_mv_','pk_pm_','pk_ab_','pk_dexlist','pk_fid_','pk_item_','pk_itemlist','pk_itemimg_','pk_gh_','pk_sprite_','pk_icon_','pk_slug_','pk_ndex_','pk_dexthumb_','pk_ps_','pk_psf_','pk_abilist','nbtype_']:(map[target]||[]);
    hudCacheDeletePrefixes(pre.filter(Boolean));
    var del=[];
    for(var i=0;i<localStorage.length;i++){
      var k=localStorage.key(i);
      if(!k)continue;
      for(var j=0;j<pre.length;j++){if(k.indexOf(pre[j])===0){del.push(k);break;}}
    }
    del.forEach(function(k){try{localStorage.removeItem(k);}catch(e){}});
    if(target==='all'||target==='mv'){moveCache={};movesetCache={};PKM_DB['move']=null;}
    if(target==='all'||target==='pm'){pkmCache={};evolutionCache=null;for(var pk in PKM_DB){if(pk.indexOf('pkm_')===0)delete PKM_DB[pk];}}
    if(target==='all'||target==='ab'){abiCache={};abiListCache=null;PKM_DB['abil']=null;}
    if(target==='all'||target==='dex'){dexCache=null;dexRegionCache={};PKM_DB['dex']=null;PKM_ICON_FORM_MAP=null;PKM_EN_DEX={};PKM_DEX_EN={};}
    if(target==='all'){itemListCache=null;itemSpriteCache={};itemCache={};itemEnCache={};itemEnSlugCache=null;pkmSpriteCache={};pkmIconCache={};pkmSlugCache={};pkmDexCache={};nearbyTypeCache={};nearbyTypePending={};PKM_DB['item']=null;}
  }catch(e){}
}
function confirmClearModal(){
  var names={mv:'招式',pm:'宝可梦预览',sprite:'队伍精灵图',ab:'特性',dex:'图鉴列表',fid:'形态ID',item:'道具',seen:'图鉴收集进度',all:'全部'};
  clearStep++;
  if(clearStep>3){
    doClear(clearTarget);
    overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">已清理</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">「'+(names[clearTarget]||'')+'」缓存已清理完成。</span></div></div></div>';
    clearStep=0;
    overlay.classList.add('open');
    return;
  }
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">确认清理（'+clearStep+'/3）</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">确认清理「'+(names[clearTarget]||'')+'」缓存？</span></div><div class="action-btns"><button class="act-btn" data-clear-confirm>✔ 确认（第 '+clearStep+' 次）</button><button class="act-btn" data-close>取消</button></div></div></div>';
  overlay.classList.add('open');
}
function pageContent(key){switch(key){case 'bag':bagCatEdit=false;bagDiscardMode=false;return bagHTML();case 'box':return boxHTML();case 'rel':return relHTML();case 'rivals':return rivalsHTML();case 'breeding':return breedingHTML();case 'pokedex':return pokedexHTML();case 'badge':return badgePageHTML();case 'milestone':return milestoneHTML();case 'diy':return diyHTML();case 'map':return mapHTML();case 'settings':return settingsHTML();case 'typechart':return typeChartHTML();default:return '<div class="empty">暂无</div>';}}
function pageHTML(title,content){var mapCtl=(title==='地图')?'<button type="button" class="map-pad-toggle'+(mapManualControlsOpen?' on':'')+'" data-map-pad-toggle title="显示/隐藏地图方向与缩放按钮" aria-label="显示或隐藏地图方向与缩放按钮">🎮</button>':'';return '<div class="page"><div class="page-head">'+mapCtl+'<button class="page-close" data-page-close>✕</button></div><div class="page-body">'+content+'</div></div>';}

var overlay,subOverlay,pageOverlay,cards,pageOverlayHost=null;

var hudGestureShieldUntil=0,hudGestureShieldOrigin=null,hudModalIsolationObserver=null;
function hudArmGestureShield(origin,ms){
  hudGestureShieldOrigin=origin||null;
  hudGestureShieldUntil=Date.now()+Math.max(250,Number(ms)||700);
}
function hudDisarmGestureShield(){
  hudGestureShieldOrigin=null;
  hudGestureShieldUntil=0;
}
function hudGhostClickGuard(e){
  if(Date.now()>hudGestureShieldUntil)return;
  var t=e&&e.target;
  try{
    if(t&&t.nodeType!==1)t=t.parentElement;
    if(t&&t.closest&&t.closest('#pkm-hud-win,#pkm-hud-inline,#pkm-hud-btn,#pkm-hud-mapfab,#pkm-hud-mask,#pkm-hud-close,.pkm-hud-overlay,.pkm-hud-page-overlay'))return;
  }catch(_e){}
  var o=hudGestureShieldOrigin;
  try{if(o&&o.isConnected&&t&&(o===t||o.contains(t)))return;}catch(_e2){}
  try{if(e.cancelable)e.preventDefault();}catch(_e3){}
  try{e.stopPropagation();}catch(_e4){}
  try{e.stopImmediatePropagation();}catch(_e5){}
}
hudScope.listen(document,'click',hudGhostClickGuard,true);
function hudSetInert(el,on){
  if(!el)return;
  try{el.inert=!!on;}catch(_e){}
  if(on)el.setAttribute('data-hud-modal-inert','1');else el.removeAttribute('data-hud-modal-inert');
}
function hudSyncModalIsolation(){
  var host=pageOverlayHost;
  var pageOpen=!!(pageOverlay&&pageOverlay.classList.contains('open'));
  var overlayOpen=!!(overlay&&overlay.classList.contains('open'));
  var subOpen=!!(subOverlay&&subOverlay.classList.contains('open'));
  var modalOpen=overlayOpen||subOpen;
  var mapBody=!!(pageOpen&&pageOverlay&&pageOverlay.classList.contains('map-focus')&&pageOverlay.parentElement===document.body);
  if(host){
    try{host.classList.toggle('modal-child-open',modalOpen);host.classList.toggle('page-child-open',pageOpen&&!modalOpen&&pageOverlay&&pageOverlay.parentElement===host);}catch(_e){}
    try{
      Array.prototype.forEach.call(host.children,function(ch){
        var keep;
        if(subOpen){keep=(ch===overlay||ch===subOverlay);}
        else if(overlayOpen){keep=(ch===overlay);}
        else if(pageOpen&&pageOverlay&&pageOverlay.parentElement===host){keep=(ch===pageOverlay);}
        else{keep=true;}
        hudSetInert(ch,!keep);
      });
    }catch(_e2){}
    
    try{hudSetInert(host,mapBody&&!modalOpen);}catch(_e3){}
  }
  try{if(pageOverlay&&(mapBody||pageOverlay.parentElement===document.body))hudSetInert(pageOverlay,mapBody&&modalOpen);}catch(_e3b){}
  try{
    var hw=document.getElementById('pkm-hud-win');
    if(hw&&(!host||!hw.contains(host)))hudSetInert(hw,mapBody&&!modalOpen);
  }catch(_e4){}
}
function hudBindModalIsolation(){
  try{if(hudModalIsolationObserver)hudModalIsolationObserver.disconnect();}catch(_e){}
  try{
    hudModalIsolationObserver=hudScope.observe(new MutationObserver(function(){hudSyncModalIsolation();}));
    if(overlay)hudModalIsolationObserver.observe(overlay,{attributes:true,attributeFilter:['class']});
    if(subOverlay)hudModalIsolationObserver.observe(subOverlay,{attributes:true,attributeFilter:['class']});
    if(pageOverlay)hudModalIsolationObserver.observe(pageOverlay,{attributes:true,attributeFilter:['class']});
  }catch(_e2){hudModalIsolationObserver=null;}
  hudSyncModalIsolation();
}
var currentPageKey='';
var quickMapFromFab=false;
var hudActionCard=null;
var hudConfirmCb=null;
var currentDetailCard=null;

var CMDS=[['🏋️ 特训','帮我找个地方进行特训。','可指定方向：学会某个招式、赚钱、针对某项六维的专项特训'],['💨 快躲开','快躲开！（羁绊）使用XX攻击！','敌方招式必MISS，速度+1、闪避+1'],['⚡ 趁现在','趁现在！（羁绊）使用XX！','必先手、必暴击'],['🛡️ 坚持住','坚持住！（羁绊）使用XX！','清除异常状态，防御+1、特防+1，恢复30%最大HP'],['🔥 站起来','站起来！（羁绊）使用XX！','倒下的宝可梦复苏至HP1，攻击+1、特攻+1，本回合锁血'],['✨ 羁绊Mega','回应我的呼唤吧，Mega进化！（羁绊Mega，无需道具）然后使用XX！','搭档且亲密度≥200时，无需钥石与Mega石即可超进化'],['⚔️ 招式对抗','用XX对抗敌人的招式！（招式对抗）','无视先后手，两招正面相撞。不计算克制的攻防伤害相互抵消，僵持(差≤20%)双方受伤（差值+5），差>20%高方命中(用差值伤害)']];var cmdOpen=false;function cmdPanelHTML(){var rows=CMDS.map(function(c){return '<div class="cmd-row"><button class="cmd-btn" data-cmd="'+esc(c[1])+'" title="'+esc(c[2])+'">'+esc(c[0])+'</button><button class="cmd-tip" data-tip="'+esc(c[0])+'｜'+esc(c[2])+'" title="'+esc(c[2])+'">?</button></div>';}).join('');return '<details class="cmd-panel"'+(cmdOpen?' open':'')+'><summary>⌨️ 快捷指令 · 点击填入输入栏</summary><div class="cmd-note">羁绊每只每场限1次；亲密度≥200且未成为搭档时触发羁绊可觉醒搭档。把指令里的 XX 换成招式名再发送</div>'+rows+'</details>';}function bindCmdPanel(){}var pkHudIntentFocus=false;function fillInput(text){try{var w=WIN;var ta=w.document.querySelector('#send_textarea');if(ta){var cur=String(ta.value||'').replace(/\s+$/,'');var val=cur?cur+'\n'+text:text;ta.value=val;ta.dispatchEvent(new Event('input',{bubbles:true}));pkHudIntentFocus=true;ta.focus();hudScope.setTimeout(function(){pkHudIntentFocus=false;},80);try{var i=val.indexOf('XX',cur.length);if(i<0){ta.setSelectionRange(val.length,val.length);}else{ta.setSelectionRange(i,i+2);}}catch(e2){}return true;}}catch(e){}return false;}var hudPendingActions=[];
var hudActionInjected=null;
var hudCleanupBound=false;
var hudCmdOpen=false;
var hudCmdSeq=0;

function hudCmdBarHTML(){
  if(!hudPendingActions.length) return '';
  var head='<div class="info-frame plain-frame" style="margin-bottom:10px">'+
    '<div class="info-inner"><div class="info-title" style="cursor:pointer" data-hud-cmd-toggle>'+
    '下回合执行命令（'+hudPendingActions.length+'）'+
    '<span style="float:right;font-size:.8rem;color:var(--dim)">'+(hudCmdOpen?'收起 ▲':'展开 ▼')+'</span>'+
    '</div>';
  var list='';
  if(hudCmdOpen){
    list='<div id="hud-cmd-list">';
    for(var i=0;i<hudPendingActions.length;i++){
      var a=hudPendingActions[i];
      list+='<div class="nearby-item" style="cursor:default">'+
        '<div class="nearby-info"><div class="nearby-name" style="font-size:.8rem">'+esc(a.display || a.text)+'</div></div>'+
        '<button class="btn-small" data-hud-cmd-remove="'+a.id+'" style="color:#fff;background:rgba(180,60,60,.7);border-color:#f05060">✕</button>'+
      '</div>';
    }
    list+='</div>';
  }
  return head+list+'</div></div>';
}

function hudClearInjected(){
  try{
    var w=WIN;
    var ST=w&&w.SillyTavern;
    var ctx=ST&&ST.getContext?ST.getContext():null;
    if(ctx&&typeof ctx.setExtensionPrompt==='function'&&hudActionInjected){
      ctx.setExtensionPrompt(hudActionInjected,'');
    }
  }catch(e){}
  hudActionInjected=null;
}

var hudCleanupUnsub=null,hudCleanupTimer=0;
function hudCancelCleanup(){
  if(hudCleanupTimer){try{hudScope.clearTimeout(hudCleanupTimer);}catch(e){}hudCleanupTimer=0;}
  if(hudCleanupUnsub){try{hudCleanupUnsub();}catch(e){}hudCleanupUnsub=null;}
  hudCleanupBound=false;
}
function hudClearAll(){
  hudCancelCleanup();
  hudClearInjected();
  hudPendingActions=[];
  hudCmdOpen=false;
}

function hudBindCleanup(ctx){
  if(hudCleanupBound)return;
  hudCleanupBound=true;
  try{
    var ev=ctx.eventTypes&&(ctx.eventTypes.MESSAGE_RECEIVED||ctx.eventTypes.MESSAGE_SENT||'message_received');
    if(ctx.eventSource&&ev){
      var fired=false,done=function(){
        if(fired)return;fired=true;
        hudClearAll();render();resizeFrame();
      };
      if(typeof ctx.eventSource.once==='function'){
        ctx.eventSource.once(ev,done);
        hudCleanupUnsub=function(){try{if(typeof ctx.eventSource.off==='function')ctx.eventSource.off(ev,done);else if(typeof ctx.eventSource.removeListener==='function')ctx.eventSource.removeListener(ev,done);}catch(e){}};
      }else if(typeof ctx.eventSource.on==='function'){
        ctx.eventSource.on(ev,done);
        hudCleanupUnsub=function(){try{if(typeof ctx.eventSource.off==='function')ctx.eventSource.off(ev,done);else if(typeof ctx.eventSource.removeListener==='function')ctx.eventSource.removeListener(ev,done);}catch(e){}};
      }
    }
  }catch(e){hudDiagError('HUD cleanup bind',e);}
  if(hudCleanupTimer){try{hudScope.clearTimeout(hudCleanupTimer);}catch(e){}hudCleanupTimer=0;}
  hudCleanupTimer=hudScope.setTimeout(function(){hudCleanupTimer=0;hudClearAll();render();resizeFrame();},120000);
}

function hudRefreshInjection(){
  hudClearInjected();
  if(!hudPendingActions.length){ hudCancelCleanup(); return true; }

  var parts=['【HUD操作指令 · 请依次执行以下操作】'];
  for(var i=0;i<hudPendingActions.length;i++){
    parts.push((i+1)+'. '+hudPendingActions[i].text);
  }
  parts.push('全部执行完成后，请更新状态栏/MVU。');
  var text=parts.join('\n');

  try{
    var w=WIN;
    var ST=w&&w.SillyTavern;
    var ctx=ST&&ST.getContext?ST.getContext():null;
    if(!ctx||typeof ctx.setExtensionPrompt!=='function') return false;

    var id='pkmn_hud_action';
    hudActionInjected=id;

    try{ ctx.setExtensionPrompt(id, text, 1, 0, false, 1); }
    catch(e1){
      try{ ctx.setExtensionPrompt(id, text, 1, 0, false); }
      catch(e2){ return false; }
    }

    hudBindCleanup(ctx);
    return true;
  }catch(e){}
  return false;
}

function hudSend(text, undo, display){
  hudPendingActions.push({id:'hudc'+(++hudCmdSeq)+'_'+Date.now(), text:text, display:display||text, undo:undo||function(){}});
  
  try{pkmHudPersistStatData();}catch(e){}
  if(!hudRefreshInjection()){
    hudMsg('当前环境无法静默注入，操作仅更新本地显示');
  }
}

function hudRemoveAction(id){
  for(var i=0;i<hudPendingActions.length;i++){
    if(hudPendingActions[i].id===id){
      var a=hudPendingActions.splice(i,1)[0];
      try{ a.undo(); }catch(e){}
      break;
    }
  }
  try{pkmHudPersistStatData();}catch(e){}
  hudRefreshInjection();
  render(); resizeFrame();
  if(pageOverlay&&pageOverlay.classList.contains('open')){
    if(currentPageKey==='bag'){var _bl=pageOverlay.querySelector('#bag-list');if(_bl){_bl.innerHTML=bagItemsHTML();resolveItemImgs(pageOverlay);}}
    else if(currentPageKey==='box'||currentPageKey==='rel'){try{openPage(currentPageKey);}catch(e){}}
  }
}

function bindHudCmdBar(){}

function bindPageInteractions(){
  var rdo=pageOverlay.querySelector('[data-rel-del-open]');if(rdo){rdo.addEventListener('click',function(e){e.stopPropagation();openRelDelete();});}
  pageOverlay.querySelectorAll('.rel-name[data-rel]').forEach(function(el){el.addEventListener('click',function(e){e.stopPropagation();showRelPortrait(el.getAttribute('data-rel'));});});
  pageOverlay.querySelectorAll('.box-cell[data-slot]').forEach(function(el){el.addEventListener('click',function(){var boxNum=el.getAttribute('data-box');var slot=el.getAttribute('data-slot');var p=stat_data.盒子[boxNum]&&stat_data.盒子[boxNum][slot];if(p){preloadMoves(p.技能);currentDetailCard=cardFromPkm(p,slot,'box',boxNum);clearBack();overlay.innerHTML=detailHTML(currentDetailCard);overlay.classList.add('open');resolvePkmImgs(overlay);resolveMoveTypes(overlay);resolveItemImgs(overlay);hudResolvePkidbImages(overlay);pkmPartnerDotsRefresh(overlay);}});});
pageOverlay.querySelectorAll('.nearby-cell[data-nearby]').forEach(function(el){el.addEventListener('click',function(){var key=el.getAttribute('data-nearby');var p=stat_data.附近宝可梦&&stat_data.附近宝可梦[key];if(p){clearBack();overlay.innerHTML=actionHTML(p,key);overlay.classList.add('open');resolvePkmImgs(overlay);resolveNearbyTypes(overlay);}});});
  pageOverlay.querySelectorAll('.bag-tab[data-bag]').forEach(function(btn){btn.addEventListener('click',function(){activeBag=btn.getAttribute('data-bag');pageOverlay.querySelectorAll('.bag-tab').forEach(function(b){b.classList.toggle('active',b===btn);});var list=pageOverlay.querySelector('#bag-list');if(list){list.innerHTML=bagItemsHTML();resolveItemImgs(pageOverlay);}});});
  pageOverlay.querySelectorAll('.badge-tab[data-bregion]').forEach(function(b){b.addEventListener('click',function(){badgeSel=b.getAttribute('data-bregion');try{localStorage.setItem('pk_badge_sel',JSON.stringify({region:badgeSel}));}catch(e){}var pg=pageOverlay.querySelector('.page');var oldTabs=pageOverlay.querySelector('.badge-tabs');var pageTop=pg?pg.scrollTop:0;var tabsLeft=oldTabs?oldTabs.scrollLeft:0;pageOverlay.querySelector('.page-body').innerHTML=badgePageHTML();bindPageInteractions();if(pg){pg.scrollTop=pageTop;}var newTabs=pageOverlay.querySelector('.badge-tabs');if(newTabs){newTabs.scrollLeft=tabsLeft;}});});
  pageOverlay.querySelectorAll('[data-bag-discard]').forEach(function(btn){btn.addEventListener('click',function(e){e.stopPropagation();discardBagItemAsk(btn.getAttribute('data-bag-discard'));});});
  var bce=pageOverlay.querySelector('[data-bag-cat-edit]');
  if(bce){bce.addEventListener('click',function(e){e.stopPropagation();bagCatEdit=!bagCatEdit;bagDiscardMode=false;pageOverlay.querySelector('.page-body').innerHTML=bagHTML();bindPageInteractions();resolveItemImgs(pageOverlay);});}
  var bdm=pageOverlay.querySelector('[data-bag-discard-mode]');
  if(bdm){bdm.addEventListener('click',function(e){e.stopPropagation();bagDiscardMode=!bagDiscardMode;bagCatEdit=false;pageOverlay.querySelector('.page-body').innerHTML=bagHTML();bindPageInteractions();resolveItemImgs(pageOverlay);});}
  pageOverlay.querySelectorAll('[data-bag-recat]').forEach(function(btn){btn.addEventListener('click',function(e){e.stopPropagation();openBagRecatPicker(btn.getAttribute('data-bag-recat'));});});
var bn=pageOverlay.querySelector('[data-box-new]');
if(bn){bn.addEventListener('click',function(e){e.stopPropagation();openNewBoxModal();});}
var bd=pageOverlay.querySelector('[data-box-del]');
if(bd){bd.addEventListener('click',function(e){e.stopPropagation();openDeleteBoxConfirm();});}
var bs=pageOverlay.querySelector('#box-select');if(bs){bs.addEventListener('change',function(){activeBox=bs.value;pageOverlay.querySelector('.page-body').innerHTML=boxHTML();bindPageInteractions();resolvePkmImgs(pageOverlay);});}
  var si=pageOverlay.querySelector('#dex-search-input');
if(si){si.addEventListener('input',dexSearch);}
pageOverlay.querySelectorAll('[data-dexregion]').forEach(function(b){b.addEventListener('click',function(){dexRegion=b.getAttribute('data-dexregion');pageOverlay.querySelectorAll('[data-dexregion]').forEach(function(x){x.classList.toggle('active',x===b);});renderDexRegion();});});
pageOverlay.querySelectorAll('[data-dexfilter]').forEach(function(b){b.addEventListener('click',function(){dexFilter=b.getAttribute('data-dexfilter');pageOverlay.querySelectorAll('[data-dexfilter]').forEach(function(x){x.classList.toggle('active',x===b);});dexApplyFilter();});});
var dt=pageOverlay.querySelector('[data-dex-thumb]');
if(dt){dt.addEventListener('click',function(e){e.stopPropagation();dexThumbsToggle();});}
  pageOverlay.querySelectorAll('input[data-clear]').forEach(function(r){r.addEventListener('change',function(){if(r.checked)clearTarget=r.getAttribute('data-clear');});});
var ic=pageOverlay.querySelector('input[data-toggle="itemclick"]');
if(ic){ic.addEventListener('change',function(){itemClickEnabled=ic.checked;try{localStorage.setItem('pk_itemclick',itemClickEnabled?'1':'0');}catch(e){}});}
var wm=pageOverlay.querySelector('input[data-toggle="winmode"]');
if(wm){wm.addEventListener('change',function(){winMode=wm.checked?'1':'0';try{localStorage.setItem('pk_winmode',winMode);}catch(e){}});}
var et=pageOverlay.querySelector('[data-entertain-open]');
if(et){et.addEventListener('click',function(e){e.stopPropagation();openEntertainmentMode();});}
  var cs=pageOverlay.querySelector('[data-clear-start]');
if(cs){cs.addEventListener('click',function(e){e.stopPropagation();clearStep=0;confirmClearModal();});}
pageOverlay.querySelectorAll('[data-diy-tab]').forEach(function(b){b.addEventListener('click',function(){diyEditingName='';diyType=b.getAttribute('data-diy-tab');pageOverlay.querySelectorAll('[data-diy-tab]').forEach(function(x){x.classList.toggle('active',x===b);});var f=pageOverlay.querySelector('#diy-form');if(f)f.innerHTML=diyFormHTML(diyType);var l=pageOverlay.querySelector('#diy-list');if(l)l.innerHTML=diyListHTML(diyType);});});
var df=pageOverlay.querySelector('#diy-form');if(df){df.addEventListener('click',function(e){if(e.target.closest('[data-diy-add]')){diyAdd(diyType);}else if(e.target.closest('[data-diy-clear]')){diyClearStart();}else if(e.target.closest('[data-diy-add-type]')){diyAddType();}else if(e.target.closest('[data-diy-evo-add]')){diyEvoAddPage();}else if(e.target.closest('[data-diy-evo-add-type]')){diyEvoAddType(e.target.closest('[data-diy-evo-add-type]').getAttribute('data-diy-evo-add-type'));}else if(e.target.closest('[data-diy-evo-addbranch]')){diyEvoAddBranch(e.target.closest('[data-diy-evo-addbranch]').getAttribute('data-diy-evo-addbranch'));}else if(e.target.closest('[data-diy-evo-delbranch]')){var db=e.target.closest('[data-diy-evo-delbranch]').getAttribute('data-diy-evo-delbranch').split('|');diyEvoDelBranch(db[0],db[1]);}else if(e.target.closest('[data-diy-evo-adddesc]')){diyEvoToggleDesc(e.target.closest('[data-diy-evo-adddesc]').getAttribute('data-diy-evo-adddesc'));}else if(e.target.closest('[data-diy-evo-upload]')){diyEvoUpload(e.target.closest('[data-diy-evo-upload]').getAttribute('data-diy-evo-upload'));}else if(e.target.closest('[data-diy-evo-vision]')){diyEvoVision(e.target.closest('[data-diy-evo-vision]').getAttribute('data-diy-evo-vision'));}else if(e.target.closest('[data-diy-move-add]')){diyMoveAdd();}else if(e.target.closest('[data-diy-move-del]')){diyMoveDel(e.target.closest('[data-diy-move-del]').getAttribute('data-diy-move-del'));}else if(e.target.closest('[data-diy-item-upload]')){diyItemUpload();}});df.addEventListener('input',function(e){if(e.target&&e.target.id==='diy-ability-search'){diyFilterAbility();}if(e.target&&e.target.id&&e.target.id.indexOf('evo-abi-search-')===0){diyEvoFilterAbility(parseInt(e.target.id.replace('evo-abi-search-',''),10));}if(e.target&&e.target.id&&e.target.id.indexOf('evo-name-')===0){diyEvoSyncNext();diyMoveFormRefresh();}if(e.target&&e.target.id&&e.target.id.indexOf('evo-desc-')===0){diyEvoDescAutosize(parseInt(e.target.id.replace('evo-desc-',''),10));}});df.addEventListener('change',function(e){if(e.target&&e.target.id==='diy-item-img-file'){diyItemFileChange(e.target);}if(e.target&&e.target.id&&e.target.id.indexOf('evo-img-file-')===0){diyEvoFileChange(e.target);}if(e.target&&e.target.id==='diy-ability-cat'){diyAbilityCat=e.target.value;var w=document.getElementById('diy-ability-wrap');if(w)w.innerHTML=diyAbilityWrapHTML();if(diyAbilityCat==='orig'){diyLoadAbiOptions();}}if(e.target&&e.target.id&&e.target.id.indexOf('evo-abi-cat-')===0){var p=parseInt(e.target.id.replace('evo-abi-cat-',''),10);diyEvoAbiCats[p]=e.target.value;var w2=document.getElementById('evo-abi-wrap-'+p);if(w2)w2.innerHTML=diyEvoAbiWrapHTML(p);if(diyEvoAbiCats[p]==='orig'){diyEvoLoadAbiOptions(p);}}});diyLoadAbiOptions();}
var dl=pageOverlay.querySelector('#diy-list');if(dl){dl.addEventListener('click',function(e){var del=e.target.closest('[data-diy-del]');if(del){diyDelStart(diyType,del.getAttribute('data-diy-del'));return;}var sh=e.target.closest('[data-diy-share]');if(sh){diyShare(diyType,sh.getAttribute('data-diy-share'));return;}var vw=e.target.closest('[data-diy-view]');if(vw){diyView(diyType,vw.getAttribute('data-diy-view'));}});}
var dib=pageOverlay.querySelector('[data-diy-import]');if(dib){dib.addEventListener('click',function(e){e.stopPropagation();diyImport();});}
var dii=pageOverlay.querySelector('#diy-import-code');if(dii){dii.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();diyImport();}});}
var bms=pageOverlay.querySelector('#diy-lore-mode-select');
if(bms){bms.addEventListener('click',function(e){e.stopPropagation();diySetLoreMode('select');});}
var bmi=pageOverlay.querySelector('#diy-lore-mode-input');
if(bmi){bmi.addEventListener('click',function(e){e.stopPropagation();diySetLoreMode('input');});}
var ls=pageOverlay.querySelector('#diy-lorebook');
if(ls){ls.addEventListener('change',function(){diyLorebook=ls.value;try{localStorage.setItem('pk_diy_lorebook2',diyLorebook);}catch(e){}});}
var lsc=pageOverlay.querySelector('#diy-lorebook-custom');
if(lsc){lsc.addEventListener('input',function(){diyLorebook=lsc.value.trim();try{localStorage.setItem('pk_diy_lorebook2',diyLorebook);}catch(e){}});}
var vst=pageOverlay.querySelector('[data-vision-settings]');
if(vst){vst.addEventListener('click',function(e){e.stopPropagation();openVisionSettings();});}
diyFillLorebookOptions();
diyEvoSyncNext();
diyEvoLoadAbi();
pageOverlay.querySelectorAll('[data-map]').forEach(function(b){b.addEventListener('click',function(){activeMap=b.getAttribute('data-map');alolaIsland=-1;pageOverlay.querySelector('.page-body').innerHTML=mapHTML();bindPageInteractions();});});
var dr=pageOverlay.querySelector('[data-diag-refresh]');
if(dr){dr.addEventListener('click',function(e){e.stopPropagation();openPage('settings');});}
var dcp=pageOverlay.querySelector('[data-diag-copy]');
if(dcp){dcp.addEventListener('click',function(e){e.stopPropagation();var txt='PKM HUD Diagnostics v'+PK_VER+'\n'+JSON.stringify(hudDiagSnapshot(),null,2);diyCopyText(txt,function(ok){if(ok)dcp.textContent='✔ 已复制';});});}
var dcl=pageOverlay.querySelector('[data-diag-clear]');
if(dcl){dcl.addEventListener('click',function(e){e.stopPropagation();hudDiag.errors.length=0;hudDiag.events.length=0;hudDiag.counters.errors=0;openPage('settings');});}
var cu=pageOverlay.querySelector('[data-cache-usage]');
if(cu){cu.addEventListener('click',function(e){e.stopPropagation();openCacheUsage();});}
var mvw=pageOverlay.querySelector('[data-mapwrap]');
if(mvw){bindMapViewer(mvw);}
var mapPadToggle=pageOverlay.querySelector('[data-map-pad-toggle]');
if(mapPadToggle&&!mapPadToggle._pkmMapToggleBound){
  mapPadToggle._pkmMapToggleBound=true;
  mapPadToggle.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    mapManualControlsOpen=!mapManualControlsOpen;
    mapPadToggle.classList.toggle('on',mapManualControlsOpen);
    var frame=pageOverlay.querySelector('[data-map-viewer-frame]');
    var manual=pageOverlay.querySelector('[data-map-manual-controls]');
    var wrapNow=pageOverlay.querySelector('[data-mapwrap]');
    if(frame)frame.classList.toggle('manual-open',mapManualControlsOpen);
    if(manual)manual.setAttribute('aria-hidden',mapManualControlsOpen?'false':'true');
    if(wrapNow&&wrapNow._mapApi&&typeof wrapNow._mapApi.refit==='function')hudScope.setTimeout(function(){try{wrapNow._mapApi.refit(false);}catch(err){}},40);
  });
}
if(mvw&&mvw._mapApi){
  var mapFrame=mvw.closest('[data-map-viewer-frame]')||pageOverlay;
  mapFrame.querySelectorAll('[data-map-pan]').forEach(function(btn){btn.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    var dir=btn.getAttribute('data-map-pan'),sx=Math.max(28,Math.min(84,Math.round((mvw.clientWidth||320)*0.10))),sy=Math.max(24,Math.min(72,Math.round((mvw.clientHeight||240)*0.10)));
    
    if(dir==='up')mvw._mapApi.panBy(0,sy);else if(dir==='down')mvw._mapApi.panBy(0,-sy);else if(dir==='left')mvw._mapApi.panBy(sx,0);else if(dir==='right')mvw._mapApi.panBy(-sx,0);
  });});
  mapFrame.querySelectorAll('[data-map-zoom]').forEach(function(btn){btn.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    mvw._mapApi.zoomBy(btn.getAttribute('data-map-zoom')==='in'?1.22:1/1.22);
  });});
}
var eye=pageOverlay.querySelector('[data-map-eye]');
if(eye){
  var wrap=pageOverlay.querySelector('[data-mapwrap]');
  var fb=pageOverlay.querySelector('[data-map-filter]');
  eye.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    mapSpotOn=!mapSpotOn;
    if(wrap)wrap.classList.toggle('show-all',mapSpotOn);
    eye.classList.toggle('on',mapSpotOn);
    if(fb)fb.classList.toggle('show',mapSpotOn);
  });
}
var szb=pageOverlay.querySelector('[data-map-size-btn]');
var szp=pageOverlay.querySelector('[data-map-size-pop]');
if(szb&&szp){
  szb.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    szp.classList.toggle('open');
  });
  var szd=pageOverlay.querySelector('[data-map-size-done]');
  if(szd){szd.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();szp.classList.remove('open');});}
}
pageOverlay.querySelectorAll('[data-mcat]').forEach(function(b){
  b.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    var cat=b.getAttribute('data-mcat');
    mapFilter[cat]=!mapFilter[cat];
    saveMapFilter();
    b.classList.toggle('active',mapFilter[cat]);
    var wrap=pageOverlay.querySelector('[data-mapwrap]');
    if(wrap)wrap.classList.toggle('show-'+cat,mapFilter[cat]);
  });
});
var msz=pageOverlay.querySelector('[data-map-size]');
if(msz){
  msz.addEventListener('input',function(){
    mapLabelSize=parseInt(msz.value,10)||10;
    var v=pageOverlay.querySelector('[data-map-size-val]');
    if(v)v.textContent=mapLabelSize+'px';
    var sb=pageOverlay.querySelector('[data-map-size-btn]');
    if(sb)sb.textContent='🔤 字号 '+mapLabelSize;
    try{localStorage.setItem('pk_maplabelsize',String(mapLabelSize));}catch(e){}
    var wrap=pageOverlay.querySelector('[data-mapwrap]');
    if(wrap)updateMapLabels(wrap);
  });
}
pageOverlay.querySelectorAll('.map-spot-label').forEach(function(lb){
  lb.addEventListener('click',function(e){
    e.stopPropagation();
    pageOverlay.querySelectorAll('.map-spot-label').forEach(function(x){x.classList.remove('top');});
    lb.classList.add('top');
  });
});
pageOverlay.querySelectorAll('.map-island-label').forEach(function(lb){
  lb.addEventListener('pointerdown',function(e){e.stopPropagation();});
  lb.addEventListener('click',function(e){
    e.stopPropagation();
    var i=parseInt(lb.getAttribute('data-island'),10);
    var m=MAPS.filter(function(x){return x.name===activeMap;})[0];
    if(m&&m.islands&&m.islands[i]&&m.islands[i].img){
      alolaIsland=i;
      var pb=pageOverlay.querySelector('.page-body');
      if(pb){pb.innerHTML=mapHTML();bindPageInteractions();}
    }
  });
});
var backMap=pageOverlay.querySelector('[data-map-back]');
if(backMap){backMap.addEventListener('click',function(e){e.stopPropagation();alolaIsland=-1;var pb=pageOverlay.querySelector('.page-body');if(pb){pb.innerHTML=mapHTML();bindPageInteractions();}});}
var tc1=pageOverlay.querySelector('#tc-def-1');
if(tc1){tc1.addEventListener('change',typeChartCalc);}
var tc2=pageOverlay.querySelector('#tc-def-2');
if(tc2){tc2.addEventListener('change',typeChartCalc);}
var tca=pageOverlay.querySelector('#tc-atk-1');
if(tca){tca.addEventListener('change',typeChartCalcAtk);}
var tcms=pageOverlay.querySelectorAll('.tc-mode-btn');
for(var _tcm=0;_tcm<tcms.length;_tcm++){tcms[_tcm].addEventListener('click',function(e){e.stopPropagation();typeChartSwitchMode(this.getAttribute('data-tc-mode'));});}

var iso=pageOverlay.querySelector('[data-isz-open]');
if(iso){iso.addEventListener('click',function(e){e.stopPropagation();openIconSize();});}
var wdo=pageOverlay.querySelector('[data-width-open]');
if(wdo){wdo.addEventListener('click',function(e){e.stopPropagation();openWidth();});}
var fbo=pageOverlay.querySelector('[data-fab-open]');
if(fbo){fbo.addEventListener('click',function(e){e.stopPropagation();openFabSize();});}
var iho=pageOverlay.querySelector('[data-inline-h-open]');
if(iho){iho.addEventListener('click',function(e){e.stopPropagation();openInlineH();});}
pageOverlay.querySelectorAll('input[data-source]').forEach(function(r){r.addEventListener('change',function(){if(r.checked){pkmSource=r.getAttribute('data-source');try{localStorage.setItem('pk_source',pkmSource);}catch(e){}pokeosPxClearSpriteCache();render();openPage('settings');}});});
var th=pageOverlay.querySelector('#pk-theme-hue');if(th){th.addEventListener('input',function(){pkThemeSetHue(th.value);});}
var tlt=pageOverlay.querySelector('#pk-theme-light-toggle');if(tlt){tlt.addEventListener('click',function(e){e.stopPropagation();var w=pageOverlay.querySelector('#pk-theme-light-wrap');if(w){w.style.display=(w.style.display==='none')?'flex':'none';}});}
var tl=pageOverlay.querySelector('#pk-theme-light');if(tl){tl.addEventListener('input',function(){pkThemeSetLight(tl.value);var lv=pageOverlay.querySelector('#pk-theme-light-val');if(lv)lv.textContent=tl.value;var tg=pageOverlay.querySelector('#pk-theme-light-toggle');if(tg)tg.textContent=tl.value;});}
pageOverlay.querySelectorAll('[data-theme-preset]').forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();pkThemeApplyPreset(b.getAttribute('data-theme-preset'));});});
var tcr=pageOverlay.querySelector('[data-theme-color-reset]');if(tcr){tcr.addEventListener('click',function(e){e.stopPropagation();pkThemeSetHue(PK_THEME_HUE_DEFAULT);pkThemeSetLight(PK_THEME_LIGHT_DEFAULT);var h=pageOverlay.querySelector('#pk-theme-hue');if(h)h.value=PK_THEME_HUE_DEFAULT;var l=pageOverlay.querySelector('#pk-theme-light');if(l)l.value=PK_THEME_LIGHT_DEFAULT;var lv=pageOverlay.querySelector('#pk-theme-light-val');if(lv)lv.textContent=PK_THEME_LIGHT_DEFAULT;var tg2=pageOverlay.querySelector('#pk-theme-light-toggle');if(tg2)tg2.textContent=PK_THEME_LIGHT_DEFAULT;});}

var fio=pageOverlay.querySelector('[data-fab-img-open]');
if(fio){fio.addEventListener('click',function(e){e.stopPropagation();openFabImg();});}
var pku=pageOverlay.querySelector('[data-pk-check-update]');
if(pku){pku.addEventListener('click',function(e){e.stopPropagation();pkCheckUpdate();});}
var pkd=pageOverlay.querySelector('[data-pk-do-update]');
if(pkd){pkd.addEventListener('click',function(e){e.stopPropagation();pkDoUpdate();});}
var psc=pageOverlay.querySelector('[data-pk-show-content]');
if(psc){psc.addEventListener('click',function(e){e.stopPropagation();openUpdateContent();});}
var pkr=pageOverlay.querySelector('[data-pk-repair]');
if(pkr){pkr.addEventListener('click',function(e){e.stopPropagation();pkRepair();});}
var db=pageOverlay.querySelector('[data-dev-unlock]');
if(db){db.addEventListener('click',function(e){
  e.stopPropagation();
  var pwd=pageOverlay.querySelector('#dev-pwd');
  var panel=pageOverlay.querySelector('#dev-panel');
  var v=pwd?pwd.value.trim():'';
  if(v==='3525442929'){
    setDevPanelOn(true);
    if(panel){panel.innerHTML=devPanelHTML();bindDevPanel();}
    if(pwd)pwd.value='';
  }else{
    if(panel){panel.innerHTML=devPanelHTML('❌ 密码错误');}
    if(pwd){pwd.value='';pwd.focus();}
  }
});}
bindDevPanel();
}

function bindBadge(){}
function badgeClick(e){e.stopPropagation();var rs=parseBadges();if(rs.length>1){var cur=pickRegion(rs),i=0,k;for(k=0;k<rs.length;k++){if(rs[k].region===cur)i=k;}try{localStorage.setItem('pk_badge_sel',JSON.stringify({region:rs[(i+1)%rs.length].region}));}catch(err){}var tf=document.querySelector('.trainer-frame');if(tf){tf.outerHTML=trainerHTML();hudResolvePkidbImages(document);}return;}openPage('badge');}

function pageOverlayPopout(on){
  if(!pageOverlay)return;
  if(on){
    pageOverlay.classList.add('popout');
    if(pageOverlayHost&&pageOverlay.parentElement!==document.body){try{document.body.appendChild(pageOverlay);}catch(e){}}
  }else{
    pageOverlay.classList.remove('popout','map-focus');
    if(pageOverlayHost&&pageOverlay.parentElement!==pageOverlayHost){try{pageOverlayHost.appendChild(pageOverlay);}catch(e){}}
  }
  hudSyncModalIsolation();
}
function openPage(key){
  var m=MENU.find(function(x){return x.key===key;})||(key==='typechart'?{label:'克制表'}:null);if(!m)return;
  if(key==='map'){
    var _loc=(stat_data.环境&&stat_data.环境.当前地点)||'';
    var _reg=regionOfLocation(_loc);
    if(_reg&&MAPS.some(function(x){return x.name===_reg;}))activeMap=_reg;
    mapSpotOn=true;
    alolaIsland=-1;
  }
  currentPageKey=key;
  pageOverlay.classList.toggle('map-focus',key==='map');
  pageOverlayPopout(key==='map');
  pageOverlay.style.paddingTop='';
  pageOverlay.innerHTML=pageHTML(m.label,pageContent(key));pageOverlay.classList.add('open');hudSyncModalIsolation();bindPageInteractions();resolvePkmImgs(pageOverlay);resolveItemImgs(pageOverlay);hudResolvePkidbImages(pageOverlay);if(key==='map')hudSyncMapPopoutHeight();
}

function hudMsg(msg){
  if(!overlay) return;
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">提示</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">'+esc(msg)+'</span></div><div class="action-btns"><button class="act-btn" data-close>知道了</button></div></div></div>';
  overlay.classList.add('open');
}
function hudConfirm(title,msg,cb){
  hudConfirmCb=cb;
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">'+esc(title)+'</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="row"><span class="v">'+esc(msg)+'</span></div><div class="action-btns"><button class="act-btn" data-hud-confirm>✔ 确认</button><button class="act-btn" data-close>取消</button></div></div></div>';
  overlay.classList.add('open');
}
function getCardPkm(c){
  if(!c) return null;
  if(c.where==='box' && c.boxName){
    var box=stat_data.盒子[c.boxName];
    return box ? (box[c.slot]||null) : null;
  }
  if(c.where==='team'){
    return stat_data.队伍[String(c.slot)] || null;
  }
  return null;
}
function boxDisp(b){
  var s=String(b||'');
  return (s.indexOf('盒子')===0 ? s : '盒子'+s);
}
function findBoxSlot(boxName){
  var b=stat_data.盒子[boxName]=stat_data.盒子[boxName]||{};
  var n=1;
  while(b[String(n)] && b[String(n)].名字 && b[String(n)].名字!=='空') n++;
  return String(n);
}
function getBagCount(name){
  var it=stat_data.背包[name];
  return it ? (parseInt(it.数量,10)||0) : 0;
}
function bagItemIconOf(name,fallbackEn){
  var it=(stat_data&&stat_data.背包)?stat_data.背包[name]:null;
  var s=(it&&it.图标)?String(it.图标).trim():'';
  if(!s&&fallbackEn)s=String(fallbackEn).trim();
  if(!s)s=itemIconName(name);
  return s;
}
function addBagItem(name,count,icon,type){
  count=count||1;
  stat_data.背包=stat_data.背包||{};
  var it=stat_data.背包[name];
  if(!it) stat_data.背包[name]={类型:(type&&String(type).trim())||'道具',数量:count,图标:bagItemIconOf(name,icon)};
  else{
    it.数量=(parseInt(it.数量,10)||0)+count;
    if(!it.图标&&icon){it.图标=String(icon).trim();}
  }
}
function removeBagItem(name,count){
  count=count||1;
  var it=stat_data.背包[name];
  if(!it) return;
  it.数量=(parseInt(it.数量,10)||0)-count;
  if(it.数量<=0) delete stat_data.背包[name];
}
function storePkm(c,boxName){
  var p=getCardPkm(c);
  if(!p || !p.名字 || p.名字==='空'){ hudMsg('没有可存入的精灵'); return; }
  if(c.where!=='team'){ hudMsg('只能从队伍存入盒子'); return; }
  if(!hudAssertPokemonMutable(p,'移动'))return;
  hudEnsurePokemonIdentity(p);
  var slot=findBoxSlot(boxName);
  var fromSlot=String(c.slot);
  stat_data.盒子[boxName][slot]=p;
  stat_data.队伍[fromSlot]={名字:'空'};
  hudSend('请执行【队伍→盒子】：把队伍中的《'+p.名字+'》存入《'+boxName+'》，并更新状态栏。', function(){
  stat_data.队伍[fromSlot]=p;
  delete stat_data.盒子[boxName][slot];
}, '把队伍中的'+p.名字+'存入'+boxDisp(boxName)+'。');
  hudRecordAssetMutation(p,{action:'move',method:'HUD 队伍→盒子',fromLocation:'队伍第'+fromSlot+'位',toLocation:boxDisp(boxName)+' 第'+slot+'格',location:boxDisp(boxName)+' 第'+slot+'格'});
  render(); resizeFrame();
  hudMsg('已把《'+p.名字+'》存入《'+boxName+'》');
}
function withdrawPkm(c,teamSlot){
  var p=getCardPkm(c);
  if(!p || !p.名字 || p.名字==='空'){ hudMsg('没有可取出的精灵'); return; }
  if(c.where!=='box' || !c.boxName){ hudMsg('只能从盒子取出到队伍'); return; }
  if(!hudAssertPokemonMutable(p,'取出'))return;
  if(teamSlot<1 || teamSlot>6){ hudMsg('无效的队伍位置'); return; }
  var dst=stat_data.队伍[String(teamSlot)];
  if(dst && dst.名字 && dst.名字!=='空'){ hudMsg('该队伍位置已有精灵'); return; }
  hudEnsurePokemonIdentity(p);
  var boxName=c.boxName, boxSlot=c.slot;
  stat_data.队伍[String(teamSlot)]=p;
  delete stat_data.盒子[boxName][boxSlot];
  hudSend('请执行【盒子→队伍】：把《'+boxName+'》里的《'+p.名字+'》取出到队伍第'+teamSlot+'位，并更新状态栏。', function(){
  stat_data.盒子[boxName][boxSlot]=p;
  stat_data.队伍[String(teamSlot)]={名字:'空'};
}, '把'+boxDisp(boxName)+'里的'+p.名字+'取出到队伍第'+teamSlot+'位。');
  hudRecordAssetMutation(p,{action:'move',method:'HUD 盒子→队伍',fromLocation:boxDisp(boxName)+' 第'+boxSlot+'格',toLocation:'队伍第'+teamSlot+'位',location:'队伍第'+teamSlot+'位'});
  render(); resizeFrame();
  if(currentPageKey==='box'){openPage('box');}
  hudMsg('已把《'+p.名字+'》取出到队伍第 '+teamSlot+' 位');
}
function equipPkm(c,itemName){
  var p=getCardPkm(c);
  if(!p || !p.名字 || p.名字==='空'){ hudMsg('没有目标精灵'); return; }
  if(!hudAssertPokemonMutable(p,'更换携带道具'))return;
  var old=p.携带道具;
  if(old && old===itemName){ hudMsg('该精灵已携带《'+itemName+'》'); return; }
  if(getBagCount(itemName)<=0){ hudMsg('背包里没有该道具'); return; }

  var beforeItem=old||'无';
  var beforeItemEn=p.携带道具英文||'';
  var newEntry=(stat_data.背包||{})[itemName];
  var newType=(newEntry&&newEntry.类型)||itemCategoryOf(itemName,'');
  var newIcon=bagItemIconOf(itemName,'');
  var oldEntry=(old&&old!=='无')?(stat_data.背包||{})[old]:null;
  var oldType=(oldEntry&&oldEntry.类型)||(old&&old!=='无'?itemCategoryOf(old,''):'道具');
  var oldIcon=bagItemIconOf(old,beforeItemEn);
  if(old && old!=='无') addBagItem(old,1,oldIcon,oldType);
  removeBagItem(itemName,1);
  p.携带道具=itemName;
  p.携带道具英文=newIcon;
  var oldItem=old;

  hudSend('请让《'+p.名字+'》携带《'+itemName+'》'+(oldItem && oldItem!=='无' ? '；请先卸下原道具《'+oldItem+'》并放回背包':'')+'，并更新状态栏。', function(){
  addBagItem(itemName,1,newIcon,newType);
  if(oldItem && oldItem!=='无') removeBagItem(oldItem,1);
  p.携带道具=beforeItem;
  p.携带道具英文=beforeItemEn;
}, '让'+p.名字+'携带'+itemName+(oldItem && oldItem!=='无' ? '，并先卸下原道具'+oldItem+'放回背包':'')+'。');

  render(); resizeFrame();
  hudMsg(oldItem && oldItem!=='无' ? '已卸下《'+oldItem+'》并携带《'+itemName+'》' : '已携带《'+itemName+'》');
}
function unequipPkmByCard(c){
  var p=getCardPkm(c);
  if(!p || !p.名字 || p.名字==='空'){ hudMsg('没有目标精灵'); return; }
  if(!hudAssertPokemonMutable(p,'卸下携带道具'))return;
  var old=p.携带道具;
  if(!old || old==='无'){ hudMsg('该精灵没有携带道具'); return; }

  var beforeItem=old;
  var beforeItemEn=p.携带道具英文||'';
  var oldEntry=(stat_data.背包||{})[old];
  var oldType=(oldEntry&&oldEntry.类型)||itemCategoryOf(old,'');

  addBagItem(old,1,bagItemIconOf(old,beforeItemEn),oldType);
  p.携带道具='无';
  p.携带道具英文='';
  var oldItem=old;

  hudSend('请卸下《'+p.名字+'》携带的《'+oldItem+'》并放回背包，并更新状态栏。', function(){
  removeBagItem(oldItem,1);
  p.携带道具=beforeItem;
  p.携带道具英文=beforeItemEn;
}, '卸下'+p.名字+'携带的'+oldItem+'并放回背包。');

  render(); resizeFrame();
  hudMsg('已卸下《'+oldItem+'》');
}
function discardBagItem(name,count){
  count=count||1;
  var curCnt=getBagCount(name);
  if(curCnt<=0){ hudMsg('背包里没有该道具'); return; }
  var cnt=Math.min(count,curCnt);
  var curEntry=(stat_data.背包||{})[name];
  var keepType=(curEntry&&curEntry.类型)||itemCategoryOf(name,'');
  var keepIcon=bagItemIconOf(name,'');
  removeBagItem(name,cnt);
  hudSend('请丢弃背包中的《'+name+'》×'+cnt+'，并更新状态栏。', function(){
  addBagItem(name,cnt,keepIcon,keepType);
}, '丢弃背包中的'+name+'×'+cnt+'。');
  render(); resizeFrame();
  if(pageOverlay&&pageOverlay.classList.contains('open')&&currentPageKey==='bag'){
    var _bl=pageOverlay.querySelector('#bag-list');
    if(_bl){_bl.innerHTML=bagItemsHTML();resolveItemImgs(pageOverlay);}
  }
  hudMsg('已丢弃《'+name+'》×'+cnt);
}
function discardBagItemAsk(name){
  hudConfirm('丢弃道具','确定丢弃《'+name+'》×1 吗？',function(){ discardBagItem(name,1); });
}
function openNewBoxModal(){
  overlay.innerHTML='<div class="modal"><div class="modal-head"><div class="modal-name">新建盒子</div><button class="close" data-close>✕</button></div><div class="modal-body"><input type="text" id="box-new-name" placeholder="输入盒子名称" style="width:100%;box-sizing:border-box;padding:8px 10px;margin-bottom:10px;font-family:inherit;font-size:.9rem;background:rgba(43,74,111,.5);border:1px solid var(--frame);border-radius:6px;color:var(--text);outline:none"><div class="action-btns"><button class="act-btn" data-box-new-confirm>✔ 创建</button><button class="act-btn" data-close>取消</button></div></div></div>';
  overlay.classList.add('open');
  hudScope.setTimeout(function(){var i=document.getElementById('box-new-name'); if(i)i.focus();},30);
}

function createBox(name){
  name=String(name||'').trim();
  if(!name){ hudMsg('盒子名称不能为空'); return; }
  if(stat_data.盒子[name]){ hudMsg('盒子「'+name+'」已存在'); return; }
  stat_data.盒子[name]={};
  activeBox=name;
  hudSend('请新建一个盒子，盒子名称为《'+name+'》，并更新状态栏。', function(){
    delete stat_data.盒子[name];
  }, '新建盒子'+name);
overlay.classList.remove('open');
render();
resizeFrame();
openPage('box');
hudMsg('已新建盒子「'+name+'」');
}

function openDeleteBoxConfirm(){
  var name=activeBox;
  if(!stat_data.盒子 || !stat_data.盒子[name]){ hudMsg('没有可删除的盒子'); return; }
  var cnt=Object.keys(stat_data.盒子[name]||{}).filter(function(s){
    var p=stat_data.盒子[name][s];
    return p && p.名字 && p.名字!=='空';
  }).length;
  if(cnt>0){ hudMsg('盒子「'+name+'」里还有宝可梦，请先取出'); return; }
  hudConfirm('删除盒子','确定删除盒子「'+name+'」吗？', function(){ deleteBox(name); });
}

function deleteBox(name){
  name=String(name||'');
  if(!name || !stat_data.盒子[name]){ hudMsg('盒子不存在'); return; }
  delete stat_data.盒子[name];
  var keys=Object.keys(stat_data.盒子);
  activeBox=keys.length ? keys[0] : '1';
  hudSend('请删除盒子《'+name+'》，并更新状态栏。', function(){
    stat_data.盒子[name]={};
  }, '删除盒子'+name);
overlay.classList.remove('open');
render();
resizeFrame();
openPage('box');
hudMsg('已删除盒子「'+name+'」');
}

function openMoveBoxPicker(c){
  hudActionCard=c;
  var boxes=Object.keys(stat_data.盒子||{}).filter(function(b){ return b!==c.boxName; });
  if(!boxes.length){ hudMsg('没有其他盒子，请先新建盒子'); return; }
  var html='<div class="modal"><div class="modal-head"><div class="modal-name">选择目标盒子</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="action-btns">';
  boxes.forEach(function(b){ html+='<button class="act-btn" data-hud-movebox="'+esc(b)+'">移动到 '+esc(b)+'</button>'; });
  html+='</div></div></div>';
  overlay.innerHTML=html;
  overlay.classList.add('open');
}

function moveBoxPkm(c,targetBox){
  var p=getCardPkm(c);
  if(!p || !p.名字 || p.名字==='空'){ hudMsg('没有可移动的宝可梦'); return; }
  if(c.where!=='box' || !c.boxName){ hudMsg('只能移动盒子里的宝可梦'); return; }
  if(!hudAssertPokemonMutable(p,'移动'))return;
  if(targetBox===c.boxName){ hudMsg('目标盒子不能是当前盒子'); return; }

  hudEnsurePokemonIdentity(p);
  var srcBox=c.boxName, srcSlot=c.slot;
  var slot=findBoxSlot(targetBox);
  stat_data.盒子[targetBox][slot]=p;
  delete stat_data.盒子[srcBox][srcSlot];

  hudSend('请把盒子《'+srcBox+'》里的《'+p.名字+'》移动到盒子《'+targetBox+'》，并更新状态栏。', function(){
  delete stat_data.盒子[targetBox][slot];
  stat_data.盒子[srcBox][srcSlot]=p;
}, '把'+p.名字+'从'+boxDisp(srcBox)+'移动到'+boxDisp(targetBox));
  hudRecordAssetMutation(p,{action:'move',method:'HUD 盒子间移动',fromLocation:boxDisp(srcBox)+' 第'+srcSlot+'格',toLocation:boxDisp(targetBox)+' 第'+slot+'格',location:boxDisp(targetBox)+' 第'+slot+'格'});

render();
resizeFrame();
openPage('box');
hudMsg('已把《'+p.名字+'》移动到'+boxDisp(targetBox));
}

function openBoxPicker(c){
  hudActionCard=c;
  var boxes=Object.keys(stat_data.盒子||{});
  var html='<div class="modal"><div class="modal-head"><div class="modal-name">选择盒子</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="action-btns">';
  if(!boxes.length){
    html+='<button class="act-btn" data-hud-newbox>新建「盒子1」并存入</button>';
  }else{
    boxes.forEach(function(b){ html+='<button class="act-btn" data-hud-storebox="'+esc(b)+'">存入 '+esc(b)+'</button>'; });
  }
  html+='</div></div></div>';
  overlay.innerHTML=html;
  overlay.classList.add('open');
}
function openSlotPicker(c){
  hudActionCard=c;
  var hasEmpty=false;
  var html='<div class="modal"><div class="modal-head"><div class="modal-name">选择队伍位置</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="action-btns">';
  for(var i=1;i<=6;i++){
    var p=stat_data.队伍[String(i)];
    var empty=!p || !p.名字 || p.名字==='空';
    if(empty) hasEmpty=true;
    html+='<button class="act-btn" data-hud-slot="'+i+'"'+(empty?'':' disabled style="opacity:.35"')+'>'+(empty?('第 '+i+' 位（空）'):('第 '+i+' 位：'+esc(p.名字)))+'</button>';
  }
  html+='</div></div></div>';
  if(!hasEmpty){ hudMsg('队伍已满，请先存入盒子腾出位置'); return; }
  overlay.innerHTML=html;
  overlay.classList.add('open');
}
function openItemPicker(c){
  hudActionCard=c;
  var items=Object.keys(stat_data.背包||{}).filter(function(n){
    var it=stat_data.背包[n];
    return it && getBagCount(n)>0 && it.类型!=='重要物品';
  });
  if(!items.length){ hudMsg('背包里没有道具'); return; }
  var html='<div class="modal"><div class="modal-head"><div class="modal-name">选择携带道具</div><button class="close" data-close>✕</button></div><div class="modal-body"><div class="action-btns">';
  items.forEach(function(n){ html+='<button class="act-btn" data-hud-item="'+esc(n)+'">'+esc(n)+' ×'+getBagCount(n)+'</button>'; });
  html+='</div></div></div>';
  overlay.innerHTML=html;
  overlay.classList.add('open');
}
function refreshIconHTML(){
  return '<img src="'+pkmRepoFirst(PKM_DATA_BASE+'UI/ui/刷新.png')+'" alt="刷新">';
}
function refreshBtnHTML(){
  return '<button type="button" class="hud-refresh-btn" data-hud-refresh title="刷新变量">'+refreshIconHTML()+'</button>';
}
function hudBindRefreshProgrammaticGuard(root){
  try{
    var scope=(root&&root.querySelectorAll)?root:document,list=[];
    if(scope.matches&&scope.matches('[data-hud-refresh]'))list.push(scope);
    var q=scope.querySelectorAll?scope.querySelectorAll('[data-hud-refresh]'):[];
    for(var i=0;i<q.length;i++)list.push(q[i]);
    for(var j=0;j<list.length;j++)(function(btn){
      if(!btn||btn._pkmProgrammaticRefreshGuard)return;
      btn._pkmProgrammaticRefreshGuard=true;
      // External legacy bridges use button.click(). Shadow only the instance method so
      // real mouse/touch/keyboard activation still produces a trusted click event.
      var safeClick=function(){hudDiagInc('programmaticRefreshIntercepted');hudHydrateDiyDomOnly();};
      try{Object.defineProperty(btn,'click',{configurable:true,writable:true,value:safeClick});}
      catch(e){try{btn.click=safeClick;}catch(_e){hudDiagError('refresh button programmatic guard',_e);}}
    })(list[j]);
  }catch(e){hudDiagError('refresh button guard bind',e);}
}
function hudRefreshFromMvuSilent(){
  try{
    var before=pkmStateSnapshot(stat_data),next=hudPendingActions.length?stat_data:loadStatData();
    if(next){stat_data=next;hudExternalStateChanged();hudRebuildLocationIndex();}
    var after=pkmStateSnapshot(stat_data);
    if(before===after){hudHydrateDiyDomOnly();hudDiagInc('silentRefreshSkipped');return true;}
  }catch(e){hudDiagError('silent refresh state',e);return false;}
  try{pkmHudRenderCurrent();return true;}catch(e){hudDiagError('silent refresh render',e);return false;}
}
var hudManualRefreshBusy=false;
function hudRefresh(){
  if(hudManualRefreshBusy){hudDiagInc('manualRefreshDeduped');return false;}
  hudManualRefreshBusy=true;
  var activeTab='1';
  try{var at=document.querySelector('.tab-btn.active');if(at)activeTab=at.getAttribute('data-tab')||'1';}catch(e){}
  var btn=document.querySelector('[data-hud-refresh]');
  if(btn){btn.classList.add('spin');btn.disabled=true;}
  try{if(!hudPendingActions.length){stat_data=loadStatData();hudExternalStateChanged();hudRebuildLocationIndex();}}catch(e){hudDiagError('manual refresh state',e);}
  try{diySyncFromStorage(false);}catch(e){}
  // Manual MVU refresh must not migrate/canonicalize DIY images. Image migration has its
  // own lifecycle (startup/save/import) and mixing the two was the feedback-loop trigger.
  try{recordSeen();}catch(e){}
  try{
    render();
    var tabs=document.querySelectorAll('.tab-btn');
    for(var i=0;i<tabs.length;i++){tabs[i].classList.toggle('active',tabs[i].getAttribute('data-tab')===activeTab);}
    var panels=document.querySelectorAll('.tab-panel');
    for(var j=0;j<panels.length;j++){panels[j].classList.toggle('active',panels[j].id==='tab-'+activeTab);}
    hudHydrateDiyDomOnly();resizeFrame();
  }catch(e){try{fail('HUD 刷新失败：'+e.message);}catch(e2){}}
  hudScope.setTimeout(function(){
    hudManualRefreshBusy=false;
    var b=document.querySelector('[data-hud-refresh]');
    if(b){b.classList.remove('spin');b.disabled=false;b.innerHTML='<span class="hud-refresh-ok">✔</span>';hudBindRefreshProgrammaticGuard(b);}
    hudScope.setTimeout(function(){
      var b2=document.querySelector('[data-hud-refresh]');
      if(b2){b2.innerHTML=refreshIconHTML();hudBindRefreshProgrammaticGuard(b2);}
    },900);
  },80);
  return true;
}
function bindHudRefresh(){}
function hudActiveTab(app){try{var b=app&&app.querySelector('.tab-btn.active');return b?String(b.getAttribute('data-tab')||'1'):'1';}catch(e){return '1';}}
function refreshHudPanels(app){
  app=app||document.getElementById(winMode==='0'?'pkm-hud-inline':'pkm-hud-slot');if(!app)return false;
  var active=hudActiveTab(app),scrolls={};['1','2','3','4'].forEach(function(k){var el=app.querySelector('#tab-'+k);if(el)scrolls[k]=el.scrollTop||0;});
  cards=buildCards();
  var h1=app.querySelector('#tab-1'),h2=app.querySelector('#tab-2'),h3=app.querySelector('#tab-3'),h4=app.querySelector('#tab-4');
  if(h1)h1.innerHTML=hudCmdBarHTML()+trainerHTML()+teamHTML()+quickHTML()+nearbyHTML()+'<div id="home-fold">'+homeFoldHTML()+'</div>';
  if(h2)h2.innerHTML=envStripHTML()+unitStripHTML()+worldHTML()+tasksHTML()+rivalsHTML();
  if(h3)h3.innerHTML=cmdPanelHTML()+battleHTML();
  if(h4)h4.innerHTML=menuHTML();
  app.querySelectorAll('.tab-btn').forEach(function(b){b.classList.toggle('active',b.getAttribute('data-tab')===active);});
  app.querySelectorAll('.tab-panel').forEach(function(el){var k=String(el.id||'').replace('tab-','');el.classList.toggle('active',k===active);if(scrolls[k]!=null)el.scrollTop=scrolls[k];});
  for(var i=0;i<cards.length;i++)preloadMoves(cards[i].skills);
  hudBindRefreshProgrammaticGuard(app);
  resolvePkmImgs(app);resolveItemImgs(app);resolveNearbyTypes(app);hudResolvePkidbImages(app);hudDiagInc('partialRenders');return true;
}
function hudBindRootDelegation(app){
  if(!app||app._pkmDelegated)return;app._pkmDelegated=true;hudDiagInc('rootDelegation');
  
  var hudInlineGuard=(app&&app.id==='pkm-hud-inline');
  ['touchstart','touchmove','touchend','touchcancel','pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup'].forEach(function(type){
    try{app.addEventListener(type,function(e){var t=e.target;if(t&&t.nodeType!==1)t=t.parentElement;if(!t)return;if(hudInlineGuard||(t.closest&&t.closest('.nb-grid'))){e.stopPropagation();}},{passive:true});}catch(_e){}
  });
  app.addEventListener('click',function(e){
    var _et=e.target;if(_et&&_et.nodeType!==1)_et=_et.parentElement;var x=_et&&_et.closest?_et.closest.bind(_et):null;if(!x)return;
    var r=x('[data-hud-refresh]');if(r){
      e.preventDefault();e.stopPropagation();
      if(e.isTrusted===false){hudDiagInc('syntheticRefreshEventsBlocked');hudHydrateDiyDomOnly();return;}
      hudRefresh();return;
    }
    var ht=x('[data-hud-cmd-toggle]');if(ht){e.stopPropagation();hudCmdOpen=!hudCmdOpen;refreshHudPanels(app);resizeFrame();return;}
    var hr=x('[data-hud-cmd-remove]');if(hr){e.stopPropagation();hudRemoveAction(hr.getAttribute('data-hud-cmd-remove'));return;}
    var tip=x('[data-tip]');if(tip){e.preventDefault();e.stopPropagation();hudMsg(tip.getAttribute('data-tip'));return;}
    var cmd=x('[data-cmd]');if(cmd){e.preventDefault();e.stopPropagation();var txt=cmd.getAttribute('data-cmd'),old=cmd.textContent;if(fillInput(txt)){cmd.textContent='✔ 已填入输入栏';hudScope.setTimeout(function(){if(cmd&&cmd.isConnected)cmd.textContent=old;},1200);}else hudMsg('无法访问输入栏。指令：'+txt);return;}
    var tab=x('.tab-btn[data-tab]');if(tab){var t=tab.getAttribute('data-tab');app.querySelectorAll('.tab-btn').forEach(function(b){b.classList.toggle('active',b===tab);});app.querySelectorAll('.tab-panel').forEach(function(p){p.classList.toggle('active',p.id==='tab-'+t);});resizeFrame();return;}
    var menu=x('.menu-item[data-page]');if(menu){openPage(menu.getAttribute('data-page'));return;}
    var rs=x('#home-fold [data-rel-settings]');if(rs){e.stopPropagation();openRelSettings();return;}
    var fold=x('#home-fold [data-fold]');if(fold){var k=fold.getAttribute('data-fold');foldState[k]=!foldState[k];var home=app.querySelector('#home-fold');if(home){home.innerHTML=homeFoldHTML();resolveItemImgs(home);hudResolvePkidbImages(home);}resizeFrame();return;}
    var rel=x('[data-rel]');if(rel){e.stopPropagation();showRelPortrait(rel.getAttribute('data-rel'));return;}
    var bag=x('#home-fold .bag-tab[data-bag]');if(bag){activeBag=bag.getAttribute('data-bag');var home2=app.querySelector('#home-fold');if(home2){home2.querySelectorAll('.bag-tab').forEach(function(b){b.classList.toggle('active',b===bag);});var list=home2.querySelector('#bag-list');if(list){list.innerHTML=bagItemsHTML();resolveItemImgs(home2);}}resizeFrame();return;}
    var bd=x('#home-fold [data-bag-discard]');if(bd){e.stopPropagation();discardBagItemAsk(bd.getAttribute('data-bag-discard'));return;}
    var br=x('#home-fold [data-bag-recat]');if(br){e.stopPropagation();openBagRecatPicker(br.getAttribute('data-bag-recat'));return;}
    var tmv=x('#home-fold .item-entry[data-tm]');if(tmv){e.stopPropagation();showMoveInfo(tmv.getAttribute('data-tm'));return;}
    var item=x('#home-fold .item-entry[data-item]');if(item){e.stopPropagation();if(itemClickEnabled)showItemInfo(item.getAttribute('data-item'),false,item.getAttribute('data-item-en')||'');return;}
    var bc=x('#badge-cycle');if(bc){badgeClick(e);return;}
    var ac=x('#aura-cycle');if(ac){e.stopPropagation();openAuraPicker();return;}
    var ab=x('#aura-busy');if(ab){e.stopPropagation();hudMsg('战斗中无法切换气场');return;}
    var bo=x('[data-badge-open]');if(bo){e.stopPropagation();openPage('badge');return;}
    var bsp=x('[data-bt-speed]');if(bsp){e.stopPropagation();e.preventDefault();var _bsv=bsp.getAttribute('data-bt-speed');stat_data.环境=stat_data.环境||{};stat_data.环境.战斗推进=_bsv;try{pkmHudPersistStatData().then(function(){pkmHudRenderCurrent();},function(){pkmHudRenderCurrent();});}catch(_bse){pkmHudRenderCurrent();}return;}
    var card=x('.card-frame[data-slot]');if(card){var sl=parseInt(card.getAttribute('data-slot'),10),c=null;for(var i=0;i<cards.length;i++)if(cards[i].slot===sl){c=cards[i];break;}if(c){currentDetailCard=c;clearBack();overlay.innerHTML=detailHTML(c);overlay.classList.add('open');resolvePkmImgs(overlay);resolveMoveTypes(overlay);resolveItemImgs(overlay);hudResolvePkidbImages(overlay);pkmPartnerDotsRefresh(overlay);}return;}
    var nb=x('[data-nearby-open]');if(nb){e.stopPropagation();var key=nb.getAttribute('data-nearby-open'),pk=stat_data.附近宝可梦&&stat_data.附近宝可梦[key];if(pk){clearBack();overlay.innerHTML=actionHTML(pk,key);overlay.classList.add('open');resolvePkmImgs(overlay);resolveNearbyTypes(overlay);hudResolvePkidbImages(overlay);}return;}
    var nt=x('[data-nearby-toggle]');if(nt){e.stopPropagation();nearbyOpen=!nearbyOpen;var nf=app.querySelector('.nearby-frame');if(nf){nf.outerHTML=nearbyHTML();resolvePkmImgs(app);resolveNearbyTypes(app);hudResolvePkidbImages(app);}resizeFrame();return;}
    var bmv=x('[data-move]');if(bmv){e.stopPropagation();showMoveInfo(bmv.getAttribute('data-move'),bmv.getAttribute('data-mvtype'),bmv.getAttribute('data-mvcat'));return;}    var bab=x('[data-ability]');if(bab){e.stopPropagation();showAbilityInfo(bab.getAttribute('data-ability'));return;}    var bit=x('.abi-link[data-item]');if(bit){e.stopPropagation();showItemInfo(bit.getAttribute('data-item'),true,bit.getAttribute('data-item-en')||'');return;}    var bnt=x('[data-nature]');if(bnt){e.stopPropagation();showNatureInfo(bnt.getAttribute('data-nature'));return;}    var btw=x('[data-type-weak]');if(btw){e.stopPropagation();showTypeWeakness(btw.getAttribute('data-type-weak'));return;}    var sum=x('.cmd-panel>summary');if(sum){var det=sum.parentElement;hudScope.setTimeout(function(){if(det)cmdOpen=!!det.open;},0);}
  });
}
function render(){
  var inline=(winMode==='0');
  var app=inline?document.getElementById('pkm-hud-inline'):document.getElementById('pkm-hud-slot');
  if(!app){app=document.createElement('div');app.id=inline?'pkm-hud-inline':'pkm-hud-slot';if(inline){document.body.appendChild(app);}else{try{ensureHud();}catch(e){}var win=document.getElementById('pkm-hud-win');var slot=document.getElementById('pkm-hud-slot');if(slot){app=slot;}else if(win){win.appendChild(app);}else{document.body.appendChild(app);}}}
  if(inline)applyInlineH(app);
  if(app._pkmOptimizedReady&&app.querySelector('.hud')){applyHudWidth();refreshHudPanels(app);resizeFrame();return;}
  app.innerHTML='<div class="hud"><div class="hud-inner" id="hud-inner">'+
  '<div class="tab-panel active" id="tab-1">'+hudCmdBarHTML()+trainerHTML()+teamHTML()+quickHTML()+nearbyHTML()+'<div id="home-fold">'+homeFoldHTML()+'</div></div>'+
'<div class="tab-panel" id="tab-2">'+envStripHTML()+unitStripHTML()+worldHTML()+tasksHTML()+rivalsHTML()+'</div>'+
  '<div class="tab-panel" id="tab-3">'+cmdPanelHTML()+battleHTML()+'</div>'+
  '<div class="tab-panel" id="tab-4">'+menuHTML()+'</div>'+
  '</div>'+
  '<div class="tab-bar"><button class="tab-btn active" data-tab="1">主页</button><button class="tab-btn" data-tab="2">世界</button><button class="tab-btn" data-tab="3">战场</button><button class="tab-btn" data-tab="4">菜单</button></div></div>';
applyHudWidth();
hudBindRefreshProgrammaticGuard(app);
ensureT2S();
ensureItemAlias();
ensureAbilityAlias();
ensureTypeData();
ensureRegionalDex();
ensureMoveAlias();
ensurePortraits();
ensureItemCategories();
ensureNearbySpecial();
ensureBadgeRules();
ensureMapLocations();

resolvePkmImgs(app);
resolveItemImgs(app);
resolveNearbyTypes(app);
  var hudEl=app.querySelector('.hud')||document.querySelector('.hud');
overlay=document.createElement('div');overlay.className='overlay pkm-hud-overlay';hudEl.appendChild(overlay);
subOverlay=document.createElement('div');subOverlay.className='overlay pkm-hud-overlay pkm-hud-sub';hudEl.appendChild(subOverlay);
pageOverlay=document.createElement('div');pageOverlay.className='page-overlay pkm-hud-page-overlay';hudEl.appendChild(pageOverlay);pageOverlayHost=hudEl;
hudBindModalIsolation();

['pointerdown','pointerup','mousedown','mouseup','touchstart','touchend'].forEach(function(type){
  try{pageOverlay.addEventListener(type,function(e){e.stopPropagation();},{passive:true});}catch(_e){}
  try{overlay.addEventListener(type,function(e){e.stopPropagation();},{passive:true});}catch(_e2){}
  try{subOverlay.addEventListener(type,function(e){e.stopPropagation();},{passive:true});}catch(_e3){}
});
  cards=buildCards();
for(var i=0;i<cards.length;i++){preloadMoves(cards[i].skills);}
  hudBindRootDelegation(app);
  app._pkmOptimizedReady=true;
  hudResolvePkidbImages(app);
  pkThemeApplyScheme();

  pageOverlay.addEventListener('click',function(e){
  e.stopPropagation();
  var bagDiscard=e.target.closest('[data-bag-discard]');
  if(bagDiscard){e.stopPropagation();discardBagItemAsk(bagDiscard.getAttribute('data-bag-discard'));return;}
  var bagRecat=e.target.closest('[data-bag-recat]');
  if(bagRecat){e.stopPropagation();openBagRecatPicker(bagRecat.getAttribute('data-bag-recat'));return;}
  var dc=e.target.closest('.dex-cell[data-name]');
if(dc){e.stopPropagation();var _dn=dc.getAttribute('data-name');showPokemonInfo(_dn,dc.getAttribute('data-id'),0,'',_dn);return;}
var tm=e.target.closest('.item-entry[data-tm]');
if(tm){e.stopPropagation();showMoveInfo(tm.getAttribute('data-tm'));return;}
var it=e.target.closest('.item-entry[data-item]');
if(it){e.stopPropagation();if(itemClickEnabled)showItemInfo(it.getAttribute('data-item'),false,it.getAttribute('data-item-en')||'');return;}
var tb=e.target.closest('[data-tc-big]');
if(tb){e.stopPropagation();overlay.innerHTML='<div class="modal" style="max-width:none;width:100%"><div class="modal-head"><div class="modal-name">属性克制表（可滚动查看）</div><button class="close" data-close>✕</button></div><div class="modal-body" style="padding:8px;overflow:auto;text-align:center"><img src="'+tb.getAttribute('data-tc-big')+'" style="width:200%;max-width:none;height:auto"></div></div>';overlay.classList.add('open');return;}
  if(e.target===pageOverlay||e.target.closest('[data-page-close]')){
  if(e.cancelable)e.preventDefault();hudArmGestureShield(pageOverlay,750);
  pageOverlay.classList.remove('open');
  pageOverlayPopout(false);
  currentPageKey='';
  clearDexGrid();
  if(quickMapFromFab){
  quickMapFromFab=false;
  var _win=document.getElementById('pkm-hud-win');
  var _mask=document.getElementById('pkm-hud-mask');
  var _btn=document.getElementById('pkm-hud-btn');
  if(_win)_win.classList.remove('open');
  if(_mask)_mask.classList.remove('open');
  if(_btn)_btn.style.display='';
  try{document.body.style.overflow='';}catch(e2){}
}
  var tf=document.querySelector('.trainer-frame');
  if(tf){tf.outerHTML=trainerHTML();hudResolvePkidbImages(document);}
}
});
  overlay.addEventListener('click',function(e){
    e.stopPropagation();
    if(e.target.closest('[data-move-back]')){e.stopPropagation();var _pb=popBack();if(!restoreBack(_pb)){pkmInfoSeq++;pkmFormSeq++;overlay.classList.remove('open');}return;}
var rup=e.target.closest('[data-relset-upload]');if(rup){e.stopPropagation();var _rr=rup.closest('.relset-row');relSettingsUpload(_rr?_rr.getAttribute('data-relset-name'):'');return;}
var rul=e.target.closest('[data-relset-url]');if(rul){e.stopPropagation();var _rr2=rul.closest('.relset-row');relSettingsUrl(_rr2?_rr2.getAttribute('data-relset-name'):'');return;}
var rcl=e.target.closest('[data-relset-clear]');if(rcl){e.stopPropagation();var _rr3=rcl.closest('.relset-row');relSettingsClear(_rr3?_rr3.getAttribute('data-relset-name'):'');return;}
var rdl=e.target.closest('[data-reldel]');if(rdl){e.stopPropagation();deleteRelAsk(rdl.getAttribute('data-reldel'));return;}
var pcb=e.target.closest('[data-phone-case-btn]');if(pcb){e.stopPropagation();openPhoneCasePicker();return;}
var pcp=e.target.closest('[data-phone-pick]');if(pcp){e.stopPropagation();pickPhoneCase(pcp.getAttribute('data-phone-pick')||'');return;}
var brp=e.target.closest('[data-bag-recat-pick]');if(brp){e.stopPropagation();pickBagCat(brp.getAttribute('data-bag-recat-name'),brp.getAttribute('data-bag-recat-pick'));return;}
var itm=e.target.closest('[data-item]');if(itm){e.stopPropagation();if(itemClickEnabled)showItemInfo(itm.getAttribute('data-item'),true,itm.getAttribute('data-item-en')||'');return;}
    if(e.target===overlay){if(e.cancelable)e.preventDefault();hudArmGestureShield(overlay,750);diyVisionCancel();var _pb2=popBack();if(!restoreBack(_pb2)){pkmInfoSeq++;pkmFormSeq++;overlay.classList.remove('open');}return;}
        if(e.target.closest('[data-close]')){if(e.cancelable)e.preventDefault();hudArmGestureShield(overlay,750);diyVisionCancel();pkmInfoSeq++;pkmFormSeq++;overlay.classList.remove('open');clearBack();return;}
var aur=e.target.closest('[data-aura]');if(aur){e.stopPropagation();setActiveAura(aur.getAttribute('data-aura'));return;}
var bnc=e.target.closest('[data-box-new-confirm]');if(bnc){e.stopPropagation();var inp=document.getElementById('box-new-name');createBox(inp?inp.value:'');return;}
var ps=e.target.closest('[data-pkm-store]');if(ps){e.stopPropagation();if(currentDetailCard)openBoxPicker(currentDetailCard);return;}
var pw=e.target.closest('[data-pkm-withdraw]');if(pw){e.stopPropagation();if(currentDetailCard)openSlotPicker(currentDetailCard);return;}
var pm=e.target.closest('[data-pkm-movebox]');if(pm){e.stopPropagation();if(currentDetailCard)openMoveBoxPicker(currentDetailCard);return;}
var pe=e.target.closest('[data-pkm-equip]');if(pe){e.stopPropagation();if(currentDetailCard)openItemPicker(currentDetailCard);return;}
var pu=e.target.closest('[data-pkm-unequip]');if(pu){e.stopPropagation();if(currentDetailCard)unequipPkmByCard(currentDetailCard);return;}
var hb=e.target.closest('[data-hud-storebox]');if(hb){e.stopPropagation();storePkm(hudActionCard,hb.getAttribute('data-hud-storebox'));return;}
var hn=e.target.closest('[data-hud-newbox]');if(hn){e.stopPropagation();storePkm(hudActionCard,'盒子1');return;}
var mb=e.target.closest('[data-hud-movebox]');if(mb){e.stopPropagation();moveBoxPkm(hudActionCard,mb.getAttribute('data-hud-movebox'));return;}
var hs=e.target.closest('[data-hud-slot]');if(hs){e.stopPropagation();withdrawPkm(hudActionCard,parseInt(hs.getAttribute('data-hud-slot'),10));return;}
var hi=e.target.closest('[data-hud-item]');if(hi){e.stopPropagation();equipPkm(hudActionCard,hi.getAttribute('data-hud-item'));return;}
var hc=e.target.closest('[data-hud-confirm]');if(hc){e.stopPropagation();var cb=hudConfirmCb;hudConfirmCb=null;if(typeof cb==='function')cb();return;}
var ddc=e.target.closest('[data-diy-confirm]');if(ddc){e.stopPropagation();diyDelConfirm();return;}
var dcl=e.target.closest('[data-diy-clear-confirm]');if(dcl){e.stopPropagation();diyClearConfirm();return;}
var dcp=e.target.closest('[data-diy-copy]');if(dcp){e.stopPropagation();diyCopy(dcp.getAttribute('data-diy-copy-type'),dcp.getAttribute('data-diy-copy'));return;}
var de=e.target.closest('[data-diy-edit]');if(de){e.stopPropagation();diyEdit(de.getAttribute('data-diy-edit-type'),de.getAttribute('data-diy-edit'));return;}
var ccc=e.target.closest('[data-copy-code]');if(ccc){e.stopPropagation();var cd=ccc.getAttribute('data-copy-code');diyCopyText(cd,function(ok){ccc.textContent=ok?'✔ 已复制':'复制失败';});return;}
var vsv=e.target.closest('[data-vision-save]');if(vsv){e.stopPropagation();diyVisionSaveFromModal();return;}
var ip=e.target.closest('[data-isz-plus]');if(ip){e.stopPropagation();iszStep(ip.getAttribute('data-isz-plus'),1);return;}
var im=e.target.closest('[data-isz-minus]');if(im){e.stopPropagation();iszStep(im.getAttribute('data-isz-minus'),-1);return;}
var ia=e.target.closest('[data-isz-apply]');if(ia){e.stopPropagation();iszApply();return;}
var ir=e.target.closest('[data-isz-reset]');if(ir){e.stopPropagation();iszReset();return;}
var wp2=e.target.closest('[data-width-preset]');if(wp2){var _r=document.getElementById('hud-width-range');if(_r){_r.value=wp2.getAttribute('data-width-preset');var _v2=document.getElementById('hud-width-val');if(_v2)_v2.textContent=_r.value+'px';}return;}
var wa2=e.target.closest('[data-width-apply]');if(wa2){e.stopPropagation();widthApply();return;}
var wr3=e.target.closest('[data-width-reset]');if(wr3){e.stopPropagation();widthReset();return;}
var fp=e.target.closest('[data-fab-plus]');if(fp){e.stopPropagation();fabStep(1);return;}
var fm=e.target.closest('[data-fab-minus]');if(fm){e.stopPropagation();fabStep(-1);return;}
var fa=e.target.closest('[data-fab-apply]');if(fa){e.stopPropagation();fabApply();return;}
var fr=e.target.closest('[data-fab-reset]');if(fr){e.stopPropagation();fabReset();return;}
var ihp=e.target.closest('[data-inline-h-plus]');if(ihp){e.stopPropagation();inlineHStep(10);return;}
var ihm=e.target.closest('[data-inline-h-minus]');if(ihm){e.stopPropagation();inlineHStep(-10);return;}
var iha=e.target.closest('[data-inline-h-apply]');if(iha){e.stopPropagation();inlineHApply();return;}
var ihr=e.target.closest('[data-inline-h-reset]');if(ihr){e.stopPropagation();inlineHReset();return;}
var fia=e.target.closest('[data-fab-img-apply]');if(fia){e.stopPropagation();fabImgApply();return;}
var fip=e.target.closest('[data-fab-img-preview]');if(fip){e.stopPropagation();var fiuv=document.getElementById('fab-img-url');if(fiuv)fabImgPreview(fiuv.value);return;}
var fir=e.target.closest('[data-fab-img-reset]');if(fir){e.stopPropagation();fabImgReset();return;}
var evt=e.target.closest('[data-evo-toggle]');if(evt){e.stopPropagation();e.preventDefault();var _ec=currentDetailCard,_eo=pkmObjOfCard(_ec);if(_eo){if(!hudAssertPokemonMutable(_eo,'修改进化设置'))return;_eo.进化=(_eo.进化==='拒绝')?'询问':'拒绝';if(_ec)_ec.evo=_eo.进化;if(overlay&&_ec){overlay.innerHTML=detailHTML(_ec);overlay.classList.add('open');resolvePkmImgs(overlay);resolveMoveTypes(overlay);resolveItemImgs(overlay);hudResolvePkidbImages(overlay);pkmPartnerDotsRefresh(overlay);}try{pkmHudPersistStatData().then(function(){pkmHudRenderCurrent();},function(){pkmHudRenderCurrent();});}catch(err){pkmHudRenderCurrent();}}return;}
var pto=e.target.closest('[data-pt-open]');if(pto){e.stopPropagation();pkmPartnerOpen(currentDetailCard);return;}
var dmb=e.target.closest('[data-dt-all]');if(dmb){e.stopPropagation();showAllMoves(dmb.getAttribute('data-dt-all'));return;}
var mvt=e.target.closest('[data-mvtab]');if(mvt){e.stopPropagation();mvTabSwitch(mvt.getAttribute('data-mvtab'));return;}
    var mv=e.target.closest('[data-move]');if(mv){e.stopPropagation();showMoveInfo(mv.getAttribute('data-move'),mv.getAttribute('data-mvtype'),mv.getAttribute('data-mvcat'));return;}
    var cry=e.target.closest('[data-cry]');if(cry){e.stopPropagation();try{var _nd=cry.getAttribute('data-cry');var _u0=pkmRepoFirst(PKM_DATA_BASE+'cries/'+_nd+'.ogg');var _au=new Audio(_u0);_au.onerror=function(){var _m=pkmRepoMirror(_u0);if(_m){var _au2=new Audio(_m);_au2.onerror=function(){};_au2.play();}};_au.play();}catch(err){}return;}
    var ab=e.target.closest('[data-ability]');if(ab){e.stopPropagation();showAbilityInfo(ab.getAttribute('data-ability'));return;}
var nt=e.target.closest('[data-nature]');if(nt){e.stopPropagation();showNatureInfo(nt.getAttribute('data-nature'));return;}
var btw=e.target.closest('[data-type-weak]');if(btw){e.stopPropagation();showTypeWeakness(btw.getAttribute('data-type-weak'));return;}
var st=e.target.closest('[data-shiny-toggle]');if(st){e.stopPropagation();if(curPkm){curPkmShiny=!curPkmShiny;renderPkmForm(curPkmForm);}return;}
    var fm=e.target.closest('[data-form]');if(fm){e.stopPropagation();renderPkmForm(parseInt(fm.getAttribute('data-form'),10));return;}
var cc=e.target.closest('[data-clear-confirm]');if(cc){e.stopPropagation();confirmClearModal();return;}
var cur=e.target.closest('[data-cache-usage-refresh]');if(cur){e.stopPropagation();openCacheUsage();return;}
var pdu=e.target.closest('[data-notice-update]');if(pdu){e.stopPropagation();overlay.classList.remove('open');pkDoUpdate();return;}
var pkc=e.target.closest('[data-pk-copy-content]');if(pkc){e.stopPropagation();if(pkLatestContent){diyCopyText(pkLatestContent,function(ok){pkc.textContent=ok?'✔ 已复制':'复制失败';});}else{pkc.textContent='无内容';}return;}
var pkc2=e.target.closest('[data-pk-copy-content-close]');if(pkc2){e.stopPropagation();if(pkLatestContent){diyCopyText(pkLatestContent,function(ok){pkc2.textContent=ok?'✔ 已复制':'复制失败';hudScope.setTimeout(function(){overlay.classList.remove('open');clearBack();},400);});}else{pkc2.textContent='无内容';}return;}
    var evl=e.target.closest('[data-evo-no]');if(evl){e.stopPropagation();var _evoNo=parseInt(evl.getAttribute('data-evo-no'),10)||0;var _evoEn=evl.getAttribute('data-evo-en')||'';var _evoNm=evl.getAttribute('data-evo-name')||evl.textContent||'';if(_evoNo||_evoNm)showPokemonInfo(_evoNm,_evoNo,1,_evoEn,_evoNm);return;}
    var dxc=e.target.closest('[data-pkm-dex-info]');if(dxc){e.stopPropagation();var _dc=currentDetailCard;var _dcs=_dc?String(_dc.species||_dc.name||'').trim():'';var _dcn=_dcs?(pkmFormParse(_dcs).base||_dcs):'';var _dch=_dcs;if(_dc&&_dcs&&!pkmFormParse(_dcs).form){var _dci=String(_dc.icon||'').trim();if(_dci)_dch=_dci;}if(_dcn)showPokemonInfo(_dcn,0,1,_dc&&_dc.enname||'',_dch);return;}
    var dxb=e.target.closest('[data-pkm-dex]');if(dxb){e.stopPropagation();var _dk=dxb.getAttribute('data-key');var _dp=stat_data.附近宝可梦&&stat_data.附近宝可梦[_dk];if(_dp){var _dps=String(_dp.名字||'').trim();var _dn=pkmFormParse(_dps).base||_dps;var _dh=_dps;if(_dps&&!pkmFormParse(_dps).form){var _di=String(_dp.图标||'').trim();if(_di)_dh=_di;}if(_dn)showPokemonInfo(_dn,0,1,_dp.英文名||'',_dh);}return;}
    var btn=e.target.closest('[data-action]');if(btn){var action=btn.getAttribute('data-action');var key=btn.getAttribute('data-key');var p=stat_data.附近宝可梦&&stat_data.附近宝可梦[key];if(p)sendAction(p,action);}
  });
  subOverlay.addEventListener('click',function(e){
    e.stopPropagation();
    if(e.target.closest('[data-sub-close]')){if(e.cancelable)e.preventDefault();subOverlay.classList.remove('open');subOverlay.innerHTML='';return;}
    if(e.target===subOverlay){if(e.cancelable)e.preventDefault();subOverlay.classList.remove('open');subOverlay.innerHTML='';return;}
    var mv=e.target.closest('[data-move]');if(mv){e.stopPropagation();showMoveInfo(mv.getAttribute('data-move'),mv.getAttribute('data-mvtype'),mv.getAttribute('data-mvcat'));return;}
    var ab=e.target.closest('[data-ability]');if(ab){e.stopPropagation();showAbilityInfo(ab.getAttribute('data-ability'));return;}
    var nt=e.target.closest('[data-nature]');if(nt){e.stopPropagation();showNatureInfo(nt.getAttribute('data-nature'));return;}
    var itm=e.target.closest('[data-item]');if(itm){e.stopPropagation();if(itemClickEnabled)showItemInfo(itm.getAttribute('data-item'),true,itm.getAttribute('data-item-en')||'');return;}
  });
}

function fail(msg){try{var a=document.getElementById('pkm-hud-slot')||document.body;a.insertAdjacentHTML('beforeend','<div style="color:#faa;background:#300;padding:12px;font-family:monospace">'+msg+'</div>');}catch(e2){}}
function vpSize(){
  var w=WIN.innerWidth||360, h=WIN.innerHeight||640, ox=0, oy=0;
  try{
    var vv=WIN.visualViewport||window.visualViewport;
    if(vv&&vv.width&&vv.height){ w=vv.width; h=vv.height; ox=vv.offsetLeft||0; oy=vv.offsetTop||0; }
  }catch(e){}
  return {w:w,h:h,ox:ox,oy:oy};
}

function hudClampFab(btn){
  try{
    if(!btn)return false;
    var vp=vpSize(), size=fabSize, edge=14;
    var rawL=parseFloat(btn.style.left), rawT=parseFloat(btn.style.top);
    var l=rawL, t=rawT;
    var maxL=Math.max(0,vp.w-size), maxT=Math.max(0,vp.h-size);
    if(isNaN(l)||l<0||l>maxL)l=vp.w-size-edge;
    if(isNaN(t)||t<0||t>maxT)t=vp.h-140-size;
    var nl=Math.min(Math.max(0,l),maxL), nt=Math.min(Math.max(0,t),maxT);
    if(nl!==rawL)btn.style.left=nl+'px';
    if(nt!==rawT)btn.style.top=nt+'px';
    return true;
  }catch(e){return false;}
}

function hudSyncMapPopoutHeight(){
  try{
    if(!pageOverlay||!pageOverlay.classList.contains('popout'))return;
    var vh=vpSize().h;
    var padTop=0,padBottom=0;
    try{var cs=WIN.getComputedStyle?WIN.getComputedStyle(pageOverlay):null;if(cs){padTop=parseFloat(cs.paddingTop)||0;padBottom=parseFloat(cs.paddingBottom)||0;}}catch(_e2){}
    var avail=Math.floor(vh-padTop-padBottom-4);
    if(avail<160)avail=160;
    var page=pageOverlay.querySelector('.page');
    if(page)page.style.maxHeight=avail+'px';
    var body=pageOverlay.querySelector('.page-body');
    if(body)body.style.maxHeight=Math.max(120,avail-44)+'px';
  }catch(e){}
}
var VP_Y=0.6;

function hudMeasureNaturalH(){
  try{
    var hud=document.querySelector('.hud');
    if(!hud)return 0;
    var had=hud.style.maxHeight;
    hud.style.maxHeight='none';
    var h=hud.scrollHeight;
    if(had)hud.style.maxHeight=had;else hud.style.removeProperty('max-height');
    return h||0;
  }catch(e){return 0;}
}
function resizeFrame(){
  try{
    var hud=document.querySelector('.hud');
    var inner=document.getElementById('hud-inner');
    if(!hud||!inner)return;
    var f=window.frameElement;
    if(f){
      var active=document.querySelector('.tab-panel.active')||document.getElementById('tab-1');
      var h=active?active.scrollHeight:300;
      inner.style.removeProperty('height');
      var want=hud.offsetHeight+32;if(Math.abs((parseFloat(f.style.height)||0)-want)>1)f.style.height=want+'px';
      return;
    }
    var win=document.getElementById('pkm-hud-win');
if(win){
  var maxH=Math.floor(vpSize().h*0.86);
      win.style.maxHeight=maxH+'px';
      var natural=hudMeasureNaturalH();
      hud.style.maxHeight=(Math.min(natural+20,maxH))+'px';
    }
  }catch(e){}
}
function preloadBadges(){var r,t,i,im;for(r in BADGE_MAP){t=BADGE_MAP[r];for(i=0;i<t.length;i++){im=new Image();im.src=badgeUrl(r,t[i][0]);}}}
var hudFloatScope=null;
hudScope.cleanup(function(){if(hudFloatScope){try{hudFloatScope.destroy();}catch(e){}hudFloatScope=null;}});
function ensureHud(){
  if(winMode==='0'){
    try{
      var b0=document.getElementById('pkm-hud-btn');if(b0)b0.style.display='none';
      var mf0=document.getElementById('pkm-hud-mapfab');if(mf0)mf0.classList.remove('show');
      var w0=document.getElementById('pkm-hud-win');if(w0){w0.classList.remove('open');w0.style.display='none';}
      var m0=document.getElementById('pkm-hud-mask');if(m0){m0.classList.remove('open');m0.style.display='none';}
      var s0=document.getElementById('pkm-hud-slot');if(s0){s0.innerHTML='';}
      document.body.style.overflow='';
    }catch(e){}
    return;
  }
  var _ebtn=document.getElementById('pkm-hud-btn');
  var _ewin=document.getElementById('pkm-hud-win');
  var _emask=document.getElementById('pkm-hud-mask');
  var _eslot=document.getElementById('pkm-hud-slot');
  var _estructOk=!!(_ewin&&_emask&&_eslot&&_ewin.contains(_eslot));
  if(_ebtn&&_estructOk&&hudFloatScope){
    // FAB exists and window structure is intact. Repair any "hidden" leftovers from a
    // previous inline-mode session, and make sure the FAB is visible when the window is
    // closed and clamped inside the viewport.
    if(!_ewin.classList.contains('open')&&_ebtn.style.display==='none'){try{_ebtn.style.display='';}catch(e){}}
    try{if(_ewin.style.display==='none')_ewin.style.display='';}catch(e){}
    try{if(_emask.style.display==='none')_emask.style.display='';}catch(e){}
    try{hudClampFab(_ebtn);}catch(e){}
    return;
  }
  // Structure broken (FAB/window/mask/slot partially or fully lost, or slot orphaned):
  // tear down every stale piece and rebuild the whole floating UI below.
  if(hudFloatScope){try{hudFloatScope.destroy();}catch(e){}hudFloatScope=null;}
  hudFloatScope=createHudScope();
  try{if(_ebtn&&_ebtn.parentNode)_ebtn.parentNode.removeChild(_ebtn);}catch(e){}
  try{var _emf=document.getElementById('pkm-hud-mapfab');if(_emf&&_emf.parentNode)_emf.parentNode.removeChild(_emf);}catch(e){}
  try{if(_ewin&&_ewin.parentNode)_ewin.parentNode.removeChild(_ewin);}catch(e){}
  try{if(_emask&&_emask.parentNode)_emask.parentNode.removeChild(_emask);}catch(e){}
  try{
    var _slots=document.querySelectorAll('#pkm-hud-slot');
    for(var _si=0;_si<_slots.length;_si++){var _s=_slots[_si];try{if(_s.parentNode)_s.parentNode.removeChild(_s);}catch(e){}}
  }catch(e){}

  var size=fabSize, edge=14;
var vp=vpSize();

var btn=document.createElement('div');
btn.id='pkm-hud-btn';
btn.title='宝可梦 HUD（可拖动）';
btn.style.width=fabSize+'px';
btn.style.height=fabSize+'px';
btn.style.fontSize=Math.round(fabSize*0.48)+'px';
btn.innerHTML='<img src="'+esc(fabImg||FAB_IMG_DEFAULT)+'" style="width:'+(fabSize-8)+'px;height:'+(fabSize-8)+'px" onerror="var p=this.parentNode;this.remove();if(p)p.textContent=\'⚪\';">';
btn.style.left=(vp.w-size-edge)+'px';
btn.style.top=(vp.oy+vp.h-140-size)+'px';
document.body.appendChild(btn);
applyFabUpdateBadge();

  
  var saved=null;
  try{ saved=JSON.parse(localStorage.getItem('pkm_fab_pos')); }catch(e){}
  if(saved && saved.l!==undefined && saved.t!==undefined){
    btn.style.left=saved.l+'px';
    btn.style.top=saved.t+'px';
  }
  try{hudClampFab(btn);}catch(e){}

  
  function fixPos(wantX,wantY){
    try{
      var r=btn.getBoundingClientRect();
      var l=parseFloat(btn.style.left)||0;
      var t=parseFloat(btn.style.top)||0;
      btn.style.left=(l+(wantX-r.x))+'px';
      btn.style.top=(t+(wantY-r.y))+'px';
    }catch(e){}
  }
  if(!saved){ fixPos(vp.w-size-edge, vp.oy+vp.h-140-size); }

  var mask=document.createElement('div');
  mask.id='pkm-hud-mask';
  document.body.appendChild(mask);
  var win=document.createElement('div');
  win.id='pkm-hud-win';
  var close=document.createElement('button');
  close.id='pkm-hud-close';
  close.type='button';
  close.innerHTML='✕';
  win.appendChild(close);
  var slot=document.createElement('div');
  slot.id='pkm-hud-slot';
  win.appendChild(slot);
  document.body.appendChild(win);

  function centerWin(){
try{
  var vp2=vpSize();
  var cw=vp2.w, ch=vp2.h;
  var w=win.offsetWidth, h=win.offsetHeight;
  if(w<10||h<10){ w=Math.min(cw*0.94,650); h=Math.min(ch*0.86,560); }
  var wantX=Math.max(4, vp2.ox+(cw-w)/2);
  var wantY=Math.max(4, vp2.oy+(ch-h)*VP_Y);
    win.style.left=wantX+'px';
    win.style.top=wantY+'px';
    var r=win.getBoundingClientRect();
    win.style.left=(wantX+(wantX-r.x))+'px';
    win.style.top=(wantY+(wantY-r.y))+'px';
  }catch(e){}
}

var touchY=0;
win.addEventListener('touchstart', function(e){ if(e.touches&&e.touches[0]) touchY=e.touches[0].clientY; }, {passive:true});
win.addEventListener('touchmove', function(e){
  try{
    if(!e.touches||!e.touches[0]) return;
    var t=e.target;
    if(t&&t.nodeType===1&&t.closest&&(t.closest('#pkm-lv')||t.closest('input,select,button,textarea,label'))){return;}
    var y=e.touches[0].clientY;
    if(y<=touchY){ touchY=y; return; }
    var el=t;
    if(el && el.nodeType!==1) el=el.parentElement;
    var atTop=true;
    while(el && el!==win && el!==document.body && el!==document.documentElement){
      if(el.scrollTop>0){ atTop=false; break; }
      el=el.parentElement;
    }
    touchY=y;
    if(atTop && e.cancelable){ e.preventDefault(); }
  }catch(err){}
}, {passive:false});

function open(){
  try{var _sd=loadStatData();if(_sd){stat_data=_sd;hudExternalStateChanged();hudRebuildLocationIndex();}nearbyOpen=false;foldState={};activeBag='道具';}catch(e){}
try{recordSeen();}catch(e){}
try{render();}catch(e){fail('HUD 渲染失败：'+e.message);}
  btn.style.display='none';
  hideMapFab();
  mask.classList.add('open');
  win.classList.add('open');
  try{ document.body.style.overflow='hidden'; }catch(e){}
  hudScope.setTimeout(function(){
    centerWin();
    resizeFrame();
  }, 30);
  
  hudScope.setTimeout(function(){
    resizeFrame();
  }, 230);
}
function closeHud(){
  btn.style.display='';
  hideMapFab();
  mask.classList.remove('open');
  win.classList.remove('open');
  try{ document.body.style.overflow=''; }catch(e){}
  try{
    var _vp=vpSize();
    var _l=parseFloat(btn.style.left);
    var _t=parseFloat(btn.style.top);
    var _maxL=Math.max(0,_vp.w-size);
    var _maxT=Math.max(0,_vp.h-size);
    if(isNaN(_l)||_l<0||_l>_maxL)_l=_vp.w-size-edge;
    if(isNaN(_t)||_t<0||_t>_maxT)_t=_vp.h-140-size;
    btn.style.left=Math.min(Math.max(0,_l),_maxL)+'px';
    btn.style.top=Math.min(Math.max(0,_t),_maxT)+'px';
    try{localStorage.setItem('pkm_fab_pos',JSON.stringify({l:parseFloat(btn.style.left),t:parseFloat(btn.style.top)}));}catch(e3){}
  }catch(e2){}
}
  function toggleHud(){ if(win.classList.contains('open'))closeHud(); else open(); }

  
var drag=null;
var longPressTimer=null,longPressFired=false;
var fabSkipClick=false;
var fabTouchActive=false;
var fabTouchId=0;
var fabSuppressMouseUntil=0;
var mapFab=document.createElement('button');
mapFab.id='pkm-hud-mapfab';
mapFab.type='button';
mapFab.innerHTML='🗺️';
mapFab.title='打开地图';
document.body.appendChild(mapFab);
function showMapFab(){
  try{
    var r=btn.getBoundingClientRect();
    mapFab.style.left=(r.left + r.width/2 - 22)+'px';
    mapFab.style.top=(r.top - 52)+'px';
  }catch(e){}
  mapFab.classList.add('show');
}
function hideMapFab(){mapFab.classList.remove('show');}
mapFab.addEventListener('click',function(e){
  if(e.cancelable)e.preventDefault();e.stopPropagation();try{e.stopImmediatePropagation();}catch(_e){}
  hudArmGestureShield(mapFab,750);
  hideMapFab();
  try{
    quickMapFromFab=true;
    if(!win.classList.contains('open')){open();}
    openPage('map');
  }catch(err){}
});
hudFloatScope.listen(document,'click',function(e){
  var t=e.target&&e.target.closest?e.target:null;
  if(!t||(!t.closest('#pkm-hud-mapfab') && !t.closest('#pkm-hud-btn'))){hideMapFab();}
});
function startDrag(cx,cy){
  hideMapFab();
  hudScope.clearTimeout(longPressTimer);
  longPressFired=false;
  drag={x:cx,y:cy,l:parseFloat(btn.style.left)||0,t:parseFloat(btn.style.top)||0,moved:false};
  longPressTimer=hudScope.setTimeout(function(){
    if(drag && !drag.moved){
      longPressFired=true;
      hudDisarmGestureShield();
      showMapFab();
      try{if(navigator.vibrate)navigator.vibrate(30);}catch(e2){}
    }
  },500);
}
function moveDrag(cx,cy){
  if(!drag)return;
  var dx=cx-drag.x, dy=cy-drag.y;
  if(Math.abs(dx)>8||Math.abs(dy)>8){
    drag.moved=true;
    hudScope.clearTimeout(longPressTimer);longPressTimer=null;
    hideMapFab();
  }
  if(drag.moved){
    btn.style.left=(drag.l+dx)+'px';
    btn.style.top=(drag.t+dy)+'px';
    try{hudClampFab(btn);}catch(e){}
  }
}
function fabToggleHud(){
  hudArmGestureShield(btn,900);
  hideMapFab();
  toggleHud();
}
function endDrag(e){
  if(!drag)return;
  var wasMove=drag.moved;
  var fired=longPressFired;
  drag=null;
  hudScope.clearTimeout(longPressTimer);longPressTimer=null;
  fabSuppressMouseUntil=Date.now()+1500;
  if(wasMove){
    fabSkipClick=true;
    try{hudClampFab(btn);}catch(err){}
    try{ localStorage.setItem('pkm_fab_pos', JSON.stringify({l:parseFloat(btn.style.left), t:parseFloat(btn.style.top)})); }catch(err){}
    hudArmGestureShield(btn,750);
    if(e && e.cancelable){ e.preventDefault(); }
  }else if(fired){
    fabSkipClick=true;
    hudDisarmGestureShield();
  }else{
    fabSkipClick=false;
    hudArmGestureShield(btn,900);
    hideMapFab();
  }
}

  btn.addEventListener('touchstart', function(e){
    e.stopPropagation();
    fabTouchActive=true;
    fabTouchId=e.touches[0].identifier;
    startDrag(e.touches[0].clientX, e.touches[0].clientY);
  }, {passive:true});

  function hudFabTouch(e, arr){
    for(var i=0;i<arr.length;i++){ if(arr[i].identifier===fabTouchId) return arr[i]; }
    return null;
  }

  hudFloatScope.listen(document.body,'touchmove', function(e){
    if(!fabTouchActive || !drag)return;
    var t=hudFabTouch(e, e.changedTouches)||hudFabTouch(e, e.touches);
    if(!t)return;
    if(e.cancelable){ e.preventDefault(); }
    moveDrag(t.clientX, t.clientY);
  }, {passive:false});

  hudFloatScope.listen(document.body,'touchend', function(e){
    if(!fabTouchActive)return;
    if(!hudFabTouch(e, e.changedTouches))return;
    fabSuppressMouseUntil=Date.now()+750;
    fabTouchActive=false;
    endDrag(e);
  });

  hudFloatScope.listen(document.body,'touchcancel', function(e){
    if(!fabTouchActive)return;
    if(!hudFabTouch(e, e.changedTouches))return;
    fabSuppressMouseUntil=Date.now()+750;
    fabTouchActive=false;
    drag=null;hudScope.clearTimeout(longPressTimer);longPressTimer=null;hideMapFab();
  });

  btn.addEventListener('mousedown', function(e){ e.stopPropagation();if(Date.now()<fabSuppressMouseUntil){if(e.cancelable)e.preventDefault();return;}startDrag(e.clientX,e.clientY); e.preventDefault(); });
  hudFloatScope.listen(document,'mousemove', function(e){ if(Date.now()<fabSuppressMouseUntil)return; if(drag) moveDrag(e.clientX,e.clientY); });
  hudFloatScope.listen(document,'mouseup', function(e){ if(Date.now()<fabSuppressMouseUntil)return; endDrag(e); });
  
  btn.addEventListener('click', function(e){
    if(e.cancelable)e.preventDefault();e.stopPropagation();try{e.stopImmediatePropagation();}catch(_e){}
    if(fabSkipClick){fabSkipClick=false;return;}
    fabToggleHud();
  });

  function hudFabIsHudTarget(t){
    try{ if(t && t.nodeType!==1) t=t.parentElement; }catch(_e){}
    return !!(t && t.closest && t.closest('#pkm-hud-btn,#pkm-hud-mapfab,#pkm-hud-win,#pkm-hud-inline,#pkm-hud-mask,#pkm-hud-close,.pkm-hud-overlay,.pkm-hud-page-overlay'));
  }
  function hudFabGuardActive(){
    return (drag!==null) || (Date.now()<fabSuppressMouseUntil);
  }
  hudFloatScope.listen(document,'mousedown',function(e){
    if(!hudFabGuardActive())return;
    if(hudFabIsHudTarget(e.target))return;
    if(e.cancelable)e.preventDefault();
  },true);
  hudFloatScope.listen(document,'focusin',function(e){
    if(pkHudIntentFocus)return;
    if(!hudFabGuardActive())return;
    if(hudFabIsHudTarget(e.target))return;
    try{ var ft=e.target; if(ft && typeof ft.blur==='function') ft.blur(); }catch(_e2){}
  },true);

  mask.addEventListener('click', function(e){if(e.cancelable)e.preventDefault();e.stopPropagation();hudArmGestureShield(mask,700);closeHud();});
  close.addEventListener('click', function(e){ if(e.cancelable)e.preventDefault();e.stopPropagation();hudArmGestureShield(close,700);closeHud(); });

  
  try{
    var _repos=function(){
  try{
    var vp3=vpSize();
    var _l=parseFloat(btn.style.left), _t=parseFloat(btn.style.top);
    if(isNaN(_l)) _l=vp3.w-size-edge;
    if(isNaN(_t)) _t=vp3.oy+vp3.h-140-size;
    var _maxL=Math.max(0, vp3.w-size), _maxT=Math.max(0, vp3.h-size);
    btn.style.left=Math.max(0, Math.min(_l, _maxL))+'px';
    btn.style.top=Math.max(0, Math.min(_t, _maxT))+'px';
    if(win.classList.contains('open')){ centerWin(); }
  }catch(e){}
};
    var vv=WIN.visualViewport||window.visualViewport;
    if(vv){
      hudFloatScope.listen(vv,'resize', _repos);
      hudFloatScope.listen(vv,'scroll', _repos);
    }
    hudFloatScope.listen(WIN,'resize', _repos);
  }catch(e){}
}

var pkmInlineAnchorMes=null, pkmLastRenderedSnap='';
function restoreInlineTabs(activeTab){
  try{
    var tabs=document.querySelectorAll('#pkm-hud-inline .tab-btn');
    for(var i=0;i<tabs.length;i++){tabs[i].classList.toggle('active',tabs[i].getAttribute('data-tab')===activeTab);}
    var panels=document.querySelectorAll('#pkm-hud-inline .tab-panel');
    for(var j=0;j<panels.length;j++){panels[j].classList.toggle('active',panels[j].id==='tab-'+activeTab);}
  }catch(e){}
}
function renderStatusBar(force){
  try{
    if(winMode==='1')return;
    var activeTab='1';
    var at=document.querySelector('#pkm-hud-inline .tab-btn.active');
    if(at)activeTab=at.getAttribute('data-tab')||'1';
    var pageWasOpen=false, pageKey=currentPageKey;
    if(pageOverlay&&pageOverlay.classList.contains('open'))pageWasOpen=true;
    var all=document.querySelectorAll('.mes[is_user="false"]');
    if(!all.length){all=document.querySelectorAll('.mes');}
    if(!all.length)return;
    var last=all[all.length-1];
    var inline=document.getElementById('pkm-hud-inline');
    var anchoredOk=!!(inline&&inline.isConnected&&last===pkmInlineAnchorMes);

    if(!anchoredOk){
      
      pkmLastRenderedSnap=pkmStateSnapshot(stat_data);
      document.querySelectorAll('#pkm-hud-inline').forEach(function(el){el.remove();});
      if(pageOverlay&&pageOverlay.parentElement===document.body){try{pageOverlay.remove();}catch(e){}}
      var ic=document.createElement('div');
      ic.id='pkm-hud-inline';
      var textEl=last.querySelector('.mes_text');
      if(textEl){textEl.insertAdjacentElement('afterend',ic);}else{last.appendChild(ic);}
      pkmInlineAnchorMes=last;
      render();
      restoreInlineTabs(activeTab);
      if(pageWasOpen&&pageKey){try{openPage(pageKey);}catch(e){}}
      return;
    }

    
    var snap=pkmStateSnapshot(stat_data);
    if(!force && snap===pkmLastRenderedSnap)return;
    pkmLastRenderedSnap=snap;
    render();
    restoreInlineTabs(activeTab);
  }catch(e){}
}
var pkmAutoRefreshBound=false;
var pkmEventSourceActive=false;
function pkRefreshData(){
  if(hudPendingActions&&hudPendingActions.length)return;
  try{
    var next=loadStatData();
    if(next){stat_data=next;hudExternalStateChanged();hudRebuildLocationIndex();}
  }catch(e){hudDiagError('pkRefreshData load',e);}
  try{if(winMode==='1')ensureHud();}catch(e){hudDiagError('pkRefreshData ensureHud',e);}
  try{recordSeen();}catch(e){}
  try{renderStatusBar();}catch(e){hudDiagError('statusbar render',e);}
  try{
    var hw=document.getElementById('pkm-hud-win');
    var ov=document.querySelector('.overlay.open,.page-overlay.open');
    var needRender=(winMode==='0')?!!document.getElementById('pkm-hud-inline'):!!(hw&&hw.classList.contains('open'));
    if(needRender&&!ov){render();resizeFrame();}
  }catch(e){hudDiagError('HUD partial refresh',e);}
}
function pkBindAutoRefresh(){
  if(pkmAutoRefreshBound)return pkmEventSourceActive;
  pkmAutoRefreshBound=true;
  try{
    var w=WIN,ST=w&&w.SillyTavern,ctx=ST&&ST.getContext?ST.getContext():null;
    if(!(ctx&&ctx.eventSource&&typeof ctx.eventSource.on==='function'))return false;
    var evs=[
      (ctx.eventTypes&&ctx.eventTypes.MESSAGE_RECEIVED)||'message_received',
      (ctx.eventTypes&&ctx.eventTypes.MESSAGE_SENT)||'message_sent',
      (ctx.eventTypes&&ctx.eventTypes.CHAT_CHANGED)||'chat_changed',
      (ctx.eventTypes&&ctx.eventTypes.MESSAGE_SWIPED)||'message_swiped'
    ].filter(Boolean);
    var handler=function(){hudScope.setTimeout(function(){pkRefreshData();try{pkmAutoSnap=pkmStateSnapshot(stat_data);}catch(e){}},350);};
    evs.forEach(function(ev){hudScope.emitter(ctx.eventSource,ev,handler);});
    pkmEventSourceActive=evs.length>0;
    if(pkmEventSourceActive)hudDiagEvent('auto-sync','SillyTavern eventSource 主通道');
    return pkmEventSourceActive;
  }catch(e){hudDiagError('auto-refresh eventSource',e);return false;}
}
var pkmAutoSnap='';
var pkmAutoTimer=null;
var pkmAutoPending=false;
var pkmAutoChatObserver=null;
var pkmLastLocalWrite=0;
function pkmStateSnapshot(d){
  try{var raw=JSON.stringify(d||{}),h=2166136261;for(var i=0;i<raw.length;i++){h^=raw.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16)+':'+raw.length;}catch(e){return '';}
}
function pkmAutoCheck(){
  try{
    try{if(winMode==='1')ensureHud();}catch(e){}
    if(hudPendingActions&&hudPendingActions.length)return;
    if((Date.now()-pkmLastLocalWrite)<1500)return;
    var ov=document.querySelector('.overlay.open,.page-overlay.open');if(ov)return;
    var d=loadStatDataLight();if(!d)return;
    var snap=pkmStateSnapshot(d);if(snap===pkmAutoSnap)return;
    pkmAutoSnap=snap;stat_data=d;hudExternalStateChanged();hudRebuildLocationIndex();
    try{recordSeen();}catch(e){}
    try{renderStatusBar();}catch(e){}
    try{var hw=document.getElementById('pkm-hud-win');var needRender=(winMode==='0')?!!document.getElementById('pkm-hud-inline'):!!(hw&&hw.classList.contains('open'));if(needRender){render();resizeFrame();}}catch(e){}
    hudDiagInc('autoSyncUpdates');
  }catch(e){hudDiagError('auto-sync check',e);}
}
function pkmAutoSchedule(){
  if(pkmAutoPending)return;
  pkmAutoPending=true;
  hudScope.setTimeout(function(){pkmAutoPending=false;pkmAutoCheck();},550);
}
function pkmStartAutoUpdate(){
  pkmAutoSnap=pkmStateSnapshot(stat_data);
  
  var hasEvents=pkmEventSourceActive||pkBindAutoRefresh();
  if(!hasEvents){
    try{
      if(window.MutationObserver){
        var root=WIN.document.querySelector('#chat,.chat,.mes_block')||document.querySelector('#chat,.chat,.mes_block')||WIN.document.body||document.body;
        pkmAutoChatObserver=hudScope.observe(new MutationObserver(function(muts){
          for(var i=0;i<muts.length;i++){
            var m=muts[i];if(m.type!=='childList'||!m.addedNodes||!m.addedNodes.length)continue;
            for(var j=0;j<m.addedNodes.length;j++){
              var n=m.addedNodes[j];if(!n||n.nodeType!==1)continue;
              if((n.matches&&n.matches('.mes'))||(n.querySelector&&n.querySelector('.mes'))){pkmAutoSchedule();return;}
            }
          }
        }));
        pkmAutoChatObserver.observe(root,{subtree:true,childList:true});
        hudDiagEvent('auto-sync','局部聊天 MutationObserver fallback');
      }
    }catch(e){hudDiagError('auto-sync observer',e);}
  }
  try{
    var sb=WIN.document.querySelector('.statusbar-data-source')||document.querySelector('.statusbar-data-source');
    if(sb){var h=function(){pkmAutoSchedule();};hudScope.listen(sb,'input',h);hudScope.listen(sb,'change',h);}
  }catch(e){}
  if(!pkmAutoTimer){
    var cadence=hasEvents?30000:8000;
    pkmAutoTimer=hudScope.setInterval(function(){try{if(WIN.document.visibilityState==='hidden')return;}catch(e){}pkmAutoCheck();},cadence);
  }
}
function safeRender(){
  try{pkAutoCheckUpdate();}catch(e){}
  try{pkBindAutoRefresh();}catch(e){}
  try{pkmStartAutoUpdate();}catch(e){}
  try{recordSeen();}catch(e){}
  try{var _udc=WIN['updateDexContext'];if(typeof _udc==='function')_udc();}catch(e){}
  try{renderStatusBar();}catch(e){}
  hudScope.setTimeout(pkRefreshData,1200);
  hudScope.setTimeout(pkRefreshData,3000);
  try{preloadBadges();}catch(e){}
  if(winMode==='1'){try{render();}catch(e){fail('HUD 渲染失败：'+e.message);}try{resizeFrame();}catch(e){}}
  try{
    if(window.ResizeObserver){
      var _ro=hudScope.observe(new window.ResizeObserver(function(){if(window._roRaf)return;window._roRaf=requestAnimationFrame(function(){window._roRaf=0;resizeFrame();});}));
      var _hud=document.querySelector('.hud');if(_hud)_ro.observe(_hud);
    }
    hudScope.setTimeout(resizeFrame,300);hudScope.setTimeout(resizeFrame,1200);
  }catch(e){hudDiagError('ResizeObserver',e);}
}

function showErr(msg){
  try{
    if(msg && !/pkm|hud|poke|宝可梦|resolve|render|diy|badge|stat_data|teamHTML|trainerHTML|cardHTML|battleHTML/i.test(String(msg))){
      return;
    }
    var a=document.getElementById('pkm-hud-win')||document.body;
    var d2=document.createElement('div');
    d2.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#400;color:#fcc;padding:8px 12px;font-family:monospace;font-size:12px;line-height:1.4;white-space:pre-wrap';
    d2.textContent='⚠️ '+msg+'（点击关闭）';
    d2.onclick=function(){try{d2.parentNode&&d2.parentNode.removeChild(d2);}catch(e3){}};
    a.appendChild(d2);
  }catch(e2){}
}
hudScope.listen(WIN,'error',function(e){var m=String(e.message||'未知错误');if(m.indexOf('ResizeObserver')>=0||m.indexOf('EmbeddedRuntimeManager')>=0||m.indexOf('slot not found')>=0)return;if(hudIsOpaqueError(m,e)){hudDiagExternal('window.error 跨域','外部脚本报错（浏览器跨域脱敏，无法定位；来源可能是 SillyTavern 本体、其他插件或浏览器扩展）');return;}hudDiagError('window.error',new Error(m));showErr(m);});
hudScope.listen(WIN,'unhandledrejection',function(e){var m=String((e.reason&&e.reason.message)||e.reason||'未处理的Promise错误');if(hudIsOpaqueError(m,null)){hudDiagExternal('unhandledrejection 跨域','外部脚本的 Promise 报错（浏览器跨域脱敏，无法定位）');return;}hudDiagError('unhandledrejection',new Error(m));showErr(m);});
try{pkReadUpdateCache();}catch(e){}
try{ensureHud();}catch(e){}
try{if(boot&&typeof boot.coreReady==='function')boot.coreReady();}catch(e){}
(function(){
  var done=false,finish=function(){if(done)return;done=true;safeRender();try{if(boot&&typeof boot.ready==='function')boot.ready();}catch(e){}};
  try{Promise.race([Promise.resolve(hudCacheInitPromise),new Promise(function(res){hudScope.setTimeout(res,250);})]).then(finish,finish);}catch(e){finish();}
})();
}

var PK_BOOT_DELEGATED=null;
try{PK_BOOT_DELEGATED=WIN.__PK_HUD_DELEGATED_BOOT__||null;}catch(e){}
if(PK_BOOT_DELEGATED){
  try{runPkmHud(PK_BOOT_DELEGATED);}catch(e){}
}else{
  (async function(){
    var fb={coreReady:function(){},ready:function(){},reportError:function(){}};
    try{
      var active=await pkSlotRead('active');
      if(active&&active.version&&pkVerCompare(active.version,PK_VER)>0){
        if(await pkValidRecord(active)){
          var coreAck=false;
          var delegated={coreReady:function(){coreAck=true;},ready:function(){try{pkMarkHealthy(active.version);}catch(e){}},reportError:function(){}};
          WIN.__PK_HUD_DELEGATED_BOOT__=delegated;
          try{
            new Function(active.content).call(window);
            if(!coreAck)throw new Error('新版未完成启动握手');
            try{delete WIN.__PK_HUD_DELEGATED_BOOT__;}catch(e){}
            return;
          }catch(e){
            try{await pkRollbackRecord();}catch(e2){}
            var prev=null;
            try{prev=await pkSlotRead('active');}catch(e2){}
            if(prev&&prev.version&&pkVerCompare(prev.version,PK_VER)>0&&await pkValidRecord(prev)){
              var prevAck=false;
              var prevDelegated={coreReady:function(){prevAck=true;},ready:function(){try{pkMarkHealthy(prev.version);}catch(e2){}},reportError:function(){}};
              try{
                WIN.__PK_HUD_DELEGATED_BOOT__=prevDelegated;
                new Function(prev.content).call(window);
                if(prevAck){try{delete WIN.__PK_HUD_DELEGATED_BOOT__;}catch(e2){}return;}
              }catch(e2){}
            }
            try{delete WIN.__PK_HUD_DELEGATED_BOOT__;}catch(e2){}
          }
        }else{
          try{await pkRollbackRecord();}catch(e2){}
        }
      }
    }catch(e){}
    try{runPkmHud(fb);}catch(e){}
  })();
}
})();