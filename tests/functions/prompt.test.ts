import { describe, expect, it } from 'vitest';

import { assembleSystemPrompt } from '../../functions/api/_lib/prompt';
import { BASE_SYSTEM_PROMPT, getSkill } from '../../functions/api/_lib/skills';

describe('assembleSystemPrompt', () => {
  it('joins the base prompt with the active skill prompt', () => {
    const skill = getSkill('philosophy-tutor')!;
    const prompt = assembleSystemPrompt('philosophy-tutor');

    expect(prompt.startsWith(BASE_SYSTEM_PROMPT)).toBe(true);
    expect(prompt).toContain('\n\n---\n\n# تعليمات المهارة النشطة\n\n');
    expect(prompt).toContain(skill.promptText);
  });

  it('throws for an unknown skill', () => {
    expect(() => assembleSystemPrompt('nope')).toThrow();
  });
});
