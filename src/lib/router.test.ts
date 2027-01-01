import { describe, expect, it } from 'vitest';

import { FALLBACK_MODE, selectMode, type RouterMode } from './router';

const modes: RouterMode[] = [
  {
    id: 'philosophy-tutor',
    cues: ['اشرح', 'عرّف', 'قارن', 'لخص', 'حاورني', 'سقراطي', 'define', 'compare', 'what is'],
  },
  { id: 'sophist', cues: ['سفسطائي', 'مغالطة', 'كشف', 'اختبرني في المغالطات', 'fallacy'] },
  { id: 'aflatoon', cues: ['ابن لي درس', 'درس تفاعلي', 'build me a lesson'] },
  { id: 'tawjih-assistant', cues: ['توجيه', 'حائر بين', 'orientation'] },
];

describe('selectMode', () => {
  it('falls back to philosophy-tutor with no match', () => {
    expect(selectMode('مرحبا كيف حالك', modes)).toBe(FALLBACK_MODE);
    expect(selectMode('مرحبا', [])).toBe(FALLBACK_MODE);
  });

  it('matches Arabic cues', () => {
    expect(selectMode('اشرح مفهوم الحتمية', modes)).toBe('philosophy-tutor');
    expect(selectMode('ابن لي درسًا عن الحرية', modes)).toBe('aflatoon');
    expect(selectMode('أنا حائر بين الطب والهندسة', modes)).toBe('tawjih-assistant');
    expect(selectMode('كشف لي المغالطات', modes)).toBe('sophist');
  });

  it('matches English cues case-insensitively', () => {
    expect(selectMode('Define determinism', modes)).toBe('philosophy-tutor');
    expect(selectMode('what is freedom?', modes)).toBe('philosophy-tutor');
  });

  it('skips empty cues', () => {
    expect(selectMode('x', [{ id: 'philosophy-tutor', cues: [''] }])).toBe(FALLBACK_MODE);
  });

  it('handles modes with no cues', () => {
    expect(selectMode('x', [{ id: 'sophist' }])).toBe(FALLBACK_MODE);
  });
});
