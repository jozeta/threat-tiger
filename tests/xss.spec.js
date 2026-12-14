// TEST-003 (SEC-001, SEC-002): payloads in every user-controlled field must never execute.
// Each payload only pushes a marker into window.__xss — nothing leaves the page.
const { test } = require('@playwright/test');
const { expect, openApp, demoSession, importJson, trackPageErrors } = require('./helpers');

const P = (tag) => [
  `<img src=x onerror="__xss.push('${tag}')">`,
  `"><svg onload="__xss.push('${tag}')">`,
  `x' onmouseover='__xss.push("${tag}")`,
];

function poisonedModel() {
  return demoSession((s) => {
    const byType = (t) => s.elements.find((e) => e.type === t);
    s.projectTitle = P('projectTitle')[0];
    s.scopeDefinition = P('scope')[0];
    s.participants = 'Alice, ' + P('participants')[0];
    s.activeUser = P('operator')[1];
    s.activityLog.unshift({ timestamp: P('ts')[0], operator: P('logop')[0], type: P('logtype')[0], message: P('logmsg')[0] });
    byType('process').name = P('process')[0];
    byType('process').notes = P('notes')[0];
    byType('datastore').name = P('datastore')[1];
    byType('interactor').name = P('interactor')[0];
    if (byType('infrastructure')) {
      byType('infrastructure').name = P('infra')[0];
      byType('infrastructure').icon = `bi-server" onmouseover="__xss.push('icon')`;
      byType('infrastructure').iconColor = `red;" onmouseover="__xss.push('color')`;
    }
    if (byType('textbox')) byType('textbox').content = P('textbox')[0];
    if (byType('headline')) byType('headline').name = P('headline')[0];
    if (byType('boundary')) byType('boundary').name = P('boundary')[0];
    if (byType('boundary_line')) byType('boundary_line').name = P('bline')[0];
    if (byType('step_activity')) byType('step_activity').name = P('step')[0];
    s.flows[0].name = P('flow')[0];
    s.flows[0].ports = P('ports')[0];
    s.threats[0].title = P('threatTitle')[0];
    s.threats[0].category = P('threatCat')[0];
    s.threats[0].status = P('threatStatus')[0];
    s.threats[0].desc = P('threatDesc')[0];
    s.threats[0].id = P('threatId')[0];
    s.elements.push({ id: 'el-img', type: 'custom_image', name: P('imgname')[0], x: 0, y: 0, width: 80, height: 80, imageUrl: 'javascript:__xss.push("imageUrl")' });
    s.layers = [{ id: 'main', name: 'Main' }, { id: 'evil', name: P('layer')[0] }];
    s.pages = [{ id: 'p1', name: P('page')[0], offset: 0 }, { id: 'p2', name: P('page2')[1], offset: 100000 }];
    s.elements.push({ id: 'el-layer', type: 'process', name: 'On evil layer', x: 3000, y: 0, width: 240, height: 80, secProps: {}, layerId: 'evil' });
    s.elements.push({ id: 'el-stencil', type: 'process', name: 'Stencil', x: 3400, y: 0, width: 240, height: 80, secProps: {}, stencil: P('stencil')[1], stencilIcon: `data:image/svg+xml;base64," onerror="__xss.push('stencilIcon')`, stencilTags: [P('tag')[0]] });
    s.elements.push({ id: 'el-swim', type: 'swimlane', name: P('swim')[0], x: 2000, y: 2000, width: 700, height: 500, columns: [P('col')[0], 'b'], rows: [P('row')[0], 'd'] });
    // Attack paths & trees: shape names, the ATT&CK tactic and technique of a step, the outcome of a condition.
    s.elements.push({ id: 'el-at-step', type: 'at_step', name: P('atStep')[0], x: 4000, y: 0, width: 180, height: 80, atTactic: P('atTactic')[1], atTechnique: P('atTech')[0] });
    s.elements.push({ id: 'el-at-cond', type: 'at_condition', name: P('atCond')[1], x: 4300, y: 0, width: 180, height: 70, atOutcome: P('atOutcome')[0] });
    s.elements.push({ id: 'el-at-goal', type: 'at_goal', name: P('atGoal')[2], x: 4600, y: 0, width: 200, height: 80 });
    // Table and lane containers: cell text, titles, lane names and themes.
    s.elements.push({ id: 'el-table', type: 'table', name: P('tableTitle')[0], x: 4000, y: 0, width: 300, height: 120, headerRow: true, theme: P('tableTheme')[1], cells: [[P('cell')[0], P('cell2')[1]], [P('cell3')[2], 'x']] });
    s.elements.push({ id: 'el-pool', type: 'pool', name: P('pool')[0], x: 4000, y: 400, width: 600, height: 300, lanes: [P('lane')[0], P('lane2')[1]], theme: P('poolTheme')[2] });
    s.elements.push({ id: 'el-phases', type: 'phases', name: P('phases')[1], x: 4000, y: 800, width: 600, height: 300, lanes: [P('phase')[0]] });
    s.elements.push({ id: 'el-frame', type: 'group_frame', name: P('frame')[0], x: 4800, y: 0, width: 300, height: 200 });
    // 1.16.0: title block fields and review mode (the block is shown by exerciseUi).
    s.diagramInfo = { level: P('level')[0], version: P('version')[0], status: P('status')[1], author: P('author')[0], date: P('date')[0] };
    s.reviewMode = true;
    // Title block & legend settings: the legend title and per-item labels (drawn free-floating on the canvas).
    s.legend = { showTitleBlock: true, showLegend: true, title: P('legendTitle')[0], columns: 1, position: 'free', x: 0, y: 0, locked: false,
      items: { 'type:process': { show: true, label: P('legendLabel')[1] }, flow: { show: true, label: P('legendFlow')[2] }, [P('legendKey')[0]]: { show: false, label: 'x' } } };
    // Diagram shapes (C4, UML class, ERD, BPMN): name and every multi-line text field.
    s.elements.push({ id: 'el-c4', type: 'c4_container', name: P('c4name')[0], x: 4000, y: 0, width: 200, height: 120, c4Technology: P('c4tech')[1], c4Description: P('c4desc')[0] });
    s.elements.push({ id: 'el-cls', type: 'uml_class', name: P('clsname')[2], x: 4300, y: 0, width: 200, height: 160, umlAttributes: `${P('attr')[0]}\n${P('attr2')[1]}`, umlOperations: P('op')[2] });
    s.elements.push({ id: 'el-erd', type: 'erd_entity', name: P('erdname')[0], x: 4600, y: 0, width: 200, height: 120, erdRows: `PK ${P('pk')[0]}\nFK ${P('fk')[1]}\n${P('row')[2]}` });
    s.elements.push({ id: 'el-bpmn', type: 'bpmn_gateway_exclusive', name: P('gw')[1], x: 4900, y: 0, width: 60, height: 60 });
    // Live status: source names and fields, the check's key, rule values and labels.
    s.statusSources = [{ id: 'src-p', name: P('liveSrc')[0], kind: 'json', url: 'https://status.example.test/s.json', keyField: P('liveKf')[1], valueField: P('liveVf')[2], path: P('livePath')[0] }];
    byType('process').liveStatus = { enabled: true, check: { kind: 'source', sourceId: 'src-p', key: P('liveKey')[1] }, rules: [{ when: 'eq', value: P('liveVal')[0], label: P('liveLabel')[1], icon: P('liveIcon')[0], fill: P('liveFill')[2] }] };
    s.flows[0].liveStatus = { enabled: true, check: { kind: 'http', key: P('liveUrl')[0] }, rules: [{ when: 'else', label: P('liveFlowLabel')[0] }] };
  });
}

