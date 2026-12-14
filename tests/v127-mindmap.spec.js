// 1.27.0: mind map shapes (mm_*), a "Mind map" sub-group under Architecture & Process Diagrams.
// Diagram notation like UML, BPMN and ERD: drawn by the flowchart renderer, no threats, no suggestions.
const { test } = require('@playwright/test');
const { expect, openApp, demoSession, importJson, downloadText, trackPageErrors, openSettingsTab } = require('./helpers');

const TYPES = ['mm_central', 'mm_main', 'mm_subtopic', 'mm_floating', 'mm_note', 'mm_summary', 'mm_boundary'];
const palId = (t) => `#pal-dg-${t.replace(/_/g, '-')}`;
// The parts that make each outline recognisable (data-dg-part on the drawn elements).
const PARTS = {
  mm_central: ['ellipse'], mm_main: ['box'], mm_subtopic: ['pill'], mm_floating: ['box'],
  mm_note: ['page', 'fold'], mm_summary: ['brace'], mm_boundary: ['cloud'],
};

async function setup(page, elements = [], flows = []) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openApp(page, { session: demoSession((s) => { s.elements = elements; s.flows = flows; s.threats = []; s.mitigations = []; }) });
}
const shape = (type, i, extra = {}) => ({ id: `s-${type}`, type, name: `Name${i}`, x: 100 + (i % 4) * 300, y: 100 + Math.floor(i / 4) * 320, ...extra });
async function oneOfEach(page, extra = {}) {
  const defs = await page.evaluate(() => JSON.parse(JSON.stringify(DIAGRAM_SHAPES)));
  return TYPES.map((t, i) => shape(t, i, { width: defs[t].w, height: defs[t].h, ...(extra[t] || {}) }));
}
const openSection = async (page) => {
  const btn = page.locator('#headingOtherDiagrams button');
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
  await expect(page.locator('#collapseOtherDiagrams')).toHaveClass(/show/);
};

test('the Mind map sub-group follows Entity-relationship and is listed in PALETTE_GROUPS, the View menu and view profiles', async ({ page }) => {
  await setup(page);
  const order = await page.locator('#palette-diagrams-body > .palette-subgroup').evaluateAll((n) => n.map((x) => x.dataset.paletteGroup));
  expect(order).toEqual(['c4', 'uml', 'bpmn', 'erd', 'mindmap']);
  await expect(page.locator('#palette-mindmap')).toHaveAttribute('role', 'group');
  await expect(page.locator('#palette-mindmap')).toHaveAttribute('aria-label', 'Mind map');
  const groups = await page.evaluate(() => PALETTE_GROUPS.map((g) => g[0]));
  expect(groups.indexOf('mindmap')).toBe(groups.indexOf('erd') + 1);
  expect(await page.evaluate(() => PALETTE_GROUPS.find((g) => g[0] === 'mindmap'))).toEqual(['mindmap', 'Mind map']);
  await expect(page.locator('#btn-menu-palette-mindmap')).toHaveCount(1);
  await expect(page.locator('#btn-menu-palette-mindmap')).toContainText('Mind map');
  // A view profile can hide it, and the switch hides the sub-group.
  await openSettingsTab(page, 'profiles');
  const box = page.locator('#settings-palette-groups input[data-palette-group="mindmap"]');
  await box.uncheck();
  expect(await page.locator('#palette-mindmap').evaluate((n) => n.classList.contains('d-none'))).toBe(true);
  expect(await page.evaluate(() => normalizeViewProfiles({ profiles: [{ id: 'x', name: 'X', hidden: { palette: ['mindmap'] } }] })[0].hidden.palette)).toEqual(['mindmap']);
  await box.check();
  expect(await page.locator('#palette-mindmap').evaluate((n) => n.classList.contains('d-none'))).toBe(false);
});

