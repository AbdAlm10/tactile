// npx tactile audit <url>
import fs from 'node:fs';
import path from 'node:path';
import { PageChecker, DEFAULT_WIDTHS, describeEdit, diffChecks, toMarkdown, condense, morePlaces } from './headless.js';
import { UserError } from './errors.js';

const paint = (n) => (s) => (process.stdout.isTTY ? `\x1b[${n}m${s}\x1b[0m` : s);
const [red, green, yellow, dim, bold] = [31, 32, 33, 2, 1].map(paint);

/** Exit code: 0 fine, 1 problems found, 2 the check could not run. */
export async function auditCommand(args) {
  const flag = (name) => args.includes(`--${name}`);
  const value = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const known = /^--(json|md|fix|ai|strict|shots=.+|widths=[\d,]+|baseline=.+)$/;
  const bad = args.find((a) => a.startsWith('-') && !known.test(a));
  const url = args.find((a) => !a.startsWith('-'));
  if (bad || !url) {
    console.error(`${bad ? `Unknown option: ${bad}\n` : ''}Usage: npx tactile audit http://localhost:5173 [--fix [--ai]] [--json | --md] [--widths=375,768,1440] [--shots=folder] [--baseline=old.json] [--strict]`);
    return 2;
  }
  const widths = value('widths')?.split(',').map(Number).filter((n) => n >= 200 && n <= 4000) || DEFAULT_WIDTHS;
  const dir = value('shots');
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const shots = (when) => (dir ? (w) => path.join(dir, `${when}-${w}.png`) : undefined);
  const checker = new PageChecker();
  try {
    let report = await checker.check(url, { widths, shots: shots(flag('fix') ? 'before' : 'now') });
    if (flag('fix')) {
      const { results } = await checker.fix(url, { widths, ai: flag('ai') });
      report = { ...(await checker.check(url, { widths, shots: shots('after') })), results };
    }
    const baseline = value('baseline');
    if (baseline) report.added = diffChecks(JSON.parse(fs.readFileSync(baseline, 'utf8')), report).added;
    if (flag('json')) console.log(JSON.stringify(report, null, 2));
    else if (flag('md')) console.log(toMarkdown(report));
    else print(report);
    const counts = report.added || report.issues;
    return counts.some((i) => i.level === 'error' || (flag('strict') && i.level === 'warn')) ? 1 : 0;
  } catch (e) {
    console.error(e instanceof UserError ? `  ${e.message}` : e);
    return 2;
  } finally {
    await checker.close();
  }
}

function print({ issues, results = [], tagged, widths, added }) {
  const where = (i) => (i.loc ? i.loc.replace(/:\d+$/, '') : i.selector);
  console.log(`\n  ${bold('✦ Page check')} ${dim(`at ${widths.join(', ')} px`)}\n`);
  for (const r of results.filter((r) => r.status === 'fixed')) console.log(`  ${green('✓ fixed')} ${r.rule} ${dim(where(r))} ${describeEdit(r.edit)}`);
  for (const r of results.filter((r) => r.status === 'open' && r.hint)) console.log(`  ${yellow('? your call')} ${r.rule} ${dim(where(r))} ${r.hint}`);
  if (results.length) console.log();
  for (const i of condense(issues)) {
    const mark = i.level === 'error' ? red('✗') : i.level === 'warn' ? yellow('!') : dim('·');
    console.log(`  ${mark} ${i.title}${i.value ? `: ${bold(i.value)}` : ''}${i.need ? dim(` (needs ${i.need})`) : ''}  ${dim(`${i.widths.join(', ')}px`)}\n    ${dim(where(i))}${i.colors ? dim(`  ${i.colors}`) : ''}${i.text ? dim(`  "${i.text.slice(0, 50)}"`) : ''}${i.more ? dim(`\n    ${morePlaces(i)}`) : ''}`);
  }
  if (!issues.length) console.log(`  ${green('✓')} Nothing found.`);
  if (added) console.log(`\n  New since the baseline: ${added.length}`);
  if (!tagged) console.log(dim('\n  This page is not served with Tactile, so places are CSS selectors instead of source lines.'));
  console.log();
}
