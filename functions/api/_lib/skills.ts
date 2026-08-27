// Server-side access to the generated skill registry.
//
// Imports the full registry (metadata + assembled prompt text + base system
// prompt) emitted by scripts/build-skills.mjs. No runtime filesystem reads.

import type { SkillRegistryEntry } from './types';
import generated from '../../../src/skills/generated/skills.generated.json';

export const BASE_SYSTEM_PROMPT: string = generated.basePrompt;

const entries: SkillRegistryEntry[] = generated.skills;

export function getSkill(id: string): SkillRegistryEntry | undefined {
  return entries.find((skill) => skill.id === id);
}

export function getSkillIds(): string[] {
  return entries.map((skill) => skill.id);
}
