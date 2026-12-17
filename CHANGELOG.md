# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-17

### Breaking Changes

- Moved the canonical skill directory from `.claude/skills/mermaid/` to `skills/mermaid/` to conform to the open AAIF [Agent Skills](https://agentskills.io/specification) layout, `npx skills`, and multi-CLI plugin conventions.
- Removed non-standard frontmatter keys from `SKILL.md` (`allowed-tools`, nested `argument-hint`) so the skill validates cleanly across all AAIF clients, Claude.ai, and the Skills API.
- Updated reference documentation from Mermaid v11/v12 to **Mermaid v13.0.0** (replacing deprecated `config-directives.md`, `config-layouts.md`, and `config-tidy-tree.md` with the v13 config/plugin/label/CLI/migration guides).

### Added

- **Multi-CLI Native Plugin & Marketplace Distribution** (all sharing `skills/mermaid/` as a single source of truth):
  - **Open Agent Plugins 1.0** (`plugin.json` at root, strict closed schema `agent-plugins.org/schemas/1.0.0/plugin.schema.json`) + portable icons (`assets/icon.png` 512×512 and `assets/icon.svg`).
  - **Google Antigravity (`agy`)**: `.antigravity-plugin/plugin.json` with `displayName`, `logo`, `category`, and `suggestedPrompts`.
  - **OpenAI Codex CLI & ChatGPT**: `.codex-plugin/plugin.json` (with UI `interface` metadata & `defaultPrompt`) and `.agents/plugins/marketplace.json`.
  - **Claude Code**: `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`.
  - **GitHub Copilot CLI & VS Code**: `.github/plugin/marketplace.json` paired with root `plugin.json`.
  - **Cursor**: `.cursor-plugin/plugin.json` and `.cursor-plugin/marketplace.json`.
  - **Gemini CLI**: `gemini-extension.json`.
- **Zero-browser Mermaid v13 CLI (`skills/mermaid/scripts/mermaid-tool.mjs`)**:
  - `validate`: validates `.mmd`/`.mermaid` files, Markdown ` ```mermaid ` blocks, directories, or stdin with exact Markdown line-number remapping, `--strict` warning checks, and `--json` output.
  - `render`: renders deterministic SVG (`--format svg`, `--static-colors`, `--theme`) and terminal Unicode/ASCII previews (`--format ascii`, `--charset`, `--width`) without Puppeteer or Chromium.
  - `extract` & `types`: extract fenced Mermaid blocks from Markdown and list local reference files.
- **11 new Mermaid v13 diagram types & 2 cross-diagram extensions** indexed in `SKILL.md` (34 diagram types total):
  - `agentflow`, `json` (JSON & YAML), `usecase`, `swimlanes`, `treeView`, `venn`, `ishikawa`, `cynefin`, `wardley`, `railroad`, `eventmodeling`, plus `embedded-diagrams` and `grid-layout`.
- **Documentation normalizer (`scripts/sync-docs.mjs`)**: pulls Mermaid v13 docs from `packages/docs/`, strips VitePress frontmatter/containers/anchors, normalizes `mermaid-example` fences to `mermaid`, and rewrites relative links.
- **Multi-CLI repository validator (`scripts/validate-repo.mjs`)**, native `node:test` test suite (`tests/mermaid-tool.test.mjs`), and GitHub Actions CI workflow (`.github/workflows/ci.yml`).

### Changed

- Rewrote `skills/mermaid/SKILL.md` with an optimized trigger description, concise 34-type selection catalog, Mermaid v13 breaking-change gotchas, common parser pitfalls, and a validation-first workflow.
- Upgraded `.github/workflows/sync-mermaid-docs.yml` for Mermaid v13's `packages/docs/` layout and switched from direct `main` commits to automated Pull Requests with validation reporting.
- Rewrote `README.md` with dual installation matrices for native CLI plugins and `npx skills`.

## [1.0.0] - 2026-01-23

- Initial Claude Code skill under `.claude/skills/mermaid/` supporting 23 Mermaid diagram types with weekly GitHub Actions doc sync.