test('each palette item has a preview and a description, and adds its type with its default size and colours', async ({ page }) => {
  const errors = trackPageErrors(page);
  await setup(page);
  await openSection(page);
  await expect(page.locator('#palette-mindmap .palette-item')).toHaveCount(TYPES.length);
  for (const t of TYPES) {
    const item = page.locator(`#palette-mindmap ${palId(t)}`);
    await expect(item).toHaveAttribute('data-type', t);
    await expect(item.locator(`svg [data-dg-shape="${t}"]`)).toHaveCount(1);
    const d = await page.evaluate((t) => DIAGRAM_SHAPES[t], t);
    expect(d.group).toBe('mindmap');
    expect(d.library).toBeUndefined();
    expect(d.desc.length).toBeGreaterThan(20);
    await expect(page.locator(`${palId(t)} + .palette-popover-panel`)).toContainText(d.desc);
    await item.scrollIntoViewIfNeeded();
    await item.click();
    const n = await page.evaluate((t) => { const e = app.state.elements.filter((x) => x.type === t).pop(); return e && JSON.parse(JSON.stringify(e)); }, t);
    expect(n, t).toMatchObject({ type: t, name: d.name, width: d.w, height: d.h, fcFillColor: d.fill, fcStrokeColor: d.stroke });
    await expect(page.locator(`#layers-nodes-group [data-id="${n.id}"] [data-dg-shape="${t}"]`)).toHaveCount(1);
    expect(await page.evaluate((t) => isFcLikeType(t), t)).toBe(true);
  }
  expect(errors).toEqual([]);
});

for (const theme of ['light', 'dark']) {
  test(`each mind map shape draws its outline and its name on a ${theme} canvas`, async ({ page }) => {
    const errors = trackPageErrors(page);
    await setup(page);
    const els = await oneOfEach(page);
    await page.evaluate(([els, theme]) => {
      app.state.elements = els; if (app.canvasTheme !== theme) app.toggleCanvasTheme(); app.refreshAppViewVisualWorkspace();
    }, [els, theme]);
    for (const [i, t] of TYPES.entries()) {
      const g = page.locator(`#layers-nodes-group [data-id="s-${t}"] [data-dg-shape="${t}"]`);
      await expect(g, t).toHaveCount(1);
      const parts = await g.evaluate((n) => [...n.querySelectorAll('[data-dg-part]')].map((p) => p.dataset.dgPart));
      for (const p of PARTS[t]) expect(parts, `${t} ${p}`).toContain(p);
      await expect(page.locator(`[data-id="s-${t}"] text`, { hasText: `Name${i}` }), t).toHaveCount(1);
    }
    // The central topic is bold and larger than a subtopic; the floating topic is dashed; the brace is a line, the cloud has bumps.
    const font = (t) => page.locator(`[data-id="s-${t}"] text[data-dg-text]`).first().evaluate((n) => [parseFloat(n.getAttribute('font-size')), n.getAttribute('font-weight')]);
    const [cSize, cWeight] = await font('mm_central'), [sSize] = await font('mm_subtopic');
    expect(cSize).toBeGreaterThan(sSize);
    expect(cWeight).toBe('700');
    expect(await page.locator('[data-id="s-mm_floating"] [data-dg-part="box"]').getAttribute('stroke-dasharray')).toBeTruthy();
    expect(await page.locator('[data-id="s-mm_summary"] [data-dg-part="brace"]').getAttribute('fill')).toBe('none');
    const cloud = await page.locator('[data-id="s-mm_boundary"] [data-dg-part="cloud"]').getAttribute('d');
    expect((cloud.match(/A/g) || []).length).toBeGreaterThan(8);
    // Readable names: dark text on pale fills, light on dark fills; the summary label beside the brace follows the canvas.
    const lum = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return 0.299 * r + 0.587 * g + 0.114 * b; };
    const fillOf = (sel) => page.locator(sel).first().evaluate((n) => getComputedStyle(n).fill);
    expect(lum(await fillOf('[data-id="s-mm_central"] text[data-dg-text]'))).toBeGreaterThan(150);   // white on the indigo centre
    expect(lum(await fillOf('[data-id="s-mm_subtopic"] text[data-dg-text]'))).toBeLessThan(100);
    const outside = lum(await fillOf('[data-id="s-mm_summary"] text[data-dg-text="outside"]'));
    if (theme === 'dark') expect(outside).toBeGreaterThan(150); else expect(outside).toBeLessThan(100);
    expect(errors).toEqual([]);
  });
}

