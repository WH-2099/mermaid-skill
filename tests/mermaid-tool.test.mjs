import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { normalizeMarkdown } from '../scripts/sync-docs.mjs';
import { parseSkillFrontmatter, validateRepo } from '../scripts/validate-repo.mjs';
import { extractMermaidBlocks, remapErrorLine } from '../skills/mermaid/scripts/mermaid-tool.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const TOOL_PATH = path.join(REPO_ROOT, 'skills', 'mermaid', 'scripts', 'mermaid-tool.mjs');

function runTool(args, options = {}) {
  return spawnSync(process.execPath, [TOOL_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    ...options,
  });
}

describe('extractMermaidBlocks & remapErrorLine', () => {
  it('extracts multiple fenced mermaid blocks with accurate 1-based line spans', () => {
    const md = [
      '# Doc',
      '',
      '```js',
      'const x = 1;',
      '```',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '~~~~mermaid',
      'pie',
      '  "A" : 60',
      '  "B" : 40',
      '~~~~',
      '',
    ].join('\n');

    const blocks = extractMermaidBlocks(md);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].index, 1);
    assert.equal(blocks[0].fenceLine, 7);
    assert.equal(blocks[0].startLine, 8);
    assert.equal(blocks[0].endLine, 9);
    assert.equal(blocks[0].code, 'flowchart LR\n  A --> B');

    assert.equal(blocks[1].index, 2);
    assert.equal(blocks[1].fenceLine, 12);
    assert.equal(blocks[1].startLine, 13);
    assert.equal(blocks[1].endLine, 15);
    assert.equal(remapErrorLine(2, blocks[1].startLine), 14);
  });

  it('ignores nested triple-backticks inside a 4-backtick outer fence', () => {
    const md = [
      '````markdown',
      '```mermaid',
      'flowchart LR',
      '  NotReal --> Block',
      '```',
      '````',
      '',
      '```mermaid',
      'flowchart TD',
      '  Real --> Block',
      '```',
    ].join('\n');

    const blocks = extractMermaidBlocks(md);
    assert.equal(blocks.length, 1);
    assert.match(blocks[0].code, /Real --> Block/);
  });
});

describe('normalizeMarkdown (sync-docs.mjs)', () => {
  it('strips VitePress frontmatter, normalizes fences & admonitions, and rewrites links safely', () => {
    const raw = [
      '---',
      'title: Demo',
      '---',
      '',
      '# Demo {#demo-id}',
      '',
      'See [`plugins`](../config/plugins.md#icons) and plain `[text](url)` example.',
      '',
      '::: warning Watch out',
      'Use quotes.',
      ':::',
      '',
      '```mermaid-example',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '```note',
      'See [Theming](../config/theming.md).',
      '```',
    ].join('\n');

    const linkMap = new Map([
      ['packages/docs/config/plugins.md', 'config-plugins.md'],
      ['packages/docs/config/theming.md', 'config-theming.md'],
    ]);

    const normalized = normalizeMarkdown(raw, 'packages/docs/syntax/demo.md', linkMap);
    assert.ok(!normalized.startsWith('---'));
    assert.ok(normalized.includes('# Demo\n'));
    assert.ok(!normalized.includes('{#demo-id}'));
    assert.ok(normalized.includes('[`plugins`](config-plugins.md#icons)'));
    assert.ok(normalized.includes('`[text](url)`'));
    assert.ok(normalized.includes('> **Warning: Watch out**'));
    assert.ok(normalized.includes('```mermaid\nflowchart LR'));
    assert.ok(!normalized.includes('```mermaid-example'));
    assert.ok(normalized.includes('> See [Theming](config-theming.md).'));
  });
});

describe('validateRepo (validate-repo.mjs)', () => {
  it('passes all AAIF spec, reference integrity, and multi-CLI plugin/marketplace checks', () => {
    const result = validateRepo();
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.ok(result.stats.manifestsChecked >= 11);
    assert.ok(result.stats.referenceFiles >= 40);
    assert.ok(result.stats.skillLines <= 500);
  });

  it('rejects missing frontmatter delimiters cleanly', () => {
    assert.throws(() => parseSkillFrontmatter('# No frontmatter'), /YAML frontmatter/);
  });
});

