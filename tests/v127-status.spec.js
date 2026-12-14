// 1.27.0 status check and controls: no status check on Threat Modelling / Attack Paths & Trees / Text Items types,
// no Security Controls Configuration on attack shapes (stored data kept, ignored), flow animation tied to the live
// status ("only while up") with its speed, and the searchable status rule icon picker.
// The status source is a fake file on the app's own site (no host approval, no network beyond the test server).
const { test } = require('@playwright/test');
const { expect, openApp, downloadText, importJson, trackPageErrors } = require('./helpers');

const SOURCE = { id: 'src-local', name: 'Local', kind: 'csv', url: 'tt-fake/status.csv' };
const RULES = [{ when: 'eq', value: 'up', fill: '#198754', stroke: '#198754' }, { when: 'eq', value: 'down', fill: '#dc3545', stroke: '#dc3545', label: 'DOWN' }];
const check = (key) => ({ enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key }, rules: RULES });

function model(mutate) {
  const m = {
    projectTitle: 'Status', activeUser: 'Tester', threats: [], statusSources: [SOURCE],
    elements: [
      { id: 'n-api', type: 'process', name: 'API', x: 100, y: 100, width: 240, height: 80, secProps: {} },
      { id: 'n-db', type: 'datastore', name: 'DB', x: 600, y: 100, width: 240, height: 80, secProps: {} },
      { id: 'n-step', type: 'at_step', name: 'Phish', x: 100, y: 400, width: 180, height: 80 },
      { id: 'n-act', type: 'step_activity', name: 'Step one', x: 500, y: 400, width: 260, height: 50 },
      { id: 'n-gw', type: 'infrastructure', name: 'Gateway', x: 900, y: 400, width: 80, height: 70, icon: 'bi-router', secProps: {} },
    ],
    flows: [{ id: 'f-1', name: 'Orders', sourceId: 'n-api', targetId: 'n-db', sourceAnchor: 'right-2', targetAnchor: 'left-2', points: [], secProps: {} }],
  };
  if (mutate) mutate(m);
  return m;
}

/** Serves the fake status file; `status.body` can be changed between refreshes. */
async function fakeSource(page, body) {
  const status = { body };
  await page.route('**/tt-fake/status.csv', (route) => route.fulfill({ status: 200, contentType: 'text/csv', body: status.body }));
  return status;
}
async function open(page, m) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openApp(page, { session: m });
}
async function liveOnAndRefresh(page) {
  await page.evaluate(async () => { app.setLiveStatus(true, { refresh: false }); await app.refreshLiveStatus({ manual: true }); });
}
const selectEl = (page, id) => page.evaluate((x) => app.handleElementSelectionEvent(x), id);
const selectFlow = (page, id) => page.evaluate((x) => { app.state.selectedElementIds = []; app.handleFlowSelectionEvent(x); }, id);
const ind = (page, id) => page.locator(`#canvas-svg g[data-id="${id}"] .live-status-ind`);
const overlays = (page, id) => page.locator(`[data-flow-id="${id}"] path.flow-traffic`);

// ── 1. No status check on threat, attack and text palette types ─────────────────────

