// Takes the README screenshots with Playwright against the running app
// (backend on :5000 serves the frontend). Run after seed-demo.js.
'use strict';

const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.APP_URL || 'http://localhost:5000';
const OUT = path.resolve(__dirname, '../../docs/screenshots');
const PW = process.env.DEMO_PASSWORD || 'Demo!Exam#2026x';
const D = 'iiitkottayam.ac.in';

let failures = 0;
async function step(name, fn) {
  try { await fn(); } catch (e) { failures++; console.error(`step ${name} failed:`, e.message); }
}

async function main() {
  const browser = await chromium.launch();
  const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kolkata', locale: 'en-IN' };

  const shot = async (page, name, opts = {}) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `${name}.png`), ...opts });
    console.log('saved', name);
  };

  async function session(email, password) {
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    await page.goto(BASE);
    await page.fill('#login-email', email);
    await page.fill('#login-password', password);
    await page.click('#login-submit-btn');
    // Each role lands on its own page (setter -> upload, approver -> approvals ...)
    await page.waitForSelector('#view-login:not(.active-view)', { state: 'attached', timeout: 15000 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(4200); // let the welcome toast fade out
    return { ctx, page };
  }
  const tab = async (page, id) => {
    await page.click(`#tab-${id}`);
    await page.waitForSelector(`#view-${id}.active-view`);
    await page.waitForLoadState('networkidle');
  };

  // 1. Login
  await step('1. Login', async () => {
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage();
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await shot(page, '01-login');
    await ctx.close();
  });

  // 2-3. Paper setter: dashboard + upload form
  await step('2-3.', async () => {
    const { ctx, page } = await session(`anitha.menon@${D}`, PW);
    await tab(page, 'dashboard');
    await shot(page, '02-setter-dashboard');
    await tab(page, 'upload');
    await page.fill('#upload-title', 'CS305 Compiler Design - End Semester');
    await page.fill('#upload-k', '2');
    const d = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
    await page.fill('#upload-date', d).catch(() => {});
    await page.fill('#upload-start-time', '09:30').catch(() => {});
    await page.fill('#upload-end-time', '12:30').catch(() => {});
    const boxes = await page.$$('#view-upload input[type=checkbox]');
    for (const b of boxes) await b.check().catch(() => {});
    await page.click('#upload-title'); // move focus off the k field
    await shot(page, '03-upload-paper');
    await ctx.close();
  });

  // 4. Approver: approval queue
  await step('4.', async () => {
    const { ctx, page } = await session(`meera.nair@${D}`, PW);
    await tab(page, 'approvals');
    await shot(page, '04-approvals');
    await ctx.close();
  });

  // 5-6. Invigilator: dashboard + time-locked unlock
  await step('5-6.', async () => {
    const { ctx, page } = await session(`arjun.das@${D}`, PW);
    await tab(page, 'dashboard');
    await shot(page, '05-invigilator-dashboard');
    await tab(page, 'unlock');
    const ready = await page.$$eval('#unlock-paper-select option', (os) => (os.find((o) => /Computer Networks/.test(o.textContent)) || {}).value);
    if (ready) await page.selectOption('#unlock-paper-select', ready);
    await shot(page, '06-unlock', { fullPage: true });
    await ctx.close();
  });

  // 7-8. Admin: audit chain verification + user roles
  await step('7-8.', async () => {
    const { ctx, page } = await session(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    await tab(page, 'audit');
    await page.click('#run-verify-btn');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(4200);
    await shot(page, '07-audit-verified');
    await tab(page, 'users');
    await shot(page, '08-admin-users');
    await ctx.close();
  });

  await browser.close();
  if (failures) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
