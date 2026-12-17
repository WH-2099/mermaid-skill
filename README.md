# Mermaid Skill & Multi-CLI Agent Plugin

<p align="center">
  <img src="assets/icon.svg" alt="Mermaid Diagrams Plugin" width="96" height="96" />
</p>

An open [Agent Skill](https://agentskills.io) and universal **[Agent Plugin](https://agent-plugins.org)** for generating, debugging, validating, and rendering **[Mermaid v13](https://mermaid.js.org/)** diagrams across **34+ diagram types** — with **zero-browser** syntax validation, deterministic SVG export, and terminal Unicode/ASCII previews.

Ships as **both** a portable Skill (`skills/mermaid/`) and a native **Plugin / Extension** for **Antigravity**, **Codex CLI**, **Claude Code**, **GitHub Copilot CLI / VS Code**, **Cursor**, **Gemini CLI**, and any [Agent Plugins 1.0](https://agent-plugins.org) client — backed by one single source of truth.

## Highlights (v2.0)

- **Dual Distribution — Skill + Native Multi-CLI Plugin**: Install as a standalone skill via `npx skills` (75+ agents) **or** as a native plugin in Antigravity, OpenAI Codex CLI, Claude Code, GitHub Copilot CLI / VS Code, Cursor, and Gemini CLI. Pick **one** install method per agent to avoid duplicate skill entries.
- **Mermaid v13 Ready**: Complete, VitePress-cleaned reference documentation synced from `mermaid-js/mermaid` v13 — including **Agentflow**, **JSON & YAML**, **Use Case**, **Swimlanes**, **Tree View**, **Venn**, **Ishikawa**, **Cynefin**, **Wardley Maps**, **Railroad**, **Event Modeling**, **Embedded Diagrams**, and **Grid Layout**.
- **Zero-Browser Validation & Rendering**: Bundled zero-dependency CLI ([`skills/mermaid/scripts/mermaid-tool.mjs`](skills/mermaid/scripts/mermaid-tool.mjs)) powered by Mermaid v13's DOM-free engine — no Puppeteer or Chromium required. Validates `.mmd` files and Markdown ` ```mermaid ` blocks with exact Markdown line-number mapping, exports deterministic SVGs, and previews diagrams as Unicode/ASCII art.
- **Drift-Free Automation**: CI strictly validates AAIF `SKILL.md` frontmatter, all 11 plugin/marketplace manifests, portable `assets/` icon rules, bidirectional doc links, zero orphaned files, and live Mermaid v13 CLI tests. Weekly upstream doc syncs open Pull Requests for review.

## Installation

### Option A — Install as a Native Plugin (Recommended per CLI)

| Coding CLI / Client | Manifest(s) | Install Command |
| --- | --- | --- |
| **Google Antigravity (`agy`)** | `.antigravity-plugin/plugin.json` + `plugin.json` | `agy plugin install https://github.com/WH-2099/mermaid-skill` |
| **OpenAI Codex CLI** | `.codex-plugin/plugin.json` + `plugin.json` + `.agents/plugins/marketplace.json` | `codex plugin marketplace add WH-2099/mermaid-skill` *(then enable `mermaid@mermaid-skill` via `/plugins` or `.codex/config.toml`)* |
| **Claude Code** | `.claude-plugin/plugin.json` + `.claude-plugin/marketplace.json` | `claude plugin marketplace add WH-2099/mermaid-skill && claude plugin install mermaid@mermaid-skill` |
| **GitHub Copilot CLI / VS Code** | `plugin.json` + `.github/plugin/marketplace.json` | `copilot plugin install WH-2099/mermaid-skill` *(or `copilot plugin marketplace add WH-2099/mermaid-skill && copilot plugin install mermaid@mermaid-skill`)* |
| **Cursor** | `.cursor-plugin/plugin.json` + `.cursor-plugin/marketplace.json` + `plugin.json` | Add `WH-2099/mermaid-skill` as a marketplace, or clone into `~/.cursor/plugins/local/mermaid-skill` |
| **Gemini CLI** | `gemini-extension.json` | `gemini extensions install https://github.com/WH-2099/mermaid-skill` |
| **Any Agent Plugins 1.0 Client** | `plugin.json` (`agent-plugins.org` v1.0.0) | Point your client at `https://github.com/WH-2099/mermaid-skill` or a local clone |

#### Local / One-Session Plugin Testing

```bash
git clone https://github.com/WH-2099/mermaid-skill.git

# Antigravity CLI
agy plugin install ./mermaid-skill

# Codex CLI
codex plugin marketplace add ./mermaid-skill

# Claude Code (single session)
claude --plugin-dir ./mermaid-skill

# GitHub Copilot CLI
copilot plugin install ./mermaid-skill

# Gemini CLI (symlink for live edits)
gemini extensions link ./mermaid-skill
```

### Option B — Install as a Portable Agent Skill (`npx skills`)

Works across **75+ agents** (Claude Code, Codex, Cursor, Windsurf, Antigravity, Gemini CLI, OpenCode, Cline, GitHub Copilot, etc.):

```bash
# Project-local install
npx skills add WH-2099/mermaid-skill

# Global install across all projects
npx skills add WH-2099/mermaid-skill -g
```

Or copy `skills/mermaid/` manually into your agent's skills directory (`.agents/skills/`, `.claude/skills/`, etc.):

```bash
git clone https://github.com/WH-2099/mermaid-skill.git
cp -r mermaid-skill/skills/mermaid /path/to/your/project/.agents/skills/
```

## Usage

Once installed, the skill activates automatically whenever you ask your agent to create, fix, explain, or validate diagrams, charts, or architecture visuals — or invoke it explicitly (e.g. `/mermaid`, `$mermaid`, or `/mermaid:mermaid` depending on your CLI):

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
├── plugin.json                         # Open Agent Plugins 1.0 portable manifest
├── gemini-extension.json               # Gemini CLI extension manifest
├── assets/
│   ├── icon.png                        # Portable 512×512 PNG plugin icon
│   └── icon.svg                        # Vector SVG plugin icon
├── .antigravity-plugin/
│   └── plugin.json                     # Google Antigravity native manifest
├── .codex-plugin/
│   └── plugin.json                     # OpenAI Codex CLI & ChatGPT manifest
├── .agents/plugins/
│   └── marketplace.json                # OpenAI Codex marketplace catalog
├── .claude-plugin/
│   ├── plugin.json                     # Claude Code plugin manifest
│   └── marketplace.json                # Claude Code marketplace catalog
├── .cursor-plugin/
│   ├── plugin.json                     # Cursor plugin manifest
│   └── marketplace.json                # Cursor marketplace catalog
├── .github/
│   ├── plugin/marketplace.json         # GitHub Copilot CLI & VS Code marketplace
│   └── workflows/
│       ├── ci.yml                      # Validation, live CLI tests & npx skills check
│       └── sync-mermaid-docs.yml       # Weekly Mermaid v13 doc sync (opens a PR)
├── skills/mermaid/                     # Single source of truth for Skill & all Plugins
│   ├── SKILL.md                        # AAIF-compliant skill instructions & v13 gotchas
│   ├── scripts/mermaid-tool.mjs        # Zero-browser Mermaid v13 validate/render/extract CLI
│   └── references/                     # 44 normalized Mermaid v13 syntax & config docs
├── scripts/
│   ├── sync-docs.mjs                   # Upstream Mermaid v13 doc sync & VitePress normalizer
│   └── validate-repo.mjs               # AAIF spec + 11-manifest schema & parity validator
└── tests/
    └── mermaid-tool.test.mjs           # Native node:test suite
```

## Development

```bash
npm run validate   # Validate SKILL.md, all 11 CLI plugin/marketplace manifests, icons & links
npm test           # Run unit + live Mermaid v13 CLI tests
npm run sync       # Re-sync and normalize docs from mermaid-js/mermaid
```

## Upgrading from v1.x

In v2.0, the skill moved from `.claude/skills/mermaid/` to the open standard path `skills/mermaid/` and added native plugin manifests for Antigravity, Codex CLI, Claude Code, Copilot CLI, Cursor, Gemini CLI, and Open Agent Plugins 1.0. If you previously cloned this repo as a git submodule pointing at `.claude/skills/mermaid`, switch to your CLI's plugin install command above, run `npx skills add WH-2099/mermaid-skill`, or update your symlink to `skills/mermaid`.

## License

[MIT](LICENSE)