test('the summary bracket and the boundary cloud stretch with their size; fill and stroke are editable', async ({ page }) => {
  await setup(page, [shape('mm_summary', 0, { width: 40, height: 140 }), shape('mm_boundary', 1, { width: 420, height: 280 })]);
  const bbox = (t) => page.locator(`[data-id="s-${t}"] [data-dg-part]`).first().evaluate((n) => { const b = n.getBBox(); return [b.width, b.height]; });
  const [, h1] = await bbox('mm_summary');
  const [w2] = await bbox('mm_boundary');
  await page.evaluate(() => {
    const [a, b] = app.state.elements; a.height = 300; b.width = 800;
    a.fcStrokeColor = '#dc2626'; b.fcFillColor = '#fee2e2';
    app.refreshAppViewVisualWorkspace();
  });
  const [, h1b] = await bbox('mm_summary');
  const [w2b] = await bbox('mm_boundary');
  expect(h1b).toBeGreaterThan(h1 * 1.8);
  expect(w2b).toBeGreaterThan(w2 * 1.7);
  await expect(page.locator('[data-id="s-mm_summary"] [data-dg-part="brace"]')).toHaveAttribute('stroke', '#dc2626');
  await expect(page.locator('[data-id="s-mm_boundary"] [data-dg-part="cloud"]')).toHaveAttribute('fill', '#fee2e2');
  // The Properties panel offers the fill and stroke colours like the other diagram shapes.
  await page.evaluate(() => app.handleElementSelectionEvent('s-mm_boundary'));
  await expect(page.locator('#props-fc-fill-grid')).toBeVisible();
});

test('the boundary cloud sits behind other shapes, whatever the model order, and carries the shapes inside it', async ({ page }) => {
  await setup(page, [
    shape('mm_main', 0, { x: 200, y: 200, width: 170, height: 60 }),
    shape('mm_boundary', 1, { x: 100, y: 100, width: 420, height: 280 }),
    shape('mm_subtopic', 2, { x: 900, y: 600, width: 140, height: 40 }),
  ]);
  const order = () => page.locator('#layers-nodes-group > g[data-id]').evaluateAll((n) => n.map((x) => x.dataset.id));
  expect((await order()).indexOf('s-mm_boundary')).toBe(0);
  // Bring the cloud to the front: it still draws behind the topic.
  await page.evaluate(() => { app.state.selectedElementIds = ['s-mm_boundary']; app.reorderSelection('front'); });
  expect((await order()).indexOf('s-mm_boundary')).toBe(0);
  // Clicking the topic inside the cloud selects the topic, not the cloud.
  const b = await page.locator('[data-id="s-mm_main"] [data-dg-part="box"]').boundingBox();
  await page.mouse.click(b.x + 10, b.y + b.height / 2);
  expect(await page.evaluate(() => app.state.selectedElementIds)).toEqual(['s-mm_main']);
  // Dragging the cloud by its edge moves the topic inside it, but not the one outside.
  await page.evaluate(() => app.handleElementSelectionEvent('s-mm_boundary'));
  const c = await page.locator('[data-id="s-mm_boundary"] [data-dg-part="cloud"]').boundingBox();
  await page.mouse.move(c.x + c.width - 40, c.y + c.height - 40);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width + 60, c.y + c.height + 10, { steps: 8 });
  await page.mouse.up();
  const pos = await page.evaluate(() => Object.fromEntries(app.state.elements.map((e) => [e.id, [e.x, e.y]])));
  expect(pos['s-mm_boundary'][0]).toBeGreaterThan(150);
  expect(pos['s-mm_main'][0] - 200).toBeCloseTo(pos['s-mm_boundary'][0] - 100, 0);
  expect(pos['s-mm_subtopic']).toEqual([900, 600]);
});

test('mind map shapes are diagram notation: no threats, no suggestions, own group in the Type dropdown', async ({ page }) => {
  await setup(page);
  const els = await oneOfEach(page);
  await page.evaluate((els) => { app.state.elements = els; app.refreshAppViewVisualWorkspace(); }, els);
  expect(await page.evaluate(() => app.modelComponents().length)).toBe(0);
  expect(await page.evaluate((ts) => ts.filter((t) => MODEL_COMPONENT_TYPES.has(t) || !isDiagramNotation(t)), TYPES)).toEqual([]);
  await page.click('#tab-suggest-trigger');
  await page.evaluate(() => app.handleElementSelectionEvent('s-mm_central'));
  await expect(page.locator('#suggest-view-empty')).toBeVisible();
  expect(await page.locator('#box-props-threats').evaluate((n) => n.classList.contains('d-none'))).toBe(true);
  await page.click('#tab-props-trigger');
  const groups = await page.locator('#props-node-type optgroup').evaluateAll((g) => g.map((x) => x.label));
  expect(groups[groups.length - 1]).toBe('Mind map');
  await page.locator('#props-node-type').selectOption('mm_main');
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 's-mm_central').type)).toBe('mm_main');
});

