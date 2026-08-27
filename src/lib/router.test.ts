import { describe, expect, it } from 'vitest';

import { FALLBACK_MODE, selectMode, type RouterMode } from './router';

const modes: RouterMode[] = [
  {
    id: 'philosophy-tutor',
    cues: ['اشرح', 'عرّف', 'قارن', 'لخص', 'حاورني', 'سقراطي', 'define', 'compare', 'what is'],
  },
  { id: 'sophist', cues: ['سفسطائي', 'مغالطة', 'كشف', 'اختبرني في المغالطات', 'fallacy'] },
  { id: 'aflatoon', cues: ['ابن لي درس', 'درس تفاعلي', 'build me a lesson'] },
  { id: 'storm-research', cues: ['بحث عاصفة', 'storm research', 'multi-perspective'] },
  {
    id: 'education-ai-agent',
    cues: ['اختبرني في', 'ابن لي مسار', 'teach me', 'quiz me'],
  },
  { id: 'tafalsouf-lesson-prep', cues: ['حضّر لي درس', 'جذاذة', 'tafalsouf'] },
  { id: 'tawjih-assistant', cues: ['توجيه', 'حائر بين', 'orientation'] },
  { id: 'teach', cues: ['علمني منهجيًا', 'تعلم منهجي', 'teach me', 'spaced repetition'] },
];

describe('selectMode', () => {
  it('falls back to philosophy-tutor with no match', () => {
    expect(selectMode('مرحبا كيف حالك', modes)).toBe(FALLBACK_MODE);
    expect(selectMode('مرحبا', [])).toBe(FALLBACK_MODE);
  });

  it('matches Arabic cues', () => {
    expect(selectMode('اشرح مفهوم الحتمية', modes)).toBe('philosophy-tutor');
    expect(selectMode('ابن لي درسًا عن الحرية', modes)).toBe('aflatoon');
    expect(selectMode('حضّر لي درس الحرية', modes)).toBe('tafalsouf-lesson-prep');
    expect(selectMode('أنا حائر بين الطب والهندسة', modes)).toBe('tawjih-assistant');
    expect(selectMode('بحث عاصفة عن العدالة', modes)).toBe('storm-research');
    expect(selectMode('علمني منهجيًا المنطق', modes)).toBe('teach');
    expect(selectMode('كشف لي المغالطات', modes)).toBe('sophist');
    expect(selectMode('ابن لي مسارًا لتعلم المنطق', modes)).toBe('education-ai-agent');
  });

  it('matches English cues case-insensitively', () => {
    expect(selectMode('Define determinism', modes)).toBe('philosophy-tutor');
    expect(selectMode('what is freedom?', modes)).toBe('philosophy-tutor');
    expect(selectMode('STORM RESEARCH on justice', modes)).toBe('storm-research');
  });

  it('longest matching cue wins', () => {
    // "اختبرني في المغالطات" (sophist) is longer than "اختبرني في" (education).
    expect(selectMode('اختبرني في المغالطات', modes)).toBe('sophist');
  });

  it('breaks ties deterministically by first registry order', () => {
    // "teach me" appears in both education-ai-agent and teach; education comes first.
    expect(selectMode('teach me logic', modes)).toBe('education-ai-agent');
  });

  it('skips empty cues', () => {
    expect(selectMode('x', [{ id: 'philosophy-tutor', cues: [''] }])).toBe(FALLBACK_MODE);
  });

  it('handles modes with no cues', () => {
    expect(selectMode('x', [{ id: 'sophist' }])).toBe(FALLBACK_MODE);
  });
});
