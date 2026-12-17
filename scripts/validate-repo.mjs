#!/usr/bin/env node
/**
 * Repository & Agent Skill validator for WH-2099/mermaid-skill.
 *
 * Checks:
 *   1. Strict AAIF Agent Skills specification (agentskills.io/specification) for SKILL.md
 *   2. Bidirectional link integrity between SKILL.md and skills/mermaid/{references,scripts}
 *   3. Normalized reference cleanliness (no leftover VitePress artifacts or broken ../ links)
 *   4. Claude Code Plugin (.claude-plugin/plugin.json) & Marketplace (marketplace.json) schemas
 *   5. Version consistency across package.json, plugin.json, and SKILL.md metadata
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SKILL_DIR = path.join(REPO_ROOT, 'skills', 'mermaid');
const SKILL_MD_PATH = path.join(SKILL_DIR, 'SKILL.md');
const REFERENCES_DIR = path.join(SKILL_DIR, 'references');
const PLUGIN_JSON_PATH = path.join(REPO_ROOT, '.claude-plugin', 'plugin.json');
const MARKETPLACE_JSON_PATH = path.join(REPO_ROOT, '.claude-plugin', 'marketplace.json');
const PACKAGE_JSON_PATH = path.join(REPO_ROOT, 'package.json');

/** Allowed top-level keys per https://agentskills.io/specification */
const SPEC_ALLOWED_FRONTMATTER_KEYS = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
]);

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

    // Nested mapping entry (`  key: value`)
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

/**
 * Run all repository & Agent Skills specification checks.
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

  // Check scripts mentioned in SKILL.md exist
  const scriptPath = path.join(SKILL_DIR, 'scripts', 'mermaid-tool.mjs');
  if (!fs.existsSync(scriptPath)) {
    errors.push('Missing bundled CLI script: skills/mermaid/scripts/mermaid-tool.mjs');
  }

  // 3. Validate .claude-plugin/plugin.json
  let pluginJson = null;
  if (!fs.existsSync(PLUGIN_JSON_PATH)) {
    errors.push('Missing .claude-plugin/plugin.json');
  } else {
    try {
      pluginJson = JSON.parse(fs.readFileSync(PLUGIN_JSON_PATH, 'utf8'));
      if (typeof pluginJson.name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(pluginJson.name)) {
        errors.push(`plugin.json "name" must be kebab-case: "${pluginJson.name}"`);
      } else {
        if (
          RESERVED_PLUGIN_NAMES.has(pluginJson.name) ||
          RESERVED_PLUGIN_PREFIXES.some((p) => pluginJson.name.startsWith(p))
        ) {
          errors.push(`plugin.json "name" is reserved: "${pluginJson.name}"`);
        }
      }
      if (!pluginJson.version) errors.push('plugin.json is missing "version"');
      if (!pluginJson.description) errors.push('plugin.json is missing "description"');
      if (!pluginJson.author?.name) errors.push('plugin.json is missing "author.name"');
      if (pluginJson.homepage) {
        try {
          new URL(pluginJson.homepage);
        } catch {
          errors.push(`plugin.json "homepage" is not a valid URL: "${pluginJson.homepage}"`);
        }
      }
    } catch (err) {
      errors.push(`Invalid JSON in .claude-plugin/plugin.json: ${err.message}`);
    }
  }

  // 4. Validate .claude-plugin/marketplace.json
  if (!fs.existsSync(MARKETPLACE_JSON_PATH)) {
    errors.push('Missing .claude-plugin/marketplace.json');
  } else {
    try {
      const mkt = JSON.parse(fs.readFileSync(MARKETPLACE_JSON_PATH, 'utf8'));
      if (typeof mkt.name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(mkt.name)) {
        errors.push(`marketplace.json "name" is invalid: "${mkt.name}"`);
      } else if (RESERVED_MARKETPLACE_NAMES.has(mkt.name) || mkt.name.startsWith('claudeai-')) {
        errors.push(`marketplace.json "name" is reserved: "${mkt.name}"`);
      }
      if (!mkt.description) errors.push('marketplace.json is missing "description"');
      if (!mkt.owner?.name) errors.push('marketplace.json is missing "owner.name"');
      if (!Array.isArray(mkt.plugins) || mkt.plugins.length === 0) {
        errors.push('marketplace.json must declare at least one entry in "plugins"');
      } else {
        const entry = mkt.plugins[0];
        if (pluginJson && entry.name !== pluginJson.name) {
          errors.push(`marketplace.json plugins[0].name ("${entry.name}") must match plugin.json name ("${pluginJson.name}")`);
        }
        if (typeof entry.source === 'string') {
          if (!entry.source.startsWith('./') && entry.source !== '.') {
            errors.push(`marketplace.json plugins[0].source must start with "./": "${entry.source}"`);
          }
          if (entry.source.includes('..')) {
            errors.push(`marketplace.json plugins[0].source must not contain "..": "${entry.source}"`);
          }
        }
        if (entry.version !== undefined && pluginJson?.version !== undefined) {
          warnings.push('marketplace.json plugins[0].version duplicates plugin.json version (omit to avoid drift warnings)');
        }
      }
    } catch (err) {
      errors.push(`Invalid JSON in .claude-plugin/marketplace.json: ${err.message}`);
    }
  }

  // 5. Version parity across package.json, plugin.json, and SKILL.md metadata.version
  if (fs.existsSync(PACKAGE_JSON_PATH)) {
    const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
    stats.version = pkg.version;
    if (pluginJson?.version && pkg.version !== pluginJson.version) {
      errors.push(`Version mismatch: package.json (${pkg.version}) !== plugin.json (${pluginJson.version})`);
    }
    const skillVer = frontmatter.metadata?.version;
    if (skillVer && pkg.version !== skillVer) {
      errors.push(`Version mismatch: package.json (${pkg.version}) !== SKILL.md metadata.version (${skillVer})`);
    }
  }

  // 6. Ensure legacy .claude/skills directory is not left behind (prevents double-discovery)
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
    `Validation passed (v${stats.version ?? '?'} · ${stats.referenceFiles ?? 0} references · SKILL.md ${stats.skillLines ?? 0} lines · description ${stats.descriptionLength ?? 0}/1024 chars).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
