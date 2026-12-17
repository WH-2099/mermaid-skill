---
name: mermaid
description: Generate, debug, validate, and render Mermaid v13 diagrams across 34+ diagram types (flowcharts, sequence, architecture, ER, class, state, Gantt, C4, agentflow, swimlanes, JSON/YAML, tree view, mindmap, charts, and more) with zero-browser SVG and ASCII output. Use this skill whenever the user asks to create, edit, explain, fix, or validate a diagram, chart, architecture visual, database schema, workflow, timeline, mindmap, or protocol layout—even if they do not explicitly mention "Mermaid".
license: MIT
compatibility: Works with any Agent Skills client. Optional Node.js 20+ enables local Mermaid v13 syntax validation and zero-browser SVG/ASCII rendering via scripts/mermaid-tool.mjs.
metadata:
  author: WH-2099
  version: "2.0.0"
  mermaid-version: "13.0.0"
  repository: https://github.com/WH-2099/mermaid-skill
---

# Mermaid v13 Diagram Generator & Validator

Generate, repair, validate, and render accurate Mermaid v13 diagrams without a browser.

## Workflow

Follow this sequence for every diagram task:

1. **Choose the diagram type** from the catalog below based on the user's intent (ask or infer the best fit if unspecified).
2. **Read the exact syntax reference** in `references/<file>.md` before writing non-trivial syntax. Load cross-cutting config/label/theming guides only when needed.
3. **Author clean Mermaid v13 code**:
   - Wrap diagrams in fenced ` ```mermaid ` blocks (or `.mmd` files when requested).
   - Use semantic node IDs, clear visual grouping, and YAML frontmatter (`---`) for `title` and `config:` instead of deprecated `%%{init}%%` directives.
   - Apply the gotchas below to avoid common parser traps.
4. **Validate before finishing** (when Node.js 20+ is available):
   ```bash
   node scripts/mermaid-tool.mjs validate <file-or-dir>
   # or pipe a single inline diagram via stdin:
   printf 'flowchart LR\n  A --> B\n' | node scripts/mermaid-tool.mjs validate -
   ```
   Fix any reported syntax errors or unexpected warnings (`--strict` fails on warnings too) and re-run until every block passes.
5. **Render when helpful**:
   - Terminal ASCII/Unicode preview: `node scripts/mermaid-tool.mjs render <file|-> --format ascii`
   - Standalone deterministic SVG: `node scripts/mermaid-tool.mjs render <file|-> --format svg -o diagram.svg` (add `--static-colors` for `sharp`/`resvg`/Inkscape rasterizers).

## Diagram Type Catalog

Read only the reference file matching the diagram you are creating.

### Flow, Logic & Agent Workflows

| Diagram Type | Reference | Best For |
| --- | --- | --- |
| Flowchart | [flowchart.md](references/flowchart.md) | Processes, branching logic, pipelines, expanded v11+ shapes |
| Agentflow | [agentflow.md](references/agentflow.md) | LLM/AI agent workflows, tasks, tools, decisions, MCP connectors |
| State Diagram | [stateDiagram.md](references/stateDiagram.md) | State machines, lifecycle transitions, composite/concurrent states |
| Swimlanes | [swimlanes.md](references/swimlanes.md) | Cross-functional processes split by actor, team, or service lane |
| User Journey | [userJourney.md](references/userJourney.md) | User experience stages and satisfaction scores |

### Software & System Architecture

| Diagram Type | Reference | Best For |
| --- | --- | --- |
| Sequence Diagram | [sequenceDiagram.md](references/sequenceDiagram.md) | Service/API calls, auth handshakes, async messaging |
| ZenUML | [zenuml.md](references/zenuml.md) | Code-style sequence diagrams |
| Class Diagram | [classDiagram.md](references/classDiagram.md) | OOP classes, interfaces, generics, inheritance, composition |
| ER Diagram | [entityRelationshipDiagram.md](references/entityRelationshipDiagram.md) | Database schemas, tables, keys, cardinality |
| Use Case Diagram | [usecase.md](references/usecase.md) | UML actors, use cases, system boundaries, include/extend |
| C4 Diagram | [c4.md](references/c4.md) | C4 Context, Container, Component, Dynamic, Deployment views |
| Architecture Diagram | [architecture.md](references/architecture.md) | Cloud/infra topology with groups, services, junctions, icons |
| Block Diagram | [block.md](references/block.md) | Grid-aligned system components and hardware/module blocks |
| Event Modeling | [eventmodeling.md](references/eventmodeling.md) | Event-sourced slices, commands, events, read models, UI views |
| Requirement Diagram | [requirementDiagram.md](references/requirementDiagram.md) | SysML requirements traceability and verification |

### Planning, Time & Version Control

| Diagram Type | Reference | Best For |
| --- | --- | --- |
| Gantt Chart | [gantt.md](references/gantt.md) | Project schedules, dependencies, milestones, critical paths |
| Timeline | [timeline.md](references/timeline.md) | Chronological milestones, roadmaps, historical events |
| Git Graph | [gitgraph.md](references/gitgraph.md) | Branching strategies, commits, merges, cherry-picks, tags |
| Kanban | [kanban.md](references/kanban.md) | Task boards, columns, priorities, ticket metadata |

### Data, Metrics & Strategy

| Diagram Type | Reference | Best For |
| --- | --- | --- |
| XY Chart | [xyChart.md](references/xyChart.md) | Bar charts and line charts with numeric/categorical axes |
| Pie Chart | [pie.md](references/pie.md) | Simple proportional shares |
| Sankey Diagram | [sankey.md](references/sankey.md) | Weighted flows, funnels, budgets, resource transfers |
| Quadrant Chart | [quadrantChart.md](references/quadrantChart.md) | 2×2 prioritization matrices (impact vs. effort, etc.) |
| Radar Chart | [radar.md](references/radar.md) | Multi-axis capability or benchmark comparisons |
| Treemap | [treemap.md](references/treemap.md) | Nested proportional hierarchies (disk usage, market share) |
| Venn Diagram | [venn.md](references/venn.md) | Overlapping sets and intersections |
| Ishikawa Diagram | [ishikawa.md](references/ishikawa.md) | Fishbone root-cause analysis |
| Cynefin Diagram | [cynefin.md](references/cynefin.md) | Complexity domain classification |
| Wardley Map | [wardley.md](references/wardley.md) | Value chains plotted against component evolution |

### Hierarchies, Schemas & Technical Specs

| Diagram Type | Reference | Best For |
| --- | --- | --- |
| Mindmap | [mindmap.md](references/mindmap.md) | Brainstorming, concept trees, knowledge maps |
| Tree View | [treeView.md](references/treeView.md) | Directory trees, package structures, nested outlines |
| JSON & YAML Diagram | [json.md](references/json.md) | Visualizing JSON or YAML payloads as linked records |
| Packet Diagram | [packet.md](references/packet.md) | Bit-level network protocols, binary headers, memory layouts |
| Railroad Diagram | [railroad.md](references/railroad.md) | Syntax grammars (native, EBNF, ABNF, PEG) |

### Composition & Advanced Layout

| Feature | Reference | When to Read |
| --- | --- | --- |
| Embedded Diagrams | [embedded-diagrams.md](references/embedded-diagrams.md) | Nesting a sub-diagram (e.g. sequence) inside a flowchart node |
| Grid Layout | [grid-layout.md](references/grid-layout.md) | Deterministic `row`/`column` placement (`layout: grid`) |

## Cross-Cutting Configuration Guides

Load these on demand only when the task involves styling, labels, math, plugins, CLI export, or v12→v13 upgrades:

- [Syntax Basics](references/config-syntax-basics.md) — comments, quoting, YAML frontmatter, `accTitle`/`accDescr` accessibility
- [Label Handling](references/config-labels.md) — Markdown strings (`` "`…`" ``), `markdownAlwaysOn`, `\n`/`<br>`, inline links, HTML tags
- [Theming & Fonts](references/config-theming.md) — v13 themes (`default`, `dark`, `auto`, `redux-color`, `neo`, `classic`, `neutral`, `forest`, `base`), `themeVariables`, `--mermaid-*` CSS vars
- [Configuration](references/config-configuration.md) — precedence layers and locked integrator-only keys
- [Plugins & Layouts](references/config-plugins.md) — optional layouts (`elk`, `grid`, `tidy-tree`) and plugins (`icons`, `math`, `handDrawn`, `interactions`, `htmlLabels`)
- [TeX Math](references/config-math.md) — `$$...$$` formulas rendered as standalone SVG paths
- [CLI Reference](references/config-cli.md) — official `mermaid render` CLI and `mmdc` for PNG/PDF rasterization
- [v13 Migration](references/config-migration-v13.md) — breaking changes when modernizing legacy v11/v12 diagrams

## Available Script

- **`scripts/mermaid-tool.mjs`** — Zero-dependency Node.js CLI backed by Mermaid v13 (no Puppeteer/Chromium required). Run `node scripts/mermaid-tool.mjs --help` for all flags.
  - `validate <file|dir|-> [--strict] [--json]` — extracts and validates all `.mmd` files or fenced ` ```mermaid ` blocks in Markdown, remapping error line numbers to exact Markdown line numbers.
  - `render <file|-> [--format ascii|svg] [-o <out>] [--block N] [--theme <name>] [--charset unicode|ascii] [--width N|auto] [--static-colors]` — renders SVG or terminal ASCII/Unicode previews.
  - `extract <markdown> [--out-dir <dir>] [--json]` — extracts fenced Mermaid blocks with line spans.
  - `types [--json]` — lists available local reference docs.

