#!/usr/bin/env node
/**
 * Zero-dependency CLI helper for validating, extracting, and rendering Mermaid v13
 * diagrams (SVG and Unicode/ASCII) in pure Node.js without a headless browser.
 *
 * Requires Node.js >= 20. Resolves Mermaid v13 automatically from local node_modules,
 * PATH, cache, or on-demand via `npx mermaid@13`.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.resolve(__dirname, '..');
const REFERENCES_DIR = path.join(SKILL_ROOT, 'references');
const CACHE_FILE = path.join(os.tmpdir(), 'mermaid-skill-v13-entry.txt');

const MARKDOWN_EXTS = new Set(['.md', '.mdx', '.markdown']);
const DIAGRAM_EXTS = new Set(['.mmd', '.mermaid']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', '.next', '.vitepress']);

const EXIT_OK = 0;
const EXIT_DIAGRAM_ERROR = 1;
const EXIT_USAGE_ERROR = 2;

const HELP_TEXT = `Usage: node scripts/mermaid-tool.mjs <command> [options]

Validate, extract, and render Mermaid v13 diagrams without a browser.

Commands:
  validate <path...>     Validate .mmd/.mermaid files, .md/.mdx files, or directories
                         Pass "-" or --stdin to validate a diagram from stdin
  render <file|->        Render a diagram to SVG or Unicode/ASCII text
  extract <markdown>     Extract fenced \`\`\`mermaid blocks from a Markdown file
  types                  List available local references and Mermaid v13 diagram types

Validate options:
  --stdin                Read diagram source from stdin (or pass "-" as target)
  --strict               Fail (exit 1) on Mermaid warnings as well as errors
  --json                 Emit machine-readable JSON report to stdout

Render options:
  --format svg|ascii     Output format (default: svg if --output ends with .svg, else ascii)
  --output, -o <file>    Write rendered output to file instead of stdout
  --block <N>            1-based block index when rendering from a Markdown file (default: 1)
  --theme <name>         Override Mermaid v13 theme (default, dark, auto, neutral, base, ...)
  --charset unicode|ascii  Glyph set for ASCII format (default: unicode)
  --width <N|auto>       Max column width for ASCII format
  --static-colors        Emit static hex/RGB instead of --mermaid-* CSS variables (SVG)
  --warnings             Print non-fatal warnings to stderr
  --json                 Emit JSON metadata (and output when --output is omitted)

Extract options:
  --out-dir <dir>        Write extracted blocks as block-01.mmd, block-02.mmd, ...
  --json                 Emit JSON array of blocks to stdout

Exit codes:
  0  Success (all diagrams valid / rendered)
  1  Diagram syntax/render error (or warning with --strict)
  2  CLI usage, file I/O, or unsupported format error

Examples:
  node scripts/mermaid-tool.mjs validate README.md docs/
  printf 'flowchart LR\\n  A --> B\\n' | node scripts/mermaid-tool.mjs validate -
  node scripts/mermaid-tool.mjs render flow.mmd --format ascii --width 80
  node scripts/mermaid-tool.mjs render docs/arch.md --block 2 --format svg -o arch.svg
`;

/**
 * Extract all fenced `mermaid` code blocks from Markdown text.
 * Handles 3+ backtick or tilde fences and ignores nested fences cleanly.
 *
 * @param {string} markdown
 * @returns {Array<{index: number, fenceLine: number, startLine: number, endLine: number, code: string}>}
 */