describe('mermaid-tool.mjs CLI (live Mermaid v13)', () => {
  it('validates new Mermaid v13 diagram types (agentflow, json, yaml, usecase, embedded)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-skill-test-'));
    try {
      const mdPath = path.join(tmpDir, 'v13-showcase.md');
      fs.writeFileSync(
        mdPath,
        [
          '# Mermaid v13 Showcase',
          '',
          '```mermaid',
          'agentflow TB',
          '  flow reviewer["Review Agent"]',
          '    read["Read diff"]@{ shape: task } --> lint["run_linter"]@{ shape: tool }',
          '  end',
          '```',
          '',
          '```mermaid',
          'json',
          '{"name": "mermaid-skill", "version": 2, "mermaid": 13}',
          '```',
          '',
          '```mermaid',
          'yaml',
          'skill: mermaid',
          'features:',
          '  - zero-browser',
          '  - ascii',
          '```',
          '',
          '```mermaid',
          'usecase',
          '  actor User',
          '  Generate("Generate Diagram")',
          '  User --> Generate',
          '```',
          '',
          '```mermaid',
          'flowchart LR',
          '  Start([Request]) --> auth',
          '  mermaid auth["Auth"] {',
          '    sequenceDiagram',
          '      Client->>API: Token',
          '      API-->>Client: 200 OK',
          '  }',
          '  auth --> Done([Response])',
          '```',
          '',
        ].join('\n'),
        'utf8',
      );

      const res = runTool(['validate', mdPath, '--json']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      const report = JSON.parse(res.stdout);
      assert.equal(report.ok, true);
      assert.equal(report.total, 5);
      assert.equal(report.failed, 0);
      assert.match(report.mermaidVersion, /^13\./);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('remaps syntax error line numbers accurately to the Markdown source line', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-skill-err-'));
    try {
      const mdPath = path.join(tmpDir, 'broken.md');
      fs.writeFileSync(
        mdPath,
        [
          '# Line 1',
          '',
          '```mermaid',
          'flowchart LR',
          '  Good --> Node',
          '```',
          '',
          '```mermaid', // line 8
          'flowchart TD', // line 9 (block line 1)
          '  A[unquoted (paren)] --> B', // line 10 (block line 2)
          '```',
        ].join('\n'),
        'utf8',
      );

      const res = runTool(['validate', mdPath, '--json']);
      assert.equal(res.status, 1);
      const report = JSON.parse(res.stdout);
      assert.equal(report.ok, false);
      assert.equal(report.passed, 1);
      assert.equal(report.failed, 1);
      assert.equal(report.results[1].error.blockLine, 2);
      assert.equal(report.results[1].error.line, 10);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails under --strict when Mermaid v13 emits a warning (e.g. removed look option)', () => {
    const diagram = ['---', 'config:', '  look: neo', '---', 'flowchart LR', '  A --> B'].join('\n');

    const lenient = runTool(['validate', '-', '--json'], { input: diagram });
    assert.equal(lenient.status, 0);
    const lenientReport = JSON.parse(lenient.stdout);
    assert.ok(lenientReport.warnings >= 1);

    const strict = runTool(['validate', '-', '--strict', '--json'], { input: diagram });
    assert.equal(strict.status, 1);
  });

  it('renders ASCII (unicode and pure 7-bit ascii) and SVG (with --static-colors) cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-skill-render-'));
    try {
      const diagram = 'flowchart LR\n  Start --> EndNode\n';

      const unicodeRes = runTool(['render', '-', '--format', 'ascii', '--charset', 'unicode'], { input: diagram });
      assert.equal(unicodeRes.status, 0, unicodeRes.stderr);
      assert.match(unicodeRes.stdout, /Start/);
      assert.match(unicodeRes.stdout, /EndNode/);

      const asciiRes = runTool(['render', '-', '--format', 'ascii', '--charset', 'ascii'], { input: diagram });
      assert.equal(asciiRes.status, 0, asciiRes.stderr);
      assert.ok(/^[\x00-\x7F]+$/.test(asciiRes.stdout), 'Expected pure 7-bit ASCII output');

      const svgPath = path.join(tmpDir, 'out.svg');
      const svgRes = runTool(['render', '-', '--format', 'svg', '--static-colors', '-o', svgPath, '--json'], {
        input: diagram,
      });
      assert.equal(svgRes.status, 0, svgRes.stderr);
      const meta = JSON.parse(svgRes.stdout);
      assert.equal(meta.format, 'svg');
      assert.ok(fs.existsSync(svgPath));
      const svgContent = fs.readFileSync(svgPath, 'utf8');
      assert.ok(svgContent.startsWith('<svg'));
      assert.ok(!svgContent.includes('var(--mermaid-'), 'Expected static colors without CSS variables');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('extracts blocks to disk and renders a specific --block from Markdown', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-skill-extract-'));
    try {
      const mdPath = path.join(tmpDir, 'multi.md');
      const outDir = path.join(tmpDir, 'blocks');
      fs.writeFileSync(
        mdPath,
        '```mermaid\nflowchart LR\n  One --> Two\n```\n\n```mermaid\nflowchart LR\n  Alpha --> Beta\n```\n',
        'utf8',
      );

      const extRes = runTool(['extract', mdPath, '--out-dir', outDir, '--json']);
      assert.equal(extRes.status, 0, extRes.stderr);
      const extData = JSON.parse(extRes.stdout);
      assert.equal(extData.count, 2);
      assert.ok(fs.existsSync(path.join(outDir, 'block-01.mmd')));
      assert.ok(fs.existsSync(path.join(outDir, 'block-02.mmd')));

      const block2Res = runTool(['render', mdPath, '--block', '2', '--format', 'ascii']);
      assert.equal(block2Res.status, 0, block2Res.stderr);
      assert.match(block2Res.stdout, /Alpha/);
      assert.match(block2Res.stdout, /Beta/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('lists local reference docs via types --json', () => {
    const out = execFileSync(process.execPath, [TOOL_PATH, 'types', '--json'], { encoding: 'utf8' });
    const parsed = JSON.parse(out);
    assert.ok(parsed.diagramRefs.includes('agentflow.md'));
    assert.ok(parsed.diagramRefs.includes('json.md'));
    assert.ok(parsed.configRefs.includes('config-migration-v13.md'));
  });
});
