/* Real renderers and composed upstream: detect light/dark color regressions. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),acorn=require('acorn');
const {chromium,launchOptions}=require('./browser-runtime.cjs');
const out=path.join(__dirname,'HUD美化版-交付');
const template=fs.readFileSync(path.join(out,'剑盾版预览.html'),'utf8');
const local=fs.readFileSync(path.join(out,'宝可梦HUD-剑盾风格.js'),'utf8');
let pkg;
function visit(n){if(!n||!n.type)return;if(n.type==='VariableDeclarator'&&n.id.name==='PK_BEAUTY_PACKAGE')pkg=JSON.parse(local.slice(n.init.start,n.init.end));for(const value of Object.values(n)){if(Array.isArray(value))value.forEach(visit);else if(value&&value.type)visit(value);}}
visit(acorn.parse(local,{ecmaVersion:'latest'}));
const scope={PK_BEAUTY_PACKAGE:pkg};vm.createContext(scope);vm.runInContext(pkg.runtime,scope);
const updated=scope.pkBeautyBuildRemote(fs.readFileSync(path.join(__dirname,'../bw2/upstream-update-fixture.js'),'utf8'));
const fixture={人际关系:{小霞:65,小刚:42},战场:{规则:'野生霸主狂暴战｜胜负:击倒或收服',场景:'第1回合｜暴雨:水×1.5 火×0.5',场上:{'伯劳·钢铠鸦(我方)':'Lv.72 251/251｜攻181 防190 特攻82 特防143 速130｜特性:镜甲｜招式:勇鸟猛攻/急速折返｜阶级:攻+1 防-1','红色暴鲤龙(敌方)':'Lv.74 496/496｜特性:威吓｜招式:攀瀑/龙之舞｜阶级:防+1｜状态:霸主狂暴'},各方:{红色暴鲤龙:'战术:狂暴攻击｜后备0'}}};
const typePalette={一般:'#A8A878',格斗:'#C03028',飞行:'#A890F0',毒:'#A040A0',地面:'#E0C068',岩石:'#B8A038',虫:'#A8B820',幽灵:'#705898',钢:'#B8B8D0',火:'#F08030',水:'#6890F0',草:'#78C850',电:'#F8D030',超能力:'#F85888',冰:'#98D8D8',龙:'#7038F8',恶:'#705848',妖精:'#EE99AC'};
const bridge='window.__COLOR_TEST={theme:function(value){swshDarkTheme=value;swshApplyTheme(document.getElementById("pkm-hud-inline"));},open:openPage,refresh:pkRefreshData,dex:function(){showPokemonInfo("君主蛇",497);}};loadDexList=function(region,callback){callback(Array.from({length:30},function(_,i){return {id:String(i+1),ndex:String(i+1),name:i===0?"君主蛇":"测试精灵"+i};}));};';
function htmlFor(code){code=code.replace('try{pkReadUpdateCache();}catch(e){}',bridge+'\ntry{pkReadUpdateCache();}catch(e){}');const start=template.lastIndexOf('<script>'),end=template.lastIndexOf('</script>');return template.slice(0,start+8)+'Object.assign(previewState,'+JSON.stringify(fixture)+');'+code.replaceAll('</script','<\\/script')+template.slice(end);}
function rgb(s){const nums=s.match(/[\d.]+/g).map(Number);return nums.slice(0,3).map(v=>v/255);}
function luminance(c){return rgb(c).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
(async()=>{const browser=await chromium.launch({headless:true,...launchOptions}),results=[],errors=[];
try{
for(const [core,code] of [['bundled',local],['3.3.19',updated]])for(const width of [1000,360]){
 const context=await browser.newContext({viewport:{width,height:1100}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('pk_theme_hue','#ffee00');localStorage.setItem('pk_theme_light','100');});
 await page.route('**/*',r=>r.request().url().startsWith('http://colors.test')?r.fulfill({contentType:'text/html',body:htmlFor(code)}):r.request().resourceType()==='image'?r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><circle cx="30" cy="30" r="20" fill="#60abd0"/></svg>'}):r.fulfill({contentType:'application/json',body:'{"data":[]}'}));
 await page.goto('http://colors.test');await page.locator('.swsh-trainer').waitFor();await page.evaluate(palette=>{const host=document.getElementById('pkm-hud-inline'),fixture=document.createElement('div');fixture.className='koji-type-contrast-fixture';fixture.innerHTML=Object.entries(palette).map(([type,color])=>'<span class="type-chip" style="background:'+color+'">'+type+'</span>').join('');host.appendChild(fixture);},typePalette);
 assert.equal(await page.locator('#pkm-hud-inline').evaluate(el=>el.style.getPropertyValue('--pk-bg')),'','old saved color engine must not inject inline colors');
 assert(await page.locator('#pkm-hud-inline').evaluate(el=>el.classList.contains('swsh-dark')),'new install defaults to dark');
 await page.locator('.swsh-trainer-details summary').click();
 for(const dark of [false,true]){
  await page.evaluate(value=>__COLOR_TEST.theme(value),dark);await page.mouse.move(width-1,1099);
  const surfaces=await page.evaluate(()=>{const root=document.getElementById('pkm-hud-inline'),probe=document.createElement('span');root.appendChild(probe);return [['.swsh-trainer','--swsh-surface'],['.swsh-trainer-details summary','--swsh-surface-soft'],['.fold-box','--swsh-surface'],['.fold-head','--swsh-surface-soft']].map(([selector,token])=>{probe.style.backgroundColor='var('+token+')';return {selector,actual:getComputedStyle(document.querySelector(selector)).backgroundColor,expected:getComputedStyle(probe).backgroundColor};}).map(row=>{probe.remove();return row;});});
  for(const surface of surfaces)assert.equal(surface.actual,surface.expected,'native must not overwrite '+surface.selector);
  const foldShadows=await page.locator('.fold-head').evaluateAll(heads=>heads.map(el=>getComputedStyle(el).boxShadow));
  for(const shadow of foldShadows)assert(shadow.includes(dark?'rgb(143, 185, 217)':'rgb(184, 46, 70)'),dark?'dark fold accent must be blue':'day fold accent must stay red');
  const gradient=await page.locator('.nb-cell').first().evaluate(el=>{const probe=document.createElement('span');probe.style.backgroundImage='linear-gradient(160deg,var(--swsh-nearby-top),var(--swsh-nearby-bottom))';el.appendChild(probe);const result={actual:getComputedStyle(el).backgroundImage,expected:getComputedStyle(probe).backgroundImage};probe.remove();return result;});assert.equal(gradient.actual,gradient.expected,'native must not overwrite nearby background');
  for(const key of ['bagfold','relfold']){const head=page.locator('[data-fold="'+key+'"]');if(await head.count()&&!await head.locator('..').locator('.fold-body').count())await head.click({position:{x:10,y:10}});}
  const fill=await page.locator('.rel-fill').first().evaluate(el=>getComputedStyle(el).backgroundColor);assert.equal(fill,dark?'rgb(123, 174, 199)':'rgb(184, 80, 101)');
  const scan=async(selectors,background)=>page.evaluate(({selectors,background})=>selectors.map(selector=>{const el=document.querySelector(selector);if(!el)throw Error('missing '+selector);const root=document.getElementById('pkm-hud-inline'),probe=document.createElement('span');probe.style.color='var('+background+')';root.appendChild(probe);const bg=getComputedStyle(probe).color;probe.remove();return {selector,fg:getComputedStyle(el).color,bg};}),{selectors,background});
  const tools=await page.locator('[data-rel-settings],[data-rel-del-open]').evaluateAll(els=>els.map(el=>({bg:getComputedStyle(el).backgroundImage,border:getComputedStyle(el).borderColor})));if(core==='bundled')assert.equal(tools.length,2);assert(tools.every(t=>t.bg.includes('linear-gradient')&&!t.border.includes('255, 255, 255')),JSON.stringify({core,width,dark,tools}));
  const checks=await scan(['.swsh-trainer-id strong','.swsh-money','.swsh-badges .k','.badge-region','.swsh-trainer-details-body .k','.swsh-trainer-details-body .v','.rel-name','.rel-val'],'--swsh-surface');
  checks.push(...await scan(['.swsh-trainer-details summary','.swsh-trainer-details summary span','.fold-head'],'--swsh-surface-soft'));
  for(const background of ['--swsh-nearby-top','--swsh-nearby-bottom'])checks.push(...await scan(['.nb-name','.nb-cnt'],background));
  await page.locator('[data-tab="3"]').click();await page.locator('.bt-card').first().waitFor();
  const battleSurfaces=await page.evaluate(()=>Array.from(document.querySelectorAll('.battle-frame,.bt-card,.bt-side')).map(el=>{const probe=document.createElement('span');probe.style.backgroundColor='var(--swsh-surface)';el.appendChild(probe);const result={actual:getComputedStyle(el).backgroundColor,expected:getComputedStyle(probe).backgroundColor};probe.remove();return result;}));
  for(const surface of battleSurfaces)assert.equal(surface.actual,surface.expected,'native must not overwrite battle surface');
  checks.push(...await scan(['.bt-pk','.bt-lv','.bt-tr','.bt-hpn','.bt-line','.bt-k','.bt-line .abi-link','.st-up','.st-dn','.bt-side-h','.bt-side-b'],'--swsh-surface'));
  checks.push(...await scan(['.bt-scene'],'--swsh-scene'),...await scan(['.bt-rule','.bt-tactic'],'--swsh-warning'));
  for(const check of checks){check.ratio=contrast(check.fg,check.bg);assert(check.ratio>=4.5,`${core} ${width} ${dark?'dark':'light'} ${check.selector}: ${check.ratio.toFixed(2)} (${check.fg}/${check.bg})`);}
  const typeChecks=await page.locator('.koji-type-contrast-fixture .type-chip').evaluateAll(els=>els.map(el=>({type:el.textContent.trim(),fg:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor,ink:el.getAttribute('data-koji-type-ink')})));assert.equal(typeChecks.length,Object.keys(typePalette).length);for(const check of typeChecks){const ratio=contrast(check.fg,check.bg);assert(ratio>=4.5,`${core} ${width} ${dark?'dark':'light'} type ${check.type}: ${ratio.toFixed(2)} (${check.fg}/${check.bg})`);assert.ok(check.ink,'type chip ink adaptation missing: '+check.type);}
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
  const theme=dark?'dark':'light';await page.locator('.hud').screenshot({path:path.join(out,`颜色-${core}-${width}-${theme}-战场.png`)});
  await page.locator('[data-tab="1"]').click();await page.locator('#tab-1').evaluate(el=>el.scrollTop=0);await page.locator('.hud').screenshot({path:path.join(out,`颜色-${core}-${width}-${theme}-主页.png`)});
  {
   await page.locator('.swsh-party-list>.card-frame').first().click();await page.locator('.detail-modal').waitFor();
   const detailIcons=await page.locator('.detail-modal .type-ic,.detail-modal .move-cat-ic').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height};}));
   for(const icon of detailIcons)assert(icon.width<=20&&icon.height<=20,`detail icon must stay compact: ${JSON.stringify(icon)}`);
   const moveMetrics=await page.locator('.detail-modal .dt-move-cell').evaluateAll(cells=>cells.map(cell=>{const card=cell.getBoundingClientRect(),move=cell.querySelector('.move-type'),moveRect=move.getBoundingClientRect(),icon=move.querySelector('.type-ic'),moveIcon=icon?icon.getBoundingClientRect():null,attribute=cell.closest('.detail-modal').querySelector('.row .type-chip'),attributeRect=attribute.getBoundingClientRect();return {cardHeight:card.height,moveHeight:moveRect.height,attributeHeight:attributeRect.height,iconWidth:moveIcon&&moveIcon.width,iconHeight:moveIcon&&moveIcon.height};}));
   for(const m of moveMetrics){assert(m.cardHeight<=42,`move card must stay compact: ${JSON.stringify(m)}`);assert(Math.abs(m.moveHeight-m.attributeHeight)<=1,`move type chip must match attribute chip height: ${JSON.stringify(m)}`);if(m.iconWidth!==null){assert.equal(m.iconWidth,14,`move type icon must match attribute icon width: ${JSON.stringify(m)}`);assert.equal(m.iconHeight,14,`move type icon must match attribute icon height: ${JSON.stringify(m)}`);}}
   const detailChecks=dark?[]:await scan(['.detail-modal .dt-name','.detail-modal .dt-hold','.detail-modal .dt-lv','.detail-modal .row .k','.detail-modal .row .v'],'--swsh-detail-bg');
   if(!dark)detailChecks.push(...await scan(['.detail-modal .move-name'],'--swsh-detail-move'));
   detailChecks.push(...await scan(['.detail-modal .iv'],'--swsh-iv-bg'));
   for(const check of detailChecks){check.ratio=contrast(check.fg,check.bg);assert(check.ratio>=4.5,`detail ${core} ${width} ${check.selector}: ${check.ratio}`);}
   checks.push(...detailChecks);
   await page.locator('.detail-modal').screenshot({path:path.join(out,`颜色-${core}-${width}-${theme}-详情.png`)});
   await page.locator('.detail-modal [data-close]').click();
  }
  const auditedPages=[];
  for(const key of ['pokedex','bag','box','badge','breeding','map','typechart','settings']){
   await page.evaluate(key=>__COLOR_TEST.open(key),key);await page.locator('.page-overlay.open .page').waitFor();
   if(key==='pokedex')await page.waitForFunction(()=>document.querySelectorAll('#pokedex-grid .dex-cell').length===30);
   const controlChecks=await page.locator('.page-overlay.open').evaluate(root=>{
    const parse=s=>(s.match(/[\d.]+/g)||[]).map(Number);
    function background(el){let stack=[];for(let n=el;n;n=n.parentElement)stack.push(parse(getComputedStyle(n).backgroundColor));let out=[255,255,255];stack.reverse().forEach(v=>{if(v.length<3)return;const a=v.length===4?v[3]:1;out=out.map((x,i)=>x*(1-a)+v[i]*a);});return 'rgb('+out.join(',')+')';}
    return Array.from(root.querySelectorAll('.map-tab,.map-eye,.map-pad-toggle,.map-manual-btn,.map-size-btn,.badge-tab,.dex-filter-btn,.dex-thumb-btn,.btn-small,.act-btn,.box-select,.info-title,.item-name,.item-count,.dex-name,.dex-no,.dex-count,.row .k,.row .v,.set-title,.set-opt,.dim')).filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility==='visible'&&el.textContent.trim()).map(el=>({selector:el.className,text:el.textContent.trim().slice(0,40),fg:getComputedStyle(el).color,bg:background(el)}));
   });
   for(const check of controlChecks){check.ratio=contrast(check.fg,check.bg);assert(check.ratio>=4.5,`page ${key} ${core} ${width} ${theme} ${check.selector} ${check.text}: ${check.ratio} (${check.fg}/${check.bg})`);}
   auditedPages.push({key,checks:controlChecks.length});checks.push(...controlChecks);
   if(key==='map'){assert(await page.locator('.page-overlay.open').evaluate(el=>el.parentElement===document.body&&el.classList.contains('swsh-page-host')));await page.locator('.page-overlay.open .page').screenshot({path:path.join(out,`颜色-${core}-${width}-${theme}-地图.png`)});}
   if(key==='pokedex'){
    for(const filter of ['caught','seen','unknown','all']){await page.locator('[data-dexfilter="'+filter+'"]').click();await page.mouse.move(width-1,1099);await page.waitForTimeout(160);const active=await scan(['.dex-filter-btn.active'],'--swsh-selected-bg');assert(contrast(active[0].fg,active[0].bg)>=4.5,JSON.stringify({core,width,theme,filter,active}));}
    await page.locator('.page-overlay.open .page').screenshot({path:path.join(out,`颜色-${core}-${width}-${theme}-图鉴.png`)});
   }
   await page.locator('.page-overlay.open [data-page-close]').click();
  }
  results.push({core,width,theme,auditedPages,minContrast:Math.min(...checks.map(x=>x.ratio)),checks});
 }
 // Use the actual settings handler to persist day mode, then reload.
 await page.locator('[data-tab="4"]').click();await page.locator('#tab-4 [data-page="settings"]').click();
 assert.equal(await page.locator('.swsh-settings input[type="color"],.swsh-settings [data-theme-preset],.swsh-settings [data-theme-light],.swsh-settings [data-theme-color-reset],.swsh-settings [data-text-color]').count(),0,'obsolete native color controls must be absent');
 assert.equal(await page.locator('.swsh-settings .set-title').filter({hasText:/^(主题颜色|文字颜色|文本颜色|字体颜色)$/}).count(),0);
 assert.equal(await page.locator('[data-toggle="swsh-dark"]').count(),1);
 for(const dark of [false,true]){
  await page.locator('[data-toggle="swsh-dark"]').setChecked(dark);await page.mouse.move(width-1,1099);
  const settingsChecks=await page.evaluate(()=>{const root=document.getElementById('pkm-hud-inline'),probe=document.createElement('span');probe.style.color='var(--swsh-surface)';root.appendChild(probe);const bg=getComputedStyle(probe).color;probe.remove();return Array.from(document.querySelectorAll('.swsh-settings .set-title,.swsh-settings .set-opt,.swsh-settings .dim')).filter(el=>el.getClientRects().length&&el.textContent.trim()).map(el=>({fg:getComputedStyle(el).color,bg}));});
  for(const check of settingsChecks)assert(contrast(check.fg,check.bg)>=4.5,'settings text must contrast with its surface');
  await page.locator('.page-overlay.open').evaluate(el=>{const body=el.querySelector('.page-body');if(body)body.scrollTop=0;});
  await page.locator('.page-overlay.open .page').screenshot({path:path.join(out,`颜色-${core}-${width}-${dark?'dark':'light'}-设置.png`)});
 }
  for(const dark of [false,true]){
   await page.evaluate(value=>__COLOR_TEST.theme(value),dark);
   await page.evaluate(()=>__COLOR_TEST.dex());
   const modal=page.locator('.overlay.open .modal:has(#pkm-big)');await modal.waitFor();
   await page.waitForFunction(()=>{const body=document.querySelector('.overlay.open #pkm-body');return body&&body.textContent.includes('失败');});
   await modal.evaluate(el=>{
    el.querySelector('#pkm-formbar').innerHTML='<div class="pkm-forms"><button class="btn-small pkm-form-btn active">普通形态</button><button class="btn-small pkm-form-btn">地区形态</button></div>';
    el.querySelector('#pkm-body').innerHTML='<div class="row"><span class="k">分类</span><span class="v">草蛇宝可梦</span></div><div class="row"><span class="k">特性</span><span class="v"><span class="abi-link">茂盛</span> <span class="dim">隐藏:</span> <span class="abi-link">唱反调</span></span></div>';
   });
   const metrics=await modal.evaluate(el=>{
    const root=document.getElementById('pkm-hud-inline'),probe=document.createElement('span');root.appendChild(probe);
    const token=name=>{probe.style.color='var('+name+')';return getComputedStyle(probe).color;};
    const canvas=token('--swsh-canvas'),soft=token('--swsh-surface-soft'),stage=token('--swsh-dex-stage');probe.remove();
    const head=el.querySelector('.modal-head'),name=el.querySelector('.modal-name'),close=el.querySelector('.close'),art=el.querySelector('.pkm-big'),form=el.querySelector('.pkm-form-btn'),key=el.querySelector('#pkm-body .k'),value=el.querySelector('#pkm-body .v'),link=el.querySelector('.abi-link');
    const rect=el.getBoundingClientRect();return {canvas,soft,stage,modal:getComputedStyle(el).backgroundColor,head:getComputedStyle(head).backgroundColor,headShadow:getComputedStyle(head).boxShadow,name:getComputedStyle(name).color,close:getComputedStyle(close).color,form:getComputedStyle(form).color,formBg:getComputedStyle(form).backgroundColor,key:getComputedStyle(key).color,value:getComputedStyle(value).color,link:getComputedStyle(link).color,art:getComputedStyle(art).backgroundImage,width:rect.width,right:rect.right,viewport:innerWidth};
   });
   assert.equal(metrics.modal,metrics.canvas,'wild Pokédex shell must use the opaque local canvas');
   assert.equal(metrics.head,metrics.soft,'wild Pokédex header must use the local soft surface');
   assert(metrics.headShadow.includes(dark?'143, 185, 217':'184, 46, 70'),`wild Pokédex theme edge color: ${JSON.stringify(metrics)}`);
   if(dark)assert(!/red|\b(184, 46, 70|240, 139, 156)\b/i.test(metrics.headShadow),`dark wild Pokédex must not have a red edge: ${JSON.stringify(metrics)}`);
   assert(contrast(metrics.name,metrics.soft)>=4.5,`wild Pokédex title contrast: ${JSON.stringify(metrics)}`);
   assert(contrast(metrics.close,metrics.soft)>=4.5,`wild Pokédex close contrast: ${JSON.stringify(metrics)}`);
   assert(contrast(metrics.form,metrics.formBg)>=4.5,`wild Pokédex form control contrast: ${JSON.stringify(metrics)}`);
   assert(contrast(metrics.key,metrics.canvas)>=4.5&&contrast(metrics.value,metrics.canvas)>=4.5,`wild Pokédex row contrast: ${JSON.stringify(metrics)}`);
   assert(contrast(metrics.link,metrics.canvas)>=4.5,`wild Pokédex ability link contrast: ${JSON.stringify(metrics)}`);
   assert(metrics.art.includes(metrics.stage),`wild Pokédex sprite stage must use the local theme: ${JSON.stringify(metrics)}`);
   assert(metrics.width<=metrics.viewport&&metrics.right<=metrics.viewport+1,`wild Pokédex must fit viewport: ${JSON.stringify(metrics)}`);
   await modal.screenshot({path:path.join(out,`颜色-${core}-${width}-${dark?'dark':'light'}-野外图鉴.png`)});
   await modal.locator('.close').click();
  }
 await page.locator('[data-toggle="swsh-dark"]').uncheck();
 assert.equal(await page.evaluate(()=>localStorage.getItem('pk_swsh_dark_theme')),'0');await page.reload();await page.locator('.swsh-trainer').waitFor();assert(!(await page.locator('#pkm-hud-inline').evaluate(el=>el.classList.contains('swsh-dark'))),'saved day survives reload');
 assert.equal(await page.evaluate(()=>previewWrites),0);await context.close();
}
assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'颜色验证.json'),JSON.stringify({passed:true,defaultDark:true,savedDayPreserved:true,results,errors},null,2));console.log(JSON.stringify({passed:true,cases:results.length,minContrast:Math.min(...results.map(r=>r.minContrast)),defaultDark:true,savedDayPreserved:true}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
