import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(__dirname, '..', 'scripts', 'bump-version.cjs');

/** Runs the bump script on a throwaway copy so the real app.json is untouched. */
function setup(version = '2.0.12', versionCode = 14) {
  const root = mkdtempSync(join(tmpdir(), 'bump-'));
  mkdirSync(join(root, 'scripts'));
  copyFileSync(SCRIPT, join(root, 'scripts', 'bump-version.cjs'));
  const app = { expo: { version, android: { versionCode }, ios: { buildNumber: String(versionCode) } } };
  writeFileSync(join(root, 'app.json'), JSON.stringify(app, null, 2) + '\n');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'x', version }, null, 2) + '\n');
  const run = (...args: string[]) =>
    execFileSync('node', [join(root, 'scripts', 'bump-version.cjs'), ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  const read = () => ({
    app: JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')),
    pkg: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')),
  });
  return { root, run, read };
}

const roots: string[] = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

function fresh(version?: string, code?: number) {
  const s = setup(version, code);
  roots.push(s.root);
  return s;
}

describe('bump-version', () => {
  test('patch bumps the version and versionCode everywhere', () => {
    const { run, read } = fresh();
    expect(run('patch')).toContain('2.0.12 → 2.0.13 (versionCode 15)');
    const { app, pkg } = read();
    expect(app.expo.version).toBe('2.0.13');
    expect(app.expo.android.versionCode).toBe(15);
    expect(app.expo.ios.buildNumber).toBe('15');
    expect(pkg.version).toBe('2.0.13');
  });

  test('minor, major and an explicit version', () => {
    expect(fresh().run('minor', '--dry-run')).toBe('2.1.0');
    expect(fresh().run('major', '--dry-run')).toBe('3.0.0');
    const { run, read } = fresh();
    run('v2.5.0');
    expect(read().app.expo.version).toBe('2.5.0');
    expect(read().app.expo.android.versionCode).toBe(15);
  });

  test('--dry-run prints the next version and writes nothing', () => {
    const { run, read } = fresh();
    const before = read();
    expect(run('patch', '--dry-run')).toBe('2.0.13');
    expect(run('--dry-run')).toBe('2.0.13');
    expect(read()).toEqual(before);
  });

  test('an unknown argument fails without writing', () => {
    const { run, read } = fresh();
    const before = read();
    expect(() => run('banana')).toThrow();
    expect(read()).toEqual(before);
  });
});