async function exerciseUi(page) {
  // Touch every view that renders user data.
  await page.evaluate(async () => {
    const ids = app.state.elements.map((e) => e.id).concat(app.state.flows.map((f) => '__flow:' + f.id));
    for (const id of ids) {
      if (id.startsWith('__flow:')) { app.state.selectedElementIds = []; app.state.selectedFlowId = id.slice(7); }
      else { app.state.selectedElementIds = [id]; app.state.selectedFlowId = null; }
      app.refreshAppViewVisualWorkspace();
    }
    if (!app.titleBlockVisible) app.toggleTitleBlock();
    app.repopulateThreatModalDropdownTargets();
    app.buildPrintThreatReport && app.buildPrintThreatReport();
  });
  // Hover every element so mouseover payloads would fire.
  const targets = page.locator('#canvas-svg [data-id], .threat-bug-badge, #threat-register-tbody td');
  const n = Math.min(await targets.count(), 80);
  for (let i = 0; i < n; i++) await targets.nth(i).hover({ force: true, timeout: 500 }).catch(() => {});
  await page.waitForTimeout(200);
}

test('stored payloads in a persisted model never execute', async ({ page }) => {
  await page.addInitScript(() => { window.__xss = []; });
  await openApp(page, { session: poisonedModel() });
  await exerciseUi(page);
  expect(await page.evaluate(() => [...new Set(window.__xss)])).toEqual([]);
});

