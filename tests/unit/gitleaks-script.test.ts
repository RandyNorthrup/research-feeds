import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const REQUIRED_GIT_CANDIDATE_ARGS = ['--cached', '--others', '--exclude-standard'] as const;

describe('gitleaks script', () => {
  it('scans Git candidate files instead of ignored build artifacts', () => {
    const script = readFileSync(path.resolve('scripts/gitleaks-check.mjs'), 'utf8');

    expect(script).toContain('git');
    for (const gitArg of REQUIRED_GIT_CANDIDATE_ARGS) {
      expect(script).toContain(gitArg);
    }
    expect(script).toContain('--no-git');
  });
});
