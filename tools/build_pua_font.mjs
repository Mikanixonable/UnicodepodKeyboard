#!/usr/bin/env node
// Build the bundled Private Use Area fonts and data/pua_fonts.js.
//
//   fonts/catrinity-pua.woff2  Catrinity (Alexander Lange, SIL OFL 1.1,
//     https://catrinity-font.de) subset to U+E000-U+F8FF. A subset is a
//     modified version, so the Reserved Font Name "Catrinity" is removed:
//     name IDs 1, 3, 4 and 6 become "Private Use Subset". The copyright
//     notice (name ID 0) is kept; the license text is
//     fonts/LICENSE-Catrinity.txt.
//   fonts/kreative-ornaments-pua.woff2  Kreative Square (Kreative Software,
//     SIL OFL 1.1) subset to U+F802-U+F80D, the initial range whose
//     assignments agree with Apple's Hoefler Ornaments. It is renamed "Private Use Ornaments"; the license
//     text is fonts/LICENSE-KreativeSquare.txt.
//   data/pua_fonts.js  Which BMP PUA codepoints each bundled PUA font has
//     (read from the woff2 cmaps), used by the detail modal.
//
// There is no package.json in this repo, so install the one dependency into a
// throwaway directory and point --modules at it:
//
//   npm install --prefix <tmpdir> subset-font@1.7.1
//   node tools/build_pua_font.mjs --modules <tmpdir> [--source Catrinity.otf] [--kreative-source KreativeSquare.ttf]
//
// Without --source / --kreative-source the fonts are downloaded from their
// upstream locations. --only catrinity or --only ornaments rebuilds just one
// subset while refreshing the combined coverage table.

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATRINITY_SOURCE_URL = 'https://catrinity-font.de/downloads/Catrinity.otf';
// Pin the upstream commit so the generated ornament subset is reproducible.
const KREATIVE_SOURCE_URL = 'https://raw.githubusercontent.com/kreativekorp/open-relay/3fd892de31bb7903e736ba53ee2b5c3e923b2882/KreativeSquare/KreativeSquare.ttf';
const PUA_FIRST = 0xE000;
const PUA_LAST = 0xF8FF;
const ORNAMENTS_FIRST = 0xF802;
const ORNAMENTS_LAST = 0xF80D;
const CATRINITY_NAMES = {
  1: 'Private Use Subset',
  3: 'Private Use Subset Regular:Subset',
  4: 'Private Use Subset Regular',
  6: 'PrivateUseSubset-Regular',
};
const ORNAMENT_NAMES = {
  1: 'Private Use Ornaments',
  3: 'Private Use Ornaments Regular:Subset',
  4: 'Private Use Ornaments Regular',
  6: 'PrivateUseOrnaments-Regular',
};

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
}

// ---- rename: rewrite only the sfnt 'name' table ----------------------------

function buildNameTable(t, newNames) {
  const format = t.readUInt16BE(0);
  const count = t.readUInt16BE(2);
  const stringOffset = t.readUInt16BE(4);
  if (format !== 0) throw new Error(`unsupported name table format ${format}`);
  const header = Buffer.alloc(6 + count * 12);
  header.writeUInt16BE(format, 0);
  header.writeUInt16BE(count, 2);
  header.writeUInt16BE(header.length, 4);
  const strings = [];
  let used = 0;
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    const platformId = t.readUInt16BE(r);
    const nameId = t.readUInt16BE(r + 6);
    const len = t.readUInt16BE(r + 8);
    const off = stringOffset + t.readUInt16BE(r + 10);
    let data = t.subarray(off, off + len);
    if (newNames[nameId] !== undefined) {
      data = platformId === 1
        ? Buffer.from(newNames[nameId], 'latin1')
        : Buffer.from(newNames[nameId], 'utf16le').swap16(); // UTF-16BE
    }
    t.copy(header, r, r, r + 8); // platform, encoding, language, name IDs
    header.writeUInt16BE(data.length, r + 8);
    header.writeUInt16BE(used, r + 10);
    strings.push(data);
    used += data.length;
  }
  return Buffer.concat([header, ...strings]);
}

const pad4 = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);

function checksum(b) {
  let sum = 0;
  for (let i = 0; i < b.length; i += 4) sum = (sum + b.readUInt32BE(i)) >>> 0;
  return sum;
}

function renameFont(src, newNames) {
  const n = src.readUInt16BE(4);
  const tables = [];
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16;
    const tag = src.toString('latin1', r, r + 4);
    const off = src.readUInt32BE(r + 8);
    let data = src.subarray(off, off + src.readUInt32BE(r + 12));
    if (tag === 'name') data = buildNameTable(data, newNames);
    if (tag === 'head') {
      data = Buffer.from(data);
      data.writeUInt32BE(0, 8); // checkSumAdjustment, filled in below
    }
    tables.push({ tag, data });
  }
  const header = Buffer.alloc(12 + n * 16);
  src.copy(header, 0, 0, 12);
  let offset = header.length;
  let headOffset = 0;
  tables.forEach(({ tag, data }, i) => {
    const r = 12 + i * 16;
    header.write(tag, r, 'latin1');
    header.writeUInt32BE(checksum(pad4(data)), r + 4);
    header.writeUInt32BE(offset, r + 8);
    header.writeUInt32BE(data.length, r + 12);
    if (tag === 'head') headOffset = offset;
    offset += pad4(data).length;
  });
  const out = Buffer.concat([header, ...tables.map((t) => pad4(t.data))]);
  out.writeUInt32BE((0xB1B0AFBA - checksum(out)) >>> 0, headOffset + 8);
  return out;
}

