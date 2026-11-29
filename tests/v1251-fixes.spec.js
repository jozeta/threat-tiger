// Regression tests for the 1.25.1 bug check (numbers refer to that list).
const { test } = require('@playwright/test');
const { openApp, expect } = require('./helpers');

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const laneModel = (extra = []) => ({ projectTitle: 'x', pages: [{ id: 'p1', name: 'One', offset: 0 }], activePageId: 'p1', threats: [], flows: [],
  elements: [{ id: 'l', type: 'swimlane', name: 'Lane', x: 0, y: 0, columns: ['A', 'B'], rows: ['R', 'S'], pageId: 'p1' },
    { id: 'n2', type: 'process', name: 'N2', x: 400, y: 300, width: 120, height: 60, secProps: {}, pageId: 'p1' }, ...extra] });

test('1: undo works after duplicating a shape inside a swimlane', async ({ page }) => {
  await openApp(page, { session: laneModel() });
  await page.evaluate(() => { app.state.selectedElementIds = ['n2']; app.refreshAppViewVisualWorkspace(); app.dom.svg.focus(); });
  await page.keyboard.press(`${mod}+d`);
  expect(await page.evaluate(() => app.state.elements.length)).toBe(3);
  await page.keyboard.press(`${mod}+z`);
  expect(await page.evaluate(() => app.state.elements.length)).toBe(2);
});

test('1: undo works after adding a palette item into a swimlane cell', async ({ page }) => {
  await openApp(page, { session: laneModel() });
  await page.evaluate(() => app.instantiateNewCanvasElementNode('process', 460, 330));
  expect(await page.evaluate(() => app.state.elements.length)).toBe(3);
  await page.evaluate(() => app.undo());
  expect(await page.evaluate(() => app.state.elements.length)).toBe(2);
});

test('6: duplicating a swimlane leaves the original lane and its shapes in place', async ({ page }) => {
  await openApp(page, { session: laneModel() });
  const before = await page.evaluate(() => { const n = app.state.elements.find(e => e.id === 'n2'); return [n.x, n.y]; });
  await page.evaluate(() => { app.state.selectedElementIds = ['l']; app.refreshAppViewVisualWorkspace(); app.dom.svg.focus(); });
  await page.keyboard.press(`${mod}+d`);
  const r = await page.evaluate(() => {
    const n = app.state.elements.find(e => e.id === 'n2');
    const lanes = app.state.elements.filter(e => e.type === 'swimlane');
    const box = (l) => { const g = app.swimlaneGeometry(l); return { x: l.x, y: l.y, width: g.rowHeaderWidth + g.colWidths.reduce((a, b) => a + b, 0), height: g.titleHeight + g.headerHeight + g.rowHeights.reduce((a, b) => a + b, 0) }; };
    return { n: [n.x, n.y], lanes: lanes.length, copy: box(lanes.find(e => e.id !== 'l')), orig: box(lanes.find(e => e.id === 'l')) };
  });
  expect(r.lanes).toBe(2);
  expect(r.n).toEqual(before);
  // the copy does not overlap the original
  const o = r.orig, c = r.copy;
  const overlap = c.x < o.x + o.width && o.x < c.x + c.width && c.y < o.y + o.height && o.y < c.y + c.height;
  expect(overlap).toBe(false);
});

const P = (id, name, x, y, extra = {}) => Object.assign({ id, type: 'process', name, x, y, width: 120, height: 60, secProps: {} }, extra);
const groupModel = () => ({
  projectTitle: 'Edit', activeUser: 'Tester', threats: [],
  layers: [{ id: 'main', name: 'Main', visible: true, locked: false }, { id: 'L2', name: 'Two', visible: true, locked: false }],
  pages: [{ id: 'p1', name: 'One', offset: 0 }, { id: 'p2', name: 'Two', offset: 100000 }], activePageId: 'p1',
  elements: [P('a', 'Alpha', 100, 100, { pageId: 'p1', groupId: 'g-x' }), P('b', 'Beta', 400, 100, { pageId: 'p1', groupId: 'g-x' }), P('c', 'Gamma', 100, 400, { pageId: 'p1', groupId: 'g-x', layerId: 'L2' })],
  flows: [],
});
const menuOpen = (page) => page.evaluate(() => document.getElementById('canvas-context-menu').classList.contains('show'));

test('15: moving a group to another page while a member is hidden never leaves one group on two pages', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  const r = await page.evaluate(() => {
    app.state.layers.find(l => l.id === 'L2').visible = false; app.indexLayers();
    app.state.selectedElementIds = app.withGroups(['a']); app.refreshAppViewVisualWorkspace();
    app.moveSelectionToPage('p2');
    return app.state.elements.map(e => [e.id, e.pageId, e.groupId || null]);
  });
  const byId = Object.fromEntries(r.map(([id, p, g]) => [id, { p, g }]));
  expect(byId.a.p).toBe('p2'); expect(byId.b.p).toBe('p2'); expect(byId.c.p).toBe('p1');
  expect(byId.a.g).toBe(byId.b.g);
  expect(byId.c.g).toBeNull();   // a group of one is no group
});

test('16: find selects the whole group, and deleting one member leaves no group of one', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  await page.evaluate(() => app.focusCanvasItem('a'));
  expect((await page.evaluate(() => app.state.selectedElementIds)).sort()).toEqual(['a', 'b', 'c']);
  const left = await page.evaluate(() => {
    app.state.selectedElementIds = ['a', 'b']; app.executeTargetedActiveSelectionRemovalTask();
    return app.state.elements.map(e => [e.id, e.groupId || null]);
  });
  expect(left).toEqual([['c', null]]);
});

test('23: find on a shape on a locked layer says why nothing is selected', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  await page.evaluate(() => { app.state.layers.find(l => l.id === 'L2').locked = true; app.indexLayers(); app.focusCanvasItem('c'); });
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'locked layer' }).first()).toBeVisible();
});

test('17: the canvas menu closes on wheel zoom, and shortcuts do not run under it', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  const r = await page.evaluate(() => { const b = app.dom.svg.getBoundingClientRect(); return { x: b.left + 50, y: b.top + 300 }; });
  await page.mouse.click(r.x, r.y, { button: 'right' });
  expect(await menuOpen(page)).toBe(true);
  await page.mouse.wheel(0, 300);
  expect(await menuOpen(page)).toBe(false);
  await page.evaluate(() => { app.state.selectedElementIds = ['a', 'b']; app.reorderSelection('front'); app.openCanvasMenuForSelection(); });
  const before = await page.evaluate(() => app.undoStack.length);
  await page.keyboard.press(`${mod}+z`);
  expect(await page.evaluate(() => app.undoStack.length)).toBe(before);
});

test('7: a touch long-press opens the canvas menu; a short tap does not', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  const pt = await page.evaluate(() => { const r = app.dom.svg.querySelector('g[data-id="a"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const touch = (type, x, y) => page.evaluate(([type, x, y]) => {
    const target = type === 'pointerdown' ? document.elementFromPoint(x, y) : window;
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true }));
  }, [type, x, y]);
  await touch('pointerdown', pt.x, pt.y); await page.waitForTimeout(150); await touch('pointerup', pt.x, pt.y);
  await page.waitForTimeout(600);
  expect(await menuOpen(page)).toBe(false);
  await touch('pointerdown', pt.x, pt.y); await page.waitForTimeout(800);
  expect(await menuOpen(page)).toBe(true);
  await touch('pointerup', pt.x, pt.y);
  expect(await menuOpen(page)).toBe(true);
  expect((await page.evaluate(() => app.state.selectedElementIds)).sort()).toEqual(['a', 'b', 'c']);
});
