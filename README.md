<div align="center">

# ✦ Tactile

**Design your app by clicking it. Every change is written straight back into your source code.**

![Tactile editing a page](docs/screenshot.png)

</div>

No more screenshots with "make this bigger, delete that, change this text". Open your app on localhost, press **Alt+T**, click any element and edit it like you would in a design tool. Tactile edits the **real code** (JSX, Tailwind classes, `style={{}}`), and your dev server hot-reloads the result.

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm i -D https://codeload.github.com/AbdAlm10/tactile/tar.gz/main
npx tactile init --no-install
```

Then run your dev server as usual (`npm run dev`), open the app and press **Alt+T**.

## Works with

| Stack | Setup |
| --- | --- |
| **Next.js** (App & Pages Router, Turbopack & webpack, Next 13+) | `npx tactile init` |
| **Vite**: React, Vue, Svelte, Solid, Preact, plain HTML | `npx tactile init` |
| **SvelteKit**, Astro, Remix and other Vite-based SSR frameworks | add `tactile()` to Vite plugins |
| **React Native / Expo** (edit inside the Android emulator, the iOS simulator or the web build) | `npx tactile init`, then `npx expo start` and press `a`, `i` or `w` |
| **Plain HTML/CSS sites** (no build tool) | `npx tactile serve` |

Styles are written the way your project already writes them: **Tailwind** classes (v3/v4, also inside `cn()`/`clsx()`), `style={{}}` in JSX, `style="..."` in HTML/Vue/Svelte, and `[styles.x, { ... }]` with unitless numbers in React Native.

## What you can do

| Action | How | What happens in your code |
| --- | --- | --- |
| Select | Click any element | Panel shows its file and line (click it to open in VS Code) |
| Edit text | Double-click the text, type, Enter | The JSX text is replaced. Text that comes from arrays or props (`{item.title}`) is traced back to its string literal |
| Font size, weight, align, color | Panel → Typography | Tailwind classes are swapped (`text-xl` → `text-3xl`), otherwise `style={{}}` is updated |
| Fill, padding, margin, radius, opacity, size | Panel → Box | Same as above |
| Links, images, inputs | Panel → Attributes | `href`, `src`, `alt`, `placeholder` are set |
| Reorder | `Alt+↑` / `Alt+↓` | The JSX element swaps places with its sibling |
| Duplicate / delete | `Ctrl/Cmd+D` / `Delete` | The JSX element is copied / removed |
| Spacing per side | Panel → **Spacing**: the box diagram edits each side of padding and margin | `pt-[12px]` / `paddingTop: 12` |
| Borders | Panel → **Border**: width per side, style, color, radius per corner | `border-l-[4px] rounded-tr-[12px]` |
| Several changes at once | **① Notes** (Alt+N): click places to number them, write the change next to each number, **Send to AI** (optionally with a screenshot) | The AI edits every place in one go |
| Anything else | Panel → **Ask AI**: "make this a gradient card with a soft shadow" | The AI edits the component |
| Undo / redo | `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | The file is restored |

Other keys: `↑` selects the parent, `Enter` edits text, `Esc` deselects / exits.

Plain edits are instant and need no AI and no internet. Only **Ask AI** uses an AI model.

## Screen sizes, hover and your design tokens (Tailwind)

At the top of the panel pick **what you are editing**: all screens or one breakpoint (`md ≥ 768px`), and the normal, hover, focus, pressed or dark state. The edit is written as `md:p-6` or `hover:bg-brand`, and every other class stays as it was. If another breakpoint hides your change at the current window size, Tactile tells you which one.

Values that exist in your theme are written as your theme: 24px becomes `p-6`, your brand color becomes `bg-brand`. Tactile reads Tailwind 4 `@theme` blocks and Tailwind 3 `tailwind.config.*`, including custom breakpoints. Anything else is written exactly as you typed it (`p-[23px]`). Your own colors also show as swatches under each color field.

## Page check: find formatting problems and fix them

Press **◎ Check** in the Tactile bar. The page is measured at 375, 768 and 1440 px, and you get a list with the measured value and the source line of each problem: sideways scrolling, text that overflows, is cut off or squeezed, low contrast, small tap targets, tiny or cramped text, stretched or missing images, spacing off the scale, items that differ from their neighbours, texts that do not line up, and Arabic text with the wrong direction or broken letter spacing.

**Fix** and **Fix all** need no AI. Candidates come from your own theme (colors, spacing, breakpoints). Each one is tried on hidden copies of the page, written to your source, and measured again at every width. It stays only if the problem is gone and nothing else got worse; otherwise it is taken back. When a problem exists on small screens only, larger screens keep their layout (`grid-cols-3` becomes `grid-cols-1 md:grid-cols-3`). Light text is never turned dark or the other way round: when only a new section color would help, you get a suggestion and decide yourself. What has no safe fix is left alone, or can go to the AI, whose edit has to pass the same check.

Some findings are only a matter of taste, such as purple gradients or rows of identical cards. They are marked as advice: they say a look is common, not that a page was made by AI, and nothing is changed for you.

```bash
npx tactile audit http://localhost:5173                 # list the problems (also works on pages without Tactile)
npx tactile audit http://localhost:5173 --fix           # fix them in your code
npx tactile audit http://localhost:5173 --shots=shots   # also save screenshots
```