test('status checks follow the palette: types only in Threat Modelling, Attack Paths & Trees or Text Items have none', async ({ page }) => {
  await open(page, model());
  const r = await page.evaluate(() => Object.fromEntries(['process', 'datastore', 'interactor', 'infrastructure', 'custom_image', 'fc_process', 'c4_container',
    'at_step', 'at_goal', 'at_entry', 'at_and', 'at_countermeasure', 'step_activity', 'textbox', 'headline', 'table', 'boundary', 'boundary_line']
    .map((t) => [t, liveCheckable({ type: t })]).concat([['flow', liveCheckable({ id: 'f' })]])));
  // Shared types (also placed from Ready-made nodes and status files) keep their status check.
  for (const t of ['process', 'datastore', 'interactor', 'infrastructure', 'custom_image', 'fc_process', 'c4_container', 'flow']) expect(r[t], t).toBe(true);
  for (const t of ['at_step', 'at_goal', 'at_entry', 'at_and', 'at_countermeasure', 'step_activity', 'textbox', 'headline', 'table', 'boundary', 'boundary_line']) expect(r[t], t).toBe(false);
  // Every type placed only from those three palette sections is covered.
  const leftovers = await page.evaluate(() => {
    const groups = ['threat', 'attack', 'text'], only = new Set(), elsewhere = new Set(READY_NODES.map((n) => n.type || n[3]));
    document.querySelectorAll('#paletteAccordion [data-type]').forEach((n) => {
      const top = n.closest('#paletteAccordion > [data-palette-group]');
      (top && groups.includes(top.dataset.paletteGroup) ? only : elsewhere).add(n.dataset.type);
    });
    return [...only].filter((t) => !elsewhere.has(t) && liveCheckable({ type: t }));
  });
  expect(leftovers).toEqual([]);
});

test('the Status check section is hidden for attack and text items and shown for components and flows', async ({ page }) => {
  await open(page, model());
  const box = page.locator('#box-props-live-status');
  await selectEl(page, 'n-step');
  await expect(box).toBeHidden();
  await selectEl(page, 'n-act');
  await expect(box).toBeHidden();
  await selectEl(page, 'n-api');
  await expect(box).toBeVisible();
  await selectFlow(page, 'f-1');
  await expect(box).toBeVisible();
});

test('an old model: stored liveStatus on attack and text items is kept in the file but never evaluated or coloured', async ({ page }) => {
  await fakeSource(page, 'name,status\nAPI,down\nPhish,down\nStep one,down\n');
  await open(page, model((m) => {
    m.elements[0].liveStatus = check('API');
    m.elements[2].liveStatus = check('Phish');
    m.elements[3].liveStatus = check('Step one');
  }));
  await liveOnAndRefresh(page);
  await expect(ind(page, 'n-api')).toHaveCount(1);   // the control: a component is checked and coloured
  await expect(ind(page, 'n-step')).toHaveCount(0);
  await expect(ind(page, 'n-act')).toHaveCount(0);
  const r = await page.evaluate(() => ({ items: app.liveItems().map((i) => i.id), step: app.liveLookFor(app.liveItemById('n-step')), act: app.liveLookFor(app.liveItemById('n-act')) }));
  expect(r.items).toEqual(['n-api']);
  expect(r.step).toBeNull();
  expect(r.act).toBeNull();
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  const el = (id) => json.elements.find((e) => e.id === id);
  expect(el('n-step').liveStatus).toMatchObject({ enabled: true, check: { key: 'Phish' } });
  expect(el('n-act').liveStatus).toMatchObject({ enabled: true, check: { key: 'Step one' } });
});

// ── 1b. Components placed from the Threat Modelling section have no status check ────

/** Drags a palette item onto the canvas with synthetic drag events (same DataTransfer for start and drop). */
async function dragFromPalette(page, palId) {
  await page.evaluate((pid) => {
    const src = document.getElementById(pid), dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const r = app.dom.svg.getBoundingClientRect(), x = r.left + 500, y = r.top + 600;
    app.dom.svg.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y }));
    app.dom.svg.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y }));
  }, palId);
}
const lastEl = (page) => page.evaluate(() => JSON.parse(JSON.stringify(app.state.elements[app.state.elements.length - 1])));

