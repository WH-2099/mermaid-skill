# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-17

### Breaking Changes

- Moved the canonical skill directory from `.claude/skills/mermaid/` to `skills/mermaid/` to conform to the open AAIF [Agent Skills](https://agentskills.io/specification) layout, `npx skills`, and Claude Code's standard plugin structure.
- Removed non-standard frontmatter keys from `SKILL.md` (`allowed-tools`, nested `argument-hint`) so the skill validates cleanly across all AAIF clients, Claude.ai, and the Skills API.
- Updated reference documentation from Mermaid v11/v12 to **Mermaid v13.0.0** (replacing deprecated `config-directives.md`, `config-layouts.md`, and `config-tidy-tree.md` with the v13 config/plugin/label/CLI/migration guides).

### Added

- **Zero-browser Mermaid v13 CLI (`skills/mermaid/scripts/mermaid-tool.mjs`)**:
  - `validate`: validates `.mmd`/`.mermaid` files, Markdown ` ```mermaid ` blocks, directories, or stdin with exact Markdown line-number remapping, `--strict` warning checks, and `--json` output.
  - `render`: renders deterministic SVG (`--format svg`, `--static-colors`, `--theme`) and terminal Unicode/ASCII previews (`--format ascii`, `--charset`, `--width`) without Puppeteer or Chromium.
  - `extract` & `types`: extract fenced Mermaid blocks from Markdown and list local reference files.
- **11 new Mermaid v13 diagram types & 2 cross-diagram extensions** indexed in `SKILL.md` (34 diagram types total):
  - `agentflow`, `json` (JSON & YAML), `usecase`, `swimlanes`, `treeView`, `venn`, `ishikawa`, `cynefin`, `wardley`, `railroad`, `eventmodeling`, plus `embedded-diagrams` and `grid-layout`.
- **Claude Code Plugin & Marketplace manifests** (`.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`) enabling `claude plugin marketplace add WH-2099/mermaid-skill`.
- **Documentation normalizer (`scripts/sync-docs.mjs`)**: pulls Mermaid v13 docs from `packages/docs/`, strips VitePress frontmatter/containers/anchors, normalizes `mermaid-example` fences to `mermaid`, and rewrites relative links.
- **Repository validator (`scripts/validate-repo.mjs`)**, native `node:test` test suite (`tests/mermaid-tool.test.mjs`), and GitHub Actions CI workflow (`.github/workflows/ci.yml`).

### Changed

- Rewrote `skills/mermaid/SKILL.md` with an optimized trigger description, concise 34-type selection catalog, Mermaid v13 breaking-change gotchas, common parser pitfalls, and a validation-first workflow.
- Upgraded `.github/workflows/sync-mermaid-docs.yml` for Mermaid v13's `packages/docs/` layout and switched from direct `main` commits to automated Pull Requests with validation reporting.
- Rewrote `README.md` with installation guides for `npx skills`, Claude Code Plugin Marketplace, and manual setups.

## [1.0.0] - 2026-01-23

- Initial Claude Code skill under `.claude/skills/mermaid/` supporting 23 Mermaid diagram types with weekly GitHub Actions doc sync.
