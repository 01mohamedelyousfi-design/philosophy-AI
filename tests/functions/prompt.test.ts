import { describe, expect, it } from 'vitest';

import { assembleMessages, assembleSystemPrompt } from '../../functions/api/_lib/prompt';
import { BASE_SYSTEM_PROMPT, getSkill } from '../../functions/api/_lib/skills';
import type { RagSourceRef } from '../../functions/api/_lib/types';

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

const SAMPLE_SOURCES: RagSourceRef[] = [
  {
    index: 1,
    id: 'philo4u-tawjihat-2007-003',
    title: 'التوجيهات التربوية (2007)',
    year: 2007,
    document: 'Philo4u 2007.pdf',
    sectionPath: ['القسم الأول'],
    pageStart: 4,
    pageEnd: 5,
  },
  {
    index: 2,
    id: 'itmar-marjii-2014-001',
    title: 'الإطار المرجعي 2014',
    year: 2014,
    document: 'Itmar 2014.pdf',
    sectionPath: ['المبحث الأول'],
    pageStart: 1,
    pageEnd: 2,
  },
];

describe('assembleMessages', () => {
  it('returns [system] + user messages when no sources are given', () => {
    const messages = assembleMessages(
      'philosophy-tutor',
      [{ role: 'user', content: 'مرحبا' }],
    );
    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toBe(assembleSystemPrompt('philosophy-tutor'));
    expect(messages[1]).toEqual({ role: 'user', content: 'مرحبا' });
  });

  it('inserts a RAG system message between the skill prompt and the user when sources exist', () => {
    const messages = assembleMessages(
      'philosophy-tutor',
      [{ role: 'user', content: 'ما المنهاج؟' }],
      { sources: SAMPLE_SOURCES },
    );
    expect(messages).toHaveLength(3);
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toBe(assembleSystemPrompt('philosophy-tutor'));
    expect(messages[1]?.role).toBe('system');
    expect(messages[1]?.content).toContain('[1]');
    expect(messages[1]?.content).toContain('[2]');
    expect(messages[1]?.content).toContain('السياق من المنهاج المغربي');
    expect(messages[2]).toEqual({ role: 'user', content: 'ما المنهاج؟' });
  });

  it('omits the RAG block when sources is an empty array', () => {
    const messages = assembleMessages(
      'philosophy-tutor',
      [{ role: 'user', content: 'سؤال' }],
      { sources: [] },
    );
    expect(messages).toHaveLength(2);
  });

  it('preserves multi-turn user history after the context block', () => {
    const messages = assembleMessages(
      'philosophy-tutor',
      [
        { role: 'user', content: 'سؤال أول' },
        { role: 'assistant', content: 'جواب أول' },
        { role: 'user', content: 'سؤال ثاني' },
      ],
      { sources: SAMPLE_SOURCES },
    );
    expect(messages).toHaveLength(5);
    expect(messages[1]?.role).toBe('system');
    expect(messages[2]).toEqual({ role: 'user', content: 'سؤال أول' });
    expect(messages[3]).toEqual({ role: 'assistant', content: 'جواب أول' });
    expect(messages[4]).toEqual({ role: 'user', content: 'سؤال ثاني' });
  });
});
