// 1.27.0 canvas features: lower 3D shapes in the legend, Lock position on elements, Insights suggestions
// that follow the selection.
const { test } = require('@playwright/test');
const { openApp, expect, demoSession, downloadText, importJson, trackPageErrors } = require('./helpers');

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const P = (id, name, x, y, extra = {}) => Object.assign({ id, type: 'process', name, x, y, width: 120, height: 60, secProps: {}, pageId: 'p1' }, extra);
const lockModel = (extra = {}) => Object.assign({
  projectTitle: 'Lock', activeUser: 'Tester', threats: [], reviewMode: false,
  pages: [{ id: 'p1', name: 'One', offset: 0 }], activePageId: 'p1',
  elements: [P('a', 'Alpha', 100, 100, { groupId: 'g-1' }), P('b', 'Beta', 400, 100, { groupId: 'g-1', locked: true }), P('c', 'Gamma', 100, 400)],
  flows: [{ id: 'f1', name: 'ab', sourceId: 'a', targetId: 'b', sourceAnchor: 'right', targetAnchor: 'left', points: [], secProps: {} }],
}, extra);
const pos = (page, id) => page.evaluate((i) => { const e = app.state.elements.find((x) => x.id === i); return [e.x, e.y]; }, id);
const sel = (page) => page.evaluate(() => [...app.state.selectedElementIds].sort());
const select = (page, ids) => page.evaluate((ids) => { app.state.selectedFlowId = null; app.state.selectedElementIds = ids; app.refreshAppViewVisualWorkspace(); app.dom.svg.focus(); }, ids);
const flat = (page) => page.evaluate(() => { if (app.viewMode !== 'flat') app.setViewMode('flat'); app.zoomScale = 1; app.panX = 0; app.panY = 0; app.applySvgViewportTransformations(); });
const centre = (page, id) => page.evaluate((i) => { const r = app.dom.svg.querySelector(`#layers-nodes-group g[data-id="${i}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
async function mouseDrag(page, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up();
}

// ── 1. Legend: 3D shapes are drawn lower ────────────────────────────────────────

test('legend: 3D shapes are drawn at about 60% of the old 14 px symbol height; flat shapes and the canvas are unchanged', async ({ page }) => {
  await openApp(page, { session: lockModel() });
  const h = await page.evaluate(() => {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '200'); svg.setAttribute('height', '200'); document.body.appendChild(svg);
    const mk = (tag, attrs = {}, text) => { const n = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); if (text !== undefined) n.textContent = text; return n; };
    const height = (e) => { const g = app.legendSymbol(mk, e, 10, 50); svg.appendChild(g); const b = g.getBBox(); g.remove(); return b.height; };
    const out = {
      cube: height({ kind: 'type', type: 'fc_process', threeD: true, sample: {} }),
      cylinder: height({ kind: 'type', type: 'fc_connector', threeD: true, sample: {} }),
      flat: height({ kind: 'type', type: 'fc_process', threeD: false, sample: {} }),
    };
    svg.remove();
    return out;
  });
  for (const k of ['cube', 'cylinder']) {
    expect(h[k], k).toBeGreaterThan(14 * 0.5);
    expect(h[k], k).toBeLessThan(14 * 0.7);
  }
  expect(h.flat).toBeGreaterThan(9);   // flat symbols keep their size
});

// ── 2. Lock position ─────────────────────────────────────────────────────────────

test('lock: the flag is validated on import and round-trips through JSON export and import', async ({ page }) => {
  await openApp(page, { session: lockModel() });
  const n = await page.evaluate(() => {
    const { session } = normalizeSession({ elements: [
      { id: 'x1', type: 'process', name: 'a', x: 0, y: 0, locked: true },
      { id: 'x2', type: 'process', name: 'b', x: 0, y: 0, locked: 'true' },
      { id: 'x3', type: 'process', name: 'c', x: 0, y: 0, locked: 'false' },
      { id: 'x4', type: 'process', name: 'd', x: 0, y: 0, locked: { evil: 1 } },
    ], flows: [], threats: [] });
    return session.elements.map((e) => [e.id, 'locked' in e ? e.locked : 'absent']);
  });
  expect(n).toEqual([['x1', true], ['x2', true], ['x3', 'absent'], ['x4', 'absent']]);
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  expect(json.elements.find((e) => e.id === 'b').locked).toBe(true);
  expect('locked' in json.elements.find((e) => e.id === 'a')).toBe(false);
  json.elements.find((e) => e.id === 'c').locked = true;
  await importJson(page, JSON.stringify(json));
  expect(await page.evaluate(() => app.state.elements.filter((e) => e.locked).map((e) => e.id).sort())).toEqual(['b', 'c']);
});

test('lock: right-click menu toggles Lock / Unlock position, as one undo step each', async ({ page }) => {
  await openApp(page, { session: lockModel() });
  await select(page, ['c']);
  await page.evaluate(() => app.openCanvasMenuForSelection());
  await expect(page.locator('#canvas-context-menu [data-action="lock"]')).toHaveText(/Lock position/);
  await page.click('#canvas-context-menu [data-action="lock"]');
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'c').locked)).toBe(true);
  await page.evaluate(() => app.openCanvasMenuForSelection());
  await expect(page.locator('#canvas-context-menu [data-action="lock"]')).toHaveText(/Unlock position/);
  await page.keyboard.press('Escape');
  await page.evaluate(() => app.undo());
  expect(await page.evaluate(() => !!app.state.elements.find((e) => e.id === 'c').locked)).toBe(false);
  await page.evaluate(() => app.redo());
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'c').locked)).toBe(true);
});

test('lock: the properties panel and the align toolbar have a keyboard-reachable toggle', async ({ page }) => {
  await openApp(page, { session: lockModel() });
  await select(page, ['c']);
  const btn = page.locator('#props-btn-lock');
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.focus();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'c').locked)).toBe(true);
  await expect(page.locator('#props-btn-lock')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#props-btn-lock')).toContainText('Unlock position');
  // Several selected: the align toolbar (the arrange tools) carries the same toggle.
  await select(page, ['a', 'c']);
  const tb = page.locator('#align-toolbar [data-action="lock"]');
  await expect(tb).toBeVisible();
  await tb.click();   // mixed selection: locks all
  expect(await page.evaluate(() => ['a', 'c'].map((id) => !!app.state.elements.find((e) => e.id === id).locked))).toEqual([true, true]);
  await page.locator('#align-toolbar [data-action="lock"]').click();   // all locked: unlocks all
  expect(await page.evaluate(() => ['a', 'c'].map((id) => !!app.state.elements.find((e) => e.id === id).locked))).toEqual([false, false]);
});

test('lock: a locked shape shows a lock badge on the canvas, but not in the PNG/SVG export clone or print', async ({ page }) => {
  await openApp(page, { session: lockModel() });
  await expect(page.locator('#canvas-svg .lock-badge[data-owner-id="b"]')).toHaveCount(1);
  await expect(page.locator('#canvas-svg .lock-badge')).toHaveCount(1);
  expect(await page.evaluate(() => document.querySelector('#canvas-svg g[data-id="b"]').getAttribute('aria-label'))).toMatch(/position locked/);
  const printHidden = await page.evaluate(() => [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r.media && /print/.test(r.media.mediaText) && /\.lock-badge/.test(r.cssText) && /display:\s*none/.test(r.cssText)); } catch { return false; } }));
  expect(printHidden).toBe(true);
  const src = await page.evaluate(() => app.exportCanvasAsPng.toString());
  expect(src).toContain('.lock-badge');
});

test('lock: a click selects a locked shape and its properties stay editable', async ({ page }) => {
  await openApp(page, { session: lockModel({ elements: [P('b', 'Beta', 400, 100, { locked: true }), P('c', 'Gamma', 100, 400)] }) });
  await flat(page);
  const c = await centre(page, 'b');
  await page.mouse.click(c.x, c.y);
  expect(await sel(page)).toEqual(['b']);
  await page.fill('#props-input-name', 'Beta renamed');
  await page.locator('#props-input-name').press('Tab');
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'b').name)).toBe('Beta renamed');
});

test('lock: marquee selection, Select all and group widening skip locked shapes', async ({ page }) => {
  await openApp(page, { session: lockModel() });
  await page.evaluate(() => app.evaluateBoxSelectionIntersections(0, 0, 1000, 1000));
  expect(await sel(page)).toEqual(['a', 'c']);
  await page.evaluate(() => app.selectAllOnPage());
  expect(await sel(page)).toEqual(['a', 'c']);
  expect((await page.evaluate(() => app.withGroups(['a']))).sort()).toEqual(['a']);
  // The locked shape itself still comes along when it is what was clicked.
  expect((await page.evaluate(() => app.withGroups(['b']))).sort()).toEqual(['a', 'b']);
});

test('lock: dragging a locked shape (alone or in a group / multi-selection) leaves it in place; the others move; flows follow', async ({ page }) => {
  const errors = trackPageErrors(page);
  await openApp(page, { session: lockModel() });
  await flat(page);
  // Dragging the locked one itself: it stays.
  await select(page, ['b']);
  await mouseDrag(page, await centre(page, 'b'), 80, 60);
  expect(await pos(page, 'b')).toEqual([400, 100]);
  // Clicking the locked group member selects the group; dragging moves the unlocked member only.
  await page.evaluate(() => { app.state.selectedElementIds = []; app.refreshAppViewVisualWorkspace(); });
  await mouseDrag(page, await centre(page, 'b'), 80, 60);
  expect(await pos(page, 'b')).toEqual([400, 100]);
  expect(await pos(page, 'a')).not.toEqual([100, 100]);
  // Dragging an unlocked member of a multi-selection that holds the locked one.
  const a0 = await pos(page, 'a');
  await select(page, ['a', 'b', 'c']);
  await mouseDrag(page, await centre(page, 'a'), 100, 40);
  expect(await pos(page, 'b')).toEqual([400, 100]);
  expect(await pos(page, 'a')).not.toEqual(a0);
  // The flow still runs from a's anchor to b's anchor.
  const ends = await page.evaluate(() => { const a = app.state.elements.find((e) => e.id === 'a'), b = app.state.elements.find((e) => e.id === 'b'); return { s: app.getAnchorCoordinates(a, 'right'), t: app.getAnchorCoordinates(b, 'left') }; });
  expect(ends.t).toEqual({ x: 400, y: 130 });
  expect(errors).toEqual([]);
});

test('lock: a touch drag leaves a locked shape in place', async ({ page }) => {
  await openApp(page, { session: lockModel({ elements: [P('b', 'Beta', 400, 100, { locked: true }), P('c', 'Gamma', 100, 400)] }) });
  await flat(page);
  const c = await centre(page, 'b');
  const touch = (type, x, y) => page.evaluate(([type, x, y]) => {
    const target = type === 'pointerdown' ? document.elementFromPoint(x, y) : window;
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true }));
  }, [type, x, y]);
  await touch('pointerdown', c.x, c.y);
  for (let i = 1; i <= 5; i++) await touch('pointermove', c.x + i * 20, c.y + i * 10);
  await touch('pointerup', c.x + 100, c.y + 50);
  expect(await pos(page, 'b')).toEqual([400, 100]);
});

test('lock: arrow keys, align/distribute and resize handles leave locked shapes alone; delete still works', async ({ page }) => {
  await openApp(page, { session: lockModel({ elements: [P('a', 'Alpha', 100, 100), P('b', 'Beta', 400, 150, { locked: true }), P('c', 'Gamma', 700, 300)] }) });
  await flat(page);
  await select(page, ['a', 'b']);
  await page.keyboard.press('ArrowRight');
  expect(await pos(page, 'b')).toEqual([400, 150]);
  expect((await pos(page, 'a'))[0]).toBeGreaterThan(100);
  // Align top: a and c line up with the locked b, which stays.
  await select(page, ['a', 'b', 'c']);
  await page.evaluate(() => app.alignSelection('top'));
  expect(await pos(page, 'b')).toEqual([400, 150]);
  await page.evaluate(() => app.alignSelection('hspace'));
  expect(await pos(page, 'b')).toEqual([400, 150]);
  // One locked shape selected: no resize handle.
  await select(page, ['b']);
  await expect(page.locator('#layers-nodes-group g[data-id="b"] .canvas-resize-handle')).toHaveCount(0);
  await select(page, ['c']);
  await expect(page.locator('#layers-nodes-group g[data-id="c"] .canvas-resize-handle')).toHaveCount(1);
  // Delete works on a locked shape.
  await select(page, ['b']);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => app.state.elements.some((e) => e.id === 'b'))).toBe(false);
});

test('lock: a locked shape inside a swimlane or lane container stays put when the lane moves', async ({ page }) => {
  await openApp(page, { session: lockModel({ elements: [
    { id: 'pool', type: 'pool', name: 'Pool', x: 0, y: 0, width: 600, height: 400, pageId: 'p1' },
    P('in', 'Inside', 200, 150, { locked: true }), P('free', 'Free', 300, 250),
  ] }) });
  await flat(page);
  await select(page, ['pool']);
  await page.evaluate(() => {
    // Drive the same mousedown → move path a drag uses.
    const g = app.dom.svg.querySelector('g[data-id="pool"]');
    const r = g.getBoundingClientRect(), x = r.left + 20, y = r.top + 10;
    g.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: x, clientY: y, button: 0 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x + 100, clientY: y + 60, button: 0, buttons: 1 }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x + 100, clientY: y + 60, button: 0 }));
  });
  expect(await pos(page, 'pool')).not.toEqual([0, 0]);
  expect(await pos(page, 'in')).toEqual([200, 150]);
  expect(await pos(page, 'free')).not.toEqual([300, 250]);
});

test('lock: a pasted copy of a locked shape is not locked; the original stays where it is', async ({ page }) => {
  await openApp(page, { session: lockModel({ elements: [P('b', 'Beta', 400, 100, { locked: true })] }) });
  await select(page, ['b']);
  await page.keyboard.press(`${mod}+d`);
  const r = await page.evaluate(() => app.state.elements.map((e) => ({ id: e.id, x: e.x, y: e.y, locked: !!e.locked })));
  expect(r.find((e) => e.id === 'b')).toEqual({ id: 'b', x: 400, y: 100, locked: true });
  expect(r.find((e) => e.id !== 'b').locked).toBe(false);
});

// ── 3. Insights suggestions follow the selection ─────────────────────────────────

async function openInsights(page) {
  await openApp(page, { session: demoSession() });
  await page.waitForFunction(() => (window.app.threatSuggestions.process || []).length > 10);
  await page.click('#tab-insights-trigger');
  await expect(page.locator('#insights-suggestion-list')).toBeVisible();
}
const listedItems = (page) => page.evaluate(() => {
  const pending = app.evaluateAllRules().filter((f) => !f.added && !f.dismissed);
  return { pending: pending.length, rows: document.querySelectorAll('#insights-suggestion-list [data-template-id]').length };
});
/** Two components with open suggestions (different numbers where possible). */
const twoWithSuggestions = (page) => page.evaluate(() => {
  const pending = app.evaluateAllRules().filter((f) => !f.added && !f.dismissed && f.item.sourceId === undefined);
  const counts = new Map(); pending.forEach((f) => counts.set(f.item.id, (counts.get(f.item.id) || 0) + 1));
  return [...counts.entries()].sort((a, b) => a[1] - b[1]).slice(0, 2);
});

test('insights: one selected component narrows the suggestions to it, with "Show all" until the selection changes', async ({ page }) => {
  await openInsights(page);
  const all = await listedItems(page);
  expect(all.rows).toBe(Math.min(all.pending, 150));
  const [[id1, n1], [id2, n2]] = await twoWithSuggestions(page);
  const name1 = await page.evaluate((i) => app.state.elements.find((e) => e.id === i).name, id1);
  await page.evaluate((i) => app.handleElementSelectionEvent(i), id1);
  await expect(page.locator('#insights-selection-scope')).toContainText(`Showing suggestions for ${name1}`);
  await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(n1);
  // Show all: everything again, while the same component stays selected.
  await page.click('#btn-insights-scope-all');
  await expect(page.locator('#insights-selection-scope')).toHaveCount(0);
  await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(Math.min(all.pending, 150));
  // Another component: narrowed again.
  await page.evaluate((i) => app.handleElementSelectionEvent(i), id2);
  await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(n2);
  // Nothing selected: everything.
  await page.evaluate(() => app.clearActiveSelectionPointers());
  await expect(page.locator('#insights-selection-scope')).toHaveCount(0);
  await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(Math.min(all.pending, 150));
});

test('insights: a selected flow narrows to its suggestions; a non-threat item or several items show everything', async ({ page }) => {
  await openInsights(page);
  const all = await listedItems(page);
  const flow = await page.evaluate(() => {
    const pending = app.evaluateAllRules().filter((f) => !f.added && !f.dismissed && f.item.sourceId !== undefined);
    const counts = new Map(); pending.forEach((f) => counts.set(f.item.id, (counts.get(f.item.id) || 0) + 1));
    return [...counts.entries()][0];
  });
  if (flow) {
    await page.evaluate((i) => app.handleFlowSelectionEvent(i), flow[0]);
    await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(flow[1]);
  }
  // A text box (no threats) selected: everything, no scope line.
  await page.evaluate(() => { app.state.elements.push({ id: 'tx', type: 'textbox', name: 'Note', x: 0, y: 0, width: 120, height: 40, pageId: app.state.activePageId }); app.refreshAppViewVisualWorkspace(); app.handleElementSelectionEvent('tx'); });
  await expect(page.locator('#insights-selection-scope')).toHaveCount(0);
  await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(Math.min(all.pending, 150));
  // Two components selected: everything.
  const [[id1], [id2]] = await twoWithSuggestions(page);
  await page.evaluate(([a, b]) => { app.state.selectedFlowId = null; app.state.selectedElementIds = [a, b]; app.refreshAppViewVisualWorkspace(); }, [id1, id2]);
  await expect(page.locator('#insights-selection-scope')).toHaveCount(0);
  await expect(page.locator('#insights-suggestion-list [data-template-id]')).toHaveCount(Math.min(all.pending, 150));
});

test('insights: the component name in the scope line is text, not markup', async ({ page }) => {
  await openInsights(page);
  const [[id1]] = await twoWithSuggestions(page);
  await page.evaluate((i) => { app.state.elements.find((e) => e.id === i).name = '<img src=x onerror="window.__x=1">'; app.refreshAppViewVisualWorkspace(); app.handleElementSelectionEvent(i); }, id1);
  await expect(page.locator('#insights-selection-scope')).toContainText('<img src=x');
  expect(await page.locator('#insights-selection-scope img').count()).toBe(0);
  expect(await page.evaluate(() => window.__x)).toBeUndefined();
});
