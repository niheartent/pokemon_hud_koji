const { chromium } = require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--allow-file-access-from-files']});
 const page=await browser.newPage({viewport:{width:1360,height:900}}); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
 await page.goto('http://127.0.0.1:8767/swsh-interaction-demo.html');
 await page.waitForTimeout(350);
 const menuCount=await page.locator('.menu-entry').count();
 const landscape=await page.locator('.menu-grid').evaluate(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height,columns:getComputedStyle(el).gridTemplateColumns,rows:getComputedStyle(el).gridTemplateRows,entries:[...el.children].map(x=>{const r=x.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)]})}});
 await page.locator('.menu-entry[data-menu="3"]').click(); await page.waitForTimeout(100); const badge=await page.locator('.module-scaffold h2').innerText(); await page.locator('[data-action="back"]').click();
 await page.locator('[data-layout-choice="portrait"]').click(); await page.waitForTimeout(200);
 const portrait=await page.locator('.menu-grid').evaluate(el=>({columns:getComputedStyle(el).gridTemplateColumns,rows:getComputedStyle(el).gridTemplateRows, entries:[...el.children].map(x=>{const r=x.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]})}));
 await page.screenshot({path:process.env.TEMP+'\\swsh-menu-portrait.png'});
 await page.locator('.menu-entry[data-menu="8"]').click(); await page.waitForTimeout(100); const battle=await page.locator('.module-scaffold h2').innerText();
 await page.screenshot({path:process.env.TEMP+'\\swsh-battle-portrait.png'});
 console.log(JSON.stringify({menuCount,landscape,badge,portrait,battle,errors:errs},null,2)); await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
