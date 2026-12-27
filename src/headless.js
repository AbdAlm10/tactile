// Runs the page check in a headless browser, for `tactile audit` and `tactile mcp`.
// Uses the browser tool the project already has (Playwright or Puppeteer), or an installed Chrome/Edge.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { UserError } from './errors.js';

const ENGINE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'overlay', 'audit.js'), 'utf8');
export const DEFAULT_WIDTHS = [375, 768, 1440];

const INSTALLED = {
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'],
  win32: ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].flatMap((v) => (process.env[v] ? [path.join(process.env[v], 'Google/Chrome/Application/chrome.exe'), path.join(process.env[v], 'Microsoft/Edge/Application/msedge.exe')] : [])),
};

async function launch(root) {
  const installed = [process.env.TACTILE_BROWSER, ...(INSTALLED[process.platform] || [])].find((f) => f && fs.existsSync(f));
  const failures = [];
  for (const from of [path.join(root, 'package.json'), import.meta.url]) {
    const require = createRequire(from);
    for (const name of ['playwright', '@playwright/test', 'playwright-core', 'puppeteer', 'puppeteer-core']) {
      let lib;
      try { lib = require(name); } catch { continue; }
      const pw = lib.chromium;
      const start = (o) => (pw || lib.default || lib).launch(o);
      for (const options of [{}, installed && { executablePath: installed }].filter(Boolean)) {
        try {
          const browser = await start(options);
          return {
            close: () => browser.close(),
            async page(width, height = 900) {
              const context = pw ? await browser.newContext({ viewport: { width, height }, bypassCSP: true }) : null;
              const page = context ? await context.newPage() : await browser.newPage();
              if (!context) {
                await page.setViewport({ width, height });
                await page.setBypassCSP(true);
              }
              return { page, close: () => (context || page).close() };
            },
          };
        } catch (e) {
          failures.push(String(e.message).split('\n')[0]);
        }
      }
    }
  }
  throw new UserError(`No browser to check the page with. Run: npm i -D playwright && npx playwright install chromium${failures.length ? `\n  (${failures[0]})` : ''}`);
}

export class PageChecker {
  constructor({ root = process.cwd() } = {}) {
    this.root = root;
  }
  /** One browser for all pages, also when several are opened at the same moment. */
  browser() {
    this._browser ??= launch(this.root).catch((e) => {
      this._browser = null;
      throw e;
    });
    return this._browser;
  }
  async close() {
    const browser = await Promise.resolve(this._browser).catch(() => null);
    this._browser = null;
    await browser?.close().catch(() => {});
  }

  async open(url, width) {
    if (!/^https?:\/\//.test(url)) throw new UserError('Give the address of a running page, e.g. http://localhost:5173');
    const { page, close } = await (await this.browser()).page(width);
    try {
      // The editor's toolbar stays out of checked pages and screenshots.
      await (page.addInitScript || page.evaluateOnNewDocument).call(page, () => { window.name = 'tactile-audit'; });
      await page.goto(url, { waitUntil: 'load', timeout: 45_000 });
      await page.evaluate(ENGINE);
      await page.evaluate(() => window.__tactileAudit.settle(window));
    } catch (e) {
      await close();
      throw /ERR_CONNECTION_REFUSED|ERR_UNSAFE_PORT/.test(e.message) ? new UserError(`Nothing is running at ${url}. Start your dev server first.`) : e;
    }
    return { page, close };
  }

  /** Measures only; works on any page. Without Tactile in the page, issues carry a CSS selector but no source location. */
  async check(url, { widths = DEFAULT_WIDTHS, shots } = {}) {
    const views = await Promise.all(widths.map(async (width) => {
      const { page, close } = await this.open(url, width);
      try {
        const findings = await page.evaluate(async () => {
          const theme = await window.__tactileAudit.connect()?.('/api/theme').then((r) => r.theme, () => null);
          return window.__tactileAudit.scan(window, { spacing: theme?.spacing });
        });
        if (shots) await page.screenshot({ path: shots(width), fullPage: true });
        const tagged = await page.evaluate(() => Boolean(document.querySelector('[data-tactile]')));
        return { page, close, findings, tagged };
      } catch (e) {
        await close();
        throw e;
      }
    }));
    try {
      const findings = views.flatMap((v) => v.findings);
      const issues = await views[0].page.evaluate((f) => window.__tactileAudit.group(f), findings);
      return { url, widths, tagged: views.some((v) => v.tagged), issues };
    } finally {
      await Promise.all(views.map((v) => v.close()));
    }
  }

  /** Fixes issues in the source, each one verified on the page. `only`: issue ids or rule names. */
  async fix(url, { widths = DEFAULT_WIDTHS, only, ai = false } = {}) {
    const { page, close } = await this.open(url, Math.max(...widths));
    try {
      return await page.evaluate(
        async ({ widths, only, ai }) => {
          const api = window.__tactileAudit.connect();
          if (!api) return { error: 'This page is not served with Tactile, so it can be checked but not fixed. Run "npx tactile init" in the project and restart its dev server.' };
          const session = new window.__tactileAudit.Session({ api, widths });
          try {
            await session.run();
            const results = await session.fixAll({ only, ai });
            return { results, issues: session.issues };
          } catch (e) {
            return { error: e.message };
          } finally {
            session.close();
          }
        },
        { widths, only, ai },
      ).then((r) => {
        if (r.error) throw new UserError(r.error);
        return { url, widths, tagged: true, ...r };
      });
    } finally {
      await close();
    }
  }

  /** Where elements come from in the source, found by their text or a CSS selector. */
  async locate(url, { text, selector, width = 1440 }) {
    const { page, close } = await this.open(url, width);
    try {
      return await page.evaluate(
        ({ text, selector }) => {
          const all = [...document.body.querySelectorAll(selector || '*')].filter((el) => !el.closest('tactile-overlay'));
          const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
          const has = (el) => norm(el.textContent).includes(norm(text));
          const hits = text ? all.filter((el) => has(el) && ![...el.children].some(has)) : all;
          return hits.slice(0, 20).map((el) => {
            const s = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return {
              loc: el.closest('[data-tactile]')?.getAttribute('data-tactile') || null,
              tag: el.localName,
              class: el.getAttribute('class') || '',
              text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 80),
              box: { width: Math.round(r.width), height: Math.round(r.height) },
              style: { color: s.color, background: s.backgroundColor, fontSize: s.fontSize, lineHeight: s.lineHeight, padding: s.padding, margin: s.margin, display: s.display },
            };
          });
        },
        { text: text || '', selector: selector || '' },
      );
    } finally {
      await close();
    }
  }
}

