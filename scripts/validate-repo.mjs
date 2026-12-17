#!/usr/bin/env node
/**
 * Repository, Agent Skills, and Multi-CLI Plugin validator for WH-2099/mermaid-skill.
 *
 * Checks:
 *   1. Strict AAIF Agent Skills specification (agentskills.io/specification) for SKILL.md
 *   2. Bidirectional link integrity between SKILL.md and skills/mermaid/{references,scripts}
 *   3. Normalized reference cleanliness (no leftover VitePress artifacts or broken ../ links)
 *   4. Portable assets/ rules (Agent Plugins §4.3.1: icon.png / icon.svg only)
 *   5. Open Agent Plugins 1.0 (root plugin.json, closed schema)
 *   6. Google Antigravity (.antigravity-plugin/plugin.json)
 *   7. OpenAI Codex CLI (.codex-plugin/plugin.json exclusivity + .agents/plugins/marketplace.json)
 *   8. Claude Code (.claude-plugin/plugin.json + .claude-plugin/marketplace.json)
 *   9. Cursor (.cursor-plugin/plugin.json + .cursor-plugin/marketplace.json, closed schemas)
 *  10. GitHub Copilot CLI & VS Code (.github/plugin/marketplace.json)
 *  11. Gemini CLI (gemini-extension.json)
 *  12. Cross-manifest plugin name & version parity across all manifests
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SKILL_DIR = path.join(REPO_ROOT, 'skills', 'mermaid');
const SKILL_MD_PATH = path.join(SKILL_DIR, 'SKILL.md');
const REFERENCES_DIR = path.join(SKILL_DIR, 'references');
const ASSETS_DIR = path.join(REPO_ROOT, 'assets');

const PATHS = {
  packageJson: path.join(REPO_ROOT, 'package.json'),
  openPlugin: path.join(REPO_ROOT, 'plugin.json'),
  antigravityPlugin: path.join(REPO_ROOT, '.antigravity-plugin', 'plugin.json'),
  claudePlugin: path.join(REPO_ROOT, '.claude-plugin', 'plugin.json'),
  claudeMarketplace: path.join(REPO_ROOT, '.claude-plugin', 'marketplace.json'),
  codexPlugin: path.join(REPO_ROOT, '.codex-plugin', 'plugin.json'),
  codexMarketplace: path.join(REPO_ROOT, '.agents', 'plugins', 'marketplace.json'),
  cursorPlugin: path.join(REPO_ROOT, '.cursor-plugin', 'plugin.json'),
  cursorMarketplace: path.join(REPO_ROOT, '.cursor-plugin', 'marketplace.json'),
  copilotMarketplace: path.join(REPO_ROOT, '.github', 'plugin', 'marketplace.json'),
  geminiExtension: path.join(REPO_ROOT, 'gemini-extension.json'),
};

/** Allowed top-level keys per https://agentskills.io/specification */
const SPEC_ALLOWED_FRONTMATTER_KEYS = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
]);

/** Closed Agent Plugins 1.0.0 schema keys */
const AGENT_PLUGINS_1_0_KEYS = new Set([
  '$schema',
  'name',
  'version',
  'description',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'extensions',
]);

const AGENT_PLUGINS_AUTHOR_KEYS = new Set(['name', 'email', 'url']);

/** Closed Cursor plugin.schema.json keys */
const CURSOR_PLUGIN_KEYS = new Set([
  'agents',
  'author',
  'category',
  'commands',
  'description',
  'displayName',
  'homepage',
  'hooks',
  'keywords',
  'license',
  'logo',
  'mcpServers',
  'minClientVersions',
  'name',
  'publisher',
  'repository',
  'rules',
  'skills',
  'tags',
  'variables',
  'version',
]);

/** Closed Cursor marketplace.schema.json keys */
const CURSOR_MKT_KEYS = new Set(['name', 'owner', 'metadata', 'plugins']);
const CURSOR_MKT_OWNER_KEYS = new Set(['name', 'email']);
const CURSOR_MKT_ENTRY_KEYS = new Set(['name', 'source', 'description', 'minClientVersions']);

/** Allowed portable filenames in assets/ per Agent Plugins §4.3.1 */
const PORTABLE_ASSET_FILES = new Set(['icon.png', 'icon.svg', 'icon.webp']);

