# Design system

The brief asks for an interface that is "clear and calm", that staff understand
without instructions, and whose main actions take one or two taps on a phone.
The first version copied the brief page's own look: white cards, gray pills and
kanban columns. This version keeps the same rules but gives the app a voice of
its own: **hotel stationery**. Warm paper, ink, hairline rules, a serif for
numbers and headlines, and rooms drawn as key fobs.

The app has its own name and mark (a key fob). It does not use the Butler logo
or name.

## Principles

1. **Calm by default.** Paper background, ink text, hairlines instead of boxes.
   Colour is kept for room status, and even there it is muted.
2. **The flow explains itself.** A room goes occupied → dirty → ready → occupied.
   The board is drawn in that order, with arrows between the stages, so no one
   has to be told how it works.
3. **One obvious action.** Each room has one primary button, full width, and its
   label depends on the room's state.
4. **Readable on a phone in a corridor.** Large serif room numbers, tap targets of
   at least 44 px, no hover-only information.
5. **Every state is designed.** Loading, empty, error and "needs review" each have
   their own look. None is left as a blank area.

## Tokens

All tokens live in `frontend/tailwind.config.js` as named colours, so class
strings read as intent (`bg-card`, `text-ink-muted`, `border-dirty-line`).

### Typography

| Role | Font | Notes |
|---|---|---|
| UI / body | **Outfit** 400 · 500 · 600 | `letter-spacing: .01em` on `html`. |
| Serif | **Newsreader** 400 · 500, italic 400 | Room numbers, counts, page headlines, the guest's own words, empty states. Never for buttons or form labels. |
| Mono | `ui-monospace` | Only for code chips such as `ADMIN_PASSWORD`. |

| Use | Classes |
|---|---|
| Board headline (a sentence) | `font-serif text-[2rem] md:text-5xl leading-[1.15] text-ink` |
| Room number on a fob | `font-serif text-[2.1rem] leading-none tabular-nums` |
| Room number in the sheet | `font-serif text-7xl leading-[0.85]` |
| Eyebrow | `text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-ink-muted` |
| Body | `text-sm text-ink-soft` |
| Caption | `text-xs text-ink-muted` |
| Guest's words | `font-serif italic text-xl text-ink`, in curly quotes |

The root stays at 100 %: iOS zooms the page when a form field's text is smaller
than 16 px.

### Colour

| Token | Hex | Used for |
|---|---|---|
| `paper` | `#f3efe7` | Page background |
| `card` | `#fcfbf8` | Fobs, sheets, the guest letter, selected filters |
| `ink` | `#1d1b18` | Headings, primary buttons, rules, selected state |
| `ink-soft` | `#48433c` | Body text |
| `ink-muted` | `#6b6459` | Captions, eyebrows (5.1 : 1 on paper) |
| `ink-faint` | `#a39b8e` | Icons and placeholders only |
| `line` | `#e2dccf` | Hairlines between rows |
| `line-strong` | `#cbc2b2` | Input and secondary-button borders, dashed empty states |

**Status.** Each status has a **shape** as well as a tone, so colour is never the
only signal, and every tag also shows the word.

| Status | Mark | Tone | Tag (`tint` / `text`) | Fob border |
|---|---|---|---|---|
| `occupied` | full disc: someone is in | stone | `#ece7df` / `#4c463e` | `#d5cdc0` |
| `dirty` | half disc: empty, not clean yet | clay | `#f5e4d6` / `#8a3a14` | `#e4c3a8` |
| `ready` | open ring: empty and clean | sage | `#e1ebdd` / `#33593b` | `#b9d0b4` |

Tag text passes WCAG AA (6.3 : 1 or better). The marks (`#8b8376`, `#b9592c`,
`#5a8a62`) pass the 3 : 1 needed for graphics.

**Alert**, for failures only: `bg-alert-tint border-alert-line text-alert-text`
(`#f8e3dd` / `#e8bfb3` / `#97301f`).

**Needs review** is never clay, so it can't be mistaken for "dirty". It uses an
ink outline on a card.

### Shape, depth and spacing

