// Regression tests for the 1.26.1 core bug check (numbers refer to that list).
const { test } = require('@playwright/test');
const { openApp, expect } = require('./helpers');

const P = (id, name, x, y, extra = {}) => Object.assign({ id, type: 'process', name, x, y, width: 160, height: 80, secProps: {}, layerId: 'main', pageId: 'p1' }, extra);
const menuOpen = (page) => page.evaluate(() => document.getElementById('canvas-context-menu').classList.contains('show'));
const touch = (cdp, type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test('1: lifting the finger after a long press does not run the menu item that opened under it', async ({ page }) => {
    await openApp(page, { session: { projectTitle: 'x', activeUser: 'T', threats: [], flows: [],
      elements: [P('a', 'Alpha', 100, 100, { height: 400 }), P('b', 'Beta', 400, 100)] } });
    // Put the tall shape at the right edge, so the menu is pushed back under the finger.
    await page.evaluate(() => {
      const r = app.dom.svg.getBoundingClientRect(), g = app.dom.svg.querySelector('g[data-id="a"]').getBoundingClientRect();
      app.panX += (r.right - 60) - (g.left + g.width / 2); app.panY += (r.top + 240) - (g.top + g.height / 2);
      app.applySvgViewportTransformations();
    });
    // Find a point on the shape where the menu's Delete item opens right under the finger.
    const pt = await page.evaluate(() => {
      const x = Math.round(app.dom.svg.getBoundingClientRect().right - 10);
      for (let y = 120; y < 600; y += 2) {
        const t = document.elementFromPoint(x, y);
        if (!t || !t.closest('g[data-id="a"]')) continue;
        app.openCanvasMenuAt(t, x, y);
        const item = (document.elementFromPoint(x, y) || document.body).closest('[role=menuitem]');
        app.closeCanvasMenu();
        if (item && /^delete/i.test(item.textContent.trim())) return { x, y };
      }
      return null;
    });
    expect(pt).not.toBeNull();
    await page.evaluate(() => { app.state.selectedElementIds = []; app.refreshAppViewVisualWorkspace(); });
    const cdp = await page.context().newCDPSession(page);
    await touch(cdp, 'touchStart', [{ x: pt.x, y: pt.y }]);
    await page.waitForTimeout(900);
    expect(await menuOpen(page)).toBe(true);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => app.state.elements.map(e => e.id))).toEqual(['a', 'b']);
    expect(await menuOpen(page)).toBe(true);
  });

  test('22: a second finger landing during a long press closes its menu', async ({ page }) => {
    await openApp(page, { session: { projectTitle: 'x', activeUser: 'T', threats: [], flows: [], elements: [P('a', 'Alpha', 100, 100), P('b', 'Beta', 400, 100)] } });
    const pt = await page.evaluate(() => { const r = app.dom.svg.querySelector('g[data-id="a"]').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
    const cdp = await page.context().newCDPSession(page);
    await touch(cdp, 'touchStart', [{ x: pt.x, y: pt.y, id: 1 }]);
    await page.waitForTimeout(800);
    expect(await menuOpen(page)).toBe(true);
    await touch(cdp, 'touchStart', [{ x: pt.x, y: pt.y, id: 1 }, { x: pt.x - 150, y: pt.y - 40, id: 2 }]);
    for (let i = 1; i <= 5; i++) {
      await touch(cdp, 'touchMove', [{ x: pt.x, y: pt.y, id: 1 }, { x: pt.x - 150 - i * 20, y: pt.y - 40, id: 2 }]);
      await page.waitForTimeout(30);
    }
    expect(await menuOpen(page)).toBe(false);
    await touch(cdp, 'touchEnd', []);
  });
});

