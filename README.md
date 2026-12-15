# Threat Tiger 🐯 — Threat Modeling With A Bite

**Threat Tiger** is an interactive, offline-first, client-side threat modeling web application designed to help developers, software architects, and security engineers design, analyze, and secure their system architectures.

Threat Tiger is a single HTML file plus a few local assets. It needs no installation, no database and no internet connection, and it never sends your data anywhere: your architecture and threat assessments stay in your browser and in the files you export.

**Current version: 1.28.3** (also shown in the app under Help & License). See [What's new](#whats-new-) and the [changelog](CHANGELOG.md).

A demo site is available here: [https://jozeta.github.io/threat-tiger/threat-tiger.html](https://jozeta.github.io/threat-tiger/threat-tiger.html)

![Threat Tiger: the architecture canvas with the palette on the left and Properties on the right](docs/images/overview.png)

---

## 🚀 Key Features

*   **Interactive architecture canvas**: drag and drop processes, data stores, external entities, trust zones and trust boundary lines, infrastructure nodes, steps, text, flowchart shapes, swimlanes and your own images, align or space out a selection evenly, organise shapes on layers you can hide or lock, split big models over pages with drill-down links, copy a shape's look with a format painter, see line jumps where flows cross, find your way around big diagrams with a minimap, and use about 5,500 icons: devices and security symbols, security and DevOps brands, tech and OS logos, official AWS, Azure, Microsoft Entra, Google Cloud and Kubernetes icons, Open Security Architecture icons (people, black and white hats, servers, firewalls, DevSecOps), Tabler and IBM Carbon network, security and infrastructure symbols, Red Hat icons, colour SaaS and developer logos and Font Awesome brands (see [their terms](vendor/stencils/README.md)). More than 200 icons (servers, code, web, infrastructure, databases, security, people). Change any node's type from **Properties** (for example process → data store, or rectangle → decision) without losing its name, flows or threats.
*   **Attack trees, C4, UML, BPMN and ERD**: attack-tree and attack-flow shapes (ATT&CK tactics and techniques), ready-made security and platform nodes, and shapes for architecture and process diagrams; hide any palette section in Settings
*   **Help guide**: a searchable manual in the app (☰ → Help, F1) with illustrations and screenshots
*   **Build from status file**: turn a CSV, Google Sheet or JSON list of servers into a diagram that stays coloured by its status
*   **Live status and traffic**: colour shapes and lines from a Google Sheet, a JSON feed or browser checks (web address, reachability, DNS) with your own rules, and animate traffic along data flows
*   **3D shapes**: any flowchart shape can be 3D, drawn as a solid in the flat view and as a true isometric solid in the isometric views, plus sphere, cone, pyramid and stacked layers
*   **Tables and containers**: a table with themed header rows and columns, pools, vertical lanes, frames and phase timelines
*   **Flowcharts and swimlanes**: hover a connection point of a flowchart shape to preview the next step, click to add it (same shape and colours, already connected). Drop nodes into swimlane cells (the target cell is highlighted and grows to fit, with padding), drag column and row borders to resize them, and pick a colour theme per swimlane.
*   **Trust-boundary analysis**: data flows that cross a trust zone or boundary line are detected live and marked on the canvas.
*   **Threat suggestions**: a curated library of 601 concrete threats (OWASP, CWE, MITRE ATT&CK references; real-world incidents as examples; typical controls). Suggestions are ranked: **triggered by your model** (security switches, boundary crossings, connected flows — with the reason), **relevant for this component** (recognised from its icon and name, e.g. API, S3 bucket, administrator), then the rest. Every suggestion can be added (it then leaves the list), ignored, or marked **not applicable** with a reason, which is kept in the model and the report. The **Component Label** field suggests names that fit the component type. See [docs/threat-templates.md](docs/threat-templates.md).
*   **Threat register**: likelihood × impact scoring, status and mitigation tracking, search and filters (severity, STRIDE category, status, "needs review"). Click a threat to jump to its component.
*   **Insights**: summary tiles, open-risk heat map, STRIDE coverage per component, boundary crossings, model checks (unconnected components, duplicate names, …) and ranked attack paths from entry points to crown jewels, highlighted on the canvas and listed in the Markdown report.
*   **Reviews and diagram clarity**: a review mode that freezes the layout while threats and properties stay editable, a title block (diagram level, version, status, author, date) and an automatic legend for the canvas, PNG and print, and elbow (right-angle) connectors.
*   **Git sync**: save and load the model in a GitHub or GitLab repository (also self-hosted) with one button; the token is stored encrypted with your passphrase.
*   **Undo / redo**, automatic **History** snapshots, and an activity log.
*   **Import / export**: JSON (full, or a git-friendly variant that diffs cleanly), Mermaid flowcharts (import: nodes become flowchart shapes, subgraphs trust zones, laid out automatically), CSV, Markdown report (with an embedded Mermaid diagram), Mermaid diagram, PNG and a print-ready report.
*   **Keyboard and screen-reader friendly**, works on narrow screens, light and dark canvas themes, isometric views.

### Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/status-file.png" alt="The Build from status file dialog with a preview of six servers"><br><sub><b>Build from status file:</b> a CSV, Google Sheet or JSON list of servers becomes a diagram with zones and flows</sub></td>
    <td width="50%"><img src="docs/images/live-status.png" alt="Shapes coloured green, amber and red by live status, with a slow line"><br><sub><b>Live status:</b> rules colour shapes and lines from a sheet, a feed or browser checks</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/profiles.png" alt="The profile editor in Settings"><br><sub><b>Profiles:</b> show only what the job needs; edit, create and delete profiles</sub></td>
    <td width="50%"><img src="docs/images/legend.png" alt="The title block and legend dialog"><br><sub><b>Title block &amp; legend:</b> pick and rename every item, title, columns, corner or free-floating</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/attack-tree.png" alt="An attack tree with gates, steps and a countermeasure"><br><sub><b>Attack trees:</b> goals, AND/OR gates, ATT&amp;CK steps, countermeasures and choke points</sub></td>
    <td width="50%"><img src="docs/images/attack-paths.png" alt="Attack paths in Insights with the top path highlighted on the canvas"><br><sub><b>Attack paths:</b> ranked routes from entry points to crown jewels</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/3d.png" alt="3D flowchart shapes in the north-east isometric view"><br><sub><b>3D and isometric:</b> any flowchart shape as a solid, plus spheres, cones, pyramids and stacked layers</sub></td>
    <td width="50%"><img src="docs/images/diagrams.png" alt="C4 and BPMN shapes on the canvas"><br><sub><b>C4, UML, BPMN and ERD:</b> architecture and process diagrams next to the threat model</sub></td>
  </tr>
</table>

---

## What's new 🆕

**1.28.3**
*   **No thin line under followed traffic:** while a line's traffic follows a node, only the moving dashes or dots and the arrowhead show (a selected line, print and PNG still draw the line).

**1.28.2**
*   **A line that follows its nodes ignores its own status check:** with *Follow status of* on, the line's own status rules no longer colour, label or pulse it (only the moving traffic shows the node's status), and its Status check section folds to one line. On screen the moving traffic then replaces the thin line under it.

**1.28.1**
*   **Only while up follows the nodes:** a flow set to animate *Only while up* now uses the connected nodes' status when they have a status check (the ones it follows, or both ends), otherwise the line's own. When the nodes decide, the line's own status check is switched off, so it never shows two animations.
*   **No status dot on lines:** hover a data flow's line for its status; a rule's label still shows.

**1.28.0**
*   **Live status on icons:** the icon itself takes the status colour (or glows in it, your choice per shape) instead of showing a dot.
*   **Pulse:** a status rule can make its shape or flow pulse while it matches, at the speed you choose.
*   **Traffic that follows a node's status:** a flow's moving traffic can take the colour and speed of its start or end node's status.

**1.27.0**
*   **Lock position:** a locked shape stays put (drag, arrow keys, align, layout, resize) and is skipped by box selection, but can still be clicked and edited. Right-click → *Lock position*.
*   **Mind map shapes** under Architecture & Process Diagrams: central topic, main topic, subtopic, floating topic, note, summary bracket and boundary cloud.
*   **Insights follow the selection:** select a component or flow to see only its suggested threats.
*   **Traffic animation tied to status:** *Only while up* animates a flow only while its status check is up; a searchable **icon picker** for status rules.
*   Status checks are no longer offered on attack-tree shapes, activity steps and tables; 3D shapes in the legend are lower.

**1.26.1** fixes 27 bugs from a second bug check: a touch long-press that could run a menu item, switching to a synced model with outside pictures, stale or cut-off git lists, Browse links (`.git`, branch links, GitHub users), a diagram file built to freeze the tab, arrow directions, draw.io groups and tables, Threat Dragon details, and undo after a damaged saved model. See the [changelog](CHANGELOG.md).

**1.26.0**
*   **Import a diagram** from Threat Dragon (with its threats), draw.io / diagrams.net or Excalidraw, also from PNG and SVG pictures they exported. A plain picture gets a copy-and-paste prompt for any AI chat that turns it into Mermaid. See [Importing a diagram](#importing-a-diagram-from-threat-dragon-drawio-excalidraw-or-a-picture).
*   **Git sync:** pick the branch from a list, browse the repository's folders and files, find the threat models in a repository (or a GitHub user's repositories), and switch between your synced models from a menu next to ⟳.

**1.25.1** fixes 24 bugs from a full bug check: undo with swimlanes, a touch long-press for the right-click menu, groups across pages, git sync keeping images you chose not to load, GitHub *Raw* links, Mermaid comments and `#`, a safer recovery of a saved model that cannot be opened, and faster Insights, live status and placement on big models. See the [changelog](CHANGELOG.md).

**1.25.0** adds the canvas editing basics: a **right-click menu** (also <kbd>Shift</kbd>+<kbd>F10</kbd>), **select all** (<kbd>Ctrl/⌘</kbd>+<kbd>A</kbd>), **duplicate** (<kbd>Ctrl/⌘</kbd>+<kbd>D</kbd>), **groups** (<kbd>Ctrl/⌘</kbd>+<kbd>G</kbd>, saved with the model), **drawing order** (bring to front, send to back, one step forward or back) and **find** (<kbd>Ctrl/⌘</kbd>+<kbd>F</kbd>, across every page).

**1.24.0**
*   **Import a threat model from git:** ☰ → *Import threat model from git…*, paste the GitHub or GitLab link to a `.json` file, and it opens (public repositories need no token). See [Importing a model from GitHub or GitLab](#importing-a-model-from-github-or-gitlab).
*   **Readable copy sections:** choose what the git sync Markdown file holds: Diagram, Risk summary, Threats, Mitigations, Data flows, Components.
*   **Settings in tabs:** *Visuals*, *Profiles*, *Live status* and *Sync*. The window sits near the top and keeps its size, so it no longer jumps when you switch tabs.
*   **Six new icon sets** under Data Nodes & Icons (about 3,450 icons): *Security architecture (OSA)*, *Tabler (general)*, *IBM Carbon*, *Red Hat*, *SaaS & dev logos* and *Font Awesome brands*. Each loads when you open it, is classified so threat suggestions work, and can be hidden with ☰ → View → Icon sets or in a profile. Licences are in [vendor/stencils/README.md](vendor/stencils/README.md).
*   **New shapes don't hide behind others:** a clicked palette item goes to the nearest free spot in view when the middle is taken.
*   **Tidier ☰ menu:** *Import*, *Export* and *Reports* groups. *Export JSON for git* is gone: ☰ → Export JSON keeps the sync settings (never the token or passphrase), and git sync writes the compact format itself.

**1.23.3:** trust boundaries now show in Mermaid diagrams (Export Mermaid diagram, the Markdown report and the git sync readable copy): flows that cross a boundary line or zone are drawn red and labelled *crosses …*. The readable copy no longer has an Attack paths section.

**1.23.2** is a security fix: the readable copy's settings are now part of the sync target you approve with **Connect**, so an imported or pulled model cannot turn it on or point it at another file in your repository.

**1.23.1:** the readable copy is now `README.md` by default (the repository's front page), and its name can be changed in Settings → Git sync → *Readable copy file*.

**1.23.0** adds a **readable copy** to git sync: besides the JSON, Threat Tiger can also commit a Markdown file (`README.md` by default, name changeable in Settings) that GitHub and GitLab show as a page, with the Mermaid diagram drawn on top and (if you choose the full report) the risk summary, threats and mitigations below, like the printed report. See [Syncing with GitHub or GitLab](#syncing-with-github-or-gitlab).

**1.22.1** fixes the format painter for processes, data stores, external entities and infrastructure: it now copies their display look (card, icon only, circle badge and colours), and says why when a paint changes nothing.

**1.22.0** added a full **Help guide** and building diagrams from a status file:

- **Help guide** (☰ → Help, or F1 / ?): a manual covering every palette section, canvas tool, panel and setting, with search, illustrations and screenshots. **About & License** keeps the version, licence and credits.
- **Build from status file** (☰ → Build from status file…): load a CSV, Google Sheet or JSON list of servers and get a diagram (zones from `group`, data flows from `connects_to`) that stays coloured by the same file. See [Building a diagram from a status file](#building-a-diagram-from-a-status-file); try [`samples/status-servers.csv`](samples/status-servers.csv) or [`.json`](samples/status-servers.json).
- **Test check** in Properties → Status check runs a check now and lists every value of the answer, each with a **+** that adds a ready-made rule.
- Live status sources: **Google Sheet, CSV file and JSON file**, and files on the app's own site need no host approval.
- The **Crown jewel** preset no longer ticks the Crown jewel switch; tick it in Properties.

**1.21.0** brought the diagram to life (see [Live status](#live-status-colour-the-diagram-from-real-data) and [Traffic animation](#traffic-animation)):

- **Live status:** colour shapes and lines from a Google Sheet, a JSON feed, or checks the browser runs itself (web address, reachability, DNS). You write the rules (equals, contains, number and latency limits…), each with its own fill, border or line colour, icon and label.
- **Traffic animation:** moving dashes or dots along data flows, from source to target.
- The canvas display switches (minimap, line jumps, traffic animation, live status) moved into **☰ → View → Canvas**.

**1.20.3**: the Attack Path and Infrastructure & Network profiles also hide the bottom panel.

**1.20.2** fixed dialogs that stayed open when **Save** was clicked while they were still fading in.

**1.20.1** fixed a rare case where, with the model open in two tabs, a tab could refuse to save right after *Reload*.

**1.20.0** makes the screen fit the job:

- **Profiles:** a *What are you modelling?* button left of ☰ switches between Threat Modeling (default), Attack Path, Architecture & Process, Infrastructure & Network, Flowcharts, Review & Presentation and Show All. Profiles can be edited, created and deleted in Settings. See [Profiles](#profiles-choosing-what-the-screen-shows).
- **Title block & legend dialog:** pick and rename every legend item, set the title, one or two columns, any corner or a free-floating, lockable position. See [Title block and legend](#title-block-and-legend).
- **3D:** a height for every 3D shape, layer count and thickness for stacked layers, softer sphere shadow and cone shading, readable labels on solids, and 3D decision and terminator shapes drawn as raised tiles.
- **Palette:** one search box for all of Data Nodes & Icons, ready-made nodes placed as coloured icons, threat actor and crown jewel as red and yellow circles, smaller attack-tree gates, and Architecture & Process items styled like the rest. New **Display** option (card, icon only, circle badge) for components.
- The left panel's Session Meta & Context can be collapsed, and the section numbers are gone.

**1.19.0** added a lot to the palette, and a **Settings → Palette** section to hide what you don't need (see [Profiles](#profiles-choosing-what-the-screen-shows)):

- **Attack Paths & Trees:** threat actor and crown jewel presets, plus attack-tree and attack-flow shapes (entry point, attack step with ATT&CK tactic and technique, asset, condition, AND / OR gates, goal, countermeasure, choke point). See [Drawing attack trees and attack flows](#drawing-attack-trees-and-attack-flows).
- **Ready-made nodes:** 32 preconfigured components (firewall, WAF, API gateway, SIEM, secrets vault, Kubernetes, AI/LLM model …) with tailored threats from the start, and three new icon groups: Attack & threat, Security artefacts, Identity & directory.
- **Architecture & Process Diagrams:** C4, UML, BPMN and ERD shapes.
- **3D:** a 3D checkbox for every flowchart shape, real isometric solids in the NE and NW views, and new sphere, cone, pyramid and stacked-layer shapes. The old Database and Cube items are now a 3D connector and a 3D process (older models convert automatically).
- **Table** in Text Items, and swimlane-style **Pool, Vertical lanes, Group / frame** and **Phases** containers, all with the swimlane colour themes.

**1.18.0** added **git sync with GitHub and GitLab** (see [Syncing with GitHub or GitLab](#syncing-with-github-or-gitlab)), a **desktop-style ☰ menu** whose View, Icon sets and Panel tabs open as flyout windows, **basic touch support**, a warning when another tab changes the same model, and fixes for all 50 issues from the November 2026 bug check (see the [changelog](CHANGELOG.md)).

**1.17.0:** elbow connectors find their own way around shapes. Move a shape onto an elbow line and the line detours; move it away and the line straightens again. A flow never runs through its own two shapes.

**1.16.0** added three diagram features:

- **Review mode** freezes the layout while names, properties, threats and mitigations stay editable, so nothing gets moved by accident during a review. It is saved with the model; the **Review mode** badge in the header turns it off.
- **Title block and legend:** the model name, diagram level, version, status, author and date, plus a legend of what the diagram uses, in the canvas corner, the PNG export and the print.
- **Elbow connectors:** data flows with right angles only, through your bend points.

**1.15.2** fixes a double-click in the palette adding two shapes stacked on top of each other.

**1.15.1** was a bug-fix release. Its main fixes:

- **Icons** from the icon sets drag like any other shape (press, move, release), and can be dragged from the palette onto the canvas.
- **Right-click** a shape, flow or empty canvas for a menu of what you can do there (duplicate, copy, paste, delete, drawing order, group, select all, find); <kbd>Shift</kbd>+<kbd>F10</kbd> or the <kbd>Menu</kbd> key opens it from the keyboard, and a right-drag still pans.
- **Select all** <kbd>Ctrl/⌘</kbd>+<kbd>A</kbd>, **duplicate** <kbd>Ctrl/⌘</kbd>+<kbd>D</kbd> (keeps the clipboard), **group** <kbd>Ctrl/⌘</kbd>+<kbd>G</kbd> / **ungroup** <kbd>Ctrl/⌘</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd> (one click then selects the whole group; groups are saved with the model), **drawing order** <kbd>Ctrl/⌘</kbd>+<kbd>]</kbd> / <kbd>[</kbd> (with <kbd>Shift</kbd>: to the front / back), and **find** <kbd>Ctrl/⌘</kbd>+<kbd>F</kbd>, which searches shape and flow names on every page.
- **Adding a shape** by clicking a palette item puts it in the middle of the view, or on the nearest free spot in view when something is already there, so it is never hidden behind another shape. A new trust zone, swimlane or lane keeps clear of existing shapes, so it never takes them into the zone by accident. Dragging an item places it exactly where you drop it.
- **Zoom** buttons and the mouse wheel zoom around the centre of the view.
- **Privacy:** an imported image path such as `//host/image.png` is removed instead of loading from another website without asking.
- **Threat templates backup** keeps every field and the built-ins you deleted, so a restore gives back the same library.
- **Copy and paste** keys work for text again outside the canvas.
- **Data flows, swimlanes, pages and flowchart shapes:** flow ends no longer attach to hidden shapes or loop back, lane drags leave locked shapes alone, imported pages without a position keep their trust zones apart, and flowchart shapes get all six STRIDE categories.
- Smaller fixes to PNG export, History, Clear all data, the threat pop-up and imports with odd values, plus the follow-up fixes to 1.15.0's pages, layers, align, format painter, attack paths, line jumps and minimap.

1.15.0 added attack paths, align and distribute, layers, icon sets, line jumps, pages, the minimap and the format painter. The full list for every version is in [CHANGELOG.md](CHANGELOG.md).

---

## 🛠️ How to Get Started

1.  Download or clone this repository.
2.  Open `threat-tiger.html` in a modern browser (Chrome, Edge, Firefox, Safari) — double-clicking the file works, everything is local.
    For the full experience (e.g. opening the demo model from the welcome screen) serve the folder over http, for example with `npm run serve` (see below) or `python3 -m http.server`.
3.  On first visit, choose **Open demo model** or **Start modeling**. Click **You:** in the header to set the name used in the activity log.
4.  Add components from the palette, connect them with data flows, and set their security properties in **Properties**.
5.  Open **Threat Templates** on a selected component to add threats — suggestions triggered by your model are listed first. Use the **Insights** tab to see what is still missing.

All other actions (import, export, reports, History, help) are in the **☰ menu** at the top right.

### Importing a model from GitHub or GitLab

1.  Copy the link to the `.json` file: its page (`https://github.com/owner/repo/blob/main/threat-model.json`, GitLab `https://gitlab.com/group/project/-/blob/main/threat-model.json`) or its raw link. Self-hosted GitLab and GitHub Enterprise links work too; a branch name containing `/` is not supported.
2.  Open **☰ → Import threat model from git…**, paste the link and press **Open**. Only the server in the link is contacted. The file is checked like any imported model and opened; your current model is saved to History first.
3.  For a **private repository**, paste an access token that can read the file (used for that one download, never saved), or leave the field empty to use the token saved for that server under **Settings → Sync** (you are asked for its passphrase).
4.  **Browse instead of pasting a link:** under *Or browse a repository* enter `owner/repository`, a GitHub user or organisation (choose one of their public repositories), or a GitLab project address, and press **Browse**. The Threat Tiger models in it are listed by title (JSON files are checked by content, likely names such as `*.threat-tiger.json` and `threat-model.json` first, at most 25 per repository); click one to open it.

### Importing a diagram from Threat Dragon, draw.io, Excalidraw or a picture

1.  Open **☰ → Import diagram (Threat Dragon, draw.io, image)…** and drop or choose a file. It is read in your browser and never sent anywhere.
2.  These are read exactly, with positions: **Threat Dragon** models (`.json`, v1 and v2, including their threats and one page per diagram), **draw.io / diagrams.net** files (`.drawio`, `.xml`), **Excalidraw** files (`.excalidraw`), and **PNG or SVG pictures exported from draw.io or Excalidraw** (both keep the diagram inside the picture by default). Cylinders become data stores, actors external entities, containers and dashed areas trust zones; when a shape says nothing, a label such as "database" or "customer" decides.
3.  **Import** replaces the current model; the old one goes to History first.
4.  **A plain picture** (screenshot, photo, whiteboard) has no diagram data. Press **Copy prompt**, paste the prompt and the picture into any AI chat, paste its Mermaid answer back and press **Open in Mermaid import**. Threat Tiger itself sends nothing; check the result, because an AI can misread arrows and dashed lines.

### Syncing with GitHub or GitLab

1.  Create an access token: on GitHub a *fine-grained token* for the one repository with **Contents: Read and write**; on GitLab a personal or project access token with the **api** scope.
2.  Open **☰ → Settings… → Sync** and fill in **Git sync**:
    - **Service:** GitHub or GitLab.
    - **Server:** defaults to `https://api.github.com` or `https://gitlab.com`. For GitHub Enterprise use `https://your-host/api/v3`; for self-hosted GitLab use `https://your-host`.
    - **Repository:** `owner/name` (GitLab: `group/subgroup/project`).
    - **Branch:** defaults to `main`. The list button next to it shows the repository's branches.
    - **File in the repository:** defaults to `threat-model.json`; folders work (`models/payments/threat-model.json`). The folder button next to it lists the repository's folders and JSON files: pick a file, or a folder to put `threat-model.json` in.
    - **Also commit a readable copy (Markdown):** off by default. Also writes a Markdown file that GitHub and GitLab show with the diagram drawn. It is written fresh on every sync and never read back: edits made to it in the repository are overwritten, and an unchanged model makes no new commit. To change these settings later, change them and press **Connect** again (the token can stay empty).
    - **Readable copy file:** the path of that file in the repository, ending in `.md`; defaults to `README.md`, the repository's front page. It replaces any file with that name.
    - **Include in the readable copy:** any of **Diagram** (Mermaid; flows that cross a trust boundary are red), **Risk summary**, **Threats** (one block each: severity, risk score, likelihood and impact, status, description, mitigations), **Mitigations**, **Data flows** and **Components**; all are ticked by default and are written in that order, like the printed report.
    - **Access token** and a **passphrase** (8+ characters) that encrypts the token in this browser.
3.  Press **Connect**. Threat Tiger checks that the token can open the repository, then shows the **⟳** sync button next to ☰.
4.  Press **⟳** to sync. If only your copy changed, it is saved to the repository (as a commit in the git-friendly JSON format); if only the repository copy changed, it is loaded (your previous version goes to History); if both changed, you choose **Keep mine**, **Take theirs** or **Cancel**. After a reload, the first sync asks for your passphrase.

**Several models:** every model you connect or sync is remembered in this browser (up to 20). With more than one, a **⌄** menu next to ⟳ switches between them: the open model goes to History, and if it has changes that are not synced you are asked first. **×** removes a model from the list.

The sync settings (service, server, repository, branch, file and the readable copy settings; never the token or passphrase) are part of the model and of **☰ → Export JSON**, so a colleague who opens your JSON gets the ⟳ button straight away and only needs to enter their own token. **Forget token** removes the token from this browser; **Remove sync from this model** removes the settings.

### Profiles: choosing what the screen shows

The button left of **☰** asks *What are you modelling?* and switches between **profiles**. A profile decides which palette sections, icon sets, icon-picker groups, right-panel tabs, bottom-panel tabs and panels you see. Your choice is remembered in this browser.

| Profile | Shows | Opens |
|---|---|---|
| **Threat Modeling** (default) | The threat-modelling palette, text items, templates, register, mitigations and insights | Threat Modeling |
| **Attack Path Modeling** | Attack Paths & Trees and text items; no templates and no bottom panel | Attack Paths & Trees |
| **Architecture & Process Modeling** | Flowchart, C4, UML, BPMN and ERD shapes; no threat templates or bottom panel | Architecture & Process Diagrams |
| **Infrastructure & Network Modeling** | Data Nodes & Icons, ready-made nodes and every icon set; no templates and no bottom panel | Data Nodes & Icons |
| **Flowcharts** | Flowchart shapes only | Flowchart Diagram Items |
| **Review & Presentation** | The canvas only (no left, right or bottom panel) | — |
| **Show All** | Everything | — |

The Activity Log tab is hidden in every built-in profile; show it with **☰ → View → Panel tabs** or in the profile editor.

- **Edit profiles:** **☰ → Settings… → Profiles** (or *Edit profiles…* in the profile menu). Pick a profile, rename it, choose which palette section it opens, switch any palette section or sub-group, icon set, icon-picker group, tab or panel on or off, and use **New**, **Duplicate**, **Delete…** or **Restore default profiles…**. Changes to the profile in use apply at once.
- **☰ → View** also edits the profile in use: *Palette sections*, *Icon sets*, *Panel tabs* and the panels.
- Profiles live in this browser only, not in the model; hiding something never changes shapes already on the canvas. Sections you hid in 1.19.0 carry over as a *My previous view* profile.

### Live status: colour the diagram from real data

Shapes and lines behave as usual until you tick **Status check** in Properties; then the status options appear. Components placed from the Threat Modelling palette section, attack-tree shapes, activity steps and tables have no status check (processes, data stores and external entities added as Ready-made nodes, from a status file or by import keep it).

1. **A Google Sheet:** put the names in one column and their status in the column to the right, for example `Service | Status | Latency` with rows like `API | up | 120`. Share the sheet as *Anyone with the link can view* and copy its link. In **☰ → Settings… → Live status**, click **Add a source**, choose *Google Sheet or CSV* and paste the link. Use the share link, not a *Publish to web* link: those redirect, and redirects are not followed. Optionally choose the name and value columns by header, letter or number.
2. **A JSON feed:** add a *JSON* source with an `https://` address that returns `[{"name":"API","status":"up","latency":120}]` or `{"API":"up"}`. Other field names and a path such as `data.services` can be set.
3. **Turn it on for a shape or line:** select it, tick **Status check** and pick the source. The row name defaults to the shape's name. Or pick a check that runs in the browser:
   - *Web (HTTPS):* an address. You get the status code when the server allows it (CORS), otherwise only up or down.
   - *Reachability (HTTPS):* up or down plus the round-trip time. Browsers cannot send a real ping (ICMP), so this is a timed HTTPS request.
   - *DNS lookup:* resolves or not, through DNS-over-HTTPS. The host name is sent to Cloudflare or Google, whichever you choose.
4. **Rules** run top to bottom and the first match wins: *equals*, *not equals*, *contains* (use `|` for alternatives such as `up|ok`), *less / greater than* a number, *latency above / below* a number of milliseconds, *no data / error*, and *anything else*. Each rule sets a fill, a border (for a line: the line colour), an optional icon (click the icon button to search every Bootstrap icon) and a label. Add as many as you need.
5. **Start it** with **☰ → View → Canvas → Live status** (or the switch in Settings). The first time a host is needed, Settings lists it and asks you to allow it: nothing is contacted before that, so a model from someone else cannot make your browser call addresses you did not approve. The refresh interval is 60 seconds by default (at least 10) and can be set per source; *Refresh now* checks at once, and checking pauses while the tab is hidden.

Hover the small dot on a shape to see its value, latency and time. Icon shapes (icons, infrastructure and cloud icons) have no dot: hover the icon, which takes the matching rule's fill colour. Their **Icon style** is *Colour the icon* (picture icons become a one-colour silhouette) or *Glow behind the icon* (the icon keeps its colours with a glow in the rule's colour); the Border colour does not apply to icons. Tick **Pulse** on a rule (speed slow, normal or fast) to make the shape or line glow and fade while that rule matches; with *reduce motion* it is a still glow, and PNG exports and printouts leave it out. Grey means waiting for approval, or data older than twice the interval. Sources and rules are saved in the model and its exports (a colleague gets them); the results never are. State changes such as up → down are written to the activity log.

### Building a diagram from a status file

1. Make a CSV file or Google Sheet with a header row, or a JSON file (`{ "title": "…", "items": [ … ] }` or a plain list). Only `name` is required:

   | Column | Meaning | Default |
   |---|---|---|
   | `name` | shape name and status key (unique) | required |
   | `status` | the value the rules check, e.g. `up`, `degraded`, `down` | |
   | `type` | `process`, `datastore`, `interactor`, `infrastructure`, or a ready-made node such as `firewall`, `api-gateway`, `cache`, `backup`, `siem` | `infrastructure` |
   | `icon` | a Bootstrap icon, e.g. `bi-server` | from the type |
   | `ok` / `ok_color` | values that mean healthy (`a\|b`) and their colour | `up\|ok\|online\|healthy\|200` / `#198754` |
   | `warn` / `warn_color` | values that mean degraded and their colour | `degraded\|slow\|warning\|maintenance` / `#ffc107` |
   | `fail_color` | colour when nothing matches | `#dc3545` |
   | `latency` / `latency_max` | response time in ms, and the limit above which it shows as warn ("slow") | |
   | `group` | shapes with the same group share a trust zone | |
   | `connects_to` | names this shape sends data to (`a\|b`): data flows | |
   | `description` | the shape's notes | |

   Column names ignore case, spaces, `-` and `_`. The repository has two ready-made examples with six servers in different states: [`samples/status-servers.csv`](samples/status-servers.csv) and [`samples/status-servers.json`](samples/status-servers.json) (see [`samples/README.md`](samples/README.md)).
2. Open **☰ → Build from status file…** and enter an `https://` address, a Google Sheet share link (*Anyone with the link can view*) or a path on the same site such as `samples/status-servers.csv` — or click **Choose file…**. Press **Preview**: it shows the number of shapes, flows, groups and any warnings.
3. Build on a new page or this one. With **Keep checking this file for status** on, the file becomes a live status source and every shape gets rules from its row; turn on **☰ → View → Canvas → Live status** to see the colours.
4. When the file changes, use **Update from file** (in the dialog or Settings → Live status): new rows are added, changed rows updated, nothing you placed moves, and shapes whose row is gone are deleted only if you tick the box.

**Test check:** select a shape or line with a status check and press **Test check** in Properties. Every part of the answer is listed (up/down, HTTP status, latency, DNS records, or every column of the matched row) together with the rule that matches now; press **+** next to a value to add a rule for it.

### Traffic animation

Select a data flow and, in **Properties → Traffic animation**, set *Animate* to *Always*, or to *Only while the connected nodes are up*. That mode uses the connected nodes' status when they have a status check, otherwise the line's own: the nodes chosen in *Follow status of*, or both ends when it is *Off*, and every one of them with a status check must be up (one without a check is left out). A node is up when live status is on and its latest fresh result says up (up, ok, online, healthy, resolves, redirect, 2xx/3xx); it stands still when a node is down, has no data, is waiting or stale, or when live status is off. When the nodes decide, the flow's own status check is off: it stays in the model but is greyed out in Properties and not run or drawn. When none of them has a check (e.g. shapes from the Threat Modeling section in an older model), the line's own check decides as before; with no check anywhere it stays still. Choose a *Speed* (slow, normal, fast) and a *Style* (moving dashes or moving dots). The traffic runs from source to target, both ways on a two-way flow. With **Follow status of** (*Start node*, *End node* or *Both*) the traffic follows a connected node's live status: it takes the colour of the node's matching rule and that rule's **Flows following this: speed** (*stopped*, slow, normal, fast, or *as set on the flow*). With *Both*, the node whose matching rule is further down its list wins (a tie goes to the start node). Without a match (no status check, waiting, stale, live status off) the flow keeps its own colour and speed; with *Only while up* it moves only while the followed node (if it has a status check) is up and its speed is not *stopped*. Data flows have no status dot: hover the line for its status. **☰ → View → Canvas → Animate traffic** pauses every animation (remembered in this browser), and with *reduce motion* set in your system the lines stay still. PNG exports and printouts show the plain diagram. While the traffic follows a node that has a status check, the line's own status check is off (its rules don't colour, label or pulse the line) and its Status check section folds to one line.

### Title block and legend

Open **☰ → View → Title block & legend…** (or **☰ → Settings… → Visuals → Title block & legend…**). The settings are saved with the model and appear on the canvas, in the PNG export and in print.

- **Title block** and **legend** switch on separately. The legend gets a **title** of your choice and **one or two columns**.
- **Items:** everything the page draws is listed (shape types, 3D variants, icons and cloud icons, flow styles and colours, threat and crown-jewel markers). Tick what the legend shows and edit each item's text; *Reset labels* brings the automatic text back. New kinds of items are shown until you untick them.
- **Position:** any corner, or **Free-floating**: drag the legend anywhere on the canvas (or focus it and use the arrow keys). It pans and zooms with the diagram. **Lock position** keeps it in place, and review mode freezes it as well.

### Drawing attack trees and attack flows

The **Attack Paths & Trees** palette section follows MITRE Attack Flow and attack-defence trees:

- **Threat actor** and **Crown jewel** are ordinary components (an external entity and a data store). Tick **Crown jewel** in the data store's Properties to make it a target; Insights → **Attack paths** then finds routes from threat actors to it.
- **Entry point, Attack step, Asset / target, Condition, AND gate, OR gate, Goal, Countermeasure** and **Choke point** are diagram shapes. Connect them with flows to draw an attack tree (goal at the top, gates below) or an attack flow (steps left to right). An attack step takes an ATT&CK tactic and an optional technique ID (`T1566` or `T1566.001`), shown on the shape; a condition can be marked success or fail.
- These shapes and the links between them get no STRIDE threats and are never data-flow steps in attack paths.

### Reviewing a model

- **Review mode:** **☰ → View → Review mode (freeze layout)**. Shapes can still be selected, so names, properties, threats and mitigations stay editable, but nothing can be moved, resized, added, deleted, pasted or aligned, and flows can't be bent or reconnected. The setting is saved with the model (default: off). Click the **Review mode** badge in the header to turn it off.
- **Title block and legend:** fill in the diagram details (level, version, status, author, date; all optional) under **Configure Session Metadata**, then **☰ → View → Show title block and legend** (default: off; remembered in this browser). The block sits in the bottom-right corner of the canvas and is added below the diagram in **Save as PNG** and in the print.
- **Elbow connectors:** select a data flow and choose **Elbow (right angles)** under **Curve Rendering Style** in Properties. The route is automatic: it goes around the shapes on the page and updates while you move them. Trust zones, swimlanes, boundary lines and text are crossed freely. New flows stay smooth (sharp in isometric views).

### Keyboard

| Key | Action |
|---|---|
| Tab / Shift+Tab | Move between components and data flows on the canvas |
| Enter / Space | Select the focused item |
| Arrow keys (Shift for larger steps) | Move the selection |
| Delete / Backspace | Delete the selection (asks first if threats would be deleted) |
| Escape | Cancel drawing a connection or a drag in progress; otherwise deselect. In the ☰ menu, close one level |
| Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y | Undo / redo |
| Ctrl/Cmd+C, Ctrl/Cmd+V | Copy / paste components (with the data flows between them) |
| Shift+F10 or the Menu key → *Lock position* | Lock or unlock the selected shapes |

---

## 🔒 Your data

*   Everything is stored **only in your browser** (localStorage for the current model, IndexedDB for History snapshots). Nothing is uploaded, unless you set up **git sync** (below) and press the sync button: then the model is sent to the repository you chose.
*   **Git sync tokens** are stored encrypted with your passphrase (AES-GCM) and never go into the model or exported files. See [SECURITY.md](SECURITY.md).
*   Anyone with access to your browser profile can read it. Use **☰ → Clear all data in this browser…** on shared machines, and keep exported files somewhere appropriate — threat models describe weaknesses of real systems.
*   If you host Threat Tiger yourself, give it its **own origin** (domain or sub-domain). Browser storage is shared by every page on the same origin.
*   When an imported model loads images from other websites, Threat Tiger asks first, because loading them tells those websites that the model was opened.
*   The activity log is a convenience history, not a tamper-proof audit trail.

---

## 🐳 Docker

The image is built from the files in this folder and served by unprivileged nginx with security headers.

```sh
docker build -t threat-tiger .
docker run -d --name threat-tiger -p 8080:8080 threat-tiger
```

Then open <http://localhost:8080/>.

---

## 💻 Development

The app is `threat-tiger.html` (HTML, CSS and vanilla JavaScript in one file). Front-end libraries — Bootstrap 5.3.2, Bootstrap Icons 1.13.2 and Font Awesome 6.5.1 — are bundled in `vendor/` (see `vendor/README.md`). `threat_templates.json` holds the threat library, including the conditions that trigger suggestions — its format and curation are described in [docs/threat-templates.md](docs/threat-templates.md).

Development tooling is optional and only needs Node.js:

```sh
npm install        # installs Playwright (dev only)
npm test           # end-to-end tests in your installed Microsoft Edge
npm run serve      # http://127.0.0.1:4173/threat-tiger.html
npm run sync       # run after editing the script or threat_templates.json
```

`npm run sync` updates the parts of `threat-tiger.html` that are generated: the Content-Security-Policy hash of the inline script and the embedded copy of the templates. It also verifies the vendored files against `vendor/checksums.json`. The tests fail if you forget to run it.

To run the tests in Chrome instead of Edge: `PW_CHANNEL=chrome npm test`. To test a running deployment, e.g. the Docker container: `PW_BASE_URL=http://127.0.0.1:8080 npm test`.

The version is `APP_VERSION` in `threat-tiger.html` (shown in Help & License and stored in exported files). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

---

## 🤝 Feedback & Support

For bug reports, feature requests, or general feedback, you can:
*   Visit the project's GitHub page: [https://github.com/jozeta/threat-tiger](https://github.com/jozeta/threat-tiger)
*   Contact the developer via email: [johan.zetterstrom@protonmail.com](mailto:johan.zetterstrom@protonmail.com)

---

## 📄 License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details. Bundled third-party assets keep their own licenses (see `vendor/README.md`).
