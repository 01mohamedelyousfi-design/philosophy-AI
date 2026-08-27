// Deterministic system-prompt assembly: base persona + active skill prompt.

import { BASE_SYSTEM_PROMPT, getSkill } from './skills';

const SKILL_HEADER = '\n\n---\n\n# تعليمات المهارة النشطة\n\n';

export function assembleSystemPrompt(modeId: string): string {
  const skill = getSkill(modeId);
  if (!skill) {
    throw new Error(`Unknown skill id: ${modeId}`);
  }
  return BASE_SYSTEM_PROMPT + SKILL_HEADER + skill.promptText;
}