test('placing from the Threat Modelling section (click, keyboard, drag) records placedFrom and hides the status check', async ({ page }) => {
  await open(page, model());
  const box = page.locator('#box-props-live-status');
  await page.click('#pal-process');
  let el = await lastEl(page);
  expect(el.type).toBe('process');
  expect(el.placedFrom).toBe('threat');
  await expect(box).toBeHidden();
  await page.locator('#pal-datastore').focus();
  await page.keyboard.press('Enter');
  el = await lastEl(page);
  expect([el.type, el.placedFrom]).toEqual(['datastore', 'threat']);
  await expect(box).toBeHidden();
  await dragFromPalette(page, 'pal-interactor');
  el = await lastEl(page);
  expect([el.type, el.placedFrom]).toEqual(['interactor', 'threat']);
  await expect(box).toBeHidden();
  expect(await page.evaluate((x) => liveCheckable(x), el)).toBe(false);
  // The Security Controls section stays for them.
  await expect(page.locator('#box-props-security')).toBeVisible();
  // The same types placed another way keep their check: an existing model component, a Ready-made node, a status-file shape.
  await selectEl(page, 'n-api');
  await expect(box).toBeVisible();
  const other = await page.evaluate(() => {
    const id = app.addReadyNode(READY_NODES.find((n) => n.type === 'process').id, 300, 700);
    const e = app.state.elements.find((x) => x.id === id);
    return { placedFrom: e.placedFrom, checkable: liveCheckable(e) };
  });
  expect(other).toEqual({ placedFrom: undefined, checkable: true });
  await expect(box).toBeVisible();
});

test('placedFrom is validated, saved, exported, round-trips and is kept by duplicate and paste', async ({ page }) => {
  await open(page, model((m) => {
    m.elements[0].placedFrom = 'threat';
    m.elements[1].placedFrom = 'attack';
    m.elements[4].placedFrom = { x: '<img src=x>' };
  }));
  const r = await page.evaluate(() => app.state.elements.map((e) => [e.id, e.placedFrom]));
  expect(Object.fromEntries(r)).toEqual({ 'n-api': 'threat', 'n-db': undefined, 'n-step': undefined, 'n-act': undefined, 'n-gw': undefined });
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  expect(json.elements.find((e) => e.id === 'n-api').placedFrom).toBe('threat');
  expect('placedFrom' in json.elements.find((e) => e.id === 'n-db')).toBe(false);
  // Import of the export keeps it; so does a reload from the saved session.
  await importJson(page, JSON.stringify(json));
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'n-api').placedFrom)).toBe('threat');
  await page.evaluate(() => app.saveSessionToLocalStorage());
  await page.reload();
  await page.waitForFunction(() => window.app && window.app.state);
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'n-api').placedFrom)).toBe('threat');
  await page.evaluate(() => { app.state.selectedElementIds = ['n-api']; app.duplicateSelection(); });
  const dup = await lastEl(page);
  expect(dup.id).not.toBe('n-api');
  expect(dup.placedFrom).toBe('threat');
  // Changing the type to a flowchart shape drops the origin (it is no longer a threat modelling component).
  const changed = await page.evaluate(() => { app.changeNodeType('n-api', 'datastore'); const a = app.state.elements.find((e) => e.id === 'n-api').placedFrom; app.changeNodeType('n-api', 'fc_process'); return [a, app.state.elements.find((e) => e.id === 'n-api').placedFrom]; });
  expect(changed).toEqual(['threat', undefined]);
});

test('a stored liveStatus on a component placed from Threat Modelling is kept but never evaluated or coloured', async ({ page }) => {
  await fakeSource(page, 'name,status\nAPI,down\nDB,down\n');
  await open(page, model((m) => {
    m.elements[0].liveStatus = check('API');
    m.elements[1].liveStatus = check('DB');
    m.elements[1].placedFrom = 'threat';
  }));
  await liveOnAndRefresh(page);
  await expect(ind(page, 'n-api')).toHaveCount(1);   // the control: no placedFrom, checked as before
  await expect(ind(page, 'n-db')).toHaveCount(0);
  const r = await page.evaluate(() => ({ items: app.liveItems().map((i) => i.id), db: app.liveLookFor(app.liveItemById('n-db')) }));
  expect(r.items).toEqual(['n-api']);
  expect(r.db).toBeNull();
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  expect(json.elements.find((e) => e.id === 'n-db').liveStatus).toMatchObject({ enabled: true, check: { key: 'DB' } });
});