test('payloads in an imported model never execute', async ({ page }) => {
  await page.addInitScript(() => { window.__xss = []; });
  await openApp(page, { session: demoSession() });
  await importJson(page, JSON.stringify(poisonedModel()));
  await exerciseUi(page);
  expect(await page.evaluate(() => [...new Set(window.__xss)])).toEqual([]);
});

test('payloads in imported templates never execute', async ({ page }) => {
  await page.addInitScript(() => { window.__xss = []; });
  await openApp(page, { session: demoSession() });
  const templates = { process: [{ category: 'Spoofing', title: P('tplTitle')[0], desc: P('tplDesc')[0] }], datastore: [], interactor: [], infrastructure: [], flow: [] };
  // The button lives in a non-active tab, so trigger the same handler directly.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => app.triggerThreatTemplatesImport())]);
  await chooser.setFiles({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(templates)) });
  await page.waitForTimeout(300);
  await exerciseUi(page);
  expect(await page.evaluate(() => [...new Set(window.__xss)])).toEqual([]);
});

// SEC-DOM-2: the CSP already blocks inline handlers, so "never executes" alone would not notice injected markup.
// These payloads target every value that reaches an innerHTML sink (text, quoted attributes, class, style,
// SVG fill, numbers) and the test asserts that no element or attribute was injected anywhere in the page.
const INJ = [
  '<b data-injected="text">x</b>',
  '"><b data-injected="dq">x</b>',
  "' data-injected='sq",
  'red;" data-injected="style',
];
function attributeContextModel() {
  return demoSession((s) => {
    const byType = (t) => s.elements.find((e) => e.type === t);
    s.projectTitle = INJ[0]; s.scopeDefinition = INJ[1];
    s.activityLog.unshift({ timestamp: INJ[1], operator: INJ[0], type: INJ[2], message: INJ[1] });
    const proc = byType('process');
    proc.name = INJ[1]; proc.notes = INJ[1]; proc.icon = INJ[3];
    proc.secProps = Object.assign({}, proc.secProps, { [INJ[1]]: 'true', toString: 'true', isCrownJewel: 'true' });
    const infra = byType('infrastructure');
    infra.iconColor = INJ[3]; infra.icon = INJ[1]; infra.width = INJ[3]; infra.name = INJ[2];
    const headline = byType('headline');
    headline.fontSize = INJ[3]; headline.orientation = INJ[1]; headline.name = INJ[0];
    byType('textbox').name = INJ[1];
    const step = byType('step_activity');
    step.circleColor = INJ[3]; step.stepNumber = INJ[1]; step.name = INJ[1];
    s.elements.push(Object.assign({}, step, { id: 'el-step-hidden', hideTextAndBox: true, circleColor: 'constructor', y: step.y + 200 }));
    s.elements.push(Object.assign({}, infra, { id: 'el-infra-proto', iconColor: 'constructor' }));
    const bline = byType('boundary_line');
    bline.name = INJ[0]; bline.textOffset = INJ[3]; bline.x2 = INJ[3]; bline.bendX = INJ[1];
    s.elements.push({ id: 'el-dg-c4', type: 'c4_component', name: INJ[1], x: 4000, y: 3000, width: 200, height: 120, c4Technology: INJ[2], c4Description: INJ[0], fcFillColor: INJ[3], fcStrokeColor: INJ[1] });
    s.elements.push({ id: 'el-dg-cls', type: 'uml_class', name: INJ[0], x: 4300, y: 3000, width: 200, height: 160, umlAttributes: `${INJ[0]}\n${INJ[1]}`, umlOperations: `${INJ[2]}\n${INJ[3]}`, fcStrokeWidth: INJ[3] });
    s.elements.push({ id: 'el-dg-erd', type: 'erd_entity', name: INJ[2], x: 4600, y: 3000, width: 200, height: 120, erdRows: `PK ${INJ[1]}\nFK ${INJ[0]}\n${INJ[3]}` });
    s.elements.push({ id: 'el-swim2', type: 'swimlane', name: INJ[1], x: 3000, y: 3000, width: 700, height: 500, columns: [INJ[1], INJ[2]], rows: [INJ[1], INJ[2]] });
    s.elements.push({ id: 'el-at-step2', type: 'at_step', name: INJ[1], x: 4000, y: 3000, width: INJ[3], height: 80, atTactic: INJ[2], atTechnique: INJ[1], fcFillColor: INJ[3], fcStrokeColor: INJ[1], fcStrokeWidth: INJ[3] });
    s.elements.push({ id: 'el-fc-layers', type: 'fc_layers', name: INJ[2], x: 4900, y: 3000, width: 160, height: 100, depth3d: INJ[3], layerCount: INJ[1], layerThickness: INJ[0] });
    s.elements.push({ id: 'el-fc-sphere', type: 'fc_sphere', name: INJ[0], x: 5100, y: 3000, width: 100, height: 100, depth3d: INJ[2] });
    s.elements.push({ id: 'el-at-cond2', type: 'at_condition', name: INJ[0], x: 4300, y: 3000, width: 180, height: 70, atOutcome: INJ[1] });
    s.elements.push({ id: 'el-at-and2', type: 'at_and', name: INJ[2], x: 4600, y: 3000, width: 90, height: 80 });
    // 1.20 node display: icon-only and circle-badge components with hostile colours, icon and display values.
    s.elements.push({ id: 'el-disp-icon', type: 'process', name: INJ[1], x: 5000, y: 3000, width: 100, height: 80, display: 'icon', icon: INJ[1], iconColor: INJ[3], secProps: {} });
    s.elements.push({ id: 'el-disp-badge', type: 'interactor', name: INJ[0], x: 5200, y: 3000, width: 96, height: 100, display: 'badge', badgeFill: INJ[3], badgeStroke: INJ[1], iconColor: INJ[2], icon: INJ[3], secProps: { isCrownJewel: 'true' } });
    s.elements.push({ id: 'el-disp-bad', type: 'datastore', name: INJ[2], x: 5400, y: 3000, width: 96, height: 100, display: INJ[1], badgeFill: 'constructor', secProps: {} });
    s.elements.push({ id: 'el-table2', type: 'table', name: INJ[1], x: 4000, y: 3000, width: 400, height: 160, headerRow: true, headerCol: true, theme: INJ[3], cells: [[INJ[0], INJ[1]], [INJ[2], INJ[3]]] });
    s.elements.push({ id: 'el-vlanes2', type: 'vlanes', name: INJ[2], x: 4000, y: 3400, width: INJ[3], height: 300, lanes: [INJ[0], INJ[1], INJ[2]], theme: INJ[1] });
    s.elements.push({ id: 'el-frame2', type: 'group_frame', name: INJ[1], x: 4600, y: 3400, width: 300, height: 200, theme: INJ[3] });
    s.legend = { showTitleBlock: true, showLegend: true, title: INJ[0], columns: INJ[3], position: INJ[1], x: INJ[3], y: INJ[2], locked: INJ[0],
      items: { 'type:process': { show: true, label: INJ[1] }, 'type:datastore': { show: INJ[2], label: INJ[2] }, flow: { show: true, label: INJ[3] }, [INJ[1]]: { show: false, label: INJ[0] } } };
    s.flows.forEach((f) => { f.name = INJ[1]; f.ports = INJ[2]; f.color = INJ[3]; f.thickness = INJ[3]; f.secProps = Object.assign({}, f.secProps, { [INJ[2]]: 'true' }); });
    s.flows.forEach((f, i) => { f.traffic = i % 2 ? { on: true, speed: INJ[1], style: INJ[3], when: INJ[2], follow: INJ[1] } : { on: INJ[0], speed: 'fast', style: INJ[2], when: INJ[1], follow: INJ[3] }; });   // traffic animation (when: 1.27, follow: 1.28)
    s.mitigations = [
      { id: 'M-1', title: INJ[1], desc: INJ[2], owner: INJ[0], status: INJ[1], ticketUrl: 'https://example.test/" data-injected="url' },
      { id: 'M-2', title: INJ[0], desc: '', owner: '', status: 'Implemented', ticketUrl: 'javascript:void(0)' },
    ];
    s.threats.forEach((t, i) => {
      t.id = i ? `T-${i}` : INJ[1]; t.title = INJ[1]; t.category = INJ[1]; t.status = INJ[2]; t.desc = INJ[0];
      t.mitigationExplanation = INJ[1]; t.likelihood = INJ[3]; t.impact = INJ[1]; t.mitigationIds = ['M-1', 'M-2'];
    });
    // Live status: sources, the check's key and every rule field (drawn on the canvas by the test below).
    s.statusSources = [{ id: 'src-x', name: INJ[1], kind: 'json', url: 'https://status.example.test/s.json', keyField: INJ[2], valueField: INJ[3], path: INJ[0] }, { id: INJ[1], name: INJ[0], kind: 'sheet', url: INJ[1] }];
    proc.liveStatus = { enabled: true, check: { kind: 'source', sourceId: 'src-x', key: INJ[1] }, rules: [{ when: 'eq', value: INJ[1], fill: INJ[3], stroke: INJ[1], icon: INJ[3], label: INJ[0] }, { when: 'else', label: INJ[1], fill: '#dc3545', icon: 'bi-x' }] };
    s.flows[0].liveStatus = { enabled: true, check: { kind: INJ[1], key: INJ[2] }, rules: [{ when: 'else', label: INJ[2], stroke: INJ[3] }, { when: INJ[1], label: INJ[0] }] };
    // 1.28: an icon shape's status tooltip, icon style and the pulse fields.
    s.elements.push({ id: 'el-live-icon', type: 'infrastructure', name: INJ[1], x: 5600, y: 3000, width: 80, height: 70, icon: 'bi-router', secProps: {},
      liveStatus: { enabled: true, iconStyle: INJ[2], check: { kind: 'source', sourceId: 'src-x', key: INJ[0] }, rules: [{ when: 'else', fill: INJ[3], stroke: '#dc3545', pulse: true, pulseSpeed: INJ[1], trafficSpeed: INJ[0] }] } });
    s.elements.push({ id: 'el-live-stencil', type: 'infrastructure', name: INJ[0], x: 5800, y: 3000, width: 80, height: 70, display: 'icon', secProps: {},
      stencilIcon: `data:image/svg+xml;base64,PHN2Zy8+${INJ[1]}`, liveStatus: { enabled: true, check: { kind: 'source', sourceId: 'src-x', key: INJ[2] }, rules: [{ when: 'else', fill: '#dc3545', pulse: INJ[0], pulseSpeed: 'fast' }] } });
    s.threats.push({ id: 'T-proc', title: INJ[2], category: 'Spoofing', status: 'Mitigated / Resolved', elementId: proc.id, desc: INJ[1], mitigationExplanation: INJ[0], likelihood: 4, impact: 4, mitigationIds: ['M-1'] });
  });
}

