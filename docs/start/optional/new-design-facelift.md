# New design (facelift)
<!-- step: optional -->

By default wp2next makes the new site look like the old one. A facelift gives it a **new visual
design** instead, while keeping everything that makes it work: the content, the pages, the web
addresses, the search setup, the forms and the tracking.

**Time:** longer than a like-for-like move, because it needs design decisions and your approval before the build · **Cost:** the design tool is free and open source · **You need:** the free [Impeccable](https://github.com/pbakaus/impeccable) design skill, and someone who can approve a new look

## When you'd want it

- The site looks dated, or you want a refresh anyway.
- The old design has real usability or accessibility problems.

If nobody has asked for a new look, start with a like-for-like move. You can facelift later.

The three choices `migrate` offers:

| Choice | What you get |
|---|---|
| **Pixel parity** (recommended default) | Desktop pages look exactly like the old site. Phone and tablet layouts are redesigned |
| **Faithful** | Same content and brand; small visual cleanups allowed |
| **Facelift** | Same content, pages and web addresses; new design |

**What stays:** all copy, images and documents, the page list and menus, every web address, page
titles and descriptions, form fields and recipients, tracking. **What changes:** colors, fonts,
spacing, layout and how sections look. Anything else, such as merging two pages, is a "departure":
wp2next asks before making one and writes it down.

## What it costs

The design work in a facelift is done by **Impeccable**, an add-on (a "skill") that teaches your AI
tool how to review and redesign websites. [Paul Bakaus](https://www.paulbakaus.com) created it and
shares it under the Apache-2.0 license. It's a separate project, not made by the wp2next team, and
wp2next leans on it for every design step.
If you don't install it, wp2next uses its own built-in checklists instead. More about it:
[Impeccable in the companion skills guide](../../guides/companion-skills.md#impeccable-design-reviews-and-redesigns).

> [!NOTE]
> Impeccable records anonymous usage data by default (which design directions were shown and picked).
> To turn it off, run `pnpm dlx impeccable telemetry off` in the project folder, or set
> `DO_NOT_TRACK=1` (checked 2026-12, [impeccable.style/docs](https://impeccable.style/docs/)).

## Do this

1. Install Impeccable. `doctor` tells you if it's missing. From the project folder:

   ```bash
   pnpm dlx impeccable install
   ```

   In the Claude app you can instead add the marketplace `pbakaus/impeccable` under **Customize →
   Plugins** and install **Impeccable** there, as for wp2next in [step 2](../2-install-wp2next.md). In
   Claude Code in a terminal, run `/plugin marketplace add pbakaus/impeccable`, then install
   **Impeccable** from `/plugin`. Codex users then approve its hook under `/hooks`.
2. Choose **one** of these:
   - **During the move:** in `migrate` (step 6), answer **"What should the new site look like?"** with
     **Facelift**.
   - **After the move:** in a site wp2next already built, run the command below. Add a page address,
     for example `/services/`, to facelift one page or section.

<!-- tools -->
**Claude desktop**
```text
/wp2next:facelift
```
**Claude Code (terminal)**
```text
/wp2next:facelift
```
**Codex**
```text
$wp2next facelift
```
**Cursor**
```text
/wp2next facelift
```
<!-- /tools -->

   (In the Claude app or Claude Code, type `/wp2next facelift` if you installed wp2next without the plugin.)

3. wp2next describes your site and its current look, scores the current design, and proposes a new
   direction. **Nothing changes until you approve that direction.**
4. It builds the new design, reviews it piece by piece, and scores it again so you can compare before
   and after.

## You'll know it worked when

- You approved a new direction before any code changed.
- wp2next's content check passes: every old address still works (or has a redirect you approved),
  every page has the same headings, copy and links, and every form reaches the same places.
- The before-and-after design reviews are saved in the project.

## If something goes wrong

- The facelift changes your website's look, not your brand. Changing the logo or brand colors is a
  separate decision; see [Brand guide](brand-guide.md).
- The full process is in [the facelift guide](../../guides/facelift.md).
- See [If it stops](../if-it-stops.md) and [troubleshooting](../../guides/troubleshooting.md).

**Next:** back to [Optional extras](README.md)
