# JSON & YAML Diagrams

> **Warning**
>
> JSON and YAML diagrams are in beta. Diagrams start with the `json` or `yaml` keyword (`json-beta` and `yaml-beta` also work as aliases), and the syntax may still change in a backwards-incompatible way before it is declared stable.

> **Tip**
>
> **New in Mermaid v13.** Both `json` and `yaml` diagrams are powered by `@mermaid-js/diagram-json` (included in `mermaid`) and support SVG as well as `{ format: 'ascii' }` plain-text rendering.

Paste any valid JSON value, or a YAML document without tags (`!!str`, `!custom`) or complex `?` keys, below a `json` or `yaml` header to render its structure as nested key-value cards and linked records.

---

## JSON Diagram (`json`)

Start with `json` on its own line, optionally add layout/styling statements (`direction`, `classDef`, `class`, `style`, or fold directives), and write strict RFC 8259 JSON:

```mermaid
---
title: Service Manifest
---
json
direction LR
classDef accent fill:#fef3c7,stroke:#d97706

{
  "service": "checkout",
  "version": 3,
  "regions": ["us-east", "eu-west"],
  "retry": {
    "attempts": 3,
    "backoff": "250ms"
  },
  "database": {
    "engine": "postgres",
    "poolSize": 20
  }
}

class retry accent
```

---

## YAML Diagram (`yaml`)

Start with `yaml` on its own line, place any optional Mermaid statements (`direction`, `classDef`, `class`, `style`, folds) **before** the YAML body, and write standard YAML (`#` comments are supported inside the YAML body). Tags (`!!str`, `!custom`) and complex `?` mapping keys are not supported and report a syntax error:

```mermaid
yaml
direction LR

name: deploy-docs
on:
  push:
    branches:
      - develop
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pnpm build
```

---

## Collapsing Subtrees & Styling Paths

Address any nested value using dot and bracket paths (`retry`, `regions[0]`, `jobs.build.steps`, `["key with spaces"]`, or `$` for the root document):

- **Collapse or expand a subtree:** `<path>@{ view: collapsed }` (or `view: expanded` when `json.collapseDepth` is set in config). When `@mermaid-js/plugin-interactions` is registered and `mount()` / `run()` is used, readers can click folded nodes interactively!
- **Style specific paths:** `style database fill:#e0f2fe,stroke:#0284c7` or `class retry,database highlight`.

```mermaid
json
database@{ view: collapsed }

{
  "app": "billing",
  "status": "healthy",
  "database": {
    "host": "db.internal",
    "port": 5432,
    "replicas": 3
  }
}
```