const RESERVED_PLUGIN_PREFIXES = ['claude-', 'anthropic-', 'anthropics-', 'cc-plugin-'];
const RESERVED_PLUGIN_NAMES = new Set(['claude', 'anthropic', 'anthropics', 'claude-code', 'claude-mods']);
const RESERVED_MARKETPLACE_NAMES = new Set([
  'claude-code-marketplace',
  'claude-code-plugins',
  'claude-plugins-official',
  'anthropic-marketplace',
  'anthropic-plugins',
  'agent-skills',
  'anthropic-agent-skills',
  'inline',
  'builtin',
  'skills-dir',
  'synced',
  'claude-plugin-test',
]);

const PORTABLE_NAME_RE = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/**
 * Minimal strict YAML frontmatter parser for SKILL.md (supports scalar keys and
 * one-level nested `metadata:` string maps without external dependencies).
 *
 * @param {string} markdown
 */
export function parseSkillFrontmatter(markdown) {
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    throw new Error('SKILL.md must begin with YAML frontmatter delimited by ---');
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    throw new Error('SKILL.md frontmatter is missing a closing --- delimiter');
  }

  const yamlText = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5);

  const data = {};
  const lines = yamlText.split('\n');
  let currentMapKey = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || raw.trim().startsWith('#')) continue;

    if (/^\s+/.test(raw)) {
      if (!currentMapKey) {
        throw new Error(`Unexpected indented YAML line ${i + 2}: "${raw}"`);
      }
      const m = raw.trim().match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
      if (!m) {
        throw new Error(`Invalid nested YAML entry at line ${i + 2}: "${raw}"`);
      }
      data[currentMapKey][m[1]] = unquoteYamlScalar(m[2].trim());
      continue;
    }

    currentMapKey = null;
    const m = raw.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) {
      throw new Error(`Invalid top-level YAML entry at line ${i + 2}: "${raw}"`);
    }
    const key = m[1];
    const val = m[2].trim();
    if (val === '') {
      data[key] = {};
      currentMapKey = key;
    } else {
      data[key] = unquoteYamlScalar(val);
    }
  }

  return { data, body };
}

function unquoteYamlScalar(val) {
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1);
  }
  return val;
}

function readJsonFile(filePath, errors) {
  const rel = path.relative(REPO_ROOT, filePath);
  if (!fs.existsSync(filePath)) {
    errors.push(`Missing required manifest: ${rel}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${rel}: ${err.message}`);
    return null;
  }
}

function checkAllowedKeys(obj, allowedSet, label, errors) {
  for (const key of Object.keys(obj)) {
    if (!allowedSet.has(key)) {
      errors.push(`${label} contains disallowed key "${key}"`);
    }
  }
}

function checkContainedPath(relPath, label, errors, { requireDotSlash = false } = {}) {
  if (typeof relPath !== 'string' || !relPath) {
    errors.push(`${label} must be a non-empty path string`);
    return;
  }
  if (requireDotSlash && !relPath.startsWith('./') && relPath !== '.') {
    errors.push(`${label} must start with "./": "${relPath}"`);
  }
  if (relPath.includes('..')) {
    errors.push(`${label} must not contain "..": "${relPath}"`);
    return;
  }
  const abs = path.resolve(REPO_ROOT, relPath);
  if (!abs.startsWith(REPO_ROOT)) {
    errors.push(`${label} escapes repository root: "${relPath}"`);
    return;
  }
  if (!fs.existsSync(abs)) {
    errors.push(`${label} points to missing path: "${relPath}"`);
  }
}

/**
 * Run all repository, Agent Skills, and Multi-CLI Plugin checks.
 * @returns {{ errors: string[], warnings: string[], stats: Record<string, number | string> }}
 */
