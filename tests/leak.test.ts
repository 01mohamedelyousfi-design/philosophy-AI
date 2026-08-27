// Build-output leak check (Gate T4).
//
// Scans the production JS bundles in dist/assets for the OpenRouter key prefix
// (`sk-or-`). Skips gracefully when dist/ has not been built yet, so the test
// suite still passes on a fresh clone before `npm run build`.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('client bundle leak check', () => {
  it('never ships an OpenRouter key into the client bundle', () => {
    const assetsDir = 'dist/assets';
    if (!existsSync(assetsDir)) {
      // Not built yet — nothing to assert.
      return;
    }

    const jsFiles = readdirSync(assetsDir).filter((file) => file.endsWith('.js'));
    expect(jsFiles.length).toBeGreaterThan(0);

    for (const file of jsFiles) {
      const content = readFileSync(`${assetsDir}/${file}`, 'utf8');
      expect(content, `${file} must not contain an OpenRouter key`).not.toContain('sk-or-');
    }
  });
});
