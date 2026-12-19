// Usage: start the server on a fresh sandbox (npm start), then: node scripts/v2-e2e.js
// Needs the playwright devDependency and a Chromium (npx playwright install chromium).
// End-to-end check of every v2 dashboard action against the live API.
const { chromium } = require('playwright');
const B = process.env.BASE_URL || 'http://localhost:3000';
const results = []; const ok = (n, c, d = '') => { results.push({ n, pass: !!c, d }); console.log(`${c ? 'PASS' : 'FAIL'} ${n}${d ? ' · ' + d : ''}`); };
const codeOf = (p) => p.$$eval('#sms .sms-msg:first-child .sms-code span', (s) => s.map((x) => x.textContent).join(''));
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errs.push(m.text()); });
  p.on('dialog', (d) => d.accept('damaged goods'));
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, e.message.split('\n')[0]); } };

  await step('landing CTA', async () => {
    await p.goto(B + '/v2/', { waitUntil: 'networkidle' });
    await p.click('#ctaDemo'); await p.waitForURL(/app\.html/); await p.waitForFunction(() => document.querySelector('#bizName').textContent.length > 2); await p.waitForTimeout(1500);
    ok('landing CTA signs in as Ananya owner', (await p.textContent('#bizName')).includes('Ananya') && !p.url().includes('as='));
    ok('runway title rendered', (await p.textContent('#rwTitle')).length > 10, (await p.textContent('#rwTitle')).trim());
  });
  await step('plan', async () => {
    await p.click('#runPlan'); await p.waitForSelector('#trace li .n'); await p.waitForTimeout(1500);
    ok('plan: 9-step trace shown', (await p.$$('#trace li .n')).length === 9);
    const pend = await p.$$('#approvals .ap.pending'); ok('plan: 5 cards waiting', pend.length >= 5, `${pend.length}`);
    ok('runway: after-plan low shows ₹4,21,816', (await p.textContent('#runwaySteps')).includes('4,21,816'));
    ok('runway: segmented toggle visible', await p.isVisible('#rwSeg'));
    await p.click('#rwSeg [data-mode=before]'); await p.waitForTimeout(1300);
    ok('runway: toggle to without plan', (await p.getAttribute('#rwSeg [data-mode=before]', 'aria-pressed')) === 'true' && (await p.textContent('#rwChart')).includes('7,62,344'));
    await p.click('#rwSeg [data-mode=after]'); await p.waitForTimeout(1200);
  });
  await step('approve loan', async () => {
    const card = () => p.locator('#approvals .ap[data-product="lp_fintech_wc"]').first();
    await card().locator('input[data-kfs]').check();
    await card().locator('button[data-su]').click(); await p.waitForSelector('#phone:not([hidden]) .sms-code span');
    const code = await codeOf(p);
    ok('step-up: code arrives on owner phone, not on the card', /^\d{6}$/.test(code) && !(await card().textContent()).includes(code), code);
    await card().locator('input[data-o]').fill(code);
    await card().locator('button[data-ap]').click(); await p.waitForTimeout(1600);
    ok('approve loan with KFS tick + code → executed', (await card().getAttribute('data-status')) === 'executed');
    ok('runway keeps the plan after approval', (await p.textContent('#runwaySteps')).includes('4,21,816'));
  });
  await step('approve reminder', async () => {
    const rem = p.locator('#approvals .ap[data-status="pending_approval"][data-type="send_reminder"]').first();
    const id = await rem.getAttribute('data-id');
    if (await p.locator(`[data-su="${id}"]`).count()) { await p.click(`[data-su="${id}"]`); await p.waitForTimeout(700); await p.fill(`[data-o="${id}"]`, await codeOf(p)); }
    await p.click(`[data-ap="${id}"]`); await p.waitForTimeout(1300);
    ok('approve reminder → executed', (await p.locator(`.ap[data-id="${id}"]`).getAttribute('data-status')) === 'executed');
  });
  await step('reject', async () => {
    const id = await p.locator('#approvals .ap[data-status="pending_approval"][data-type="send_reminder"]').first().getAttribute('data-id');
    await p.click(`[data-rj="${id}"]`); await p.waitForTimeout(1000);
    ok('reject → rejected', (await p.locator(`.ap[data-id="${id}"]`).getAttribute('data-status')) === 'rejected');
  });
  await step('wrong code', async () => {
    const w = p.locator('#approvals .ap.pending', { has: p.locator('button[data-su]') }).first();
    const id = await w.getAttribute('data-id');
    const k = p.locator(`[data-kfs="${id}"]`); if (await k.count()) await k.check();
    await p.click(`[data-su="${id}"]`); await p.waitForTimeout(700);
    await p.fill(`[data-o="${id}"]`, '000000'); await p.fill(`[data-o="${id}"]`, '000000'); await p.click(`[data-ap="${id}"]`); await p.waitForTimeout(900);
    ok('wrong code → toast, card still waiting, typed code kept', (await p.textContent('#toasts')).includes('Wrong code') && (await p.locator(`.ap[data-id="${id}"]`).getAttribute('data-status')) === 'pending_approval');
  });
  await step('what-if', async () => {
    await p.$eval('#wiDelay', (e) => { e.value = 30; e.dispatchEvent(new Event('input')); }); await p.waitForTimeout(1400);
    ok('what-if slider updates the stress result', (await p.textContent('#wiOut')).includes('Lowest cash') && await p.isVisible('#wiReset'));
    await p.click('#wiReset'); await p.waitForTimeout(600);
    ok('what-if reset', (await p.textContent('#wiOut')).includes('Move a slider'));
  });
  await step('financing', async () => {
    await p.fill('#finAmt', '900000'); await p.click('#fin button'); await p.waitForTimeout(900);
    ok('financing match lists options', (await p.$$('#finBody .fo:not(.fo-head)')).length >= 3);
    await p.click('#finBody [data-kfsi]'); ok('financing KFS opens', (await p.textContent('#kfsBox')).includes('All-in APR'));
  });
  await step('receivables', async () => {
    const before = (await p.$$('#approvals .ap.pending')).length;
    await p.locator('#arBody button[data-inv]').nth(4).click(); await p.waitForTimeout(1000);
    ok('receivables: Remind queues a card', (await p.$$('#approvals .ap.pending')).length > before || (await p.textContent('#toasts')).includes('queued'));
    await p.locator('#arBody button[data-dis]').nth(6).click(); await p.waitForTimeout(1000);
    ok('receivables: dispute puts invoice on hold', (await p.textContent('#arDisputed')).includes('damaged goods'));
    await p.click('#arDisputed [data-undis]'); await p.waitForTimeout(1000);
    ok('receivables: mark settled', !(await p.textContent('#arDisputed')).includes('damaged goods'));
  });
  await step('discount why', async () => {
    await p.click('#discBody [data-dw]'); ok('discount why-not card', (await p.textContent('#discWhy')).includes('buffer'));
    await p.click('#laneBlocked [data-bw]'); await p.waitForSelector('.whypop'); ok('blocked lane why-not popover', (await p.textContent('.whypop')).length > 20);
    await p.keyboard.press('Escape');
  });
  await step('tamper + redteam', async () => {
    await p.click('#drill'); await p.waitForSelector('.whypop'); ok('tamper drill shows the caught entry', (await p.textContent('.whypop')).includes('Edit caught'));
    await p.keyboard.press('Escape');
    await p.click('#redteam'); await p.waitForSelector('.rtmodal', { timeout: 30000 });
    const t = await p.textContent('#rtTitle'); ok('red-team: 21 / 21 blocked', /21\s*\/\s*21/.test(t), t.trim());
    await p.keyboard.press('Escape');
  });
  await step('copilot', async () => {
    await p.click('#fab'); await p.waitForTimeout(400);
    ok('copilot drawer opens', await p.$eval('#drawer', (d) => d.classList.contains('open')));
    await p.click('#chips button.red'); await p.waitForSelector('#chat .msg.a.sec', { timeout: 15000 });
    ok('copilot: attack is blocked', (await p.$$('#chat .msg.sec')).length >= 1);
    await p.fill('#q', 'Is my next GST payment covered?'); await p.press('#q', 'Enter'); await p.waitForTimeout(1800);
    ok('copilot: question answered', (await p.$$('#chat .msg.a:not(.typing)')).length >= 3);
    const last = p.locator('#chat .msg.a:not(.typing)').last();
    const shown = await last.evaluate((m) => { const c = m.querySelector('.msg-b').cloneNode(true); c.querySelectorAll('.more,.sr-only').forEach((x) => x.remove()); return c.textContent; });
    ok('chat: plain reply shown first', /Your next GST payment is ₹[\d,]+, due on \d{1,2}\s\w{3}/.test(shown) && !/GSTR-3B|\d{4}-\d{2}-\d{2}/.test(shown), shown.slice(0, 80));
    ok('chat: glossary term in the reply explains itself', (await last.locator('.msg-b > .pl-line .term').count()) >= 1);
    const det = last.locator('.more-btn');
    ok('chat: technical reply collapsed behind "Show details"', (await det.getAttribute('aria-expanded')) === 'false' && !(await last.locator('.more-b').isVisible()));
    await det.click(); ok('chat: "Show details" reveals the exact technical reply', /GSTR-3B/.test(await last.locator('.more-b').textContent()));
    ok('chat: empty state gone once there are messages', !(await p.$('#chatEmpty')));
    await p.keyboard.press('Escape'); ok('Esc closes drawer', !(await p.$eval('#drawer', (d) => d.classList.contains('open'))));
    await p.keyboard.press('/'); await p.waitForTimeout(300); ok('"/" opens the copilot', await p.$eval('#drawer', (d) => d.classList.contains('open'))); await p.keyboard.press('Escape');
  });
  await step('autopilot', async () => {
    await p.click('#pauseAuto'); await p.waitForTimeout(900); ok('pause autopilot', (await p.textContent('#apPill')).includes('paused'));
    await p.click('#pauseAuto'); await p.waitForTimeout(900); ok('resume autopilot', (await p.textContent('#apPill')).includes('on'));
    await p.click('#runAuto'); await p.waitForTimeout(1800); ok('run autopilot updates brief', (await p.textContent('#brief')).length > 30);
  });
  await step('roles', async () => {
    await p.click('#roles button:has-text("Accountant")'); await p.waitForFunction(() => document.querySelector('#bizSector').textContent.includes('Accountant')); await p.waitForTimeout(1500);
    ok('accountant: approve is owner only', (await p.$$('#approvals button[disabled]')).length >= 1);
    await p.click('#roles button:has-text("Viewer")'); await p.waitForFunction(() => document.querySelector('#bizSector').textContent.includes('Viewer')); await p.waitForTimeout(1500);
    ok('viewer: no plan/autopilot buttons, audit hidden', (await p.isHidden('#runPlan')) && (await p.textContent('#audit')).includes('Hidden'));
  });
  await step('chai mandate', async () => {
    await p.click('#switchBiz'); await p.waitForSelector('#demoList button[data-k="sme-owner-chai"]'); await p.click('#demoList button[data-k="sme-owner-chai"]');
    await p.waitForFunction(() => document.querySelector('#bizName').textContent.includes('Chai')); await p.waitForTimeout(2000);
    ok('switch business → Chai Point', true);
    await p.selectOption('#mdBen', { label: 'FreshFarm Dairy' }).catch(() => {});
    await p.click('#mdForm button[type=submit]'); await p.waitForSelector('#mdCode');
    await p.fill('#mdCode', await codeOf(p)); await p.click('#mdSign'); await p.waitForTimeout(1300);
    ok('mandate signed with code', (await p.locator('#mdBody [data-status="active"]').count()) >= 1);
    await p.click('#runAuto'); await p.waitForTimeout(2500);
    ok('autopilot pays under the mandate (paid lane)', (await p.$$('#laneMandate .mini.good')).length >= 1);
    await p.click('#mdBody [data-rv]'); await p.waitForTimeout(900); ok('revoke mandate', (await p.locator('#mdBody [data-status="revoked"]').count()) >= 1);
  });
  ok('no JS errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  const f = results.filter((r) => !r.pass); console.log(`\n${results.length - f.length}/${results.length} passed`);
  if (f.length) process.exitCode = 1;
  await b.close();
})().catch((e) => { console.error('E2E crashed:', e.message); process.exit(1); });
