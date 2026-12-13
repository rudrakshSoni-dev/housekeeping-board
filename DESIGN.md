# Design system

The interface uses the visual language of the exercise brief
(heybutler.io/join/intern-exercise). It is calm and mostly monochrome, with
rounded shapes and soft borders. Colour appears only where it carries meaning:
the status of a room. The values below come from the brief page's own
stylesheet: Tailwind CSS v3.4 with its default palette.

The app has its own name and logo. It does not use the Butler logo or wordmark.

## Principles

1. **Calm by default.** White surfaces, gray text and thin borders. If
   everything is coloured, nothing stands out, so colour is kept for room status.
2. **One obvious action.** Each room has one primary button, and its label
   depends on the room's state.
3. **Readable on a phone in a corridor.** Large room numbers, tap targets of at
   least 44 px, and no hover-only information.
4. **Every state is designed.** Loading, empty, error and "needs review" each
   have their own visual. None is left as a blank area.

## Tokens

### Typography

| Role | Font | Notes |
|---|---|---|
| UI / body | **Outfit** 400 · 500 · 600 | `letter-spacing: .01em` on `html`. Body text `#111`. |
| Editorial accent | **Newsreader** italic 400 | `letter-spacing: -.02em`. Use for one word in a heading, or for a guest's own words. Never for UI controls. |
| Mono | `ui-monospace, SFMono-Regular, Menlo, monospace` | Only for code chips such as raw values or IDs. |

Both fonts are free (OFL) on Google Fonts:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@1,6..72,400&family=Outfit:wght@400;500;600&display=swap" rel="stylesheet">
```

| Use | Classes |
|---|---|
| Eyebrow / section label | `text-xs font-semibold uppercase tracking-[0.2em] text-gray-500` (`text-gray-400` on dark) |
| Page title | `text-3xl md:text-4xl font-semibold tracking-tight text-gray-900 text-balance` |
| Card title | `text-lg text-gray-900` (or `text-base font-semibold`) |
| Body | `text-sm leading-relaxed text-gray-600` |
| Lead paragraph | `text-base md:text-lg text-gray-600 leading-relaxed` |
| Meta / caption | `text-xs font-medium text-gray-500` |

> **One deliberate difference:** the brief page sets `html { font-size: 85% }`.
> We keep the root at **100%**. Staff read this on phones, and iOS zooms the
> page when a form field's text is smaller than 16 px.

### Colour

Neutrals use Tailwind's `gray` scale:

| Token | Hex | Used for |
|---|---|---|
| `gray-50` | `#f9fafb` | Subtle panels, secondary hover |
| `gray-100` | `#f3f4f6` | Code chip, neutral icon tile, borders on `white/90` nav |
| `gray-200` | `#e5e7eb` | Default border for cards, list items and inputs |
| `gray-300` | `#d1d5db` | Dashed empty-state border, bullet dots |
| `gray-400` | `#9ca3af` | Icons only (contrast is too low for text) |
| `gray-500` | `#6b7280` | Eyebrows, captions |
| `gray-600` | `#4b5563` | Body text |
| `gray-700` | `#374151` | Text inside list items |
| `gray-900` | `#111827` | Headings, primary buttons, active tab, icon tile |
| `gray-950` | `#030712` | Dark panels (hero, review banner, code block) |

**Status colours.** These are the only semantic colours, taken from the brief's
"How a room moves" diagram:

| Status | Pill | Card border | Meaning |
|---|---|---|---|
| `occupied` | `bg-gray-100 text-gray-700` | `border-gray-200` | Guest in room, nothing to do |
| `dirty` | `bg-amber-100 text-amber-800` | `border-amber-200` | Needs cleaning |
| `ready` | `bg-emerald-100 text-emerald-800` | `border-emerald-200` | Clean, can be let |

Hex values: amber 100/200/800 = `#fef3c7` / `#fde68a` / `#92400e`;
emerald 100/200/800 = `#d1fae5` / `#a7f3d0` / `#065f46`.
Every status pill shows its word as well as its colour, so colour is never the
only signal. Both pill pairs pass WCAG AA.

