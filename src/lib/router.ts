// Pure heuristic mode router.
//
// Deterministic and unit-testable: no network, no randomness. Scans the
// latest user message for each mode's trigger cues (Arabic + English) and
// returns the mode whose *longest* cue matches. On a tie, the first mode in
// the registry wins; with no match, philosophy-tutor is the fallback.

import type { ModeId } from './types';

export const FALLBACK_MODE: ModeId = 'philosophy-tutor';

export interface RouterMode {
  id: ModeId;
  cues?: readonly string[];
}

export function selectMode(text: string, modes: readonly RouterMode[]): ModeId {
  const haystack = text.toLowerCase();
  let best: ModeId | null = null;
  let bestLength = -1;

  for (const mode of modes) {
    for (const cue of mode.cues ?? []) {
      const needle = cue.toLowerCase();
      // Empty cues can never match meaningfully; skip them.
      if (needle.length === 0) continue;
      // Strictly greater keeps the first (registry-ordered) winner on ties.
      if (needle.length > bestLength && haystack.includes(needle)) {
        best = mode.id;
        bestLength = needle.length;
      }
    }
  }

  return best ?? FALLBACK_MODE;
}
