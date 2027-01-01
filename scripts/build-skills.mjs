// Build-time skill bundler.
//
// Reads every `skills/content/<id>/skill.json`, concatenates the markdown
// files listed in its `files[]` (in order, relative to the skill directory)
// with `## File: <path>` headers, appends the per-skill adaptation note, and
// emits two committed-ready registries:
//
//   * src/skills/generated/skills.generated.json — FULL registry (incl. the
//     assembled prompt text + the base system prompt) consumed by the Pages
//     Functions at request time.
//   * src/skills/generated/skills.client.json  — metadata-only registry used
//     by the SPA (mode cards + heuristic router). The prompt text is kept out
//     of the client bundle on purpose (see D4 in specs).
//
// All file I/O is explicit UTF-8 so Arabic survives Windows tooling.

import { readFileSync, writeFileSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const skillsDir = join(root, 'skills', 'content');
const basePromptPath = join(skillsDir, '_base', 'system-prompt.md');
const outDir = join(root, 'src', 'skills', 'generated');

function readUtf8(path) {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function listSkillIds() {
  return readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_base')
    .map((d) => d.name)
    .sort();
}

function buildSkill(id) {
  const jsonPath = join(skillsDir, id, 'skill.json');
  const meta = JSON.parse(readUtf8(jsonPath));

  const files = Array.isArray(meta.files) ? meta.files : [];
  if (files.length === 0) {
    throw new Error(`Skill "${id}" declares no files in skill.json`);
  }

  const sections = files.map((file) => {
    const content = readUtf8(join(skillsDir, id, file)).trimEnd();
    return `## File: ${file}\n\n${content}`;
  });

  const adaptationNote = typeof meta.adaptationNote === 'string' ? meta.adaptationNote : '';
  const promptText =
    sections.join('\n\n') + `\n\n## تكييف المهارة لهذه البيئة\n${adaptationNote}`;

  return {
    id: meta.id,
    nameAr: meta.nameAr,
    descriptionAr: meta.descriptionAr,
    helpAr: meta.helpAr,
    promptText,
    cues: Array.isArray(meta.cues) ? meta.cues : [],
    needsWeb: Boolean(meta.needsWeb),
    // Default true: most skills want the curriculum context. Skills that
    // deliberately should not (e.g. sophist roleplay, web-driven
    // tafalsouf-lesson-prep, aflatoon free-form lesson builder) opt out
    // explicitly in their skill.json.
    usesRag: meta.usesRag === undefined ? true : Boolean(meta.usesRag),
  };
}

// A stable "generated at" timestamp derived from the newest source mtime, so
// the committed registry only changes when skill content actually changes
// (rather than churning on every rebuild).
function computeGeneratedAt() {
  let latest = 0;
  const visit = (path) => {
    const stat = statSync(path);
    if (stat.isDirectory()) {
      for (const name of readdirSync(path)) visit(join(path, name));
    } else {
      latest = Math.max(latest, stat.mtimeMs);
    }
  };
  visit(skillsDir);
  return new Date(latest).toISOString();
}

function buildAll() {
  const ids = listSkillIds();
  const skills = ids.map(buildSkill);
  const basePrompt = readUtf8(basePromptPath).trimEnd();

  // Validation: ids must be non-empty, unique, and prompt text non-empty.
  const seen = new Set();
  for (const skill of skills) {
    if (!skill.id || typeof skill.id !== 'string') {
      throw new Error('Generated skill has an empty id');
    }
    if (seen.has(skill.id)) {
      throw new Error(`Duplicate skill id: ${skill.id}`);
    }
    seen.add(skill.id);
    if (!skill.promptText || typeof skill.promptText !== 'string') {
      throw new Error(`Skill "${skill.id}" has empty promptText`);
    }
    if (!skill.nameAr || !skill.descriptionAr || !skill.helpAr) {
      throw new Error(`Skill "${skill.id}" is missing Arabic display metadata`);
    }
    if (typeof skill.usesRag !== 'boolean') {
      throw new Error(`Skill "${skill.id}" must have a boolean usesRag flag`);
    }
  }

  const generatedAt = computeGeneratedAt();

  const full = {
    generatedAt,
    basePrompt,
    skills,
  };

  const client = {
    generatedAt,
    skills: skills.map(({ promptText: _promptText, ...rest }) => rest),
  };

  return { full, client };
}

function main() {
  const { full, client } = buildAll();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'skills.generated.json'), `${JSON.stringify(full, null, 2)}\n`, 'utf8');
  writeFileSync(join(outDir, 'skills.client.json'), `${JSON.stringify(client, null, 2)}\n`, 'utf8');
  const count = full.skills.length;
  console.log(`build-skills: bundled ${count} skills -> src/skills/generated/`);
}

main();
