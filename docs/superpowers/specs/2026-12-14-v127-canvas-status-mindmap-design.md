# 1.27.0: lock, status-driven animation, icon picker, mind map shapes and palette clean-ups

Short design, agreed in chat on 14 December 2026. Release size: minor (new features).

## Why

The owner wants the canvas to be easier to work in (locked items that a drag-select box
leaves alone), the status check to be cleaner and more expressive (only where it makes
sense, flows that animate only while their service is up, an easier icon choice), Insights
suggestions that follow the selection, and a set of mind-map shapes for brainstorming.

## What gets built

1. **Legend: lower 3D shapes.** 3D shapes (cube, cylinder etc.) are drawn at about 60% of
   their current height in the legend. Canvas rendering is unchanged.
2. **Lock position.** A `locked` flag on elements (model, undoable, exported, validated in
   `normalizeSession`).
   - Toggle: right-click menu, properties panel, Arrange menu.
   - A locked item shows a small lock badge on the canvas.
   - A click selects it; properties stay editable.
   - Rubber-band selection, Select all and the group widening (`withGroups`) skip it.
   - It cannot be moved or resized: drag, arrow keys, align/distribute, auto layout, resize
     handles.
   - Delete still works (owner's call accepted: a deliberate delete is allowed).
3. **No status check** on items from the Threat Modelling, Attack Paths & Trees and Text
   Items palette groups: the Live status properties section is hidden and those items are
   never evaluated or coloured. Stored `liveStatus` on them is kept in the file but ignored.
4. **No Security Controls Configuration** on items from Attack Paths & Trees: section
   hidden, stored data kept but ignored.
5. **Insights suggestions follow the selection.** With one threat-capable component
   selected, "Threats suggested by your model" lists only that component's suggestions,
   with a line "Showing suggestions for <name> · Show all". "Show all" lists everything
   until the selection changes. Nothing selected: everything, as today.
6. **Flow animation and status.** Per flow:
   - Animation: Always (default, today's behaviour) / Only while up / Off. "Only while up"
     animates while the flow's live status is up and stays static when down or unknown.
   - Speed: slow / normal / fast (0.5× / 1× / 2×).
   - Both settings are shown in the flow's communication stream section and repeated in
     its status check section (same values).
7. **Status icon picker.** The rule's icon text box becomes a button that shows the chosen
   icon and opens a dropdown with a search field and a grid of every vendored Bootstrap
   icon (the 10 current suggestions first). Keyboard and screen-reader usable. Existing
   icon names keep working.
8. ~~Graphics profile from an image~~: dropped by the owner.
9. **Mind map shapes.** A new "Mind map" subgroup under *Architecture & Process Diagrams*
   (`DIAGRAM_SHAPES`, group `mindmap`, diagram-only like UML/BPMN/ERD): central topic,
   main topic, subtopic, floating topic, note, summary bracket, boundary cloud. Connected
   with the existing connectors (curved, no arrowheads suggested).

## Approaches considered

- Lock as a per-item flag (chosen) vs. a lock layer: layers already exist but locking a
  whole layer would not give per-item control.
- Status-dependent animation stored on the flow (chosen) vs. a global setting: the owner
  wants it per communication stream.
- Icon picker over the full vendored Bootstrap Icons set (chosen, offline) vs. a curated
  list: the curated list is today's limitation.

## Constraints

Single file, no new dependencies, no network; `npm run sync` after inline-script edits;
every innerHTML sink reviewed; XSS suite covers new fields; 375 px works; swimlane DOM
snapshot unchanged; version bump, CHANGELOG, README, Help, screenshots.

## Left to the builder

Exact shape geometry and colours, badge placement, the icon list source (parsed from the
vendored icon font CSS), speed implementation.
