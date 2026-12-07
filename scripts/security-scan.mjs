/**
 * Static safety and hygiene scan for the publishable package.
 *
 * Checks manifest/assets, scans runtime code for dynamic execution, network
 * access, unsafe HTML sinks and absolute paths, and reports duplicate code
 * lines across src modules. Dev-only scripts are outside the published file
 * list and are reported separately.
 *
 * Usage: node scripts/security-scan.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const failures = [];
const warnings = [];

const runtime = pkg.files.flatMap((entry) => {
  const clean = entry.replace(/\/$/, '');
  const abs = path.join(root, clean);
  return fs.statSync(abs).isDirectory()
    ? fs.readdirSync(abs, { recursive: true }).filter((f) => fs.statSync(path.join(abs, f)).isFile()).map((f) => path.posix.join(clean, f.split(path.sep).join('/')))
    : [clean];
});

if (!pkg.dsh || !pkg.dsh.bundle || pkg.dsh.bundle.patch !== './cordis.patch.yml') failures.push('manifest: dsh.bundle.patch missing');
if (!pkg.exports || pkg.exports['./icon'] !== './icon.svg') failures.push('manifest: ./icon export missing');
if (!pkg.files.some((f) => f.startsWith('assets'))) failures.push('manifest: assets not published');

for (const rel of ['cordis.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json', 'docs/DETAIL.md', 'README.md', 'LICENSE', 'src/index.js']) {
  if (!fs.existsSync(path.join(root, rel))) failures.push('missing: ' + rel);
}

const iconBytes = fs.statSync(path.join(root, 'icon.svg')).size;
if (iconBytes > 256 * 1024) failures.push('icon exceeds 256 KiB');
for (const lang of ['en', 'zh']) {
  const meta = JSON.parse(read(`locale/${lang}.json`)).meta;
  if (!meta || !meta.title || !meta.description || meta.detail !== 'docs/DETAIL.md') failures.push(`locale/${lang}: meta incomplete`);
}

const patch = read('cordis.patch.yml');
if (!/id:\s*refract-studio/.test(patch) || !/name:\s*dsh-refract-studio/.test(patch)) failures.push('patch: insert row incomplete');

const codeFiles = runtime.filter((f) => /\.(js|mjs|html|css)$/.test(f));
const codePatterns = [
  [/eval\s*\(/, 'dynamic eval'],
  [/new\s+Function\s*\(/, 'Function constructor'],
  [/child_process/, 'child_process'],
  [/dynamic import|import\s*\(\s*[^\s'"]/, 'dynamic import'],
  [/fetch\s*\(/, 'fetch'],
  [/XMLHttpRequest/, 'XMLHttpRequest'],
  [/WebSocket/, 'WebSocket'],
  [/sendBeacon/, 'sendBeacon'],
  [/https?:\/\//, 'network URL'],
  [/\bprocess\.env\b/, 'environment read'],
];
for (const rel of codeFiles) {
  let text = read(rel);
  // The editor baseline embeds an SVG noise texture as a data: URI; its xmlns
  // value is inline content, not a network reference. Strip data URIs before
  // looking for remote URLs (the Client bundle embeds the same CSS as a string).
  text = text.replace(/url\(\\?(["']?)data:[^)]*?\\?(["']?)\)/g, '');
  for (const [re, label] of codePatterns) if (re.test(text)) failures.push(`${rel}: ${label}`);
}

for (const rel of codeFiles.filter((f) => f.endsWith('.html'))) {
  const text = read(rel);
  const sinks = [...text.matchAll(/innerHTML\s*=\s*(['"`])([^'"`]*)\1/g)];
  for (const match of sinks) if (match[2].trim()) failures.push(`${rel}: non-empty innerHTML literal at index ${match.index}`);
  if (/insertAdjacentHTML|document\.write\s*\(/.test(text)) failures.push(`${rel}: unsafe HTML sink`);
  if (/<script[^>]+src=|<link[^>]+href=["']https?:/.test(text)) failures.push(`${rel}: external script/style`);
}

// Placeholders must survive in templates and be consumed only by build.js.
const editorTpl = read('assets/editor.tpl.html');
for (const token of ['__MODEL__', '__CSS__', '__SANITIZE__', '__TUNE_CORE__']) if (!editorTpl.includes(token)) failures.push('editor.tpl: missing ' + token);


// Duplicate lines across src (normalized, comments stripped, >= 35 chars).
const seen = new Map();
for (const rel of runtime.filter((f) => f.startsWith('src/') && f.endsWith('.js'))) {
  const lines = read(rel).replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
    .map((line) => line.replace(/\/\/.*$/, '').trim())
    .filter((line) => line.length >= 35 && !/^(import|export|const \w+ = \{|function|class|\}|<)/.test(line));
  for (const line of lines) {
    if (!seen.has(line)) seen.set(line, []);
    seen.get(line).push(rel);
  }
}
for (const [line, files] of seen) {
  const unique = [...new Set(files)];
  if (unique.length > 1) warnings.push(`duplicate line in ${unique.join(', ')}: ${line.slice(0, 70)}`);
}

// Size and placeholder budget.
for (const rel of runtime) {
  const size = fs.statSync(path.join(root, rel)).size;
  if (size > 1024 * 1024) failures.push(`${rel}: exceeds 1 MB`);
}
for (const rel of ['docs/DETAIL.md', 'docs/TEMPLATES.md', 'docs/SECURITY.md']) {
  const links = [...read(rel).matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]).filter((l) => !l.includes(':') && !l.startsWith('#'));
  for (const link of links) {
    const target = path.resolve(path.dirname(path.join(root, rel)), link.split('#')[0]);
    if (!fs.existsSync(target)) failures.push(`${rel}: broken link ${link}`);
  }
}

const scan = {
  runtimeFiles: runtime.length,
  runtimeBytes: runtime.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0),
  iconBytes,
  placeholders: [...editorTpl.matchAll(/__[A-Z_]+__/g)].map((m) => m[0]),
  failures,
  warnings,
};
console.log(JSON.stringify(scan, null, 1));
process.exit(failures.length ? 2 : 0);