// ── 2. No Security Controls Configuration on attack shapes ──────────────────────────

test('attack shapes have no Security Controls Configuration; their stored secProps are kept but ignored', async ({ page }) => {
  await open(page, model((m) => {
    m.elements[2].secProps = { isCrownJewel: 'true', handlesSensitiveData: 'true' };
    m.elements[0].secProps = { runAsAdmin: 'false', loggingEnabled: 'false', handlesSensitiveData: 'false', isCrownJewel: 'false' };
    m.elements.push({ id: 'n-att', type: 'interactor', name: 'Threat actor', x: 900, y: 100, width: 96, height: 100, display: 'badge', icon: 'bi-incognito', secProps: { unauthAccess: 'true', isPrivilegedUser: 'false', mfaRequired: 'false', vpnRequired: 'false' } });
  }));
  const box = page.locator('#box-props-security');
  await selectEl(page, 'n-step');
  await expect(box).toBeHidden();
  await selectEl(page, 'n-att');   // the Threat actor preset is an interactor: it keeps its switches
  await expect(box).toBeVisible();
  await selectEl(page, 'n-api');
  await expect(box).toBeVisible();
  const r = await page.evaluate(() => ({
    crown: app.computeModelWarnings().filter((w) => w.code === 'MC-CROWN').map((w) => w.id),
    legend: app.legendEntries().map((e) => e.key || e.id || e.kind || JSON.stringify(e)).join('|'),
  }));
  expect(r.crown).not.toContain('n-step');
  expect(r.legend).not.toMatch(/crown/i);
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  expect(json.elements.find((e) => e.id === 'n-step').secProps).toEqual({ isCrownJewel: 'true', handlesSensitiveData: 'true' });
});

// ── 3. Flow animation tied to the status ───────────────────────────────────────────

test('traffic "when" is validated: only "up" is kept, anything else means always (today\'s behaviour)', async ({ page }) => {
  await open(page, model());
  const r = await page.evaluate(() => [normalizeTraffic({ on: true, when: 'up', speed: 'fast' }), normalizeTraffic({ on: true, when: 'always' }), normalizeTraffic({ on: true, when: '<img>' }), normalizeTraffic({ on: true })]);
  expect(r[0]).toEqual({ on: true, speed: 'fast', style: 'dashes', when: 'up' });
  expect(r[1]).toEqual({ on: true, speed: 'normal', style: 'dashes' });
  expect(r[2]).toEqual({ on: true, speed: 'normal', style: 'dashes' });
  expect(r[3]).toEqual({ on: true, speed: 'normal', style: 'dashes' });
});

test('animation and speed are set in the traffic section and repeated in the status check section, in sync and undoable', async ({ page }) => {
  await open(page, model());
  await selectFlow(page, 'f-1');
  const mode = page.locator('#props-live-anim'), speed = page.locator('#props-live-anim-speed'), when = page.locator('#props-flow-traffic-when');
  await expect(mode).toBeVisible();
  await expect(mode).toHaveValue('off');
  await expect(page.locator('label[for="props-live-anim"]')).toBeVisible();
  await expect(page.locator('label[for="props-live-anim-speed"]')).toBeVisible();
  await expect(page.locator('label[for="props-flow-traffic-when"]')).toBeVisible();
  await mode.selectOption('up');
  expect(await page.evaluate(() => app.state.flows[0].traffic)).toEqual({ on: true, speed: 'normal', style: 'dashes', when: 'up' });
  await expect(page.locator('#props-flow-traffic-switch')).toBeChecked();
  await expect(when).toHaveValue('up');
  await speed.selectOption('slow');
  await expect(page.locator('#props-flow-traffic-speed')).toHaveValue('slow');
  await when.selectOption('always');
  await expect(mode).toHaveValue('always');
  expect(await page.evaluate(() => app.state.flows[0].traffic)).toEqual({ on: true, speed: 'slow', style: 'dashes' });
  await page.evaluate(() => app.undo());
  expect(await page.evaluate(() => app.state.flows[0].traffic.when)).toBe('up');
  await selectFlow(page, 'f-1');
  await expect(mode).toHaveValue('up');
  await mode.selectOption('off');
  await expect(page.locator('#props-flow-traffic-switch')).not.toBeChecked();
  // Shapes have no animation controls.
  await selectEl(page, 'n-api');
  await expect(mode).toBeHidden();
});

