# Brand sign-off

<!-- Template: copy to docs/brand-signoff.md in the project (phase 5) and fill the rows from
     packages/brand/brands/*.json → signOff[]. Delete this comment. -->

This table is the release gate for the brand identity in `packages/brand/brands/`. Until every row
is closed, the brand edition stays **Proposed**.

**Released** means any one of these:
- the brand guide (`/brand/`) or its files are shared with anyone outside the project team;
- a revised or redrawn mark is used anywhere (site, social, print, email);
- the production site is aligned to the identity (tokens or marks changed to match it).

Nothing in that list happens while a row is open.

## Rules

- **Who approves:** the client, by a named person with authority over the brand. Write their role
  in "Approved by" (for example "Marketing lead, client"). The people building the site can raise
  items but can't approve them.
- **How:** in writing. That can be an email reply, signed notes from a meeting, a purchase receipt
  or a license file. Write where the evidence is kept, not the evidence itself, and never a
  password or a license key.
- **Rows are closed, never deleted.** A wrong row becomes "Withdrawn", with the reason in How.
- **Font licenses** are "Open" until the license holder confirms in writing that web use is covered,
  for this domain and roughly this traffic. For an open-source font, the license file itself is the
  evidence (name it, e.g. "SIL OFL 1.1, from the font's repository").
- **Proceeding anyway** on an assumed license, or with an unapproved mark, is a decision someone
  makes, not a default. Record it as its own row, with Kind `usage rules` and Status
  `Approved (assumed)`. Approved by: the named person who decided. How: why. Then open a follow-up
  row for the real confirmation.
- When a row closes, update the matching `signOff[]` item in the brand JSON (`approved`,
  `declined` or `withdrawn`). When none are open, set `edition.status` to `approved`, bump
  `edition.version` and `edition.date`, and run `pnpm brand`. `pnpm lint` fails if the JSON says
  approved while an item is still open or a font license is still unconfirmed.

Kinds: `font license` · `mark change` (redrawn, vectorized, recolored or cropped) · `mark retired` ·
`usage rules` (clear space, minimum size, misuse, "Proposed" rules) · `color change` · `other`.
Status: `Open` · `Approved` · `Approved (assumed)` · `Declined` · `Withdrawn`.

## Items

| # | Item | Kind | Status | Approved by | How | Date |
|---|---|---|---|---|---|---|
| 1 | {Typeface} web license | font license | Open | | | |
| 2 | Primary logo: vector version made from the supplied {PNG/JPG} | mark change | Open | | | |
| 3 | Color values sampled from the old site (no spec sheet supplied) | color change | Open | | | |
| 4 | Proposed clear space and minimum size | usage rules | Open | | | |

## Originals

Client-supplied originals (layered files, vector masters, font files) are kept outside git and
outside the website. They are listed in `assets/README.md`, with where the master copy lives. They
go back to the client directly at handoff and are never offered through a public URL.
