const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium, launchOptions } = require('../src/swsh/browser-runtime.cjs');

const root = path.join(__dirname, '..');
const port = 4174;
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [path.join(root, 'tools/serve-battle-prototype.cjs')], {
  cwd: root,
  env: { ...process.env, BATTLE_PORT: String(port) },
  stdio: 'ignore',
});


async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Battle prototype server did not start.');
}

async function playMatch(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.locator('#start-battle').click();
  await page.locator('.move-choice').first().waitFor();
  assert.equal(JSON.parse(await page.locator('#player-team-input').inputValue()).length, 6, 'demo player team should be 6v6');
  assert.equal(JSON.parse(await page.locator('#enemy-team-input').inputValue()).length, 6, 'demo enemy team should be 6v6');
  assert.match(await page.locator('#player-roster').textContent(), /喷火龙/, 'player preview should use Chinese Pokemon names');
  assert.doesNotMatch(await page.locator('#player-roster').textContent(), /\\bCharizard\\b/, 'player preview name should not expose English species');
  assert.match(await page.locator('#enemy-roster').textContent(), /水箭龟/, 'enemy preview should use Chinese Pokemon names');
  assert.match(await page.locator('#enemy-roster').textContent(), /水箭龟进化石/, 'enemy preview should show held items');
  assert.ok(await page.locator('.mechanic-chip').count(), 'active Pokemon should expose available cross-generation mechanics');
  const megaButton=page.locator('.mechanic-chip').filter({hasText:'Mega 进化'}).first();
  assert.equal(await megaButton.count(),1,'demo lead should expose Mega selector');
  const gmaxButton=page.locator('.mechanic-chip').filter({hasText:'超极巨化'}).first();
  assert.equal(await gmaxButton.count(),1,'eligible Charizard should expose a separate Gigantamax selector');
  await gmaxButton.click();
  const gmaxMoves=await page.locator('.move-choice').allTextContents();
  assert.match(gmaxMoves[0],/超极巨地狱灭焰/,'Fire move should use Charizard G-Max move');
  assert.match(gmaxMoves[0],/威力 130/,'G-Max move should retain the base move Max power');
  assert.match(gmaxMoves[1],/极巨飞冲/,'Flying move should use regular Max Airstream');
  assert.match(gmaxMoves[1],/威力 130/,'non-matching type should use regular Max power');
  assert.match(gmaxMoves[2],/极巨龙骑/,'Dragon move should use regular Max Wyrmwind');
  await gmaxButton.click();
  const logsBeforeMechanic=await page.locator('#battle-log .log-entry').count();
  await megaButton.click();
  assert.equal(await page.locator('.mechanic-chip.selected').count(),1,'Mega should be staged');
  assert.equal(await page.locator('#battle-log .log-entry').count(),logsBeforeMechanic,'staging Mega must not submit a turn');
  const megaMoveButton=page.locator('.move-choice').filter({hasText:'喷射火焰'}).first();
  assert.equal(await megaMoveButton.getAttribute('data-command'),'move 1 mega','selected Mega should be attached to the chosen move');
  await megaMoveButton.click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#battle-log li')).some(node => node.textContent.includes('形态变为') || node.textContent.includes('Mega 进化')), null, {timeout:5000});
  assert.match(await page.locator('#battle-log').textContent(), /形态变为 超级喷火龙|Mega 进化/, `Mega command should reach the engine; error=${await page.locator('.error-copy').textContent().catch(()=> '')}; log=${await page.locator('#battle-log').textContent()}`);
  assert.match(await page.locator('#player-active').textContent(), /携带道具：喷火龙进化石Ｘ/, 'held item should be visible during battle');
  assert.match(await page.locator('#player-active .combatant-moves').textContent(), /喷射火焰/, 'active moves should display Chinese names');
  assert.match(await page.locator('#player-active h3').textContent(), /喷火龙/, 'active Pokemon should use Chinese name');
  assert.doesNotMatch(await page.locator('#player-active h3').textContent(), /Charizard/, 'active Pokemon should not expose English name');
  assert.match(await page.locator('#player-active .combatant-sprite').getAttribute('src'), /charizard-mega-x\.png$/, 'Mega form sprite should update');
  const firstBattleLog=await page.locator('#battle-log .log-entry').allTextContents();
  const megaEntry=firstBattleLog.find(line=>line.includes('Mega 进化'));
  const moveEntry=firstBattleLog.find(line=>line.includes('使用 喷射火焰'));
  assert.ok(megaEntry&&moveEntry&&megaEntry.startsWith('T1')&&moveEntry.startsWith('T1'), 'Mega and the selected move must resolve in the same turn');
  await page.waitForFunction(() => {
    const text=document.querySelector('#battle-log')?.textContent||'';
    return text.includes('喷火龙 受到伤害') && text.includes('水箭龟 受到伤害');
  }, null, {timeout:5000});
  assertCardHpMatchesLatestDamage(await page.locator('#battle-log').innerText(), '喷火龙', await page.locator('#player-active .hp-line b').textContent());
  assertCardHpMatchesLatestDamage(await page.locator('#battle-log').innerText(), '水箭龟', await page.locator('#enemy-active .hp-line b').textContent());

  const initialPlayerName = await page.locator('#player-active h3').textContent();
  const switchChip = page.locator('.switch-chip').first();
  assert.ok(await switchChip.count(), 'player should have a legal manual switch');
  const slot = Number((await switchChip.getAttribute('data-command')).match(/switch (\d+)/)?.[1]);
  const selectedPokemon = JSON.parse(await page.locator('#player-team-input').inputValue())[slot - 1];
  await switchChip.click();
  await page.waitForTimeout(800);
  await page.waitForFunction(expected => document.querySelector('#player-active h3')?.textContent.includes(expected),
    selectedPokemon.name, { timeout: 5000 });
  assert.notEqual(selectedPokemon.name, initialPlayerName, 'manual switch should change the active name');
  const activeSprite = await page.locator('#player-active .combatant-sprite').getAttribute('src');
  assert.match(activeSprite, new RegExp(`${selectedPokemon.species.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png$`), 'manual switch should change the active sprite');
  const activeRosterRows = page.locator('#battle-rosters .roster-row.is-active');
  assert.equal(await activeRosterRows.count(), 2, 'one active roster row per side should be highlighted');
  const activeTexts = await activeRosterRows.allTextContents();
  assert.ok(activeTexts.some(text => text.includes(selectedPokemon.name)), `switched-in player should be highlighted: ${activeTexts.join(' | ')}`);
  assert.match(await page.locator('#player-active').textContent(), /携带道具：皮卡丘Ｚ/, 'switching Pokemon should update held item display');
  await page.waitForFunction(() => (document.querySelector('#battle-log')?.textContent||'').includes('皮卡丘 受到伤害'), null, {timeout:5000});
  assertCardHpMatchesLatestDamage(await page.locator('#battle-log').innerText(), '皮卡丘', await page.locator('#player-active .hp-line b').textContent());
  const zButton=page.locator('.mechanic-chip').filter({hasText:'Z 招式'}).first();
  assert.equal(await zButton.count(),1,'Pikachu should expose its eligible Z move');
  await zButton.click();
  const zMove=page.locator('.move-choice').filter({hasText:'皮卡皮卡必杀击'}).first();
  assert.equal(await zMove.count(),1,'selecting Z should replace the base move with its special Z move');
  assert.match(await zMove.textContent(),/威力 210/,'special Z move should display its mapped Z power');
  assert.equal(await zMove.getAttribute('data-command'),'move 1 zmove','selected Z should be attached to the chosen move');
  await zMove.click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#battle-log li')).some(node => node.textContent.includes('发动 Z 招式')), null, {timeout:5000});
  const zLog=await page.locator('#battle-log').textContent();
  assert.match(zLog, /发动 Z 招式/, 'Z move should reach engine');
  assert.match(zLog, /使用 皮卡皮卡必杀击/, 'Z activation should execute the calculated Z move');

  await page.locator('#reset-battle-live').click();
  assert.equal(await page.locator('#setup-panel:not(.hidden)').count(), 1, 'live reset should return to setup');
  await page.locator('#start-battle').click();
  await page.locator('.move-choice').first().waitFor();

  for (let action = 0; action < 40; action += 1) {
    const move = page.locator('.move-choice:not([disabled])').first();
    const replacement = page.locator('.switch-choice').first();
    if (await move.count()) {
      await move.click();
    } else if (await replacement.count()) {
      await replacement.click();
    } else {
      const errorText = await page.locator('.error-copy').textContent().catch(() => '');
      throw new Error(`Player action unavailable: ${errorText}`);
    }

    await page.waitForFunction(() =>
      document.querySelector('#result-panel:not(.hidden)') ||
      document.querySelector('.move-choice:not([disabled])') ||
      document.querySelector('.switch-choice') ||
      document.querySelector('.error-copy'),
    { timeout: 5000 });

    if (await page.locator('#result-panel:not(.hidden)').count()) break;
    if (action === 39) throw new Error('Battle did not finish within 40 player decisions.');
  }

  assert.equal(await page.locator('#result-panel:not(.hidden)').count(), 1, 'final result should be shown');
  const reportText = await page.locator('#final-record').inputValue();
  const report = JSON.parse(reportText.split('\n\n<battle_engine_truth>')[0]);
  assert.ok(report.result?.winner, 'engine should record a winner or draw');
  assert.ok(report.rawProtocol.some(line => line.startsWith('|move|')), 'protocol log should include moves');
  assert.ok(report.actions.some(action => action.command === 'move 1 mega' || action.command === 'move 1'), 'engine action commands should remain English or standard IDs');
  assert.ok(!report.actions.some(action => String(action.command).includes('喷射火焰')), 'Chinese display names must never be sent as engine commands');
  assert.ok(report.rawProtocol.some(line => line.startsWith('|faint|')), 'full match should record faint events');
  assert.ok(report.hpTimeline.length>0, 'HP timeline should record every damage/heal/faint state');
  for (const hpEvent of report.hpTimeline) {
    assert.ok(hpEvent.condition==='0 fnt'||/^\d+\/\d+/.test(hpEvent.condition), `invalid HP condition: ${hpEvent.condition}`);
    assert.match(hpEvent.species,/^[a-z0-9-]+$/i,'HP events should map nickname protocol identifiers to stable English species IDs');
    assert.ok(report.rawProtocol.includes(hpEvent.raw), 'HP timeline must reference the original protocol line');
  }
  for (const faint of report.hpTimeline.filter(event=>event.kind==='faint')) {
    assert.equal(faint.condition,'0 fnt','faint must clear HP before forced switch');
  }
  assert.ok(report.rawProtocol.filter(line => line.startsWith('|switch|')).length > 2, 'battle should record replacement switches');
  assert.ok(report.actions.some(action => action.source === 'pkmn-sim-random-player-ai'), 'enemy actions should come from the engine AI');
  assert.ok(report.xianjiuBattle?.同层战场?.schemaVersion === 1, 'report should expose Xianjiu-compatible battle summary');
  assert.ok(report.xianjiuBattle?.场上 && report.xianjiuBattle?.各方, 'report should expose legacy battle field and side strings');
  assert.ok(Array.isArray(report.plans?.enemy?.tags), 'report should preserve structured enemy plan tags');
  assert.ok(!report.actions.some(action => String(action.source).includes('llm')), 'LLM should not issue battle actions');
  assert.match(reportText, /<battle_engine_truth>/);
  assert.match(reportText, /不得改变任何出招/);
  assert.deepEqual(errors, []);
  await page.locator('#reset-battle-live').click();
  assert.equal(await page.locator('#setup-panel:not(.hidden)').count(), 1, 'reset button should return to setup');
  assert.equal(await page.locator('#battle-panel:not(.hidden)').count(), 0, 'reset button should hide battle panel');
  await page.close();
  await verifyMechanic(browser, origin, '极巨化', '极巨化');
  await verifyMechanic(browser, origin, '太晶化', '太晶化');
  return report;
}