export function extractMermaidBlocks(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let isMermaid = false;
  let fenceLine = 0;
  let startLine = 0;
  let buffer = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;

    if (!inFence) {
      const openMatch = line.match(/^\s{0,3}([`~]{3,})(.*)$/);
      if (openMatch) {
        inFence = true;
        fenceChar = openMatch[1][0];
        fenceLen = openMatch[1].length;
        const info = openMatch[2].trim();
        const lang = info.split(/\s+/)[0]?.toLowerCase() ?? '';
        isMermaid = lang === 'mermaid';
        fenceLine = lineNo;
        startLine = lineNo + 1;
        buffer = [];
      }
      continue;
    }

    const closeRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`);
    if (closeRe.test(line)) {
      if (isMermaid) {
        blocks.push({
          index: blocks.length + 1,
          fenceLine,
          startLine,
          endLine: lineNo - 1,
          code: buffer.join('\n'),
        });
      }
      inFence = false;
      isMermaid = false;
      buffer = [];
    } else if (isMermaid) {
      buffer.push(line);
    }
  }

  return blocks;
}

/**
 * Map a 1-based line number inside an extracted diagram block back to the
 * 1-based line number in the source file.
 *
 * @param {number | undefined} blockLine
 * @param {number} blockStartLine
 * @returns {number | undefined}
 */
export function remapErrorLine(blockLine, blockStartLine) {
  if (typeof blockLine !== 'number' || !Number.isFinite(blockLine) || blockLine < 1) {
    return undefined;
  }
  return blockStartLine + blockLine - 1;
}

/**
 * Verify that a `mermaid/dist/index.js` entry belongs to Mermaid v13+.
 * @param {string} entryPath
 * @returns {string | null} version string if v13+, else null
 */
function readMermaidV13Version(entryPath) {
  try {
    if (!fs.existsSync(entryPath)) return null;
    const realEntry = fs.realpathSync(entryPath);
    const pkgPath = path.resolve(path.dirname(realEntry), '..', 'package.json');
    if (!fs.existsSync(pkgPath)) return null;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.name !== 'mermaid' || typeof pkg.version !== 'string') return null;
    const major = Number.parseInt(pkg.version.split('.')[0], 10);
    return Number.isFinite(major) && major >= 13 ? pkg.version : null;
  } catch {
    return null;
  }
}

/**
 * Search a `PATH`-like string for a `mermaid` binary backed by Mermaid v13+.
 * @param {string} pathEnv
 * @returns {string | null}
 */
function findMermaidEntryInPath(pathEnv) {
  if (!pathEnv) return null;
  const binNames = process.platform === 'win32' ? ['mermaid.cmd', 'mermaid'] : ['mermaid'];

  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    for (const binName of binNames) {
      const candidateBin = path.join(dir, binName);
      if (!fs.existsSync(candidateBin)) continue;

      // Case 1: `node_modules/.bin/mermaid` -> `../mermaid/dist/index.js`
      const siblingEntry = path.resolve(dir, '..', 'mermaid', 'dist', 'index.js');
      if (readMermaidV13Version(siblingEntry)) {
        return fs.realpathSync(siblingEntry);
      }

      // Case 2: symlink directly to `.../mermaid/dist/cli.js`
      try {
        const realBin = fs.realpathSync(candidateBin);
        const adjacentEntry = path.resolve(path.dirname(realBin), 'index.js');
        if (readMermaidV13Version(adjacentEntry)) {
          return adjacentEntry;
        }
      } catch {
        // Ignore unreadable entries.
      }
    }
  }
  return null;
}

/**
 * Walk up from `startDir` looking for `node_modules/mermaid/dist/index.js` (v13+).
 * @param {string} startDir
 * @returns {string | null}
 */
