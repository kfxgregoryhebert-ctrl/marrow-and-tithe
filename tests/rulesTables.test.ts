import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rulesTables } from '../scripts/rulesTables';

describe('the Combat Rules Sheet tables', () => {
  it('docs/rules-tables.md matches the numbers in the code (if not: run scripts/rulesTables.ts and update the sheet)', () => {
    expect(readFileSync(new URL('../docs/rules-tables.md', import.meta.url), 'utf8')).toBe(rulesTables());
  });
});