test('"only while up" animates while the connected nodes are up (1.28.1) and stays still when down, unknown or with live status off', async ({ page }) => {
  const errors = trackPageErrors(page);
  const src = await fakeSource(page, 'name,status\nAPI,up\nDB,up\n');
  await open(page, model((m) => { m.elements[0].liveStatus = check('API'); m.elements[1].liveStatus = check('DB'); m.flows[0].traffic = { on: true, speed: 'fast', style: 'dashes', when: 'up' }; }));
  await expect(overlays(page, 'f-1')).toHaveCount(0);   // live status off: unknown, so still
  await liveOnAndRefresh(page);
  await expect(overlays(page, 'f-1')).toHaveCount(1);
  await expect(overlays(page, 'f-1')).toHaveClass(/tt-traffic-fast/);
  src.body = 'name,status\nAPI,up\nDB,down\n';
  await page.evaluate(() => app.refreshLiveStatus({ manual: true }));
  await expect(overlays(page, 'f-1')).toHaveCount(0);
  src.body = 'name,status\nAPI,up\n';   // no row for DB: unknown
  await page.evaluate(() => app.refreshLiveStatus({ manual: true }));
  await expect(overlays(page, 'f-1')).toHaveCount(0);
  src.body = 'name,status\nAPI,up\nDB,up\n';
  await page.evaluate(() => app.refreshLiveStatus({ manual: true }));
  await expect(overlays(page, 'f-1')).toHaveCount(1);
  await page.evaluate(() => app.setLiveStatus(false));
  await expect(overlays(page, 'f-1')).toHaveCount(0);
  // "always" ignores the status.
  await page.evaluate(() => { app.state.flows[0].traffic = { on: true, speed: 'normal', style: 'dashes' }; app.renderSvgDiagramElements(); });
  await expect(overlays(page, 'f-1')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('"only while up" without status checks on the nodes is still and never throws', async ({ page }) => {
  const errors = trackPageErrors(page);
  await open(page, model((m) => { m.flows[0].traffic = { on: true, speed: 'normal', style: 'dots', when: 'up' }; }));
  await page.evaluate(() => app.setLiveStatus(true, { refresh: false }));
  await page.evaluate(() => app.renderSvgDiagramElements());
  await expect(overlays(page, 'f-1')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// ── 4. Status rule icon picker ─────────────────────────────────────────────────────

async function openRules(page, rules) {
  await open(page, model((m) => { m.elements[0].liveStatus = { enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key: 'API' }, rules }; }));
  await selectEl(page, 'n-api');
  await expect(page.locator('#props-live-rules .live-rule-row')).toHaveCount(rules.length);
}

test('the icon is chosen from a searchable grid of every vendored Bootstrap icon, common ones first', async ({ page }) => {
  await openRules(page, [{ when: 'eq', value: 'up', fill: '#198754', icon: 'bi-check-circle-fill' }]);
  await expect(page.locator('#props-live-rules input.live-rule-icon')).toHaveCount(0);   // no more text box
  const btn = page.locator('#props-live-rules .live-rule-icon-btn').first();
  await expect(btn.locator('i.bi-check-circle-fill')).toHaveCount(1);
  await expect(btn).toHaveAttribute('aria-label', /Rule 1: icon.*check-circle-fill/);
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click();
  const picker = page.locator('#live-icon-picker');
  await expect(picker).toBeVisible();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#live-icon-search')).toBeFocused();
  const common = picker.locator('[data-icon-group="common"] .live-icon-cell');
  await expect(common).toHaveCount(10);
  await expect(common.first()).toHaveAttribute('data-icon', 'bi-check-circle-fill');
  expect(await picker.locator('.live-icon-cell').count()).toBeGreaterThan(1500);   // the whole vendored set
  // Search narrows the grid.
  await page.fill('#live-icon-search', 'wifi');
  const visible = picker.locator('.live-icon-cell:visible');
  await expect(visible.first()).toBeVisible();
  const names = await visible.evaluateAll((ns) => ns.map((n) => n.dataset.icon));
  expect(names.length).toBeGreaterThan(2);
  expect(names.every((n) => n.includes('wifi'))).toBe(true);
  // Keyboard: down arrow into the grid, right arrow, Enter selects.
  await page.keyboard.press('ArrowDown');
  await expect(visible.first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(visible.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  const chosen = names[1];
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[0].icon)).toBe(chosen);
  await expect(page.locator('#props-live-rules .live-rule-icon-btn').first()).toBeFocused();
  await expect(page.locator(`#props-live-rules .live-rule-icon-btn i.${chosen}`)).toHaveCount(1);
});

test('Escape closes the icon picker and returns focus; "No icon" clears the icon', async ({ page }) => {
  await openRules(page, [{ when: 'eq', value: 'up', fill: '#198754', icon: 'bi-wifi-off' }]);
  const btn = page.locator('#props-live-rules .live-rule-icon-btn').first();
  await btn.click();
  await expect(page.locator('#live-icon-picker')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#live-icon-picker')).toBeHidden();
  await expect(btn).toBeFocused();
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[0].icon)).toBe('bi-wifi-off');
  await btn.click();
  await page.locator('#live-icon-picker .live-icon-none').click();
  await expect(page.locator('#live-icon-picker')).toBeHidden();
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[0].icon)).toBeUndefined();
  await expect(page.locator('#props-live-rules .live-rule-icon-btn').first()).toHaveAttribute('aria-label', /no icon/i);
});

test('an unknown stored icon name shows a placeholder and keeps its value until changed', async ({ page }) => {
  await openRules(page, [{ when: 'eq', value: 'up', fill: '#198754', icon: 'bi-not-a-real-icon-xyz', label: 'OK' }]);
  const btn = page.locator('#props-live-rules .live-rule-icon-btn').first();
  await expect(btn.locator('.live-rule-icon-unknown')).toHaveCount(1);
  await expect(btn).toHaveAttribute('aria-label', /bi-not-a-real-icon-xyz/);
  // An unrelated edit keeps the stored name.
  await page.locator('#props-live-rules .live-rule-label').first().fill('Fine');
  await page.locator('#props-live-rules .live-rule-label').first().press('Tab');
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[0])).toMatchObject({ icon: 'bi-not-a-real-icon-xyz', label: 'Fine' });
  // Opening and closing the picker without a choice keeps it too.
  await page.locator('#props-live-rules .live-rule-icon-btn').first().click();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[0].icon)).toBe('bi-not-a-real-icon-xyz');
});

test('the icon picker fits a 375 px screen', async ({ page }) => {
  await openRules(page, [{ when: 'eq', value: 'up', fill: '#198754' }]);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.evaluate(() => app.openLiveIconPicker(document.querySelector('#props-live-rules .live-rule-icon-btn'), 0));
  const box = await page.locator('#live-icon-picker').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('changing a Threat Modelling component to an infrastructure node gives it back its status check', async ({ page }) => {
  await open(page, model((m) => { m.elements[0].placedFrom = 'threat'; }));
  const r = await page.evaluate(() => {
    app.changeNodeType('n-api', 'infrastructure');
    const e = app.state.elements.find((x) => x.id === 'n-api');
    return { placedFrom: e.placedFrom, checkable: liveCheckable(e) };
  });
  expect(r).toEqual({ placedFrom: undefined, checkable: true });
});
