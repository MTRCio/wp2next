---
name: wp2next
description: Move a WordPress site to Next.js and Sanity, checked page by page, in accounts you own.
colors:
  wp2next-white: "#ffffff"
  wp2next-gray-50: "#f5f6f7"
  wp2next-gray-100: "#dcdfe3"
  wp2next-gray-600: "#585e66"
  wp2next-ink: "#16181b"
  wp2next-orange: "#ff4f00"
  wp2next-on-orange: "#16181b"
  signal-hover: "color-mix(in srgb, #ff4f00 93%, #ffffff)"
  selection: "color-mix(in srgb, #16181b 18%, #ffffff)"
typography:
  display:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "clamp(2.375rem, 1.7rem + 2.9vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "clamp(2.125rem, 1.75rem + 1.6vw, 2.75rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.55rem + 0.9vw, 2.125rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  subtitle:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.35
  lede:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 400
    lineHeight: 1.35
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  small:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
  caption:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.35
  code:
    fontFamily: "Source Code Pro, ui-monospace, monospace"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.35
rounded:
  sm: "4px"
  md: "6px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.5rem"
  "6": "2rem"
  "7": "3rem"
  "8": "4rem"
  "9": "6rem"
  "10": "8rem"
  gutter: "1rem"
  gutter-desktop: "2.5rem"
  measure: "68ch"
  page-max: "72rem"
components:
  button-primary:
    backgroundColor: "{colors.wp2next-orange}"
    textColor: "{colors.wp2next-on-orange}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 1.125rem"
    height: "2.75rem"
  button-primary-lg:
    backgroundColor: "{colors.wp2next-orange}"
    textColor: "{colors.wp2next-on-orange}"
    typography: "{typography.lede}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 1.5rem"
    height: "3.5rem"
  button-primary-hover:
    backgroundColor: "{colors.signal-hover}"
  button-secondary:
    backgroundColor: "{colors.wp2next-white}"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 1.125rem"
    height: "2.75rem"
  button-secondary-hover:
    backgroundColor: "{colors.wp2next-gray-50}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.small}"
    padding: "0.25rem"
  button-disabled:
    backgroundColor: "{colors.wp2next-gray-50}"
    textColor: "{colors.wp2next-gray-600}"
  choice:
    backgroundColor: "{colors.wp2next-white}"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.small}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 1rem"
    height: "2.75rem"
  choice-selected:
    backgroundColor: "{colors.wp2next-ink}"
    textColor: "{colors.wp2next-white}"
    rounded: "{rounded.sm}"
    height: "2.75rem"
  copy-field:
    backgroundColor: "{colors.wp2next-gray-50}"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.code}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.75rem"
  code-block:
    backgroundColor: "{colors.wp2next-gray-50}"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.code}"
    rounded: "{rounded.md}"
    padding: "1rem"
  callout:
    backgroundColor: "{colors.wp2next-gray-50}"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "1rem 1.5rem"
  callout-warning:
    backgroundColor: "{colors.wp2next-white}"
    textColor: "{colors.wp2next-ink}"
    rounded: "{rounded.md}"
  step-mark:
    backgroundColor: "{colors.wp2next-white}"
    textColor: "{colors.wp2next-gray-600}"
    typography: "{typography.caption}"
    size: "1.75rem"
  step-mark-done:
    backgroundColor: "{colors.wp2next-ink}"
    textColor: "{colors.wp2next-white}"
    size: "1.75rem"
  toggletip:
    backgroundColor: "{colors.wp2next-white}"
    textColor: "{colors.wp2next-ink}"
    typography: "{typography.small}"
    rounded: "{rounded.md}"
    padding: "0.75rem 1rem"
---

# Design System: wp2next

## Overview

**Creative North Star: "The Plain Guide"**

The site reads like a calm public-service guide for people who may already be overwhelmed by their WordPress site. Every view answers one question and offers one next step. White and light gray grounds, near-black text, one mid gray for secondary text, thin rules, generous vertical space and one readable workhorse sans carry the whole system; nothing decorative does any work. The world is plain on purpose: it lowers load rather than adding a theme or metaphor to decode.

Density is low on the front page (one sentence, two "Is this for me?" rows, then short calm sections each answering one question) and rises only on the reference side of the docs, where the same components sit closer together with a side index and tables. Hierarchy is made with size, weight and space, never with color. MTRC orange is the system's only hue and appears once per view, on the primary button. Light theme only.

Brand values come from `packages/brand/brands/wp2next.json` (edition 0.2) and are repeated as `--color-wp2next-*` in `src/styles/tokens.css`, where `pnpm lint` checks them for drift. Components live in `src/components/ui` and `src/components/layout` and are shown on `/components/`.