**Error.** This is not on the brief page. It is added minimally, for failures
only: `bg-red-50 border-red-200 text-red-700`.

**Accent.** `emerald-500` (`#10b981`) appears only inside the dark-panel aurora
glow, never as a UI colour.

### Shape, depth and spacing

| Token | Value | Used for |
|---|---|---|
| `rounded-full` | 9999px | Pills, chips, tabs, buttons |
| `rounded-xl` | 0.75rem | Room cards, list rows, icon tiles, inputs |
| `rounded-2xl` | 1rem | Content cards, panels, bottom sheet top corners |
| `rounded-[2rem]` | 2rem | Large dark hero panel (guest page only) |
| `shadow-sm` | `0 1px 2px rgba(0,0,0,.05)` | The only shadow on the page. Elevation comes from borders, not shadows. |
| Container | `mx-auto max-w-6xl px-4 sm:px-6` | Every page |
| Card padding | `p-5 sm:p-6`; rows `px-4 py-3` | |
| Grid gap | `gap-3` (rows) · `gap-4` (cards) | |

**Icons:** Heroicons v2 outline, `stroke-width 1.5`, `h-5 w-5`. In tiles:
`flex h-10 w-10 items-center justify-center rounded-xl bg-gray-900 text-white`,
or the quieter `bg-gray-100 text-gray-800`.

**Motion:** `transition-colors` (150 ms) only. There are no bouncing or sliding
lists. The bottom sheet may slide in, and nothing animates when
`prefers-reduced-motion` is set.

## Components

Copy these class strings directly. They match the brief page.

**App header**
```html
<header class="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
  <a class="flex items-center gap-2.5"><!-- own mark h-9 w-9 -->
    <span class="text-lg font-semibold text-gray-900">Housekeeping</span></a>
  <span class="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-600">Hotel name · Today</span>
</header>
```

**Status tabs** (sticky; on a phone they filter the board, with counts)
```html
<nav class="sticky top-0 z-30 border-b border-gray-100 bg-white/90 backdrop-blur">
  <ul class="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2.5 sm:px-6">
    <li><button class="rounded-full bg-gray-900 px-3.5 py-1.5 text-sm text-white">Dirty · 3</button></li>
    <li><button class="rounded-full px-3.5 py-1.5 text-sm text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900">Ready · 4</button></li>
  </ul>
</nav>
```

**Status pill**
```html
<span class="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">dirty</span>
```

**Room card.** This is the brief's "After all four" row, used as a button:
```html
<button class="w-full rounded-xl border border-amber-200 bg-white px-4 py-3 text-left transition-colors hover:bg-gray-50">
  <div class="flex items-center justify-between gap-3">
    <span class="text-base font-semibold text-gray-900">Room 101</span>
    <!-- status pill -->
  </div>
  <p class="mt-1.5 text-sm text-gray-600">Cleaning · Assigned to Maria</p>
</button>
```
Badges inside a card, at most two: an assignee, an open guest-request count, or
"Arriving today" (`rounded-full bg-gray-900 px-2 py-0.5 text-xs text-white`).

**Section / column**
```html
<section>
  <p class="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">Dirty · 3</p>
  <div class="mt-3 grid gap-3"><!-- room cards --></div>
</section>
```
On a phone, show one status at a time, chosen with the tabs. From `lg`, show
`grid lg:grid-cols-3 gap-4` with all three columns.

**Buttons**
| Kind | Classes |
|---|---|
| Primary | `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gray-900 px-5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50` |
| Secondary | `… rounded-full border border-gray-200 bg-white px-5 text-sm font-medium text-gray-700 hover:bg-gray-50` |
| On dark | `inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-gray-200 hover:bg-white/10` |

While an action is running, the button keeps its width, shows a spinner and is
disabled.

**Cleaner chips** (assign with one tap)
```html
<button class="min-h-11 rounded-full border border-gray-200 px-3.5 text-sm text-gray-700 hover:bg-gray-50">Maria</button>
<button class="min-h-11 rounded-full bg-gray-900 px-3.5 text-sm text-white">Ahmed ✓</button>
```

