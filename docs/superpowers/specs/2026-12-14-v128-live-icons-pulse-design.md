# 1.28.0: live status colours icons, no border for icons, pulse effect

Short design, agreed in chat on 14 December 2026. Minor release.

## What gets built

1. **Icon shapes are coloured, no dot.** For an element shown as an icon (`nodeDisplay(el) === 'icon'`: Data Nodes &
   Icons, infrastructure, Ready-made nodes in icon look) with a status check:
   - the small status dot is not drawn; its hover text (value, latency, time) becomes the icon's tooltip;
   - when a rule matches, the icon takes the rule's colour (fill, else border colour);
   - a per-item **Icon style** (stored on `liveStatus`, e.g. `iconStyle: 'colour' | 'glow'`, default `'colour'`,
     validated): *Colour the icon* recolours Bootstrap icons and draws picture (stencil) icons as a one-colour
     silhouette (CSS mask over the image); *Glow behind the icon* keeps the icon's own colours and adds a soft
     glow in the rule's colour behind it (Bootstrap icons are recoloured in colour mode only);
   - no match / pending: the icon keeps its own colours; stale: the existing grey dashed frame stays.
   - Cards, badges, flowchart shapes and flows keep their dot.
2. **No border for icons:** in the Live status rule editor, the Border colour input is disabled for icon shapes, with a
   short note that icons use the fill colour.
3. **Pulse:** every rule gets *Pulse* (on/off) and *Speed* (slow / normal / fast); when that rule is the matching rule,
   the item pulses: a soft glow in the rule's colour that grows and fades. All live-status items (icons, cards,
   badges, flowchart shapes, flows). Stops when another rule matches or live status is off; respects
   prefers-reduced-motion; never in PNG/SVG exports or print.
4. **Flow traffic follows a connected node's status:** in a flow's Traffic animation, *Follow status of*: Off (default,
   as before) / Start node / End node / Both, stored as `traffic.follow: 'source' | 'target' | 'both'` (absent = off,
   validated).
   - Colour: the moving traffic takes the colour of the followed node's matching rule (fill, else border). With *Both*,
     the end whose matching rule has the higher index in its rule list wins (a later rule is usually worse); a tie goes
     to the start node.
   - Speed: every status rule gets *Flows following this: speed*, `trafficSpeed: 'stopped' | 'slow' | 'normal' | 'fast'`
     (absent = as set on the flow, validated). The followed node's matching rule overrides the flow's own speed;
     *stopped* draws no moving traffic (the plain line, as *Only while up* does when the flow is down).
   - Fallback: the followed node has no status check, no match, is pending or stale, or Live status is off → the flow's
     own colour and speed.
   - With *Only while up* (the flow's own status): the flow animates only when its own status is up **and** the followed
     node's speed is not *stopped*.
   - The Animate traffic switch and prefers-reduced-motion still apply; nothing in PNG exports or print. Updated on every
     live refresh, also when only the node's look changed.

## Approaches

Silhouette vs. glow for picture icons: the owner asked for both, as a per-item option.

## Constraints

As every release: tests first, `npm run sync`, no innerHTML with model data, new fields validated in
`normalizeSession` / the live status normaliser, XSS suite, 375 px, docs + Help + screenshots, `/code-review high`.
