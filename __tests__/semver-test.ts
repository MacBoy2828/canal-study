import { isRemoteNewer, normalizeVersion } from '@/src/updates/semver';

describe('semver', () => {
  test.each([
    ['v2.0.13', '2.0.12', true],
    ['2.1.0', '2.0.99', true],
    ['3.0.0', '2.9.9', true],
    ['2.0.10', '2.0.9', true],
    ['v2.0.12', '2.0.12', false],
    ['2.0.11', '2.0.12', false],
    ['1.9.9', '2.0.0', false],
    ['2.0.13-beta', '2.0.12', true],
    ['2.0', '2.0.0', false],
  ])('isRemoteNewer(%s, %s) is %s', (remote, local, expected) => {
    expect(isRemoteNewer(remote, local)).toBe(expected);
  });

  test('normalizeVersion strips spaces and a leading v', () => {
    expect(normalizeVersion(' v2.0.12 ')).toBe('2.0.12');
    expect(normalizeVersion('V1.2.3')).toBe('1.2.3');
    expect(normalizeVersion('1.2.3')).toBe('1.2.3');
  });
});