**Room details (bottom sheet)**
`fixed inset-x-0 bottom-0 rounded-t-2xl border-t border-gray-200 bg-white p-5 sm:p-6`,
over a `bg-gray-950/40` backdrop. On `md` and wider it becomes a centred
`max-w-lg rounded-2xl` dialog. Content order:
1. Room number and status pill
2. Primary action
3. Cleaner chips
4. Tasks and notes, as `rounded-xl border border-gray-200 px-4 py-3` rows

**Guest's words.** Show the raw text exactly as written, in the editorial font
so it reads as a quotation:
`font-editorial italic text-gray-700`. A single extracted value, such as a room
number the model chose, uses the code chip:
`rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[0.85em] text-gray-800`.

**Needs-review banner.** This uses the dark panel style so it doesn't look like
amber "dirty":
```html
<div class="flex items-center justify-between gap-3 rounded-2xl bg-gray-950 px-4 py-3 text-sm text-gray-200">
  <span><span class="font-semibold text-white">2 guest requests</span> need review</span>
  <!-- on-dark button: Review -->
</div>
```

## States

| State | Treatment |
|---|---|
| Loading | Skeleton room cards: `h-[72px] rounded-xl bg-gray-100 animate-pulse` (no pulse with reduced motion). No full-page spinner. |
| Empty | The brief's "Optional" card: `rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-500`, with one calm line such as "No rooms to clean. Nice work." |
| Error (page) | `rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700` with a secondary **Try again** button. Existing data stays visible. |
| Error (action) | A toast at the bottom (`rounded-full bg-gray-900 text-white px-4 py-2 text-sm`) that shows the API's message and offers **Retry**. |
| Success | No toast. The card moving to its new column is the confirmation. |

## Guest page (`/guest`)

This page faces guests, so it is the one place that uses the brief's hero
style:
- a `bg-gray-950 rounded-[2rem]` panel
- an eyebrow
- a white heading with one editorial italic word (for example "How can we help,
  *today*?")
- a light textarea and a primary button

It can have the soft aurora glow (below), static or slow. The staff board never
uses the dark hero, because it has to stay calm and dense.

```css
/* Simplified aurora: radial glows plus a masked grid on a gray-950 panel */
.aurora { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
.aurora .orb { position:absolute; border-radius:9999px;
  background: radial-gradient(closest-side, var(--c), transparent); }
.aurora .orb-a { --c:#10b981; width:780px; height:780px; left:48%; top:-26%; opacity:.42; }
.aurora .orb-b { --c:#10b981; width:680px; height:680px; left:2%; bottom:-38%; opacity:.30; }
.aurora .orb-c { --c:#94a3b8; width:560px; height:560px; left:-12%; top:12%; opacity:.28; }
.aurora .grid { position:absolute; inset:0;
  background-image: linear-gradient(rgba(255,255,255,.07) 1px, transparent 0),
                    linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 0);
  background-size: 52px 52px;
  mask-image: radial-gradient(ellipse 72% 62% at 50% 38%, #000 25%, transparent 78%); }
```

## Tailwind setup

Use **Tailwind v3.4** so the default palette matches the brief exactly. v4's
OKLCH palette is slightly different.

```js
// tailwind.config.js
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Outfit', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        editorial: ['Newsreader', 'Georgia', 'serif'],
      },
    },
  },
};
```

```css
/* src/index.css */
@tailwind base; @tailwind components; @tailwind utilities;
html { letter-spacing: .01em; }
body { color: #111; background: #fff; }
.font-editorial { letter-spacing: -.02em; font-optical-sizing: auto; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
```

## Don'ts

- Don't use other accent colours, gradients on controls, or shadows heavier
  than `shadow-sm`.
- Don't use amber or emerald for anything except room status.
- Don't use the editorial serif for labels, buttons or numbers.
- Don't hide actions in hover states or menus. On a phone, everything has to be
  reachable with a tap.
- Don't use the Butler logo or name in the product.