/** Every injected element or attribute, from the whole document including foreignObject content. */
async function injectedNodes(page) {
  return page.evaluate(() => [...document.querySelectorAll('*')]
    .filter((el) => [...el.attributes].some((a) => a.name === 'data-injected' || a.name.startsWith('on')))
    .map((el) => el.outerHTML.slice(0, 160)));
}

test('payloads in attribute, style and SVG contexts never inject markup (SEC-DOM-2)', async ({ page }) => {
  const errors = trackPageErrors(page);
  await openApp(page, { session: demoSession() });
  await importJson(page, JSON.stringify(attributeContextModel()));
  const templates = { process: [{ category: 'Spoofing', title: INJ[1], desc: INJ[2], likelihood: INJ[3], impact: INJ[1], controls: [INJ[1]], example: INJ[2], refs: [INJ[1]] }], datastore: [], interactor: [], infrastructure: [], flow: [] };
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => app.triggerThreatTemplatesImport())]);
  await chooser.setFiles({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(templates)) });
  await page.waitForTimeout(300);
  const checked = await page.evaluate(() => {
    // Select every component and flow so the inspector, swimlane editor, security switches, linked threats and
    // template cards render for each, then the register, ledger, mitigations table, report and threat popovers.
    // Live status on in memory with a (fake, never fetched) result, so indicators, labels and tooltips render.
    localStorage.setItem('threat_tiger_live_approved', JSON.stringify(['status.example.test']));
    app.live.sourceData.set('src-x', { url: 'https://status.example.test/s.json', at: Date.now(), json: [], count: 0 });
    app.liveOn = true;
    app.renderLiveSettings();
    const ids = app.state.elements.map((e) => e.id).concat(app.state.flows.map((f) => '__flow:' + f.id));
    let cards = 0;
    for (const id of ids) {
      if (id.startsWith('__flow:')) { app.state.selectedElementIds = []; app.state.selectedFlowId = id.slice(7); }
      else { app.state.selectedElementIds = [id]; app.state.selectedFlowId = null; }
      app.refreshAppViewVisualWorkspace();
      cards += document.querySelectorAll('#box-threat-suggestions-list .template-card').length;
    }
    app.renderActivityLedgerTable(true);
    app.openLegendDialog();   // the legend's item list: labels as input values
    app.renderMitigationTable();
    app.buildPrintThreatReport();
    document.querySelectorAll('.threat-bug-badge').forEach((b) => b.dispatchEvent(new MouseEvent('mouseenter', { clientX: 10, clientY: 10 })));
    // The table and lane editors render for the last selected ones too.
    app.state.selectedElementIds = ['el-table2']; app.refreshAppViewVisualWorkspace();
    const tableInputs = document.querySelectorAll('#props-table-cells .tt-table-cell-input').length;
    app.state.selectedElementIds = ['el-vlanes2']; app.refreshAppViewVisualWorkspace();
    const laneInputs = document.querySelectorAll('#props-lanes-list .tt-lane-rename-input').length;
    return { cards, swimInputs: document.querySelectorAll('.col-rename-input').length, mitRows: document.querySelectorAll('#mitigation-tbody tr').length, tableInputs, laneInputs };
  });
  // The views were really rendered (otherwise the assertion below proves nothing).
  expect(checked.cards).toBeGreaterThan(0);
  expect(checked.swimInputs).toBeGreaterThan(0);
  expect(checked.tableInputs).toBe(4);
  expect(checked.laneInputs).toBe(3);
  expect(checked.mitRows).toBe(2);
  // The legend and its dialog rendered the payloads as text.
  await expect(page.locator('#canvas-title-block .legend-title')).toHaveText(INJ[0]);
  await expect(page.locator('#legend-items .legend-item-row[data-key="type:process"] input.legend-item-label')).toHaveValue(INJ[1]);
  // Live status labels and tooltips are literal text.
  await expect(page.locator('#canvas-svg .live-status-label', { hasText: INJ[1] })).not.toHaveCount(0);
  await expect(page.locator('#canvas-svg g[data-id="el-live-icon"] > title.live-status-tip')).toContainText(INJ[1]);   // 1.28: the icon's tooltip is text
  await expect(page.locator('#canvas-svg g[data-id="el-live-icon"] .live-status-pulse')).toHaveClass(/tt-pulse-normal/);   // a bad speed is dropped
  await expect(page.locator('#canvas-svg g[data-id="el-live-stencil"] .live-status-pulse')).toHaveCount(0);   // pulse only when exactly true
  await expect(page.locator('#live-sources-list .live-source-row')).toHaveCount(1);   // the source with a bad id and address was dropped
  await expect(page.locator('#live-sources-list .live-source-row .fw-semibold')).toHaveText(INJ[1]);
  expect(await injectedNodes(page)).toEqual([]);
  // Diagram-shape text is drawn as literal text (so the payloads really reached the renderer).
  await expect(page.locator('[data-id="el-dg-cls"] text[data-dg-text="attr"]').first()).toHaveText(/^<b data-injected/);
  await expect(page.locator('[data-id="el-dg-erd"] text[data-erd-key="FK"]')).toHaveCount(1);
  // Invalid ticket addresses were dropped on import, so neither becomes a link.
  await expect(page.locator('#mitigation-tbody a.mitigation-ticket-link')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('payloads in a status file and in a Test check reply never inject markup (status file, 1.21)', async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.route(/^https:\/\//, (route) => route.abort());
  await openApp(page, { session: demoSession() });
  const checked = await page.evaluate((inj) => {
    // Every text field of a row, plus colour, icon and type values that try to break out of attributes.
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = ['name,status,type,icon,ok,ok_color,warn_color,fail_color,group,connects_to,description,' + q(inj[0]),
      [inj[0], inj[1], inj[2], inj[3], inj[1], inj[3], inj[1], inj[2], inj[0], inj[1], inj[2], inj[3]].map(q).join(','),
      [inj[1], 'down', '', '', '', '', '', '', inj[0], inj[0], inj[1], inj[0]].map(q).join(',')].join('\n');
    const parsed = parseStatusFile(csv);
    app.state.statusSources = normalizeStatusSources([{ id: 'sf', name: inj[1], kind: 'csv', url: 'samples/x.csv' }]);
    app.buildFromStatusFile(parsed, { url: '', name: inj[0], target: 'new', keep: false });
    // A Test check result for a built shape, with the parsed CSV standing in for the reply.
    const el = app.state.elements.find((e) => e.type !== 'boundary' && e.pageId === app.state.activePageId);
    el.liveStatus = { enabled: true, check: { kind: 'source', sourceId: 'sf', key: '' }, rules: statusFileRules(parsed.items[0]) };
    app.live.sourceData.set('sf', { url: location.origin + '/samples/x.csv', at: Date.now(), rows: parseCsv(csv), count: 2 });
    app.state.selectedElementIds = [el.id]; app.state.selectedFlowId = null;
    app.live.test = { itemId: el.id, job: app.liveJobFor(el), res: { at: Date.now(), text: csv, latency: 5 } };
    app.liveOn = true;
    app.refreshAppViewVisualWorkspace();
    return { warnings: parsed.warnings.length, shapes: parsed.items.length, testRows: document.querySelectorAll('#live-test-result .live-test-row').length };
  }, INJ);
  expect(checked.shapes).toBe(2);
  expect(checked.warnings).toBeGreaterThan(0);
  expect(checked.testRows).toBeGreaterThan(5);
  await expect(page.locator('#live-test-result')).toContainText(INJ[0]);
  expect(await injectedNodes(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('payloads in git browse results, synced-model titles and imported diagrams never inject markup (1.26.0)', async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.setViewportSize({ width: 1600, height: 1000 });
  const cors = { 'access-control-allow-origin': '*' };
  const evilModel = JSON.stringify({ appVersion: '1.26.0', projectTitle: INJ[0], elements: [{ id: 'n1', type: 'process', name: INJ[1], x: 0, y: 0 }], flows: [], threats: [] });
  await page.route('https://api.github.com/**', (route) => {
    const req = route.request(), p = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*' } });
    if (p === '/users/evil/repos') return route.fulfill({ headers: cors, json: [{ full_name: 'evil/models', default_branch: 'main', description: INJ[2] }] });
    if (p === '/repos/evil/models') return route.fulfill({ headers: cors, json: { default_branch: 'main' } });
    if (p === '/repos/evil/models/branches') return route.fulfill({ headers: cors, json: [{ name: INJ[3] }, { name: 'main' }] });
    if (p.startsWith('/repos/evil/models/git/trees/')) return route.fulfill({ headers: cors, json: { tree: [{ path: 'a.json', type: 'blob' }, { path: `${INJ[1]}`, type: 'tree' }] } });
    if (p === '/repos/evil/models/contents/a.json') return route.fulfill({ headers: cors, json: { sha: 'a'.repeat(40), encoding: 'base64', content: Buffer.from(evilModel).toString('base64') } });
    return route.fulfill({ status: 404, headers: cors, json: { message: INJ[0] } });
  });
  await openApp(page, { session: demoSession() });
  // Synced-model menu titles
  await page.evaluate((inj) => {
    app.state.gitSync = { provider: 'github', host: 'https://api.github.com', repo: 'evil/models', branch: 'main', path: 'a.json' };
    localStorage.setItem('git_sync_targets', JSON.stringify([{ cfg: app.state.gitSync, title: inj[0] }, { cfg: { ...app.state.gitSync, path: 'b.json' }, title: inj[1] }]));
    app.renderGitSyncButton();
  }, INJ);
  await page.click('#btn-git-targets');
  await expect(page.locator('#git-targets-menu')).toContainText(INJ[1]);
  await page.keyboard.press('Escape');
  // Repository browser: repository descriptions and model titles
  await page.evaluate(() => document.getElementById('btn-import-git').click());
  await page.fill('#git-import-repo', 'evil');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-list')).toContainText(INJ[2]);
  await page.locator('#git-import-list button').first().click();
  await expect(page.locator('#git-import-list')).toContainText(INJ[0]);
  await page.click('#modal-git-import .btn-close');
  await expect(page.locator('#modal-git-import')).toBeHidden();
  // Settings → Sync: branch names and folder names
  await require('./helpers').openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'evil/models');
  await page.click('#btn-git-branches');
  // Names that cannot be synced (every payload has such characters) are counted, not listed (1.26.1).
  await expect(page.locator('#git-browse-status')).toContainText('1 branch: ');
  await expect(page.locator('#git-browse-status')).toContainText('1 branch with other characters is not listed');
  await page.click('#btn-git-browse');
  await expect(page.locator('#git-browse-list')).toContainText('a.json');
  await expect(page.locator('#git-browse-list')).not.toContainText(INJ[1]);
  await page.evaluate(() => bootstrap.Modal.getOrCreateInstance(document.getElementById('modal-settings')).hide());
  // An imported Threat Dragon model: page names, component and flow names, notes and threat fields
  const td = { summary: { title: INJ[0], description: INJ[1], owner: INJ[2] }, detail: { diagrams: [{ title: INJ[3], cells: [
    { id: 'p', shape: 'process', position: { x: 0, y: 0 }, size: { width: 100, height: 100 }, data: { name: INJ[0], description: INJ[1], threats: [{ title: INJ[2], type: INJ[3], status: INJ[0], severity: INJ[1], description: INJ[2], mitigation: INJ[3] }] } },
    { id: 's', shape: 'store', position: { x: 300, y: 0 }, size: { width: 100, height: 100 }, data: { name: INJ[1] } },
    { id: 'f', shape: 'flow', source: { cell: 'p' }, target: { cell: 's' }, data: { name: INJ[2], description: INJ[3] } }] }] } };
  await page.evaluate(async (text) => { const r = await diagramFileToModel('x.json', new TextEncoder().encode(text)); app.importWorkspaceJsonText(JSON.stringify(r.model), 'x.json'); }, JSON.stringify(td));
  await page.evaluate(() => { const ids = app.state.elements.map(e => e.id); for (const id of ids) { app.state.selectedElementIds = [id]; app.refreshAppViewVisualWorkspace(); } app.state.selectedElementIds = []; app.state.selectedFlowId = app.state.flows[0].id; app.refreshAppViewVisualWorkspace(); app.renderPageTabs(); });
  expect(await injectedNodes(page)).toEqual([]);
  expect(errors).toEqual([]);
});