test('a flow can be drawn from a central topic to a main topic with the anchor drag', async ({ page }) => {
  await setup(page, [shape('mm_central', 0, { x: 100, y: 300, width: 220, height: 110 }), shape('mm_main', 1, { x: 600, y: 320, width: 170, height: 60 })]);
  await page.locator('#layers-nodes-group [data-id="s-mm_central"]').first().hover();
  const a = await page.locator('#layers-nodes-group [data-id="s-mm_central"] [data-anchor-id="right"]').boundingBox();
  const b = await page.locator('#layers-nodes-group [data-id="s-mm_main"] [data-dg-part="box"]').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => app.state.flows.map((x) => [x.sourceId, x.targetId]))).toEqual([['s-mm_central', 's-mm_main']]);
  await expect(page.locator('#layers-flows-paths-group [data-flow-id] path.flow-line')).toHaveCount(1);
});

test('mind map shapes survive save, reload, JSON export and import', async ({ page }) => {
  await setup(page);
  const els = await oneOfEach(page, { mm_main: { fcFillColor: '#7c3aed', fcStrokeColor: '#4c1d95' }, mm_summary: { height: 220 } });
  await page.evaluate((els) => { app.state.elements = els; app.saveSessionToLocalStorage(); }, els);
  await page.reload(); await page.waitForFunction(() => window.app && window.app.state);
  const pick = () => page.evaluate(() => app.state.elements.map((e) => [e.id, e.type, e.name, e.width, e.height, e.fcFillColor || null, e.fcStrokeColor || null]));
  const before = await pick();
  expect(before.map((r) => r[1])).toEqual(TYPES);
  expect(before.find((r) => r[1] === 'mm_main').slice(5)).toEqual(['#7c3aed', '#4c1d95']);
  expect(before.find((r) => r[1] === 'mm_summary')[4]).toBe(220);
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  await setup(page);
  await importJson(page, JSON.stringify(json));
  expect(await pick()).toEqual(before);
  for (const t of TYPES) await expect(page.locator(`#layers-nodes-group [data-dg-shape="${t}"]`), t).toHaveCount(1);
});

test('PNG export draws every mind map shape; print keeps them on the page', async ({ page }) => {
  await setup(page);
  const els = await oneOfEach(page);
  await page.evaluate((els) => { app.state.elements = els; app.refreshAppViewVisualWorkspace(); }, els);
  await page.evaluate(() => {
    window.__svgOut = [];
    const orig = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (n) { const s = orig.call(this, n); window.__svgOut.push(s); return s; };
  });
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-canvas-save-png')]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const svg = await page.evaluate(() => window.__svgOut.find((s) => s.includes('canvas-transform-group')) || '');
  for (const t of TYPES) expect(svg, t).toContain(`data-dg-shape="${t}"`);
  await page.emulateMedia({ media: 'print' });
  for (const t of TYPES) await expect(page.locator(`#layers-nodes-group [data-dg-shape="${t}"]`).first(), t).toBeVisible();
});

test('Mermaid export and the Markdown report: topics are nodes, the cloud and bracket are left out, no mind map shape is a component', async ({ page }) => {
  const els = (await (async () => TYPES.map((t, i) => shape(t, i, { width: 160, height: 80, name: `Topic ${i}` })))());
  await setup(page, els, [{ id: 'f1', name: '', sourceId: 's-mm_central', targetId: 's-mm_main', points: [], secProps: {} }]);
  const mmd = await downloadText(page, '#btn-export-mermaid');
  const node = (name) => (mmd.split('\n').find((l) => l.includes(`"${name}"`)) || '').trim();
  expect(node('Topic 0')).toMatch(/^n\d+\(\("Topic 0"\)\)$/);   // central topic: a circle
  expect(node('Topic 1')).toMatch(/^n\d+\("Topic 1"\)$/);       // main topic: a rounded box
  expect(node('Topic 2')).toMatch(/^n\d+\(\["Topic 2"\]\)$/);   // subtopic: a stadium (pill)
  expect(node('Topic 3')).toMatch(/^n\d+\("Topic 3"\)$/);
  expect(node('Topic 4')).toMatch(/^n\d+>"Topic 4"\]$/);         // note: a flag
  expect(mmd).not.toContain('Topic 5');
  expect(mmd).not.toContain('Topic 6');
  expect(mmd).toMatch(/n\d+ --> n\d+/);
  const md = await downloadText(page, '#btn-export-markdown');
  expect(md).toContain('```mermaid');
  expect(md).toContain('(("Topic 0"))');
  const components = (md.split('## Components')[1] || '').split('\n## ')[0];
  expect(components).not.toMatch(/Topic \d/);
  expect(components).not.toMatch(/mm /);
});