function findLocalNodeModulesMermaid(startDir) {
  let current = path.resolve(startDir);
  while (true) {
    const candidate = path.join(current, 'node_modules', 'mermaid', 'dist', 'index.js');
    if (readMermaidV13Version(candidate)) {
      return fs.realpathSync(candidate);
    }
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Resolve and dynamically import the Mermaid v13 ESM module.
 * Fast path (<5ms) uses local node_modules, cached path, or PATH; cold path
 * bootstraps `mermaid@13` once via `npx` and caches its entry path.
 *
 * @returns {Promise<{ mod: any, version: string, entryPath: string }>}
 */
export async function loadMermaid() {
  // 1. Explicit override (useful in CI / custom setups).
  if (process.env.MERMAID_MODULE_PATH) {
    const explicit = path.resolve(process.env.MERMAID_MODULE_PATH);
    const version = readMermaidV13Version(explicit);
    if (!version) {
      throw new Error(`MERMAID_MODULE_PATH does not point to Mermaid v13+: ${explicit}`);
    }
    const mod = await import(pathToFileURL(explicit).href);
    return { mod, version, entryPath: explicit };
  }

  // 2. Local project or skill node_modules.
  for (const dir of [process.cwd(), SKILL_ROOT]) {
    const localEntry = findLocalNodeModulesMermaid(dir);
    if (localEntry) {
      const version = readMermaidV13Version(localEntry);
      const mod = await import(pathToFileURL(localEntry).href);
      return { mod, version, entryPath: localEntry };
    }
  }

  // 3. Cached npx entry path from an earlier run.
  if (fs.existsSync(CACHE_FILE)) {
    const cached = fs.readFileSync(CACHE_FILE, 'utf8').trim();
    const version = readMermaidV13Version(cached);
    if (version) {
      const mod = await import(pathToFileURL(cached).href);
      return { mod, version, entryPath: cached };
    }
  }

  // 4. Existing mermaid v13+ on PATH.
  const fromPath = findMermaidEntryInPath(process.env.PATH ?? '');
  if (fromPath) {
    const version = readMermaidV13Version(fromPath);
    try {
      fs.writeFileSync(CACHE_FILE, `${fromPath}\n`, 'utf8');
    } catch {
      // Cache write is best-effort.
    }
    const mod = await import(pathToFileURL(fromPath).href);
    return { mod, version, entryPath: fromPath };
  }

  // 5. Cold bootstrap via npx (cross-platform, no shell dependency).
  const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  let npxPathOut;
  try {
    npxPathOut = execFileSync(
      npxBin,
      ['--yes', '--quiet', '-p', 'mermaid@13', 'node', '-e', 'console.log(process.env.PATH)'],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, NPM_CONFIG_LOGLEVEL: 'error', npm_config_loglevel: 'error' },
      },
    ).trim();
  } catch (err) {
    throw new Error(
      `Failed to resolve mermaid@13 via npx. Install it locally (npm i -D mermaid@13) or check network access.\n${err.stderr || err.message}`,
    );
  }

  const npxEntry = findMermaidEntryInPath(npxPathOut);
  if (!npxEntry) {
    throw new Error('Could not locate mermaid@13 entry point after npx bootstrap.');
  }

  const version = readMermaidV13Version(npxEntry);
  try {
    fs.writeFileSync(CACHE_FILE, `${npxEntry}\n`, 'utf8');
  } catch {
    // Cache write is best-effort.
  }

  const mod = await import(pathToFileURL(npxEntry).href);
  return { mod, version, entryPath: npxEntry };
}

/**
 * Recursively expand files and directories into concrete file paths.
 * @param {string[]} targets
 * @returns {string[]}
 */
function collectTargetFiles(targets) {
  const files = [];

  function walk(targetPath) {
    const stat = fs.statSync(targetPath);
    if (stat.isFile()) {
      files.push(targetPath);
      return;
    }
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(targetPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (SKIP_DIRS.has(entry.name)) continue;
          walk(path.join(targetPath, entry.name));
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (MARKDOWN_EXTS.has(ext) || DIAGRAM_EXTS.has(ext)) {
            files.push(path.join(targetPath, entry.name));
          }
        }
      }
    }
  }

  for (const t of targets) {
    if (!fs.existsSync(t)) {
      throw new UsageError(`Path not found: ${t}`);
    }
    walk(t);
  }
  return files;
}

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Validate a single Mermaid diagram string using Mermaid v13.
 *
 * @param {any} mermaidInstance created via `createMermaid()`
 * @param {string} code
 * @param {{ file: string, blockIndex: number, startLine: number }} meta
 */
export async function validateSingleDiagram(mermaidInstance, code, meta) {
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      ...meta,
      valid: false,
      diagramType: null,
      warnings: [],
      error: {
        code: 'EMPTY',
        message: 'Diagram block is empty.',
        line: meta.startLine,
        blockLine: 1,
        column: 1,
      },
    };
  }

  const options = { format: 'svg', config: { deterministic: true } };
  try {
    await mermaidInstance.prepare(code, options);
    const result = mermaidInstance.renderSync(code, options);
    const warnings = (result.warnings ?? []).map((w) => ({
      code: w.code ?? 'WARNING',
      message: w.message ?? String(w),
      blockLine: w.range?.start?.line,
      line: remapErrorLine(w.range?.start?.line, meta.startLine),
    }));
    return {
      ...meta,
      valid: true,
      diagramType: result.diagramType ?? null,
      warnings,
      error: null,
    };
  } catch (err) {
    const blockLine = typeof err.line === 'number' ? err.line : err.diagnostics?.[0]?.range?.start?.line;
    const column = typeof err.column === 'number' ? err.column : err.diagnostics?.[0]?.range?.start?.column;
    return {
      ...meta,
      valid: false,
      diagramType: null,
      warnings: [],
      error: {
        code: err.code ?? 'SYNTAX',
        message: err.shortMessage ?? err.diagnostics?.[0]?.message ?? err.message ?? String(err),
        formatted: err.message ?? String(err),
        blockLine,
        line: remapErrorLine(blockLine, meta.startLine),
        column,
      },
    };
  }
}

