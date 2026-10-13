#!/usr/bin/env node
/**
 * Проверка словарей: одинаковый набор ключей в ru / kk / en, одинаковые плейсхолдеры {x},
 * совпадающее число форм множественного числа там, где это требуется языком.
 * Запуск: npm run i18n:check  (код выхода 1 при расхождениях)
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../src/i18n');
const LANGS = ['ru', 'kk', 'en'];
const PLURAL_FORMS = { ru: 3, kk: 1, en: 2 };

function parse(lang) {
  const src = fs.readFileSync(path.join(dir, `${lang}.ts`), 'utf8');
  const out = new Map();
  const re = /^\s*(['"])([\w.]+)\1\s*:\s*(['"])((?:\\.|(?!\3).)*)\3\s*,?\s*$/gm;
  let m;
  while ((m = re.exec(src))) {
    if (out.has(m[2])) throw new Error(`${lang}: duplicate key ${m[2]}`);
    out.set(m[2], m[4]);
  }
  return out;
}

const dicts = Object.fromEntries(LANGS.map((l) => [l, parse(l)]));
const base = dicts.ru;
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');
// эти плейсхолдеры подставляются глобально, их можно использовать в любом языке по-своему
const CITY_VARS = new Set(['city', 'cityIn', 'cityGen', 'cityAdj', 'other']);
const own = (s) => placeholders(s).split(',').filter((p) => p && !CITY_VARS.has(p)).join(',');

let problems = 0;
const report = (msg) => {
  problems++;
  console.error('✗ ' + msg);
};

for (const lang of LANGS.slice(1)) {
  const d = dicts[lang];
  for (const k of base.keys()) if (!d.has(k)) report(`${lang}: missing key "${k}"`);
  for (const k of d.keys()) if (!base.has(k)) report(`${lang}: extra key "${k}" (not in ru)`);
  for (const [k, v] of d) {
    if (!base.has(k)) continue;
    if (own(v) !== own(base.get(k))) report(`${lang}: placeholders differ in "${k}": ru {${own(base.get(k))}} vs ${lang} {${own(v)}}`);
    if (!v.trim()) report(`${lang}: empty value "${k}"`);
  }
}
for (const lang of LANGS) {
  for (const [k, v] of dicts[lang]) {
    if (!k.startsWith('plural.')) continue;
    const n = v.split('|').length;
    if (n !== PLURAL_FORMS[lang]) report(`${lang}: "${k}" has ${n} plural forms, expected ${PLURAL_FORMS[lang]}`);
  }
}

if (problems) {
  console.error(`\n${problems} problem(s) in i18n dictionaries`);
  process.exit(1);
}
console.log(`✓ i18n OK: ${base.size} keys × ${LANGS.length} languages, placeholders and plural forms match`);
