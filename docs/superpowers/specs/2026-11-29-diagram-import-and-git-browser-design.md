# Diagram import and git browser (1.26.0)

Two features asked for on 29 November 2026. The user handed the open choices to me ("go with your recommendations");
the calls I made are marked *(my call)*.

## 1. Import a diagram from an image or another tool

**Intent.** Turn an existing diagram into a Threat Tiger model instead of redrawing it: from Threat Dragon,
draw.io / diagrams.net, Excalidraw, or just a picture of a diagram.

**Rule that shapes it.** Data never leaves the browser unless the user asks. So the first version is offline only
*(my call)*; an AI vision step that would send the picture to a model is left for later, as a separate opt-in.

**What it reads (exact, no guessing):**

| Source | Files | What is in them |
|---|---|---|
| Threat Dragon | `.json` (v1 and v2) | components, flows, trust boundaries, **threats**, several diagrams |
| draw.io / diagrams.net | `.drawio`, `.xml`, and PNG or SVG exported with the diagram embedded (draw.io's default) | shapes with positions, edges, containers |
| Excalidraw | `.excalidraw`, and PNG or SVG exported with the scene embedded | shapes with positions, arrows bound to shapes, text |

Mapping:
- draw.io and Excalidraw: shape → process, data store (cylinder) or external entity (actor or person). When the
  shape doesn't say, the label decides ("database", "bucket", "queue" → data store; "user", "browser", "client"
  → external entity) *(my call)*. Containers, groups and dashed boxes → trust zones. Edges and arrows → data flows,
  with their label as the flow name.
- Threat Dragon: process / store / actor / trust boundary box → zone, boundary curve → boundary line, flows, and
  threats (STRIDE type, status, severity → likelihood and impact, mitigation text). Each diagram becomes a page.
- Positions and sizes are kept. The result is imported like a JSON file: validated by `normalizeSession`, it
  replaces the model, and the previous model goes to History first *(my call: replace only, like Import JSON)*.

**A picture with no diagram data** (screenshot, photo, whiteboard, a Mermaid render):
- The dialog says so and offers **Copy prompt**. The user pastes the prompt and the image into any AI chat, and
  pastes the Mermaid answer back.
- **Open in Mermaid import** carries the answer into the existing Mermaid dialog, which offers add or replace.
- The app itself sends nothing anywhere.

**Non-goals:** OCR or shape recognition in the browser (unreliable); a built-in AI call; Visio, Lucid or PlantUML
in this version.

**Safety:**
- Every file is untrusted. XML is parsed with DOMParser and labels are reduced to text. Nothing is rendered as HTML.
- Sizes are capped: file 15 MB, 2,000 shapes, 4,000 connections. Decompression stops at 20 MB.
- The result goes through `normalizeSession` like any import.

## 2. Git sync: branches, folders, a repository browser and several models

Already there: free-text Branch and File path fields (folders work as `models/payments/threat-model.json`).

New:
- **Branch list:** a button next to Branch lists the repository's branches (GitHub / GitLab API) in a dropdown.
- **Browse files:** a button next to File path opens a list of the repository's folders and `.json` files.
  - Pick a file to sync to it.
  - Or pick a folder, which fills `<folder>/threat-model.json`.
- **Find models in a repository:** the Import from git dialog gets a *Browse a repository* mode.
  - Enter `owner/repo` (or a GitLab project path, or a GitHub user to choose one of their public repositories).
  - It lists the Threat Tiger models in the repository; open one with a click.
  - Detection *(my call)*: `.json` files are checked by content (first 40, rate limits). Files named
    `*.threat-tiger.json` or `threat-model.json` are checked first.
  - Logging in with a username alone isn't possible without a server (OAuth needs a secret), so it's public
    repositories without a token and private ones with a token.
- **Several models:** every target you connect or sync is remembered in this browser.
  - A dropdown next to the Sync button switches between them.
  - Switching loads that model, after a History snapshot. If the open model has changes that aren't synced,
    it asks first: *Sync first*, *Switch anyway* or *Cancel*.
  - Targets can be removed from the list.
  - Each target is approved like a connect: switching to a target sets `gitSync` and needs the same approval.

**Unchanged:**
- Tokens stay encrypted per server.
- Network requests go only to the server the user named, and only when they press a button.
- Redirects are refused.
