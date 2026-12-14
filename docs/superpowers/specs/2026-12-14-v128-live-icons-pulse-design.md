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

## Approaches

Silhouette vs. glow for picture icons: the owner asked for both, as a per-item option.

## Constraints

As every release: tests first, `npm run sync`, no innerHTML with model data, new fields validated in
`normalizeSession` / the live status normaliser, XSS suite, 375 px, docs + Help + screenshots, `/code-review high`.