test('the legend names mind map shapes; hostile names are drawn as text', async ({ page }) => {
  const errors = trackPageErrors(page);
  await setup(page, [shape('mm_central', 0, { width: 220, height: 110, name: '<img src=x onerror="window.__xss=1">' })]);
  expect(await page.evaluate(() => app.legendTypeLabel('mm_central'))).toBe('Mind map central topic');
  await expect(page.locator('[data-id="s-mm_central"] img')).toHaveCount(0);
  await expect(page.locator('[data-id="s-mm_central"] text', { hasText: '<img' })).toHaveCount(1);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('the Help guide describes the mind map shapes with their palette thumbnails', async ({ page }) => {
  await setup(page);
  const row = page.locator('#help-palette-diagrams tr', { hasText: 'Mind map' });
  await expect(row).toHaveCount(1);
  for (const t of TYPES) await expect(row.locator(`[data-help-thumb="${palId(t).slice(1)}"]`), t).toHaveCount(1);
});

test('at 375 px the Mind map sub-group fits without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openApp(page, { session: demoSession((s) => { s.elements = []; s.flows = []; s.threats = []; }) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const r = await page.locator('#palette-mindmap').evaluate((n) => {
    const items = [...n.querySelectorAll('.palette-item')];
    return items.length && items.every((i) => i.scrollWidth <= i.clientWidth + 1);
  });
  expect(r).toBe(true);
});

test('a huge boundary cloud from a stored model draws a bounded outline at once', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const t0 = Date.now();
  await openApp(page, { session: demoSession((s) => { s.elements = [{ id: 'big', type: 'mm_boundary', name: 'Huge', x: 0, y: 0, width: 1e9, height: 1e9 }]; s.flows = []; s.threats = []; s.mitigations = []; }) });
  const d = await page.locator('[data-id="big"] [data-dg-part="cloud"], #node-big [data-dg-part="cloud"]').first().getAttribute('d');
  expect(Date.now() - t0).toBeLessThan(10000);
  expect((d.match(/A/g) || []).length).toBeLessThanOrEqual(400);
});

// Review fixes: a boundary cloud listed after the topics it surrounds must not win their hit tests.
const toClient = (page, x, y) => page.evaluate(([x, y]) => {
  const a = window.app, r = a.dom.svg.getBoundingClientRect();
  return { x: r.left + a.panX + x * a.zoomScale, y: r.top + a.panY + y * a.zoomScale };
}, [x, y]);
const cloudAfterTopics = (page) => setup(page, [
  shape('mm_central', 0, { x: 100, y: 300, width: 220, height: 110 }),
  shape('mm_main', 1, { x: 700, y: 320, width: 170, height: 60 }),
  shape('mm_subtopic', 2, { x: 700, y: 500, width: 140, height: 40 }),
  shape('mm_boundary', 3, { x: 600, y: 250, width: 400, height: 360 }),   // added last: after the topics in model order
], [{ id: 'F', name: 'f', sourceId: 's-mm_central', targetId: 's-mm_main', sourceAnchor: 'right', targetAnchor: 'left' }]);

test('a new connector dropped on a topic inside a boundary cloud attaches to the topic, not the cloud', async ({ page }) => {
  await cloudAfterTopics(page);
  await page.evaluate(() => { const a = window.app; a.state.flows = []; a.refreshAppViewVisualWorkspace(); a.isDrawingPhantomWire = true; a.phantomWireSourceId = 's-mm_central'; a.phantomWireSourceAnchor = 'right'; a.phantomWirePress = null; });
  const p = await toClient(page, 770, 520);   // inside the subtopic, inside the cloud
  await page.mouse.move(p.x, p.y); await page.mouse.up();
  expect(await page.evaluate(() => app.state.flows.map((f) => [f.sourceId, f.targetId]))).toEqual([['s-mm_central', 's-mm_subtopic']]);
  // Only the cloud under the pointer: the cloud is still a valid target.
  await page.evaluate(() => { const a = window.app; a.isDrawingPhantomWire = true; a.phantomWireSourceId = 's-mm_central'; a.phantomWireSourceAnchor = 'right'; a.phantomWirePress = null; });
  const q = await toClient(page, 940, 430);
  await page.mouse.move(q.x, q.y); await page.mouse.up();
  expect(await page.evaluate(() => app.state.flows.map((f) => f.targetId))).toEqual(['s-mm_subtopic', 's-mm_boundary']);
});