// ---- read the cmap back out of a woff2 -------------------------------------

const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm',
  'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT',
  'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC',
  'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat',
  'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf',
  'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function woff2Table(buf, wanted) {
  const numTables = buf.readUInt16BE(12);
  const compressedSize = buf.readUInt32BE(20);
  let p = 48;
  const base128 = () => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const c = buf[p++];
      v = v * 128 + (c & 0x7f);
      if (!(c & 0x80)) return v;
    }
    throw new Error('bad UIntBase128');
  };
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[p++];
    let tag = WOFF2_TAGS[flags & 0x3f];
    if ((flags & 0x3f) === 63) { tag = buf.toString('latin1', p, p + 4); p += 4; }
    const version = flags >> 6;
    let length = base128();
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : tag === 'hmtx' && version === 1;
    if (transformed) length = base128();
    dir.push({ tag, length });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(p, p + compressedSize));
  let off = 0;
  for (const t of dir) {
    if (t.tag === wanted) return data.subarray(off, off + t.length);
    off += t.length;
  }
  throw new Error(`no ${wanted} table`);
}

function puaRanges(file) {
  const cmap = woff2Table(fs.readFileSync(file), 'cmap');
  const found = new Set();
  const add = (c) => { if (c >= PUA_FIRST && c <= PUA_LAST) found.add(c); };
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const s = cmap.readUInt32BE(4 + i * 8 + 4);
    const format = cmap.readUInt16BE(s);
    if (format === 4) {
      const segX2 = cmap.readUInt16BE(s + 6);
      const ends = s + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const offsets = deltas + segX2;
      for (let k = 0; k < segX2; k += 2) {
        const start = cmap.readUInt16BE(starts + k);
        const end = cmap.readUInt16BE(ends + k);
        const delta = cmap.readUInt16BE(deltas + k);
        const ro = cmap.readUInt16BE(offsets + k);
        for (let c = start; c <= end && c !== 0xFFFF; c++) {
          const glyph = ro === 0 ? (c + delta) & 0xFFFF : cmap.readUInt16BE(offsets + k + ro + (c - start) * 2);
          if (glyph) add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < cmap.readUInt32BE(s + 12); g++) {
        const r = s + 16 + g * 12;
        for (let c = cmap.readUInt32BE(r); c <= cmap.readUInt32BE(r + 4); c++) add(c);
      }
    }
  }
  const ranges = [];
  for (const c of [...found].sort((a, b) => a - b)) {
    const last = ranges[ranges.length - 1];
    if (last && c === last[1] + 1) last[1] = c;
    else ranges.push([c, c]);
  }
  return { count: found.size, ranges };
}

// ---- main ------------------------------------------------------------------

const modules = arg('--modules');
if (!modules) {
  console.error('usage: node tools/build_pua_font.mjs --modules <dir> [--source Catrinity.otf] [--kreative-source KreativeSquare.ttf] [--only catrinity|ornaments]');
  process.exit(2);
}
const require = createRequire(pathToFileURL(path.resolve(modules, 'noop.js')));
const subsetFont = (await import(pathToFileURL(require.resolve('subset-font')))).default;

const only = arg('--only');
if (only && !['catrinity', 'ornaments'].includes(only)) {
  throw new Error('--only must be catrinity or ornaments');
}

async function readSource(url, sourceArg, label) {
  if (sourceArg) return fs.readFileSync(sourceArg);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${label} download failed: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function writeSubset({ label, source, names, first, last, file }) {
  console.log(`${label} source sha256:`, crypto.createHash('sha256').update(source).digest('hex'));
  const text = Array.from({ length: last - first + 1 }, (_, i) => String.fromCodePoint(first + i)).join('');
  fs.writeFileSync(
    path.join(ROOT, 'fonts', file),
    await subsetFont(renameFont(source, names), text, { targetFormat: 'woff2' }),
  );
}

if (only !== 'ornaments') {
  const source = await readSource(CATRINITY_SOURCE_URL, arg('--source'), 'Catrinity');
  await writeSubset({
    label: 'Catrinity', source, names: CATRINITY_NAMES,
    first: PUA_FIRST, last: PUA_LAST, file: 'catrinity-pua.woff2',
  });
}
if (only !== 'catrinity') {
  const source = await readSource(KREATIVE_SOURCE_URL, arg('--kreative-source'), 'Kreative Square');
  await writeSubset({
    label: 'Kreative Square', source, names: ORNAMENT_NAMES,
    first: ORNAMENTS_FIRST, last: ORNAMENTS_LAST, file: 'kreative-ornaments-pua.woff2',
  });
}

// Order matters: it mirrors the "拡張" stack in css/styles.css.
const fonts = [
  { id: 'subset', file: 'catrinity-pua.woff2' },
  { id: 'ornaments', file: 'kreative-ornaments-pua.woff2' },
  { id: 'fontawesome', file: 'fa-solid-900.woff2' },
].map((f) => ({ id: f.id, ...puaRanges(path.join(ROOT, 'fonts', f.file)) }));

fs.writeFileSync(
  path.join(ROOT, 'data', 'pua_fonts.js'),
  '// Auto-generated by tools/build_pua_font.mjs -- do not hand-edit.\n' +
  `window.UNICODE_PUA_FONTS = ${JSON.stringify(fonts.map(({ id, ranges }) => ({ id, ranges })))};\n`,
);
for (const f of fonts) console.log(f.id, f.count, 'PUA codepoints');