**Key Characteristics:**
- White and light gray grounds, ink text, one mid gray; orange only on the single primary action.
- One sans (Public Sans) for headings and reading text; a monospace (Source Code Pro) for commands and code only.
- 18px reading text at 1.6 line height on a 68ch measure; smallest text 14px.
- Flat: thin rules separate things, one soft shadow for the floating toggletip.
- Small, calm radii (4px controls, 6px containers) and circular step marks.
- Status is always told in words and marks (done / current / not yet), never by hue alone.

## Colors

A neutral, untinted grayscale with one saturated signal held in reserve.

### Primary
- **MTRC Orange** (`wp2next-orange`): the single signal. Fill of the one primary button per view (front page "Start"); never text, links, icons, borders, focus rings, markers or decoration. Against white it reaches 3.30:1, enough for a non-text boundary only.
- **Text on Orange** (`wp2next-on-orange`): the primary button's label and icon. The same ink hex, recorded separately so the pairing is explicit: 5.40:1 on orange, AA at every size.
- **Lifted Orange** (`signal-hover`, resolves to #ff5b12): the primary button's hover, 7% toward white; ink on it is 5.75:1.

### Neutral
- **White** (`wp2next-white`): page ground and the main reading surface; header background; secondary button and selected-free controls.
- **Light Gray** (`wp2next-gray-50`): the quiet second ground. Alternate section bands, the footer, the side index, code blocks, copy fields, notes, inline code; also the hover wash on white controls. Ink on it is 16.44:1.
- **Rule Gray** (`wp2next-gray-100`): thin dividers only (1.34:1 on white by design). Rules separate; they never form the only boundary of a control.
- **Mid Gray** (`wp2next-gray-600`): secondary text, hints, captions, placeholders, and control borders (6.55:1 on white, 6.05:1 on light gray; passes AA as body text everywhere and 3:1 as a non-text boundary).
- **Ink** (`wp2next-ink`): text, headings, icons, links, the selected choice fill, done step marks, the focus ring, caret and form accents. 17.79:1 on white.
- **Selection Gray** (`selection`, resolves to #d5d5d6): text selection and tap highlight, with ink text (11.6:1).

### Named Rules
**The One Orange Rule.** Only the primary button uses orange, and only one primary button appears in a view. Every other action is a secondary (ink outline) or quiet (underlined label) button. The one exception is the small orange dot inside the MTRC.io lockup in the footer credit (rendered by `MtrcLogo`): it is MTRC's own mark, never recolored.

**The Ink-On-Orange Rule.** The label on orange is ink, never white: white on orange is 3.30:1 (AA large only); ink is 5.40:1 at every size.

**The No-Hue-For-Meaning Rule.** Notes, tips, warnings and step status are told apart by icon, border weight and words, never by color alone. There are no success greens or error reds.

## Typography

**Display Font:** Public Sans (with system-ui, sans-serif)
**Body Font:** Public Sans (with system-ui, sans-serif)
**Label/Mono Font:** Source Code Pro (with ui-monospace, monospace), commands and code only

**Character:** A public-service workhorse sans with open, plain letterforms set large and calm; hierarchy comes from size and three weights (400 reading, 600 labels and emphasis, 700 headings). The monospace is a tool, not a costume.

### Hierarchy
- **Display** (700, 38–60px fluid, 1.1, -0.02em): the front page's one plain sentence, max 24–30ch. Once per site.
- **Headline** (700, 34–44px fluid, 1.15, -0.02em): page titles (h1).
- **Title** (700, 28–34px fluid, 1.15, -0.01em): section questions on the front page and h2 in docs.
- **Subtitle** (700, 24px, 1.35): h3, the "Is this for me?" row titles.
- **Sub-head** (600, 18px, 1.35): headings of the groups inside a front-page band ("Typical monthly costs", "Rough times"). Sits below the Answer so a band reads question, answer, sub-groups.
- **Lede** (400, 21px, 1.35): intro lines under titles; also the large button label.
- **Answer** (400, 21px, 1.35, max 56ch within the reading measure, balanced, so most answers wrap to two lines): on the front page, the one sentence under each section question that answers it; key figures in it at 600. Supporting lines under it drop to body size in mid gray and cap at 48ch, balanced, so the answer stays the widest line in the band head.
- **Body** (400, 18px, 1.6): all reading text, at a 68ch measure.
- **Small / Label** (400 / 600, 16px, 1.35): hints, captions, table cells; control labels, legends and button labels.
- **Caption** (400–600, 14px, 1.35): the smallest text on the site: counts, step-mark numerals, status words, code-block language tags.

Headings wrap balanced and cap at 34ch; paragraphs and list items wrap pretty. Tables, `data`, `time` and `output` use tabular numerals.

### Named Rules
**The No-Kicker Rule.** No uppercase tracked labels, eyebrows, kickers or section numbers above headings. A heading stands alone.

**The Mono-Means-Command Rule.** Source Code Pro sets commands, file names and code only; it never decorates headings, labels or numbers.

**The 14px Floor Rule.** Nothing on the site is smaller than 14px (0.875rem).

## Layout

Mobile-first with one desktop step at 960px (60rem) used by every module; a 40rem step appears only where a picker regroups into two even columns on phones. The page width is 72rem plus a gutter of 1rem (phones) or 2.5rem (desktop). A container centers content at page width or at one reading column (68ch).

Vertical rhythm comes from section bands: 4rem padding on phones, 6rem on desktop, with smaller (2rem / 3rem) and larger (6rem / 8rem) variants, on a white or light gray ground with an optional top rule. Spacing follows a 4px-based ten-step scale (0.25rem to 8rem). Front-page sections stack one question per band, with the content kept to the reading measure; the starting-point rows pair text with an action column (29rem) on desktop, separated by rules. After the first view the bands alternate light gray and white, painted edge to edge (the large 6rem / 8rem padding), so the change of ground, not a rule, separates them; a rule appears only where two white bands meet before the close. Inside a band spacing stays tight (0.75rem from question to answer, 2rem to the detail, 3rem between sub-groups), so the band edge is always the strongest break.

The front page carries an "On this page" contents list (ScrollNav): a sticky rail (16rem) in the empty right margin beside the bands from 960px, and on phones a one-line bar that sits after the first view and sticks to the top from there.

Docs pages put the 7-step progress list in a sticky side margin on desktop and in a slim sticky bar that opens downward on phones. The reference side adds a sticky side index that scrolls within its own box. Header height is 4rem (4.5rem on desktop); anchors scroll with that offset.

### Named Rules
**The One Column Rule.** Reading content never exceeds the 68ch measure; wider areas hold indexes, progress or action columns, not longer lines.

**The Single Breakpoint Rule.** Every module changes at 60rem and nowhere else, except the picker's phone grid at 40rem.

## Elevation & Depth

Flat. Rules and the light gray ground separate things; nothing lifts at rest or on hover. The only shadow belongs to the toggletip bubble, which floats over running text and needs to read as above it. Inline code and tab strips use a 1px inset rule drawn with an inset shadow, which is a border, not elevation.

### Shadow Vocabulary
- **Popover** (`box-shadow: 0 2px 4px rgb(22 24 27 / 0.06), 0 8px 24px -6px rgb(22 24 27 / 0.18)`): the toggletip bubble only.

### Named Rules
**The Rules-Not-Shadows Rule.** Separation is a 1px rule-gray line or a change to light gray ground. Cards, buttons and panels carry no shadow.

## Shapes

Gently softened corners throughout and nothing playful: 4px on controls (buttons, copy fields, choices, focusable links, inline code) and 6px on containers (callouts, code blocks, the example report, the step check row, the toggletip). Step marks are circles (1.75rem; 1.375rem small) joined by a thin vertical rule. Borders are 1px; the focus ring and the current step mark are 2px. Icons are authored on a 24-unit grid with a single 1.75 stroke, round caps and joins, no fills, sized at 1em in currentColor.

## Components

### Buttons
Plain, sturdy and obvious; only one of them is ever loud.
- **Shape:** gently softened (4px), 44px minimum height (56px large, 36px small).
- **Primary:** orange fill, ink label, 600 weight, 16px (21px in the large size). One per view.
- **Hover / Focus:** hover lifts the fill 7% toward white over 120ms ease-out; press nudges down 1px; focus is the site-wide 2px ink outline at 2px offset.
- **Secondary:** white with a 1px ink outline; hover washes to light gray.
- **Quiet:** an underlined ink label with no box; the mid-gray underline darkens and thickens to 2px on hover.
- **Disabled / Busy:** light gray fill, rule-gray border, mid-gray label; busy appends an ellipsis and shows a progress cursor.

### Chips (pickers)
- **Style:** the "Your AI tool" and "Your computer" pickers are real radio inputs drawn as 44px bordered choices: white, 1px mid-gray border, 4px radius, a muted "(recommended)" or "(detected)" note.
- **State:** selected is an ink fill with white text, 600 weight and a check icon; hover washes to light gray. Choices are remembered in the browser and every command block follows them.

### Cards / Containers
- **Corner Style:** 6px.
- **Background:** light gray for notes, code, the example report; white with an ink border for warnings and the checked state's frame.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px rule gray; ink where a container must stand out (warning callout, checked step row).
- **Internal Padding:** 1rem, rising to 1.5rem on wider callouts and the desktop report.

There are no feature-card grids; containers hold one note, one command, one example or one check.

### Inputs / Fields
- **Style:** the copy field is a light gray single line with a 1px mid-gray border and 4px radius; the command scrolls rather than wraps, prefixed by a muted "$ ". A white Copy button sits flush at the right behind a mid-gray divider.
- **Focus:** the 2px ink ring (inset on the copy button).
- **Copied / Blocked:** "Copied" is announced politely; a blocked clipboard shows a muted line of instructions.
- **Step check:** "I've finished step N" is a full-width checkbox row (6px, mid-gray border); checked turns the border ink and the ground light gray.

### Navigation
- **Header:** white with a bottom rule; the ink wordmark left; Move my site, Run migrations, Glossary, FAQ and GitHub right at 16px. Links underline on hover; the current page is 600 weight with a 2px underline set well below the text. Below 960px a bordered Menu button opens a stacked, rule-divided list of 44px links.
- **Links:** ink with a 1px mid-gray underline (0.2em offset) that darkens and thickens to 2px on hover; a chevron variant (600 weight, a right chevron) nudges its chevron 2px on hover (no nudge under reduced motion). Chevrons, never arrows, mark every "go there" link, button and the previous / next pager; external links add a small mark and hidden "(external site)".
- **On this page (ScrollNav):** a contents list for long pages, labeled with the section questions word for word. A thin rule-gray track down the start edge; the current section is ink, 600 weight, with a 2px ink bar on the track (aria-current=location); the rest are mid gray and underline on hover. Never orange. Desktop: sticky rail, always open, 24px+ targets. Phones: a 3rem white bar with a bottom rule showing the current section (truncated to one line) and an underlined "Jump to"; it opens the list over the page with 44px rows, and closes on a choice, Escape or a click outside. A jump scrolls (instant under reduced motion), adds one history entry and moves focus to the section heading.
- **Footer:** light gray band with a top rule, 16px mid-gray text, never orange. The MTRC logo credit (the only place the logo appears), "An open-source project by" and the lockup on one shared baseline (the lockup's wordmark baseline, not its box, meets the text's). Three link columns with small label headings, each a labeled nav landmark: Site (the header's links), Project (GitHub source, issues, contributing) and Legal (Privacy policy, Terms of use, Accessibility, then a Cookie settings button dressed as a link); ink links, side by side from 960px and stacked as 44px rows on phones. Below a rule, the MIT license and the trademark line.
- **Legal pages:** /privacy/, /terms/ and /accessibility/ use the banded template in Read mode: title, a muted effective date, the plain-language summary on light gray as the lead, then the numbered sections in one white band with "On this page" in the margin. No glossary tooltips.

### Step List (signature)
The system's one recurring device: the 7 steps of "Move my site" as a vertical list of circular marks joined by a thin rule. Done is a filled ink circle with a check; current is a 2px ink ring with a bold label; not yet is a thin mid-gray ring with a muted numeral. Every status also carries words ("Done", "You are here", "Not yet"). Used on the front page and as the docs' progress margin and phone bar.

### Consent banner
The analytics choice, built in (no third-party banner). A white bar fixed to the bottom edge with a 1px mid-gray top rule, 16px text: one line saying what Google Analytics would do (or the current choice, when reopened), a "How we use analytics" link to the privacy policy, and two equal secondary buttons, "Accept analytics" and "Reject". Never orange: the page's one orange action stays its own. Not a modal: no dimming, no focus trap, never takes focus by itself; opened from Cookie settings it takes focus, Escape closes it and focus returns. Announced politely; rises 200ms from just below, with no motion under reduced motion. Opens by itself only for visitors in the EU/EEA, the UK and Switzerland.

### Toggletip
Glossary terms carry a subtle dotted mid-gray underline (solid ink when open) on first use per page; small notes are a muted underlined label. Both open a white 6px bubble with the popover shadow on click, tap or keyboard, never hover alone, fading in over 200ms.

## Do's and Don'ts

### Do:
- **Do** give each view one question and one next step, with exactly one orange primary button at most.
- **Do** put ink text on orange (5.40:1) and keep the primary button large.
- **Do** separate with 1px rule-gray lines and light gray bands, not shadows.
- **Do** tell status with words and marks (done / current / not yet), never color alone.
- **Do** keep reading text at 18px / 1.6 on a 68ch measure, and nothing below 14px.
- **Do** keep motion to 120–200ms color, opacity and small position changes with the exponential ease-out; respect reduced motion.
- **Do** label every sample as "Example".

### Don't:
- **Don't** use orange for text, links, icons, borders, focus rings, markers or decoration, or for more than one element per view.
- **Don't** use white text on orange.
- **Don't** add illustrations, textures, gradient fills, glows or decorative motion. (The side index's scroll-fade is an alpha mask, not a color.)
- **Don't** use feature-card grids, big stat blocks or a marketing hero.
- **Don't** put uppercase tracked labels, eyebrows, kickers or section numbers above headings.
- **Don't** use the monospace for anything but commands and code.
- **Don't** add a dark theme or the dark developer-tool look.
- **Don't** add a second hue for status, success or error.
