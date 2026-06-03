import { describe, it, expect } from 'vitest';
import { parseArgs } from '../src/cli/prior-art.js';

describe('parseArgs', () => {
  it('parses query and filters', () => {
    const { query, filters } = parseArgs(['fcm', 'push', '--exclude-domain=MyApp', '--include-kind=pr', '--limit=5']);
    expect(query).toBe('fcm push');
    expect(filters.excludeDomain).toBe('MyApp');
    expect(filters.includeKind).toBe('pr');
    expect(filters.limit).toBe(5);
  });
  it('ignores a non-numeric limit (falls back later to default)', () => {
    const { filters } = parseArgs(['q', '--limit=abc']);
    expect(filters.limit).toBeUndefined();
  });
  it('keeps "=" inside a value', () => {
    const { filters } = parseArgs(['q', '--exclude-domain=a=b']);
    expect(filters.excludeDomain).toBe('a=b');
  });
});