async function cmdValidate(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      stdin: { type: 'boolean', default: false },
      strict: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(HELP_TEXT);
    return EXIT_OK;
  }

  const fromStdin = values.stdin || (positionals.length === 1 && positionals[0] === '-');
  if (!fromStdin && positionals.length === 0) {
    throw new UsageError('validate requires at least one file/directory path, "-", or --stdin.');
  }

  const { mod, version } = await loadMermaid();
  const mermaid = mod.createMermaid();

  const items = [];
  if (fromStdin) {
    const code = await readStdin();
    items.push({ file: '<stdin>', blockIndex: 1, startLine: 1, code });
  } else {
    const files = collectTargetFiles(positionals);
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      const raw = fs.readFileSync(file, 'utf8');
      if (MARKDOWN_EXTS.has(ext)) {
        const blocks = extractMermaidBlocks(raw);
        for (const b of blocks) {
          items.push({ file, blockIndex: b.index, startLine: b.startLine, code: b.code });
        }
      } else {
        items.push({ file, blockIndex: 1, startLine: 1, code: raw });
      }
    }
  }

  const results = [];
  for (const item of items) {
    results.push(
      await validateSingleDiagram(mermaid, item.code, {
        file: item.file,
        blockIndex: item.blockIndex,
        startLine: item.startLine,
      }),
    );
  }

  const failedCount = results.filter((r) => !r.valid).length;
  const warningCount = results.reduce((sum, r) => sum + r.warnings.length, 0);
  const passed = failedCount === 0 && (!values.strict || warningCount === 0);

  if (values.json) {
    console.log(
      JSON.stringify(
        {
          mermaidVersion: version,
          ok: passed,
          total: results.length,
          passed: results.length - failedCount,
          failed: failedCount,
          warnings: warningCount,
          results,
        },
        null,
        2,
      ),
    );
  } else {
    if (results.length === 0) {
      console.log('No Mermaid diagrams found.');
      return EXIT_OK;
    }

    for (const r of results) {
      const loc = `${r.file}:${r.startLine}`;
      if (r.valid) {
        const warnSuffix = r.warnings.length > 0 ? ` (${r.warnings.length} warning${r.warnings.length === 1 ? '' : 's'})` : '';
        console.log(`PASS  ${loc} [block ${r.blockIndex}, ${r.diagramType ?? 'unknown'}]${warnSuffix}`);
        for (const w of r.warnings) {
          const wLoc = w.line ? `${r.file}:${w.line}` : loc;
          console.error(`  WARN  ${wLoc} [${w.code}] ${w.message}`);
        }
      } else {
        const eLoc = r.error.line ? `${r.file}:${r.error.line}${r.error.column ? `:${r.error.column}` : ''}` : loc;
        console.error(`FAIL  ${eLoc} [block ${r.blockIndex}] (${r.error.code}): ${r.error.message}`);
      }
    }

    console.log(
      `\nChecked ${results.length} diagram${results.length === 1 ? '' : 's'} with mermaid@${version}: ${results.length - failedCount} passed, ${failedCount} failed, ${warningCount} warning${warningCount === 1 ? '' : 's'}.`,
    );
  }

  return passed ? EXIT_OK : EXIT_DIAGRAM_ERROR;
}