test('11: after a stored model crashes the first render, undo never brings it back', async ({ page }) => {
  // Make the first render of the stored model throw, the way a model that breaks rendering would.
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const proto = ThreatModelingApp.prototype, orig = proto.refreshAppViewVisualWorkspace;
      let thrown = false;
      proto.refreshAppViewVisualWorkspace = function (...args) {
        if (!thrown && this.state && this.state.projectTitle === 'CRASH') { thrown = true; throw new Error('render crash'); }
        return orig.apply(this, args);
      };
    });
  });
  await openApp(page, { session: { projectTitle: 'CRASH', activeUser: 'T', threats: [], flows: [], elements: [P('a', 'Alpha', 100, 100)] } });
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'Download old data' })).toBeVisible();
  expect(await page.evaluate(() => app.state.projectTitle)).not.toBe('CRASH');
  await page.evaluate(() => app.instantiateNewCanvasElementNode('process', 300, 300));
  expect(await page.evaluate(() => app.state.elements.length)).toBe(1);
  await page.evaluate(() => app.undo());
  const r = await page.evaluate(() => ({ title: app.state.projectTitle, n: app.state.elements.length, undo: app.undoStack.length }));
  expect(r.title).not.toBe('CRASH');
  expect(r.n).toBe(0);
  expect(r.undo).toBe(0);
});

test('23: a stored swimlane model that is not laid out yet starts with nothing to undo', async ({ page }) => {
  await openApp(page, { session: { projectTitle: 'x', activeUser: 'T', pages: [{ id: 'p1', name: 'One', offset: 0 }], activePageId: 'p1', threats: [], flows: [],
    elements: [{ id: 'l', type: 'swimlane', name: 'Lane', x: 0, y: 0, columns: ['A', 'B'], rows: ['R', 'S'], pageId: 'p1' },
      P('n2', 'N2', 400, 300, { width: 120, height: 60 }), P('n3', 'N3', 30, 90, { width: 300, height: 260 })] } });
  const r = await page.evaluate(() => {
    const matches = app.undoBaseline === app.serializeModel();
    app.undo();
    return { matches, undo: app.undoStack.length, redo: app.redoStack.length };
  });
  expect(r).toEqual({ matches: true, undo: 0, redo: 0 });
  await expect(page.locator('#btn-redo')).toBeDisabled();
});

test('24: grouping never leaves a group of one behind on a hidden layer', async ({ page }) => {
  await openApp(page, { session: { projectTitle: 'x', activeUser: 'T', threats: [], flows: [],
    layers: [{ id: 'main', name: 'Main', visible: true, locked: false }, { id: 'L2', name: 'Two', visible: false, locked: false }],
    pages: [{ id: 'p1', name: 'One', offset: 0 }], activePageId: 'p1',
    elements: [P('a', 'Alpha', 100, 100, { groupId: 'g-x' }), P('b', 'Beta', 400, 100), P('c', 'Gamma', 100, 400, { groupId: 'g-x', layerId: 'L2' })] } });
  const r = await page.evaluate(() => {
    app.state.selectedElementIds = app.withGroups(['a', 'b']); app.refreshAppViewVisualWorkspace();
    const selected = [...app.state.selectedElementIds].sort();
    app.groupSelection();
    return { selected, groups: Object.fromEntries(app.state.elements.map(e => [e.id, e.groupId || null])) };
  });
  expect(r.selected).toEqual(['a', 'b']);
  expect(r.groups.a).toBeTruthy();
  expect(r.groups.a).toBe(r.groups.b);
  expect(r.groups.c).toBeNull();
});

test('25: layer flags written as strings ("true"/"false") are read as what they say', async ({ page }) => {
  await openApp(page, { session: { projectTitle: 'x', activeUser: 'T', threats: [], flows: [], elements: [],
    layers: [{ id: 'main', name: 'Main' }, { id: 'L2', name: 'Two', visible: 'false', locked: 'true' }, { id: 'L3', name: 'Three', visible: 'true', locked: 'false' }] } });
  const layers = await page.evaluate(() => app.state.layers.map(l => [l.id, l.visible, l.locked]));
  expect(layers).toEqual([['main', true, false], ['L2', false, true], ['L3', true, false]]);
});
