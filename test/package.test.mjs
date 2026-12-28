// Package rules: the version matches, and the public files keep to the family's rules (no brand or model names in
// the page or in README headings, no local paths).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { VERSION } from '../src/index.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const BRANDS = /logi|f710|f510|f310|rumblepad|xbox|microsoft|playstation|sony/i;

test('package.json version equals src/index.js VERSION', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, VERSION);
  assert.equal(pkg.name, '@lewismoten/avioweave-gamepad');
  assert.equal(pkg.license, 'MIT');
});

test('no brand or model names in the page, the demo code or README headings', () => {
  const files = ['index.html', ...readdirSync(new URL('demo/', root)).map((f) => `demo/${f}`)];
  for (const f of files) assert.doesNotMatch(read(f), BRANDS, f);
  const headings = read('README.md').split('\n').filter((l) => l.startsWith('#'));
  for (const h of headings) assert.doesNotMatch(h, BRANDS, h);
});

test('no local home paths or private host names in the shipped files', () => {
  const files = ['README.md', 'index.html', 'package.json', ...readdirSync(new URL('src/', root)).map((f) => `src/${f}`), ...readdirSync(new URL('demo/', root)).map((f) => `demo/${f}`)];
  for (const f of files) {
    const t = read(f);
    assert.doesNotMatch(t, /\/home\/|\.ts\.net|tailnet|kaylee/i, f);
  }
});