Other options: `--json`, `--md`, `--widths=375,1440`, `--strict` (warnings count too), `--ai` (with `--fix`), `--baseline=old.json` (only new problems count). The exit code is 1 when errors are found. It uses the project's Playwright or Puppeteer.

**For coding agents** (Claude Code, Cursor and others that support MCP), so they can see and correct what they build:

```bash
claude mcp add tactile -- npx tactile mcp
```

Tools: `check_page`, `fix_issues`, `verify` (what changed after the agent's own edits) and `locate` (which line draws this element).

**On pull requests:** [`examples/github-check.yml`](examples/github-check.yml) posts the findings and before/after screenshots.

What it does not see: hover and focus states, pages behind steps it does not click through, text on pictures or gradients, and whether a design is good.

## AI setup

Click **⚙** in Tactile's bottom bar and paste an API key from any supported provider: **OpenAI, Google Gemini, Anthropic Claude, Groq, OpenRouter, xAI Grok, DeepSeek or Mistral**. Tactile detects the provider from the key and picks that provider's strongest model automatically.

**Local or self-hosted AI** (Ollama, LM Studio, llama.cpp, vLLM, LocalAI, Jan, LiteLLM or any OpenAI-compatible server): Tactile finds a server running on the usual ports by itself. On another address, fill in **Server address** (e.g. `http://localhost:11434/v1`); the key is optional then. The key is checked before it is saved, and it is stored only on your computer in `~/.tactile/config.json`, never in your project.

The same ⚙ window switches the interface language (English / العربية), the theme (dark / light / system) and accent color, and which panel sections are shown. Drag a section's ⋮⋮ handle to reorder the panel; click its title to collapse it. Drag a field's label sideways to change its value.

Without a saved key, Tactile uses the first of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `XAI_API_KEY`, `DEEPSEEK_API_KEY` or `MISTRAL_API_KEY` it finds (override the model with `TACTILE_MODEL`), or Claude Code if the `claude` CLI is installed.

Force one with `TACTILE_AI=api` or `TACTILE_AI=claude-code`.

## Manual setup

**Vite** (`vite.config.ts`):

```js
import tactile from 'tactile-dev/vite'

export default defineConfig({
  plugins: [tactile(), react()],
})
```

**Next.js** (`next.config.ts`):

```js
import { withTactile } from 'tactile-dev/next'

export default withTactile(nextConfig)
```

**Expo / React Native** (`metro.config.js`):

```js
const { getDefaultConfig } = require('expo/metro-config')
const { withTactile } = require('tactile-dev/metro')

module.exports = withTactile(getDefaultConfig(__dirname))
```

**In the Android emulator or iOS simulator:** press **✦ Edit** at the bottom of the app (or *Tactile: edit* in the dev menu), then tap an element. You can change text, size, colors, spacing, order, duplicate, delete, undo, or ask the AI. The panel is part of the development build only; release bundles contain nothing of Tactile. It needs React Native's New Architecture (the only one since 0.82). Screens that React Native shows in a separate native window, such as `<Modal>`, are not covered yet: edit those in the web build.

Requests from other devices on your network are refused, because the editor writes to your source. For a physical phone on a network you trust: `withTactile(config, { allowDevices: true })`. A phone connected with `adb reverse` works without it.

**In the web build** you get the full editor (needs `react-native-web`, which Expo includes). Every edit goes to your React Native source, so all platforms update. Apps written in Swift, Kotlin or Flutter are not supported.

## How it works

1. **At build time (dev only)** Tactile adds `data-tactile="src/App.tsx:12:4"` to every element: JSX via the Babel parser, Vue/Svelte/HTML via a small offset-preserving template parser, React Native components via `dataSet`. Every DOM node knows where it came from.
2. **In the browser** an overlay (isolated in a shadow DOM) lets you hover, select and edit. Changes are previewed instantly.
3. **A local server** (`127.0.0.1:7331`) receives the edit, parses the file, finds that exact element and changes only the characters it needs. The rest of the file stays byte-for-byte the same, so your diffs stay clean.
4. Your dev server's hot reload shows the real result.

Production builds are not touched: nothing is added when `NODE_ENV=production`.

## Security

The server only listens on `127.0.0.1`, rejects foreign `Host` headers (DNS rebinding) and non-localhost origins, and requires a random per-project token that is written only into your own dev pages. It refuses paths outside your project.

## Troubleshooting

Run `npx tactile doctor` in your project folder while the dev server is running. It checks the setup, the server, the token, the page and the source lookup, and tells you what to fix.

## Limits (for now)

- Elements rendered from a list share one source line, so a style edit applies to every item (the panel shows `×N`).
- Screen-size and state edits need Tailwind and a plain class list; without them, use Ask AI.
- A component's root element can't be deleted or moved from inside it. Select it where it's used, or use Ask AI.
- One project at a time per port. Use `TACTILE_PORT` to run more.

## Development

```bash
npm install
npm test

# browser tests of the editor
npm ci --prefix examples/vite-react
npm i --no-save playwright && npx playwright install chromium
npm run test:browser

# the in-app editor, on real Android and iOS bundles with a simulated native side
npm ci --prefix examples/rn
npm run test:native

# try it by hand
cd examples/vite-react && npm install && npm run dev
```

## License

MIT