| Token | Used for |
|---|---|
| `rounded-l-full rounded-r-2xl` | Room fob: a rounded end with a punched hole (`h-3.5 w-3.5 rounded-full border bg-paper`), the hotel key-tag silhouette |
| `rounded-full` | Buttons, tags, chips, the search field |
| `rounded-2xl` | Panels, empty states, the review slip |
| `rounded-[1.75rem]` | Sheet (top corners on a phone, all corners from `md`) |
| `rounded-sm` + `shadow-sm` | Paper: the guest letter and the sign-in card. The only shadow. |
| `.rule-double` | The double rule under the masthead and the letterhead |
| Container | `mx-auto max-w-6xl px-4 sm:px-6` |

**Motion:** colour transitions, the sheet sliding up, and nothing else. All
motion stops with `prefers-reduced-motion`. Hover styles apply only on devices
with a real pointer (`future.hoverOnlyWhenSupported`), so a tap never leaves one
stuck.

## Components

**Masthead.** Hotel name in the serif, a letter-spaced subtitle
(`HOUSEKEEPING`, `ADMIN`), quiet text links on the right, then `.rule-double`.

**Board headline.** The date as a caption, then one serif sentence built from
the data: "3 rooms to clean, 2 guests arriving." It replaces a title plus a
stats line.

**Lifecycle switcher (phone).** Sticky, under the headline. Three stages, each
showing its mark, a serif count and the word, joined by thin arrows. The
selected one is a card with an ink ring. It starts on Dirty, where the work is.

**Columns (desktop, `lg`).** Three columns with `gap-12`. Each header is a mark,
the serif name and count over an ink rule, with an arrow in the gutter pointing
to the next stage. Under it, one line explains the stage ("Empty and waiting
for a cleaner.").

**Room fob.** Card background, border in the status tone, punched hole, serif
number, then one line: mark plus summary ("Maria is cleaning", "No cleaner
yet"). At most two badges: `Arriving today` (ink) and the open-request count
(outline). The whole fob is the button.

**Review slip.** Ink-outlined card: "*1 guest request* needs review" with a
primary **Review** button.

**Room sheet.** Bottom sheet on a phone, centred dialog from `md`. In order:
1. The room number, very large, with its status tag and "Arriving today"
2. The primary action, full width
3. Cleaners as chips with a serif monogram; the chosen one is ink with a check
4. "From the guest": tasks and notes as hairline-separated rows

**Buttons**

| Kind | Classes |
|---|---|
| Primary | `min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-paper hover:bg-ink-soft` |
| Secondary | `min-h-11 rounded-full border border-line-strong bg-card px-5 text-sm font-medium text-ink-soft` |
| Quiet | `min-h-11 rounded-full px-4 text-sm font-medium text-ink-soft hover:bg-ink/5` |

While an action runs, the button keeps its width, shows a spinner and is
disabled.

**Admin ledger.** Status filters are one row of cells split by hairlines
(`gap-px bg-line`), each with a serif count; the chosen cell is card-coloured
with an ink underline. Requests are hairline-separated entries: meta caption,
the guest's words in serif italic, then what they became.

## States

| State | Treatment |
|---|---|
| Loading | Fob-shaped skeletons, `bg-line/70 animate-pulse`. No full-page spinner. |
| Empty | Dashed outline with one serif-italic line, e.g. "No rooms to clean. Nice work." |
| Error (page) | Alert panel with a secondary **Try again**. Existing data stays visible. |
| Error (action) | An ink toast at the bottom with the API's message and **Retry**. |
| Success | No toast. The fob moving to its new stage is the confirmation. |

## Guest page (`/guest`)

Written as a note on the hotel's stationery rather than a form: a paper card
with a centred letterhead (mark, name, "Guest services", short double rule),
the serif question "How can we help, *today*?", a textarea with ruled lines
(`.lined`, 2 rem line height) and the room field as the sign-off: "*From room*
___". The button says **Send note**. The reply is "Thank you. We've got your
note."

## Don'ts

- No colour outside the status tones and the alert tone. No gradients.
- No shadow heavier than `shadow-sm`, and only on paper elements.
- Don't use clay or sage for anything except room status (and sage for "Added by
  AI" on the admin page, which means the same thing: done, nothing to do).
- No serif on buttons or form labels.
- Don't hide actions behind hover or menus.
- Don't use the Butler logo or name.