## Critical Gotchas & Parser Traps

Apply these rules proactively to prevent silent render failures:

- **Quote special characters in labels**: Whenever a label contains `()`, `[]`, `{}`, `<`, `>`, `:`, `=`, `,`, `;`, `&`, or quotes, wrap the entire label in double quotes — e.g. `A["parse(input) -> [ok]"]`, `B{"count <= limit"}`.
- **Never use bare lowercase `end` as a node ID or unquoted label** in flowcharts/agentflows/subgraphs: `end` closes blocks. Use `End`, `END`, or `done["end"]`.
- **Avoid `o` or `x` right after `---`**: `A---oB` parses as a circle-head edge and `A---xB` as a cross-head edge. Add spaces (`A --- ops`) or capitalize.
- **Sequence diagram traps**: Do not put bare `+` or `-` in `participant X as ...` display aliases (parsed as activation/deactivation), and do not start a message right after `:` with `{`.
- **Prefer YAML frontmatter over `%%{init}%%`**: Use `---\nconfig:\n  theme: neutral\n---` at the top of the diagram. Legacy directives still parse but are deprecated.
- **Mermaid v13 `look` removal**: `look: neo` / `look: classic` emit `LOOK_REMOVED`. Select a v13 theme (`default`, `dark`, `auto`, `neo`, `classic`, `redux-color`) instead. Hand-drawn sketches use `handDrawn: true` (requires `@mermaid-js/plugin-hand-drawn`).
- **Mermaid v13 Markdown labels**: Plain labels treat `**bold**` and `[links](url)` literally (emitting `MARKDOWN_NOT_READ`) in `flowchart`, `sequence`, and `class` diagrams. Wrap Markdown labels in backticks inside double quotes (`` A["`**bold**`"] ``) or set `config.markdownAlwaysOn: true`.
- **HTML in labels**: Core v13 supports `<b>`, `<i>`, `<u>`, `<s>`, `<sub>`, `<sup>`, `<br>`, and `\n` natively in SVG. Raw `<div>`/`<table>` tags render literally unless `@mermaid-js/plugin-html-labels` is registered.
- **Locked config keys**: Never set `securityLevel`, `limits`, `htmlLabels`, or `imageLabels` inside diagram frontmatter — they are integrator-only (`CONFIG_SECURE_KEY`).
- **Target renderer compatibility**: When the diagram will be rendered in an older host (e.g. GitHub Markdown or Obsidian running Mermaid v10/v11), stick to established diagram types (`flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`, `erDiagram`, `gantt`, `pie`, `gitGraph`, `mindmap`, `timeline`, `quadrantChart`, `sankey-beta`, `xychart-beta`, `architecture-beta`, `kanban`, `packet-beta`) and avoid v13-only features (`embedded-diagrams`, `json`/`yaml`, `agentflow`) unless the user targets Mermaid v13 or SVG export.