// ---------------- reports ----------------
const strip = (loc) => (loc || '').replace(/:\d+$/, '');

export function describeEdit(edit) {
  if (!edit) return 'changed by AI';
  if (edit.attr) return `${edit.attr.name}="${edit.attr.value}"`;
  const props = Object.entries(edit.props).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}: ${v}`).join('; ');
  return edit.keepFrom ? `${props} (below ${edit.keepFrom} only)` : props;
}

/** Same issue after unrelated edits moved lines around: rule + file + place in the page. */
export const stableKey = (i) => `${i.rule}|${strip(strip(i.loc))}|${i.findings[0].path}|${i.findings[0].prop || ''}`;

/** What changed between two checks of one page. */
export function diffChecks(before, after) {
  const was = new Map(before.issues.map((i) => [stableKey(i), i]));
  const now = new Map(after.issues.map((i) => [stableKey(i), i]));
  return {
    gone: [...was].filter(([k]) => !now.has(k)).map(([, i]) => i),
    added: [...now].filter(([k]) => !was.has(k)).map(([, i]) => i),
    worse: [...now].filter(([k, i]) => was.has(k) && i.severity > was.get(k).severity * 1.02 + 0.05).map(([, i]) => i),
    left: [...now].filter(([k]) => was.has(k)).map(([, i]) => i),
  };
}

/** For reading: the same two colors in ten places are one line, "and 9 more places". */
export function condense(issues) {
  const seen = new Map();
  for (const i of issues) {
    const f = i.findings?.[0];
    const key = i.rule === 'contrast' && f ? `${f.color} ${f.background} ${i.need}` : i.id;
    const first = seen.get(key);
    if (first) first.more++, (first.widths = [...new Set([...first.widths, ...i.widths])].sort((a, b) => a - b));
    else seen.set(key, { ...i, more: 0, colors: i.rule === 'contrast' && f ? `${f.color} on ${f.background}` : '' });
  }
  return [...seen.values()];
}
export const morePlaces = (i) => (i.more ? `and ${i.more} more ${i.more > 1 ? 'places' : 'place'} with these colors` : '');

export function toMarkdown(report) {
  const { url, widths, issues, results = [], added } = report;
  const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ').replace(/[<>`]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '`': "'" })[c]);
  const table = (list) => ['| | Problem | Measured | Widths | Where |', '|---|---|---|---|---|', ...condense(list).map((i) => `| ${{ error: '🔴', warn: '🟡', advice: '⚪' }[i.level]} | ${cell(i.title)} | ${cell(i.value)}${i.need ? ` (needs ${cell(i.need)})` : ''}${i.colors ? `, ${cell(i.colors)}` : ''} | ${i.widths.join(', ')} | ${cell(strip(i.loc) || i.selector)}${i.more ? ` ${morePlaces(i)}` : ''} |`)].join('\n');
  const out = [`## Page check`, '', `${cell(url)} at ${widths.join(', ')} px`, ''];
  const fixed = results.filter((r) => r.status === 'fixed');
  if (fixed.length) out.push(`### Fixed and measured again (${fixed.length})`, '', ...fixed.map((r) => `- **${cell(r.rule)}** in ${cell(strip(r.loc))}: ${cell(describeEdit(r.edit))}. Before: ${cell([...new Set(r.before.map((b) => `${b.value ?? 'yes'} at ${b.width}px`))].join(', '))}`), '');
  const calls = results.filter((r) => r.status === 'open' && r.hint);
  if (calls.length) out.push(`### Needs a decision (${calls.length})`, '', ...calls.map((r) => `- ${cell(strip(r.loc))}: ${cell(r.hint)}`), '');
  if (added) out.push(`### New since the baseline (${added.length})`, '', added.length ? table(added) : 'Nothing new.', '');
  out.push(`### ${results.length ? 'Still open' : 'Found'} (${issues.length})`, '', issues.length ? table(issues) : 'Nothing found.');
  return out.join('\n') + '\n';
}
