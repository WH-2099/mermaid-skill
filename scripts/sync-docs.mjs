#!/usr/bin/env node
/**
 * Sync and normalize official Mermaid v13 syntax & config documentation
 * from `mermaid-js/mermaid` into `skills/mermaid/references/`.
 *
 * Usage:
 *   node scripts/sync-docs.mjs [--source <dir>] [--ref <git-ref>] [--dry-run]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const REFERENCES_DIR = path.join(REPO_ROOT, 'skills', 'mermaid', 'references');
const UPSTREAM_REPO = 'https://github.com/mermaid-js/mermaid.git';

/** Syntax markdown files to skip (VitePress interactive-only pages). */
const SKIP_SYNTAX_FILES = new Set(['all-examples.md']);

/**
 * Curated cross-cutting guides mapped from `packages/docs/<src>` to
 * `skills/mermaid/references/<dest>`.
 */
const EXTRA_DOCS = [
  { src: 'packages/docs/intro/syntax-reference.md', dest: 'config-syntax-basics.md' },
  { src: 'packages/docs/intro/common-label-handling.md', dest: 'config-labels.md' },
  { src: 'packages/docs/config/configuration.md', dest: 'config-configuration.md' },
  { src: 'packages/docs/config/theming.md', dest: 'config-theming.md' },
  { src: 'packages/docs/config/plugins.md', dest: 'config-plugins.md' },
  { src: 'packages/docs/config/math.md', dest: 'config-math.md' },
  { src: 'packages/docs/config/mermaidCLI.md', dest: 'config-cli.md' },
  { src: 'packages/docs/config/migration.md', dest: 'config-migration-v13.md' },
];

const ADMONITION_LABELS = {
  note: 'Note',
  info: 'Info',
  tip: 'Tip',
  warning: 'Warning',
  danger: 'Caution',
  caution: 'Caution',
};

/**
 * Normalize VitePress-flavored Mermaid docs into clean standard Markdown
 * suitable for AI agents and standard Markdown renderers.
 *
 * @param {string} raw
 * @param {string} sourceRelPath e.g. `packages/docs/syntax/flowchart.md`
 * @param {Map<string, string>} docLinkMap normalized `packages/docs/...` -> local reference filename
 * @returns {string}
 */