async function cmdRender(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      format: { type: 'string' },
      output: { type: 'string', short: 'o' },
      block: { type: 'string', default: '1' },
      theme: { type: 'string' },
      charset: { type: 'string', default: 'unicode' },
      width: { type: 'string' },
      'static-colors': { type: 'boolean', default: false },
      warnings: { type: 'boolean', default: false },
      stdin: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(HELP_TEXT);
    return EXIT_OK;
  }

  const target = positionals[0];
  const fromStdin = values.stdin || target === '-' || target === undefined;
  if (!fromStdin && positionals.length > 1) {
    throw new UsageError('render accepts at most one input file.');
  }

  let format = values.format;
  if (!format) {
    format = values.output?.toLowerCase().endsWith('.svg') ? 'svg' : 'ascii';
  }
  if (format !== 'svg' && format !== 'ascii') {
    throw new UsageError(`--format must be "svg" or "ascii", received "${format}".`);
  }

  if (values.charset !== 'unicode' && values.charset !== 'ascii') {
    throw new UsageError(`--charset must be "unicode" or "ascii", received "${values.charset}".`);
  }

  let maxWidth;
  if (values.width !== undefined) {
    if (values.width === 'auto') {
      const cols = process.stdout.columns || Number.parseInt(process.env.COLUMNS ?? '', 10);
      if (Number.isInteger(cols) && cols > 0) {
        maxWidth = cols;
      }
    } else if (/^\d+$/.test(values.width) && Number(values.width) >= 1) {
      maxWidth = Number(values.width);
    } else {
      throw new UsageError(`--width must be a positive integer or "auto", received "${values.width}".`);
    }
  }

  let sourceLabel = '<stdin>';
  let diagramCode;
  if (fromStdin) {
    diagramCode = await readStdin();
  } else {
    if (!fs.existsSync(target)) {
      throw new UsageError(`Input file not found: ${target}`);
    }
    sourceLabel = target;
    const raw = fs.readFileSync(target, 'utf8');
    if (MARKDOWN_EXTS.has(path.extname(target).toLowerCase())) {
      const blockNum = Number.parseInt(values.block, 10);
      if (!Number.isInteger(blockNum) || blockNum < 1) {
        throw new UsageError(`--block must be a positive integer, received "${values.block}".`);
      }
      const blocks = extractMermaidBlocks(raw);
      if (blocks.length === 0) {
        throw new UsageError(`No \`\`\`mermaid code blocks found in ${target}.`);
      }
      if (blockNum > blocks.length) {
        throw new UsageError(`Requested --block ${blockNum}, but ${target} only has ${blocks.length} Mermaid block(s).`);
      }
      diagramCode = blocks[blockNum - 1].code;
    } else {
      diagramCode = raw;
    }
  }

  const { mod, version } = await loadMermaid();
  const mermaid = mod.createMermaid();

  const config = {
    deterministic: true,
    ...(values.theme ? { theme: values.theme } : {}),
    ...(values['static-colors'] ? { output: { cssVariables: false } } : {}),
  };

  try {
    const baseOpts = { format, config };
    await mermaid.prepare(diagramCode, baseOpts);
    const result =
      format === 'svg'
        ? mermaid.renderSync(diagramCode, { ...baseOpts, format: 'svg' })
        : mermaid.renderSync(diagramCode, {
            ...baseOpts,
            format: 'ascii',
            ascii: {
              charset: values.charset,
              ...(maxWidth !== undefined ? { maxWidth } : {}),
            },
          });

    const renderedText = format === 'svg' ? result.svg : result.text;
    const warnings = (result.warnings ?? []).map((w) => ({
      code: w.code ?? 'WARNING',
      message: w.message ?? String(w),
    }));

    if (values.warnings) {
      for (const w of warnings) {
        console.error(`${sourceLabel}: warning [${w.code}] ${w.message}`);
      }
    }

    if (values.output) {
      const outPath = path.resolve(values.output);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, renderedText.endsWith('\n') ? renderedText : `${renderedText}\n`, 'utf8');
      if (values.json) {
        console.log(
          JSON.stringify(
            {
              mermaidVersion: version,
              diagramType: result.diagramType,
              format,
              outputPath: outPath,
              width: result.width,
              height: result.height,
              columns: result.columns,
              rows: result.rows,
              warnings,
            },
            null,
            2,
          ),
        );
      } else {
        console.error(`Rendered ${result.diagramType} (${format}) -> ${values.output}`);
      }
    } else if (values.json) {
      console.log(
        JSON.stringify(
          {
            mermaidVersion: version,
            diagramType: result.diagramType,
            format,
            width: result.width,
            height: result.height,
            columns: result.columns,
            rows: result.rows,
            warnings,
            output: renderedText,
          },
          null,
          2,
        ),
      );
    } else {
      process.stdout.write(renderedText.endsWith('\n') ? renderedText : `${renderedText}\n`);
    }

    return EXIT_OK;
  } catch (err) {
    console.error(`${sourceLabel}: ${err instanceof Error ? err.message : String(err)}`);
    if (err?.code === 'UNSUPPORTED_FORMAT') {
      return EXIT_USAGE_ERROR;
    }
    return EXIT_DIAGRAM_ERROR;
  }
}

