# Mermaid Skill

An open [Agent Skill](https://agentskills.io) and [Claude Code Plugin](https://code.claude.com/docs/en/plugins/overview) for generating, debugging, validating, and rendering **[Mermaid v13](https://mermaid.js.org/)** diagrams across **34+ diagram types** — with **zero-browser** syntax validation, deterministic SVG export, and terminal Unicode/ASCII previews.

## Highlights (v2.0)

- **Mermaid v13 Ready**: Complete, VitePress-cleaned reference documentation synced from `mermaid-js/mermaid` v13 — including **Agentflow**, **JSON & YAML**, **Use Case**, **Swimlanes**, **Tree View**, **Venn**, **Ishikawa**, **Cynefin**, **Wardley Maps**, **Railroad**, **Event Modeling**, **Embedded Diagrams**, and **Grid Layout**.
- **Zero-Browser Validation & Rendering**: Bundled zero-dependency CLI ([`skills/mermaid/scripts/mermaid-tool.mjs`](skills/mermaid/scripts/mermaid-tool.mjs)) powered by Mermaid v13's DOM-free engine — no Puppeteer or Chromium required. Validates `.mmd` files and Markdown ` ```mermaid ` blocks with exact Markdown line-number mapping, renders deterministic SVGs, and previews diagrams directly as Unicode/ASCII art.
- **Cross-Agent Open Standard**: Strictly complies with the AAIF [Agent Skills Specification](https://agentskills.io/specification) (`skills/mermaid/SKILL.md`), working seamlessly across **75+ agents** via `npx skills` (Claude Code, Codex, Cursor, Windsurf, Antigravity, Gemini CLI, OpenCode, GitHub Copilot, and more) as well as Claude.ai / Skills API uploads.
- **First-Class Claude Code Plugin & Marketplace**: Includes `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` for one-command plugin installation.
- **Drift-Free Automation**: CI validates frontmatter, plugin manifests, link integrity, zero orphaned reference docs, and live Mermaid v13 CLI tests. Weekly upstream doc syncs open Pull Requests instead of silently committing unindexed files.

## Installation

### Universal — Any Agent (`npx skills`)

Works with Claude Code, Codex, Cursor, Windsurf, Antigravity, Gemini CLI, OpenCode, and 70+ other agents:

```bash
npx skills add WH-2099/mermaid-skill
```

Install globally across all projects:

```bash
npx skills add WH-2099/mermaid-skill -g
```

### Claude Code Plugin Marketplace

```bash
claude plugin marketplace add WH-2099/mermaid-skill
claude plugin install mermaid@mermaid-skill
```

Or test from a local checkout for a single session:

```bash
claude --plugin-dir ./mermaid-skill
```

### Manual Copy

```bash
git clone https://github.com/WH-2099/mermaid-skill.git
cp -r mermaid-skill/skills/mermaid /path/to/your/project/.agents/skills/
```

## Usage

Once installed, the skill activates automatically whenever you ask your agent to create, fix, explain, or validate diagrams, charts, or architecture visuals — or invoke it explicitly (e.g. `/mermaid` or `/mermaid:mermaid` in Claude Code):

```text
Draw a sequence diagram for OAuth 2.0 PKCE login and validate it
Create an agentflow diagram for our PR review pipeline
Visualize this config.yaml as a Mermaid YAML diagram and preview it in ASCII
Validate every Mermaid block in docs/architecture.md and fix any syntax errors
```

### Bundled Zero-Browser CLI

Requires Node.js 20+. Mermaid v13 is resolved automatically from local `node_modules`, `PATH`, or cached on-demand via `npx`:

```bash
# Validate every ```mermaid block in Markdown files or directories (with exact MD line numbers)
node skills/mermaid/scripts/mermaid-tool.mjs validate README.md docs/

# Validate a single diagram from stdin (add --strict to fail on Mermaid v13 warnings)
printf 'flowchart LR\n  A["Start"] --> B["Done"]\n' \
  | node skills/mermaid/scripts/mermaid-tool.mjs validate - --strict

# Render a quick terminal Unicode/ASCII preview
node skills/mermaid/scripts/mermaid-tool.mjs render docs/architecture.md --block 1 --format ascii

# Export deterministic SVG (use --static-colors for sharp/resvg/Inkscape compatibility)
node skills/mermaid/scripts/mermaid-tool.mjs render diagram.mmd --format svg --static-colors -o diagram.svg

# Extract all fenced Mermaid blocks from a Markdown file into .mmd files
node skills/mermaid/scripts/mermaid-tool.mjs extract docs/architecture.md --out-dir /tmp/diagrams
```

## Supported Diagrams (34 Types + 2 Extensions)

| Category | Diagram Types |
| --- | --- |
| **Flow, Logic & Agents** | Flowchart, Agentflow, State Diagram, Swimlanes, User Journey |
| **Software & Architecture** | Sequence Diagram, ZenUML, Class Diagram, ER Diagram, Use Case, C4 Diagram, Architecture Diagram, Block Diagram, Event Modeling, Requirement Diagram |
| **Planning & Time** | Gantt Chart, Timeline, Git Graph, Kanban |
| **Data, Metrics & Strategy** | XY Chart, Pie Chart, Sankey Diagram, Quadrant Chart, Radar Chart, Treemap, Venn Diagram, Ishikawa (Fishbone), Cynefin, Wardley Map |
| **Hierarchies & Specs** | Mindmap, Tree View, JSON & YAML Diagram, Packet Diagram, Railroad Diagram |
| **Composition & Layout** | Embedded Diagrams (`mermaid id { ... }`), Grid Layout (`layout: grid`) |

Also includes curated v13 reference guides for **Syntax Basics**, **Label Handling**, **Theming & Fonts**, **Configuration**, **Plugins & Layouts**, **TeX Math**, **CLI Reference**, and **v12 → v13 Migration**.

## Project Structure

```text
mermaid-skill/
├── .claude-plugin/
│   ├── plugin.json             # Claude Code plugin manifest
│   └── marketplace.json        # Self-hosted Claude Code plugin marketplace
├── skills/
│   └── mermaid/
│       ├── SKILL.md            # AAIF-compliant skill definition & v13 gotchas
│       ├── scripts/
│       │   └── mermaid-tool.mjs # Zero-browser Mermaid v13 validate/render/extract CLI
│       └── references/         # 44 normalized Mermaid v13 syntax & config docs
├── scripts/
│   ├── sync-docs.mjs           # Upstream Mermaid v13 doc sync & VitePress normalizer
│   └── validate-repo.mjs       # Spec, manifest, link & anti-drift validator
├── tests/
│   └── mermaid-tool.test.mjs   # Native node:test suite
└── .github/workflows/
    ├── ci.yml                  # Validation, live CLI tests & npx skills discovery
    └── sync-mermaid-docs.yml   # Weekly upstream sync (opens a PR)
```

## Development

```bash
npm run validate   # Validate SKILL.md spec, plugin manifests, and reference integrity
npm test           # Run unit + live Mermaid v13 CLI tests
npm run sync       # Re-sync and normalize docs from mermaid-js/mermaid
```

## Upgrading from v1.x

In v2.0, the skill moved from `.claude/skills/mermaid/` to the open standard path `skills/mermaid/` so it works natively with `npx skills`, Claude Code Plugins, and all AAIF-compatible agents. If you previously cloned this repo as a git submodule pointing at `.claude/skills/mermaid`, switch to `npx skills add WH-2099/mermaid-skill` or update your symlink to `skills/mermaid`.

## License

[MIT](LICENSE)