export function normalizeMarkdown(raw, sourceRelPath, docLinkMap) {
  let text = raw.replace(/\r\n/g, '\n');

  // 1. Strip VitePress YAML frontmatter at the top of the document.
  if (text.startsWith('---\n')) {
    const endIdx = text.indexOf('\n---\n', 4);
    if (endIdx !== -1) {
      text = text.slice(endIdx + 5).replace(/^\n+/, '');
    }
  }

  const lines = text.split('\n');
  const out = [];

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  let inAdmonitionFence = false;
  let admonitionFenceLen = 0;

  let inViteContainer = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Inside a standard code fence: pass through verbatim until closing fence.
    if (inFence) {
      out.push(line);
      const closeMatch = line.match(/^(\s*)([`~]{3,})\s*$/);
      if (closeMatch && closeMatch[2][0] === fenceChar && closeMatch[2].length >= fenceLen) {
        inFence = false;
      }
      continue;
    }

    // Inside a legacy ```note / ```warning / ````note fenced admonition block.
    if (inAdmonitionFence) {
      const closeMatch = line.match(/^([`~]{3,})\s*$/);
      if (closeMatch && closeMatch[1].length >= admonitionFenceLen) {
        inAdmonitionFence = false;
        out.push('');
        continue;
      }
      const cleanedAdm = rewriteRelativeLinks(line, sourceRelPath, docLinkMap);
      out.push(cleanedAdm.trim() === '' ? '>' : `> ${cleanedAdm}`);
      continue;
    }

    // Check for closing VitePress ::: container.
    if (inViteContainer && /^:::\s*$/.test(line)) {
      inViteContainer = false;
      out.push('');
      continue;
    }

    // Check for opening VitePress ::: container (tip, info, warning, danger, note, caution).
    const viteOpen = line.match(/^:::\s*(tip|info|warning|danger|note|caution)(?:\s+(.*))?$/i);
    if (viteOpen) {
      inViteContainer = true;
      const kind = ADMONITION_LABELS[viteOpen[1].toLowerCase()] ?? viteOpen[1];
      const title = viteOpen[2]?.trim();
      out.push(title ? `> **${kind}: ${title}**` : `> **${kind}**`);
      out.push('>');
      continue;
    }

    // Check for legacy fenced admonition (```note, ```warning, ````note, etc.).
    const admFence = line.match(/^(`{3,})(note|info|tip|warning|danger|caution)\s*$/i);
    if (admFence) {
      inAdmonitionFence = true;
      admonitionFenceLen = admFence[1].length;
      const kind = ADMONITION_LABELS[admFence[2].toLowerCase()] ?? admFence[2];
      out.push(`> **${kind}**`);
      out.push('>');
      continue;
    }

    // Check for opening code fence (including ```mermaid-example).
    const openMatch = line.match(/^(\s*)([`~]{3,})(.*)$/);
    if (openMatch) {
      const indent = openMatch[1];
      const ticks = openMatch[2];
      let info = openMatch[3];
      inFence = true;
      fenceChar = ticks[0];
      fenceLen = ticks.length;

      // Normalize ```mermaid-example (and ```mermaid-nocode if present) to ```mermaid.
      if (/^\s*mermaid-example\b/.test(info)) {
        info = info.replace(/^(\s*)mermaid-example\b/, '$1mermaid');
      }

      const renderedLine = `${indent}${ticks}${info}`;
      out.push(inViteContainer ? `> ${renderedLine}` : renderedLine);
      continue;
    }

    // Drop single-line HTML comments outside code blocks (e.g. <!-- expect: valid -->).
    if (/^\s*<!--.*-->\s*$/.test(line)) {
      continue;
    }

    let cleaned = line;

    // Strip VitePress explicit heading anchors `{#some-anchor}` on heading lines.
    if (/^#{1,6}\s/.test(cleaned)) {
      cleaned = cleaned.replace(/\s*\{#[^}]+\}\s*$/, '');
    }

    // Rewrite relative Markdown links `[text](target)` and local images outside inline code.
    cleaned = rewriteRelativeLinks(cleaned, sourceRelPath, docLinkMap);

    if (inViteContainer) {
      out.push(cleaned.trim() === '' ? '>' : `> ${cleaned}`);
    } else {
      out.push(cleaned);
    }
  }

  let result = out.join('\n');

  // Remove empty trailing blockquote lines (`>` immediately followed by blank line).
  result = result.replace(/\n>\n\n/g, '\n\n');
  // Collapse 3+ consecutive newlines to 2.
  result = result.replace(/\n{3,}/g, '\n\n');
  return `${result.trim()}\n`;
}

/**
 * Rewrite relative markdown links and images (outside inline code spans) so
 * cross-references point to sibling files in `skills/mermaid/references/` when
 * synced, or to canonical upstream URLs otherwise.
 *
 * @param {string} line
 * @param {string} sourceRelPath
 * @param {Map<string, string>} docLinkMap
 */
function rewriteRelativeLinks(line, sourceRelPath, docLinkMap) {
  const sourceDir = path.posix.dirname(sourceRelPath);

  // Match standalone inline code spans first (to leave them untouched), otherwise match
  // Markdown links/images (allowing inline code inside the `[label]`).
  const tokenRe = /(`+[^`]*`+)|(!?)\[((?:[^\]`]|`+[^`]*`+)*)\]\(([^)\s]+)(\s+"[^"]*")?\)/g;

  return line.replace(tokenRe, (match, codeSpan, bang, label, rawTarget, title = '') => {
    if (codeSpan !== undefined) {
      return codeSpan;
    }

    if (
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('#') ||
      rawTarget.startsWith('mailto:') ||
      rawTarget.startsWith('data:')
    ) {
      return match;
    }

    const hashIdx = rawTarget.indexOf('#');
    const pathPart = hashIdx === -1 ? rawTarget : rawTarget.slice(0, hashIdx);
    const hashPart = hashIdx === -1 ? '' : rawTarget.slice(hashIdx);

    if (!pathPart) {
      return match;
    }

    const resolved = path.posix.normalize(
      pathPart.startsWith('/') ? path.posix.join('packages/docs', pathPart) : path.posix.join(sourceDir, pathPart),
    );

    if (bang === '!') {
      if (resolved.startsWith('packages/docs/')) {
        return `![${label}](https://raw.githubusercontent.com/mermaid-js/mermaid/develop/${resolved}${title})`;
      }
      return match;
    }

    const candidateMd = resolved.endsWith('.md')
      ? resolved
      : resolved.endsWith('.html')
        ? resolved.replace(/\.html$/, '.md')
        : `${resolved}.md`;

    const mappedLocal = docLinkMap.get(resolved) ?? docLinkMap.get(candidateMd);
    if (mappedLocal) {
      return `[${label}](${mappedLocal}${hashPart}${title})`;
    }

    if (resolved.startsWith('packages/docs/')) {
      const sitePath = resolved
        .slice('packages/docs/'.length)
        .replace(/\/index\.md$/, '/')
        .replace(/\.md$/, '.html');
      return `[${label}](https://mermaid.js.org/${sitePath}${hashPart}${title})`;
    }

    return match;
  });
}