async function cmdExtract(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      'out-dir': { type: 'string' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(HELP_TEXT);
    return EXIT_OK;
  }

  if (positionals.length !== 1) {
    throw new UsageError('extract requires exactly one Markdown file path.');
  }

  const file = positionals[0];
  if (!fs.existsSync(file)) {
    throw new UsageError(`Markdown file not found: ${file}`);
  }

  const blocks = extractMermaidBlocks(fs.readFileSync(file, 'utf8'));

  if (values['out-dir']) {
    const outDir = path.resolve(values['out-dir']);
    fs.mkdirSync(outDir, { recursive: true });
    for (const block of blocks) {
      const name = `block-${String(block.index).padStart(2, '0')}.mmd`;
      const dest = path.join(outDir, name);
      fs.writeFileSync(dest, `${block.code}\n`, 'utf8');
      block.outputPath = dest;
    }
  }

  if (values.json) {
    console.log(JSON.stringify({ file, count: blocks.length, blocks }, null, 2));
  } else if (blocks.length === 0) {
    console.log(`No \`\`\`mermaid blocks found in ${file}.`);
  } else {
    for (const b of blocks) {
      const lineSpan = `L${b.startLine}-L${b.endLine}`;
      const saved = b.outputPath ? ` -> ${path.relative(process.cwd(), b.outputPath)}` : '';
      const firstLine = b.code.trim().split('\n')[0] ?? '';
      console.log(`#${b.index} (${lineSpan}): ${firstLine}${saved}`);
    }
  }

  return EXIT_OK;
}

async function cmdTypes(argv) {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(HELP_TEXT);
    return EXIT_OK;
  }

  const referenceFiles = fs.existsSync(REFERENCES_DIR)
    ? fs
        .readdirSync(REFERENCES_DIR)
        .filter((f) => f.endsWith('.md'))
        .sort()
    : [];

  const diagramRefs = referenceFiles.filter((f) => !f.startsWith('config-'));
  const configRefs = referenceFiles.filter((f) => f.startsWith('config-'));

  if (values.json) {
    console.log(JSON.stringify({ referencesDir: REFERENCES_DIR, diagramRefs, configRefs }, null, 2));
  } else {
    console.log(`Syntax references (${diagramRefs.length}):`);
    for (const f of diagramRefs) console.log(`  references/${f}`);
    console.log(`\nConfig & guide references (${configRefs.length}):`);
    for (const f of configRefs) console.log(`  references/${f}`);
  }

  return EXIT_OK;
}

async function main() {
  const args = process.argv.slice(2);
  const subcommand = args[0];

  if (!subcommand || subcommand === '-h' || subcommand === '--help' || subcommand === 'help') {
    console.log(HELP_TEXT);
    process.exitCode = EXIT_OK;
    return;
  }

  const rest = args.slice(1);
  try {
    let code;
    switch (subcommand) {
      case 'validate':
      case 'check':
        code = await cmdValidate(rest);
        break;
      case 'render':
        code = await cmdRender(rest);
        break;
      case 'extract':
        code = await cmdExtract(rest);
        break;
      case 'types':
      case 'list-types':
        code = await cmdTypes(rest);
        break;
      default:
        throw new UsageError(`Unknown command "${subcommand}". Run with --help to see available commands.`);
    }
    process.exitCode = code;
  } catch (err) {
    if (err instanceof UsageError || err?.code?.startsWith('ERR_PARSE_ARGS')) {
      console.error(`Error: ${err.message}`);
      process.exitCode = EXIT_USAGE_ERROR;
    } else {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = EXIT_DIAGRAM_ERROR;
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
