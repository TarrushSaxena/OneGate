// Token lint for the v2 frontend: every colour, font, radius, shadow and spacing value
// must come from frontend/v2/css/tokens.css. Usage: node scripts/v2-token-lint.js
// Exits 1 and lists file:line for every violation. Rules and allowed exceptions are
// documented in docs/redesign/CONSISTENCY.md.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', 'frontend', 'v2');
const issues = [];
const add = (f, n, rule, text) => issues.push(`${path.relative(process.cwd(), f)}:${n}  [${rule}]  ${text.trim().slice(0, 140)}`);

const COLOR_CSS = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
const COLOR_SRC = /['"`(=:\s]#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b|\brgba?\(|\bhsla?\(/;
const onlyVars = (v) => v.replace(/var\(--[\w-]+(?:,[^)]*)?\)/g, '').replace(/[,\s]/g, '') === '';

function lintCss(file) {
  let src = fs.readFileSync(file, 'utf8');
  const isTokens = path.basename(file) === 'tokens.css';
  // Strip comments, keeping line numbers.
  src = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const lines = src.split('\n');
  let inRoot = false; let depth = 0;
  lines.forEach((line, i) => {
    const n = i + 1;
    if (isTokens && /^:root\s*\{/.test(line)) { inRoot = true; depth = 0; }
    if (inRoot) { depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length; if (depth <= 0 && /\}/.test(line)) inRoot = false; return; }
    if (/^\s*@import/.test(line)) return;
    for (const decl of line.split(/[;{}]/)) {
      const m = decl.match(/^\s*([a-z-]+)\s*:\s*(.+)$/i); if (!m) continue;
      const prop = m[1].toLowerCase(); const val = m[2].replace(/!important/, '').trim();
      if (prop.startsWith('--')) { if (COLOR_CSS.test(val)) add(file, n, 'colour-in-local-var', decl); continue; }
      if (COLOR_CSS.test(val)) add(file, n, 'colour', decl);
      if (prop === 'font-family' && !/^var\(--font-[\w-]+\)$|^inherit$/.test(val)) add(file, n, 'font-family', decl);
      if (prop === 'font' && val !== 'inherit' && !(/var\(--t-[\w]+\)/.test(val) && /var\(--font-[\w-]+\)/.test(val))) add(file, n, 'font-shorthand', decl);
      if (prop === 'font-size' && !/^(var\(--t-[\w]+\)|inherit|[\d.]+em|clamp\(.*var\(--t-[\w]+\).*\))$/.test(val)) add(file, n, 'font-size', decl);
      if (/^border(-[a-z]+)*-radius$/.test(prop) && !/^((var\(--r-[\w-]+\)|0)\s*)+$|^50%$|^inherit$/.test(val)) add(file, n, 'radius', decl);
      if (prop === 'box-shadow' && val !== 'none' && !onlyVars(val)) add(file, n, 'shadow', decl);
      if (/^(padding|margin|gap|row-gap|column-gap|scroll-margin|scroll-padding)(-[a-z-]+)?$/.test(prop) && /(^|[\s(])-?\d*\.?\d+px/.test(val.replace(/var\([^)]*\)/g, ''))) add(file, n, 'spacing', decl);
    }
  });
}
function lintSrc(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/name="theme-color"|rel="icon"/.test(line)) return; // browser chrome: must be a literal (see CONSISTENCY.md)
    if (COLOR_SRC.test(line)) add(file, i + 1, 'colour', line.match(COLOR_SRC).input.slice(Math.max(0, line.search(COLOR_SRC) - 40), line.search(COLOR_SRC) + 60));
    if (/font-family\s*:/.test(line) && !/font-family\s*:\s*var\(--font-/.test(line)) add(file, i + 1, 'font-family', line);
  });
}
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(ROOT);
files.filter((f) => f.endsWith('.css') && !f.includes(`${path.sep}fonts${path.sep}`)).forEach(lintCss);
files.filter((f) => /\.(html|js)$/.test(f)).forEach(lintSrc);
if (issues.length) { console.log(issues.join('\n')); console.log(`\n${issues.length} token violation(s)`); process.exitCode = 1; } else console.log('token lint: 0 violations');