function sparseCloneUpstream(ref) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-docs-sync-'));
  const cloneArgs = ['clone', '--depth', '1', '--filter=blob:none', '--sparse'];
  if (ref) {
    cloneArgs.push('--branch', ref);
  }
  cloneArgs.push(UPSTREAM_REPO, tmpDir);

  execFileSync('git', cloneArgs, { stdio: 'inherit' });
  execFileSync(
    'git',
    ['-C', tmpDir, 'sparse-checkout', 'set', 'packages/docs/syntax', 'packages/docs/config', 'packages/docs/intro', 'packages/mermaid'],
    { stdio: 'inherit' },
  );
  return tmpDir;
}

function main() {
  const { values } = parseArgs({
    options: {
      source: { type: 'string' },
      ref: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(`Usage: node scripts/sync-docs.mjs [options]

Options:
  --source <dir>  Use an existing local checkout of mermaid-js/mermaid
  --ref <ref>     Git branch or tag to clone when --source is omitted
  --dry-run       Show what would be synced without writing files
  -h, --help      Show this help message`);
    return;
  }

  let sourceDir = values.source ? path.resolve(values.source) : null;
  let ownedTmpDir = null;

  try {
    if (!sourceDir) {
      ownedTmpDir = sparseCloneUpstream(values.ref);
      sourceDir = ownedTmpDir;
    }

    const syntaxDir = path.join(sourceDir, 'packages', 'docs', 'syntax');
    if (!fs.existsSync(syntaxDir)) {
      throw new Error(`Expected Mermaid v13 docs at ${syntaxDir} (not found).`);
    }

    // Build complete source -> destination map first so relative links resolve accurately.
    const entries = [];
    const syntaxFiles = fs
      .readdirSync(syntaxDir)
      .filter((f) => f.endsWith('.md') && !SKIP_SYNTAX_FILES.has(f))
      .sort();

    for (const file of syntaxFiles) {
      entries.push({
        src: path.posix.join('packages/docs/syntax', file),
        dest: file,
      });
    }

    for (const extra of EXTRA_DOCS) {
      if (fs.existsSync(path.join(sourceDir, extra.src))) {
        entries.push(extra);
      } else {
        console.warn(`Warning: optional upstream doc not found: ${extra.src}`);
      }
    }

    const docLinkMap = new Map(entries.map((e) => [e.src, e.dest]));

    // Read upstream version if available.
    let upstreamVersion = 'unknown';
    const pkgPath = path.join(sourceDir, 'packages', 'mermaid', 'package.json');
    if (fs.existsSync(pkgPath)) {
      upstreamVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version ?? 'unknown';
    }

    if (values['dry-run']) {
      console.log(`Dry run (upstream mermaid@${upstreamVersion}): would sync ${entries.length} files to ${REFERENCES_DIR}`);
      for (const e of entries) {
        console.log(`  ${e.src} -> ${e.dest}`);
      }
      return;
    }

    fs.rmSync(REFERENCES_DIR, { recursive: true, force: true });
    fs.mkdirSync(REFERENCES_DIR, { recursive: true });

    let totalBytes = 0;
    for (const entry of entries) {
      const raw = fs.readFileSync(path.join(sourceDir, entry.src), 'utf8');
      const normalized = normalizeMarkdown(raw, entry.src, docLinkMap);
      fs.writeFileSync(path.join(REFERENCES_DIR, entry.dest), normalized, 'utf8');
      totalBytes += Buffer.byteLength(normalized, 'utf8');
    }

    console.log(
      `Synced ${entries.length} reference files from mermaid@${upstreamVersion} (${(totalBytes / 1024).toFixed(1)} KiB) -> ${path.relative(REPO_ROOT, REFERENCES_DIR)}`,
    );
  } finally {
    if (ownedTmpDir) {
      fs.rmSync(ownedTmpDir, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