test('dragging a flow end onto a topic inside a boundary cloud reconnects it to the topic, not the cloud', async ({ page }) => {
  await cloudAfterTopics(page);
  const s = await toClient(page, 1200, 150);   // empty canvas: hold the button down as a real drag does
  await page.mouse.move(s.x, s.y); await page.mouse.down();
  await page.evaluate(() => { const a = window.app; a.isBoxSelecting = false; a.activeFlowDragMode = 'flow_target'; a.activeFlowDragId = 'F'; a.flowDragInitialState = { sourceId: 's-mm_central', sourceAnchor: 'right', targetId: 's-mm_main', targetAnchor: 'left' }; });
  const p = await toClient(page, 770, 520);
  await page.mouse.move(p.x - 20, p.y); await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.up();
  expect(await page.evaluate(() => app.state.flows[0].targetId)).toBe('s-mm_subtopic');
});

test('arrow keys and align move a boundary cloud together with the shapes inside it', async ({ page }) => {
  await setup(page, [
    shape('mm_main', 0, { x: 200, y: 200, width: 170, height: 60 }),
    shape('mm_subtopic', 1, { x: 220, y: 300, width: 140, height: 40, locked: true }),
    shape('mm_boundary', 2, { x: 100, y: 100, width: 420, height: 280 }),
    shape('mm_note', 3, { x: 900, y: 600, width: 150, height: 110 }),
  ]);
  const pos = () => page.evaluate(() => Object.fromEntries(app.state.elements.map((e) => [e.id, [e.x, e.y]])));
  await page.evaluate(() => app.handleElementSelectionEvent('s-mm_boundary'));
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const before = await pos();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const after = await pos();
  const dx = after['s-mm_boundary'][0] - before['s-mm_boundary'][0], dy = after['s-mm_boundary'][1] - before['s-mm_boundary'][1];
  expect(dx).toBeGreaterThan(0); expect(dy).toBeGreaterThan(0);
  expect(after['s-mm_main']).toEqual([before['s-mm_main'][0] + dx, before['s-mm_main'][1] + dy]);
  expect(after['s-mm_subtopic']).toEqual(before['s-mm_subtopic']);   // locked shapes stay put
  expect(after['s-mm_note']).toEqual(before['s-mm_note']);
  // Align right: the cloud moves to the note's right edge and takes the topic with it.
  await page.evaluate(() => { app.state.selectedElementIds = ['s-mm_boundary', 's-mm_note']; app.alignSelection('right'); });
  const aligned = await pos();
  const adx = aligned['s-mm_boundary'][0] - after['s-mm_boundary'][0];
  expect(adx).not.toBe(0);
  expect(aligned['s-mm_main']).toEqual([after['s-mm_main'][0] + adx, after['s-mm_main'][1]]);
  expect(aligned['s-mm_subtopic']).toEqual(before['s-mm_subtopic']);
});

test('the summary bracket\'s label beside it counts toward the drawing bounds (export, fit, minimap)', async ({ page }) => {
  await setup(page, [
    shape('mm_main', 0, { x: 100, y: 100, width: 170, height: 60 }),
    shape('mm_summary', 1, { x: 400, y: 80, width: 40, height: 140, name: 'A long summary label that wraps' }),
  ]);
  const bb = await page.evaluate(() => app.getIsometricBoundingBox());
  // The label starts at x + w + 8 and the longest of its lines is about 160 px at 12 px.
  expect(bb.maxX).toBeGreaterThanOrEqual(400 + 40 + 8 + 120);
  const label = await page.locator('[data-id="s-mm_summary"] text').evaluateAll((ts) => Math.max(...ts.map((t) => t.getBBox().x + t.getBBox().width)));
  expect(bb.maxX).toBeGreaterThanOrEqual(400 + label);
  // Without a name, nothing is added.
  await page.evaluate(() => { app.state.elements[1].name = ''; });
  expect(await page.evaluate(() => app.getIsometricBoundingBox().maxX)).toBe(440);
});