export function validateRepo() {
  const errors = [];
  const warnings = [];
  const stats = {};

  // 1. Validate SKILL.md
  if (!fs.existsSync(SKILL_MD_PATH)) {
    errors.push(`Missing required skill file: ${path.relative(REPO_ROOT, SKILL_MD_PATH)}`);
    return { errors, warnings, stats };
  }

  const skillRaw = fs.readFileSync(SKILL_MD_PATH, 'utf8');
  let frontmatter;
  let body = '';
  try {
    const parsed = parseSkillFrontmatter(skillRaw);
    frontmatter = parsed.data;
    body = parsed.body;
  } catch (err) {
    errors.push(err.message);
    return { errors, warnings, stats };
  }

  for (const key of Object.keys(frontmatter)) {
    if (!SPEC_ALLOWED_FRONTMATTER_KEYS.has(key)) {
      errors.push(
        `SKILL.md frontmatter key "${key}" is outside the 6 Agent Skills spec fields (${[...SPEC_ALLOWED_FRONTMATTER_KEYS].join(', ')})`,
      );
    }
  }

  const parentDirName = path.basename(SKILL_DIR);
  if (typeof frontmatter.name !== 'string' || !frontmatter.name) {
    errors.push('SKILL.md frontmatter requires non-empty string "name"');
  } else {
    if (frontmatter.name.length > 64) {
      errors.push(`SKILL.md "name" exceeds 64 characters (${frontmatter.name.length})`);
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(frontmatter.name)) {
      errors.push(`SKILL.md "name" must be lowercase alphanumeric with single hyphens: "${frontmatter.name}"`);
    }
    if (frontmatter.name !== parentDirName) {
      errors.push(`SKILL.md "name" ("${frontmatter.name}") must match parent directory name ("${parentDirName}")`);
    }
  }

  if (typeof frontmatter.description !== 'string' || !frontmatter.description.trim()) {
    errors.push('SKILL.md frontmatter requires non-empty string "description"');
  } else if (frontmatter.description.length > 1024) {
    errors.push(`SKILL.md "description" exceeds 1024 characters (${frontmatter.description.length})`);
  }

  if (frontmatter.compatibility !== undefined) {
    if (typeof frontmatter.compatibility !== 'string' || frontmatter.compatibility.length > 500) {
      errors.push('SKILL.md "compatibility" must be a string <= 500 characters');
    }
  }

  if (frontmatter.metadata !== undefined) {
    if (typeof frontmatter.metadata !== 'object' || frontmatter.metadata === null || Array.isArray(frontmatter.metadata)) {
      errors.push('SKILL.md "metadata" must be a string-to-string mapping');
    } else {
      for (const [k, v] of Object.entries(frontmatter.metadata)) {
        if (typeof v !== 'string') {
          errors.push(`SKILL.md metadata.${k} must be a string`);
        }
      }
    }
  }

  const skillLineCount = skillRaw.replace(/\r\n/g, '\n').split('\n').length;
  stats.skillLines = skillLineCount;
  stats.descriptionLength = frontmatter.description?.length ?? 0;
  if (skillLineCount > 500) {
    errors.push(`SKILL.md has ${skillLineCount} lines (recommended maximum is 500 lines for progressive disclosure)`);
  }

  // 2. Check bidirectional references between SKILL.md and skills/mermaid/{references,scripts}
  const linkedRefFiles = new Set();
  const linkRe = /\]\(((?:references|scripts)\/[^)#\s]+)\)/g;
  for (const m of body.matchAll(linkRe)) {
    const relTarget = m[1];
    const absTarget = path.join(SKILL_DIR, relTarget);
    if (!fs.existsSync(absTarget)) {
      errors.push(`Broken relative link in SKILL.md: "${relTarget}" does not exist`);
    } else if (relTarget.startsWith('references/')) {
      linkedRefFiles.add(relTarget.slice('references/'.length));
    }
  }

  if (!fs.existsSync(REFERENCES_DIR)) {
    errors.push('Missing skills/mermaid/references directory');
  } else {
    const diskRefFiles = fs
      .readdirSync(REFERENCES_DIR)
      .filter((f) => f.endsWith('.md'))
      .sort();
    stats.referenceFiles = diskRefFiles.length;

    for (const file of diskRefFiles) {
      if (!linkedRefFiles.has(file)) {
        errors.push(`Orphan reference file not indexed in SKILL.md: references/${file}`);
      }

      const content = fs.readFileSync(path.join(REFERENCES_DIR, file), 'utf8');
      if (/^```mermaid-example\b/m.test(content)) {
        errors.push(`Unnormalized \`\`\`mermaid-example fence found in references/${file}`);
      }
      if (/\]\(\.\.?\//.test(content)) {
        errors.push(`Unresolved relative ../ or ./ link found in references/${file}`);
      }
    }
  }

  if (!fs.existsSync(path.join(SKILL_DIR, 'scripts', 'mermaid-tool.mjs'))) {
    errors.push('Missing bundled CLI script: skills/mermaid/scripts/mermaid-tool.mjs');
  }

  // 3. Validate portable assets/ directory (Agent Plugins §4.3.1)
  if (!fs.existsSync(ASSETS_DIR)) {
    errors.push('Missing assets/ directory for portable plugin icons');
  } else {
    const assetEntries = fs.readdirSync(ASSETS_DIR).sort();
    for (const entry of assetEntries) {
      if (!PORTABLE_ASSET_FILES.has(entry)) {
        errors.push(`assets/${entry} is not permitted by Agent Plugins §4.3.1 (only icon.png, icon.svg, icon.webp allowed)`);
      }
    }
    const pngPath = path.join(ASSETS_DIR, 'icon.png');
    if (!fs.existsSync(pngPath)) {
      errors.push('Missing recommended portable icon assets/icon.png');
    } else {
      const header = fs.readFileSync(pngPath).subarray(0, 8);
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (!header.equals(pngMagic)) {
        errors.push('assets/icon.png is not a valid PNG file');
      }
    }
  }

  // 4. Read package.json (canonical version source)
  const pkgJson = readJsonFile(PATHS.packageJson, errors);
  const canonicalVersion = pkgJson?.version;
  const canonicalPluginName = 'mermaid';
  stats.version = canonicalVersion ?? '?';

  const versionSources = [];
  if (frontmatter.metadata?.version) {
    versionSources.push(['skills/mermaid/SKILL.md (metadata.version)', frontmatter.metadata.version]);
  }

  // 5. Open Agent Plugins 1.0 (root plugin.json)
  const openPlugin = readJsonFile(PATHS.openPlugin, errors);
  if (openPlugin) {
    checkAllowedKeys(openPlugin, AGENT_PLUGINS_1_0_KEYS, 'plugin.json', errors);
    if (openPlugin.$schema !== 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json') {
      errors.push(
        `plugin.json "$schema" must be "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", got "${openPlugin.$schema}"`,
      );
    }
    if (typeof openPlugin.name !== 'string' || openPlugin.name.length > 64 || !PORTABLE_NAME_RE.test(openPlugin.name)) {
      errors.push(`plugin.json "name" violates Agent Plugins 1.0 constraints: "${openPlugin.name}"`);
    } else if (openPlugin.name !== canonicalPluginName) {
      errors.push(`plugin.json "name" ("${openPlugin.name}") must match "${canonicalPluginName}"`);
    }
    if (openPlugin.author !== undefined) {
      if (typeof openPlugin.author !== 'object' || openPlugin.author === null || Array.isArray(openPlugin.author)) {
        errors.push('plugin.json "author" must be an object');
      } else {
        checkAllowedKeys(openPlugin.author, AGENT_PLUGINS_AUTHOR_KEYS, 'plugin.json author', errors);
      }
    }
    if (openPlugin.version) versionSources.push(['plugin.json', openPlugin.version]);
  }

  // 6. Google Antigravity (.antigravity-plugin/plugin.json)
  const agyPlugin = readJsonFile(PATHS.antigravityPlugin, errors);
  if (agyPlugin) {
    if (agyPlugin.$schema !== 'https://antigravity.google/schemas/v1/plugin.json') {
      errors.push(`.antigravity-plugin/plugin.json "$schema" must be "https://antigravity.google/schemas/v1/plugin.json"`);
    }
    if (agyPlugin.name !== canonicalPluginName) {
      errors.push(`.antigravity-plugin/plugin.json "name" ("${agyPlugin.name}") must match "${canonicalPluginName}"`);
    }
    if (!agyPlugin.displayName) errors.push('.antigravity-plugin/plugin.json is missing "displayName"');
    if (!agyPlugin.description) errors.push('.antigravity-plugin/plugin.json is missing "description"');
    if (agyPlugin.logo) {
      checkContainedPath(agyPlugin.logo, '.antigravity-plugin/plugin.json logo', errors);
    }
    if (!Array.isArray(agyPlugin.suggestedPrompts) || agyPlugin.suggestedPrompts.length === 0) {
      warnings.push('.antigravity-plugin/plugin.json should include non-empty "suggestedPrompts"');
    }
    if (agyPlugin.version) versionSources.push(['.antigravity-plugin/plugin.json', agyPlugin.version]);
  }

  // 7. Claude Code (.claude-plugin/plugin.json + marketplace.json)
  const claudeDir = path.dirname(PATHS.claudePlugin);
  if (fs.existsSync(claudeDir)) {
    for (const file of fs.readdirSync(claudeDir)) {
      if (file !== 'plugin.json' && file !== 'marketplace.json') {
        errors.push(`.claude-plugin/ should only contain plugin.json and marketplace.json (found "${file}")`);
      }
    }
  }
  const claudePlugin = readJsonFile(PATHS.claudePlugin, errors);
  if (claudePlugin) {
    if (typeof claudePlugin.name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(claudePlugin.name)) {
      errors.push(`.claude-plugin/plugin.json "name" must be kebab-case: "${claudePlugin.name}"`);
    } else if (
      RESERVED_PLUGIN_NAMES.has(claudePlugin.name) ||
      RESERVED_PLUGIN_PREFIXES.some((p) => claudePlugin.name.startsWith(p))
    ) {
      errors.push(`.claude-plugin/plugin.json "name" is reserved: "${claudePlugin.name}"`);
    } else if (claudePlugin.name !== canonicalPluginName) {
      errors.push(`.claude-plugin/plugin.json "name" ("${claudePlugin.name}") must match "${canonicalPluginName}"`);
    }
    if (!claudePlugin.version) errors.push('.claude-plugin/plugin.json is missing "version"');
    if (!claudePlugin.description) errors.push('.claude-plugin/plugin.json is missing "description"');
    if (!claudePlugin.author?.name) errors.push('.claude-plugin/plugin.json is missing "author.name"');
    if (claudePlugin.homepage) {
      try {
        new URL(claudePlugin.homepage);
      } catch {
        errors.push(`.claude-plugin/plugin.json "homepage" is not a valid URL: "${claudePlugin.homepage}"`);
      }
    }
    if (claudePlugin.version) versionSources.push(['.claude-plugin/plugin.json', claudePlugin.version]);
  }

  const claudeMkt = readJsonFile(PATHS.claudeMarketplace, errors);
  if (claudeMkt) {
    if (typeof claudeMkt.name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(claudeMkt.name)) {
      errors.push(`.claude-plugin/marketplace.json "name" is invalid: "${claudeMkt.name}"`);
    } else if (RESERVED_MARKETPLACE_NAMES.has(claudeMkt.name) || claudeMkt.name.startsWith('claudeai-')) {
      errors.push(`.claude-plugin/marketplace.json "name" is reserved: "${claudeMkt.name}"`);
    }
    if (!claudeMkt.description) errors.push('.claude-plugin/marketplace.json is missing "description"');
    if (!claudeMkt.owner?.name) errors.push('.claude-plugin/marketplace.json is missing "owner.name"');
    if (!Array.isArray(claudeMkt.plugins) || claudeMkt.plugins.length === 0) {
      errors.push('.claude-plugin/marketplace.json must declare at least one entry in "plugins"');
    } else {
      const entry = claudeMkt.plugins[0];
      if (claudePlugin && entry.name !== claudePlugin.name) {
        errors.push(
          `.claude-plugin/marketplace.json plugins[0].name ("${entry.name}") must match .claude-plugin/plugin.json name ("${claudePlugin.name}")`,
        );
      }
      if (typeof entry.source === 'string') {
        checkContainedPath(entry.source, '.claude-plugin/marketplace.json plugins[0].source', errors, {
          requireDotSlash: true,
        });
      }
      if (entry.version !== undefined && claudePlugin?.version !== undefined) {
        warnings.push('.claude-plugin/marketplace.json plugins[0].version duplicates plugin.json version');
      }
    }
  }

  // 8. OpenAI Codex CLI (.codex-plugin/plugin.json + .agents/plugins/marketplace.json)
  const codexDir = path.dirname(PATHS.codexPlugin);
  if (fs.existsSync(codexDir)) {
    for (const file of fs.readdirSync(codexDir)) {
      if (file !== 'plugin.json') {
        errors.push(`.codex-plugin/ must contain ONLY plugin.json (found "${file}")`);
      }
    }
  }
  const codexPlugin = readJsonFile(PATHS.codexPlugin, errors);
  if (codexPlugin) {
    if (codexPlugin.name !== canonicalPluginName) {
      errors.push(`.codex-plugin/plugin.json "name" ("${codexPlugin.name}") must match "${canonicalPluginName}"`);
    }
    if (!codexPlugin.version) errors.push('.codex-plugin/plugin.json is missing "version"');
    if (!codexPlugin.description) errors.push('.codex-plugin/plugin.json is missing "description"');
    if (codexPlugin.skills) {
      checkContainedPath(codexPlugin.skills, '.codex-plugin/plugin.json skills', errors, { requireDotSlash: true });
    }
    if (codexPlugin.interface) {
      const iface = codexPlugin.interface;
      if (!iface.displayName) errors.push('.codex-plugin/plugin.json interface is missing "displayName"');
      if (iface.brandColor && !HEX_COLOR_RE.test(iface.brandColor)) {
        errors.push(`.codex-plugin/plugin.json interface.brandColor must be #RRGGBB: "${iface.brandColor}"`);
      }
      if (iface.logo) {
        checkContainedPath(iface.logo, '.codex-plugin/plugin.json interface.logo', errors, { requireDotSlash: true });
      }
      if (iface.composerIcon) {
        checkContainedPath(iface.composerIcon, '.codex-plugin/plugin.json interface.composerIcon', errors, {
          requireDotSlash: true,
        });
      }
    }
    if (codexPlugin.version) versionSources.push(['.codex-plugin/plugin.json', codexPlugin.version]);
  }

  const codexMkt = readJsonFile(PATHS.codexMarketplace, errors);
  if (codexMkt) {
    if (!codexMkt.name) errors.push('.agents/plugins/marketplace.json is missing "name"');
    if (!Array.isArray(codexMkt.plugins) || codexMkt.plugins.length === 0) {
      errors.push('.agents/plugins/marketplace.json must declare at least one entry in "plugins"');
    } else {
      const entry = codexMkt.plugins[0];
      if (entry.name !== canonicalPluginName) {
        errors.push(`.agents/plugins/marketplace.json plugins[0].name ("${entry.name}") must match "${canonicalPluginName}"`);
      }
      if (entry.source?.source === 'local') {
        checkContainedPath(entry.source.path, '.agents/plugins/marketplace.json plugins[0].source.path', errors, {
          requireDotSlash: true,
        });
      } else if (entry.source?.source !== 'url') {
        errors.push('.agents/plugins/marketplace.json plugins[0].source.source must be "local" or "url"');
      }
      if (!entry.policy?.installation || !entry.policy?.authentication) {
        errors.push('.agents/plugins/marketplace.json plugins[0].policy requires "installation" and "authentication"');
      }
      if (!entry.category) {
        errors.push('.agents/plugins/marketplace.json plugins[0] is missing "category"');
      }
    }
  }

  // 9. Cursor (.cursor-plugin/plugin.json + marketplace.json, closed schemas)
  const cursorPlugin = readJsonFile(PATHS.cursorPlugin, errors);
  if (cursorPlugin) {
    checkAllowedKeys(cursorPlugin, CURSOR_PLUGIN_KEYS, '.cursor-plugin/plugin.json', errors);
    if (cursorPlugin.name !== canonicalPluginName) {
      errors.push(`.cursor-plugin/plugin.json "name" ("${cursorPlugin.name}") must match "${canonicalPluginName}"`);
    }
    if (cursorPlugin.logo) {
      checkContainedPath(cursorPlugin.logo, '.cursor-plugin/plugin.json logo', errors);
    }
    if (cursorPlugin.version) versionSources.push(['.cursor-plugin/plugin.json', cursorPlugin.version]);
  }

  const cursorMkt = readJsonFile(PATHS.cursorMarketplace, errors);
  if (cursorMkt) {
    checkAllowedKeys(cursorMkt, CURSOR_MKT_KEYS, '.cursor-plugin/marketplace.json', errors);
    if (cursorMkt.owner) {
      checkAllowedKeys(cursorMkt.owner, CURSOR_MKT_OWNER_KEYS, '.cursor-plugin/marketplace.json owner', errors);
      if (!cursorMkt.owner.name) errors.push('.cursor-plugin/marketplace.json owner requires "name"');
    }
    if (!Array.isArray(cursorMkt.plugins) || cursorMkt.plugins.length === 0) {
      errors.push('.cursor-plugin/marketplace.json must declare at least one entry in "plugins"');
    } else {
      const entry = cursorMkt.plugins[0];
      checkAllowedKeys(entry, CURSOR_MKT_ENTRY_KEYS, '.cursor-plugin/marketplace.json plugins[0]', errors);
      if (entry.name !== canonicalPluginName) {
        errors.push(`.cursor-plugin/marketplace.json plugins[0].name ("${entry.name}") must match "${canonicalPluginName}"`);
      }
      checkContainedPath(entry.source, '.cursor-plugin/marketplace.json plugins[0].source', errors);
    }
  }

  // 10. GitHub Copilot CLI & VS Code (.github/plugin/marketplace.json)
  const copilotMkt = readJsonFile(PATHS.copilotMarketplace, errors);
  if (copilotMkt) {
    if (!copilotMkt.name) errors.push('.github/plugin/marketplace.json is missing "name"');
    if (!copilotMkt.owner?.name) errors.push('.github/plugin/marketplace.json is missing "owner.name"');
    if (copilotMkt.metadata?.version) {
      versionSources.push(['.github/plugin/marketplace.json (metadata.version)', copilotMkt.metadata.version]);
    }
    if (!Array.isArray(copilotMkt.plugins) || copilotMkt.plugins.length === 0) {
      errors.push('.github/plugin/marketplace.json must declare at least one entry in "plugins"');
    } else {
      const entry = copilotMkt.plugins[0];
      if (entry.name !== canonicalPluginName) {
        errors.push(`.github/plugin/marketplace.json plugins[0].name ("${entry.name}") must match "${canonicalPluginName}"`);
      }
      if (typeof entry.source === 'string') {
        checkContainedPath(entry.source, '.github/plugin/marketplace.json plugins[0].source', errors, {
          requireDotSlash: true,
        });
      }
      if (entry.version) {
        versionSources.push(['.github/plugin/marketplace.json (plugins[0].version)', entry.version]);
      }
    }
  }

  // 11. Gemini CLI (gemini-extension.json)
  const geminiExt = readJsonFile(PATHS.geminiExtension, errors);
  if (geminiExt) {
    if (geminiExt.name !== canonicalPluginName) {
      errors.push(`gemini-extension.json "name" ("${geminiExt.name}") must match "${canonicalPluginName}"`);
    }
    if (!geminiExt.version) errors.push('gemini-extension.json is missing "version"');
    if (!geminiExt.description) errors.push('gemini-extension.json is missing "description"');
    if (geminiExt.version) versionSources.push(['gemini-extension.json', geminiExt.version]);
  }

  // 12. Version parity across all manifests
  stats.manifestsChecked = Object.keys(PATHS).length;
  if (canonicalVersion) {
    for (const [label, ver] of versionSources) {
      if (ver !== canonicalVersion) {
        errors.push(`Version mismatch: package.json (${canonicalVersion}) !== ${label} (${ver})`);
      }
    }
  }

  // 13. Ensure legacy .claude/skills directory is not left behind (prevents double-discovery)
  if (fs.existsSync(path.join(REPO_ROOT, '.claude', 'skills'))) {
    errors.push('Legacy .claude/skills directory still exists; skills must live under skills/<name>/');
  }

  return { errors, warnings, stats };
}

function main() {
  const { errors, warnings, stats } = validateRepo();

  for (const w of warnings) {
    console.warn(`WARN  ${w}`);
  }
  for (const e of errors) {
    console.error(`ERROR ${e}`);
  }

  if (errors.length > 0) {
    console.error(`\nValidation failed with ${errors.length} error(s).`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `Validation passed (v${stats.version} · ${stats.manifestsChecked} manifests · ${stats.referenceFiles} references · SKILL.md ${stats.skillLines} lines · description ${stats.descriptionLength}/1024 chars).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