function assertCardHpMatchesLatestDamage(logText,pokemonName,hpText){
  const entries=String(logText||'').split(/\r?\n/).filter(line=>line.includes(`${pokemonName} 受到伤害，HP `));
  assert.ok(entries.length,`expected damage log for ${pokemonName}`);
  const expected=entries.at(-1).match(/HP (\d+)\/(\d+)/);
  assert.ok(expected,`damage log should contain current/max HP: ${entries.at(-1)}`);
  const actual=String(hpText||'').match(/(\d+)\s*\/\s*(\d+)/);
  assert.ok(actual,`combatant card should show current/max HP: ${hpText}`);
  assert.equal(`${actual[1]}/${actual[2]}`,`${expected[1]}/${expected[2]}`,`${pokemonName} card HP must match the latest damage protocol entry`);
}

async function verifyMechanic(browser, origin, buttonText, logText) {
  const page=await browser.newPage({viewport:{width:1280,height:1000}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin);await page.locator('#start-battle').click();await page.locator('.move-choice').first().waitFor();
  const button=page.locator('.mechanic-chip').filter({hasText:buttonText}).first();
  assert.equal(await button.count(),1,`${buttonText} should be available for the demo lead`);
  await button.click();
  const move=page.locator('.move-choice').first();
  const command=await move.getAttribute('data-command');assert.match(command,/^move \d+ (dynamax|terastallize)$/,`${buttonText} should be staged on a move`);await move.click();
  await page.waitForFunction(expected=>Array.from(document.querySelectorAll('#battle-log li')).some(node=>node.textContent.includes(expected)),logText,{timeout:5000});
  const entries=await page.locator('#battle-log .log-entry').allTextContents();
  const mechanicEntry=entries.find(entry=>entry.includes(logText));
  const moveEntry=entries.find(entry=>entry.includes(' 使用 '));
  assert.ok(mechanicEntry&&moveEntry&&mechanicEntry.startsWith('T1')&&moveEntry.startsWith('T1'),`${buttonText} and move should resolve in one turn`);
  assert.deepEqual(errors,[]);
  await page.close();
}

(async () => {
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true, ...launchOptions });
    const first = await playMatch(browser);
    const second = await playMatch(browser);
    const enemyActions = report => report.actions.filter(action => action.side === 'p2').map(action => action.command);
    assert.deepEqual(enemyActions(first), enemyActions(second), 'fixed seed should reproduce engine AI choices');
    assert.deepEqual(first.rawProtocol.filter(line => !line.startsWith('|t:|')), second.rawProtocol.filter(line => !line.startsWith('|t:|')),
      'fixed seed and identical player commands should reproduce protocol results');
    console.log(JSON.stringify({
      passed: true,
      engine: first.engine,
      engineVersion: first.engineVersion,
      policyVersion: first.policyVersion,
      completeBattle: true,
      playerActions: first.actions.filter(action => action.side === 'p1').length,
      engineAiActions: enemyActions(first).length,
      recordedEvents: first.events.length,
      deterministicReplay: true,
      realChatConnected: false,
      realMvuWriteback: false,
    }));
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

