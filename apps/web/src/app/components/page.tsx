import { notFound } from "next/navigation";
import { ConsentBanner } from "@/components/analytics/ConsentBanner";
import { CookieSettingsButton } from "@/components/analytics/CookieSettingsButton";
import { GpcStatus } from "@/components/analytics/GpcStatus";
import { Container } from "@/components/layout/Container";
import { Section } from "@/components/layout/Section";
import { DocsLibrary } from "@/components/library/docs";
import { HomeLibrary } from "@/components/library/home";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { CopyField } from "@/components/ui/CopyField";
import { Fact, Facts } from "@/components/ui/Facts";
import { Heading } from "@/components/ui/Heading";
import { ICON_NAMES, Icon } from "@/components/ui/Icon";
import { Img } from "@/components/ui/Img";
import { MtrcLogo } from "@/components/ui/MtrcLogo";
import { MARK, MTRC_LOGO_VARIANTS, WORDMARK } from "@/lib/marks";
import { Link } from "@/components/ui/Link";
import { OSPicker } from "@/components/ui/OSPicker";
import { ScrollNav, type ScrollNavItem } from "@/components/ui/ScrollNav";
import { StepList, StepMark, type StepItem } from "@/components/ui/StepList";
import { Toggletip } from "@/components/ui/Toggletip";
import { ToolCommand } from "@/components/ui/ToolCommand";
import { ToolPicker } from "@/components/ui/ToolPicker";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { defaultBrand } from "@/lib/brand";
import { REPO_URL, routeEnabled } from "@/lib/site";
import { Specimen, State } from "./Specimen";
import styles from "./Library.module.css";

const ROLE_TOKENS = [
  ["bg", "Page ground (white)"],
  ["bg-muted", "Alternate bands, side index, code, notes (light gray)"],
  ["ink", "Text, headings, icons, selected choices"],
  ["ink-muted", "Secondary text, hints (mid gray, 6.55:1 on white)"],
  ["rule", "Thin dividers (decorative only)"],
  ["border", "Control boundaries (mid gray, meets 3:1)"],
  ["hover", "Quiet hover wash"],
  ["signal", "MTRC orange: the one primary action per view"],
  ["signal-hover", "Primary button hover (#ff5b12)"],
  ["on-signal", "Label on orange (ink, 5.40:1)"],
  ["focus", "Focus ring (ink, never orange)"],
  ["selection", "Text selection (#d5d5d6, ink 11.6:1)"],
] as const;

const PAIRS = [
  ["ink-white", "Ink on white", "17.79:1"],
  ["ink-gray", "Ink on light gray", "16.44:1"],
  ["mid-white", "Mid gray on white", "6.55:1"],
  ["mid-gray", "Mid gray on light gray", "6.05:1"],
  ["ink-orange", "Ink on orange (button label)", "5.40:1"],
  ["white-orange", "White on orange (not used)", "3.30:1"],
] as const;

const TYPE_SCALE = ["display", "3xl", "2xl", "xl", "lg", "base", "sm", "xs"] as const;
const SPACE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const INIT = { "claude-desktop": "/wp2next:init", "claude-code": "/wp2next:init", codex: "$wp2next init", cursor: "/wp2next init" };
const INSTALL = {
  "claude-code": "/plugin install wp2next@mtrc",
  codex: "npx skills add MTRCio/wp2next -g -a codex",
  cursor: "npx skills add MTRCio/wp2next -g -a cursor",
};

const STEPS = ["Pick your AI tool", "Install wp2next", "Create accounts", "Get a copy of your site", "Run init", "Run migrate", "Go live"];
const steps = (current: number): StepItem[] =>
  STEPS.map((label, i) => ({ id: label, label, href: `/start/#step-${i + 1}`, status: i < current ? "done" : i === current ? "current" : "todo" }));

const NAV_ITEMS: ScrollNavItem[] = [
  { id: "lib-sn-happens", label: "What happens" },
  { id: "lib-sn-checks", label: "How you know nothing was lost" },
  { id: "lib-sn-costs", label: "What it costs and how long it takes" },
  { id: "lib-sn-start", label: "Where to start" },
];

const SECTIONS = ["tokens", "type", "icon", "img", "mtrc-logo", "button", "link", "heading", "section", "copy-field", "tool-picker", "os-picker", "step-list", "scroll-nav", "callout", "facts", "toggletip", "consent", "utilities"];

export default function ComponentLibrary() {
  if (!routeEnabled("components")) notFound();
  return (
    <main id="main" className={styles.library}>
      <header className={styles.intro}>
        <Heading level={1}>Component library</Heading>
        <p>
          Every shared component in <code>src/components/ui</code> and <code>src/components/layout</code>, in every state. Internal: never linked, never indexed, off
          in production unless <code>WP2NEXT_COMPONENTS_ROUTE=on</code>. Values shown here are fixtures, not claims. This page breaks the one-orange-per-view rule on
          purpose, to show the primary button&apos;s states; pages never do.
        </p>
        <nav aria-label="Library sections">
          <ul className={styles.toc}>
            {SECTIONS.map((s) => (
              <li key={s}>
                <Link href={`#${s}`}>{s}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <Specimen id="tokens" title="Color, contrast and spacing" note="Brand inks come from packages/brand (each swatch is the JSON hex). Role tokens are what components use.">
        <ul className={styles.swatches}>
          {defaultBrand.colors.map((c) => (
            <li key={c.key} className={styles.swatch}>
              <svg className={styles.chip} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <rect width="1" height="1" fill={c.hex} />
              </svg>
              <code>--color-wp2next-{c.key}</code>
              <span>
                {c.name}, {c.hex}
              </span>
            </li>
          ))}
        </ul>
        <ul className={styles.swatches}>
          {ROLE_TOKENS.map(([key, role]) => (
            <li key={key} className={styles.swatch}>
              <span className={styles.roleChip} data-token={key} aria-hidden="true" />
              <code>--color-{key}</code>
              <span>{role}</span>
            </li>
          ))}
        </ul>
        <ul className={styles.pairs} aria-label="Measured contrast pairs (WCAG 2.x)">
          {PAIRS.map(([key, label, ratio]) => (
            <li key={key} className={styles.pair} data-pair={key}>
              <span>{label}</span>
              <data value={ratio}>{ratio}</data>
            </li>
          ))}
        </ul>
        <ul className={styles.spaces}>
          {SPACE.map((n) => (
            <li key={n} className={styles.space}>
              <span className={styles.spaceBar} data-space={n} aria-hidden="true" />
              <code>--space-{n}</code>
            </li>
          ))}
        </ul>
      </Specimen>

      <Specimen id="type" title="Type" note="Public Sans for every heading and all reading text; hierarchy from size and weight (400, 600, 700). Source Code Pro only for commands and code. Reading text is 18px at a 68ch measure.">
        <ul className={styles.typeScale}>
          {TYPE_SCALE.map((t) => (
            <li key={t} className={styles.typeRow}>
              <code>--text-{t}</code>
              <span className={styles.typeSample} data-size={t}>
                Every page, checked on the new site
              </span>
            </li>
          ))}
        </ul>
        <p className={styles.measure}>
          Reading text sits at a comfortable measure. wp2next rebuilds your site on Next.js and Sanity, then compares every page, old URL and form with the
          original before anything goes live. Numerals in tables are tabular: <data value="1203">1,203</data> / <data value="45">45</data>.
        </p>
        <p className={styles.mono}>npx skills add MTRCio/wp2next -g</p>
      </Specimen>

      <Specimen id="icon" title="Icon" note="Authored SVG on a 24-unit grid, one 1.75 stroke, sized from the text (1em), color from the text." api={`<Icon name="${ICON_NAMES.join("|")}" label? className? />`}>
        <ul className={styles.icons}>
          {ICON_NAMES.map((n) => (
            <li key={n} className={styles.iconCell}>
              <Icon name={n} />
              <code>{n}</code>
            </li>
          ))}
        </ul>
      </Specimen>

      <Specimen
        id="img"
        title="Img"
        note="The one <img>: getImageProps (srcset, sizes, lazy by default) with the inline style it adds stripped. SVG marks are served as they are. The header wordmark and MtrcLogo go through it; pass loading eager (or preload) for an image in the first view."
        api={`<Img src width height alt loading?="lazy|eager" preload? sizes? className? />`}
      >
        <div className={styles.row}>
          <State label="wordmark, eager (the header)">
            <Img src={WORDMARK.src} width={WORDMARK.width} height={WORDMARK.height} alt="wp2next" loading="eager" />
          </State>
          <State label="mark, lazy (default), decorative alt" ground="muted">
            <Img src={MARK.src} width={MARK.width} height={MARK.height} alt="" />
          </State>
        </div>
      </Specimen>

      <Specimen
        id="mtrc-logo"
        title="MtrcLogo"
        note="MTRC's logos, for the attribution credit only (the footer uses io-lockup, loading lazy, so it is never preloaded). Never recolored; the orange square or dot is MTRC's mark, the one exception to the one-orange rule. Always decoded async."
        api={`<MtrcLogo variant="${MTRC_LOGO_VARIANTS.join("|")}" size?="sm|md|lg" alt? loading?="eager|lazy" />`}
      >
        <ul className={styles.icons}>
          {MTRC_LOGO_VARIANTS.map((v) => (
            <li key={v} className={styles.iconCell}>
              <MtrcLogo variant={v} />
              <code>{v}</code>
            </li>
          ))}
        </ul>
      </Specimen>


      <Specimen
        id="button"
        title="Button and ButtonLink"
        note="primary is the orange button with an ink label: the one main action in a view, never two. secondary is an ink outline; quiet is an underlined label. Every size and variant is a 44px target (--control-height); quiet and quiet sm keep their small look and get an invisible 44px hit area centered on the label."
        api={`<Button variant="primary|secondary|quiet" size="sm|md|lg" icon? iconPosition="start|end" busy? disabled? …buttonProps />\n<ButtonLink href external? variant size icon iconPosition />`}
      >
        {(["primary", "secondary", "quiet"] as const).map((v) => (
          <div key={v} className={styles.row}>
            <State label={`${v}, md`}>
              <Button variant={v}>Start</Button>
            </State>
            <State label={`${v}, sm / lg`}>
              <span className={styles.inline}>
                <Button variant={v} size="sm">
                  Small
                </Button>
                <Button variant={v} size="lg">
                  Large
                </Button>
              </span>
            </State>
            <State label={`${v}, icon, on light gray`} ground="muted">
              <Button variant={v} icon="chevron-right">
                Start step 1
              </Button>
            </State>
            <State label={`${v}, disabled`}>
              <Button variant={v} disabled>
                Not yet
              </Button>
            </State>
            <State label={`${v}, busy`}>
              <Button variant={v} busy>
                Checking
              </Button>
            </State>
          </div>
        ))}
        <div className={styles.row}>
          <State label="ButtonLink, internal, lg (the front page's Start)">
            <ButtonLink href="/start/" icon="chevron-right" size="lg">
              Start
            </ButtonLink>
          </State>
          <State label="ButtonLink, external, secondary">
            <ButtonLink href={REPO_URL} external variant="secondary">
              View on GitHub
            </ButtonLink>
          </State>
          <State label="ButtonLink, quiet">
            <ButtonLink href="/guides/quick-start/" variant="quiet" icon="chevron-right">
              Quick start
            </ButtonLink>
          </State>
        </div>
      </Specimen>

      <Specimen id="link" title="Link" note="Links are ink with a mid-gray underline that darkens and thickens on hover; no color other than ink." api={`<Link href variant="inline|quiet|chevron|bare" external? standalone? prefetch? />`}>
        <div className={styles.row}>
          <State label="inline">
            <p>
              Read the <Link href="/guides/quick-start/">quick start</Link> first.
            </p>
          </State>
          <State label="quiet">
            <Link href="/faq/" variant="quiet">
              FAQ
            </Link>
          </State>
          <State label="chevron">
            <Link href="/guides/" variant="chevron">
              Run migrations
            </Link>
          </State>
          <State label="external">
            <Link href={REPO_URL} external>
              Source on GitHub
            </Link>
          </State>
          <State label="standalone (44px tap area on phones)">
            <Link href="/faq/" standalone>
              Full answer
            </Link>
          </State>
          <State label="bare: the component styles it (index rows, the pager, the header nav)">
            <Link href="/guides/" variant="bare">
              Run migrations
            </Link>
          </State>
          <State label="bare, external: hidden “(external site)”, no mark (the footer logo, the header GitHub link)">
            <Link href={REPO_URL} variant="bare" external>
              GitHub
            </Link>
          </State>
          <State label="external, bare address in docs: root domain shown, host and path hidden (see docs-extras)">
            <p>
              See{" "}
              <Link href="https://code.example.com/docs/en/desktop-linux" external title="code.example.com/docs/en/desktop-linux">
                example.com<VisuallyHidden>, code.example.com, docs, desktop linux</VisuallyHidden>
              </Link>
              .
            </p>
          </State>
        </div>
      </Specimen>

      <Specimen id="heading" title="Heading" note="Size follows the level unless set. No eyebrows or kickers above headings." api={`<Heading level={1|2|3|4|5} size?="display|1|2|3|4|5|6" code? id? tabIndex?={-1} />`}>
        <div className={styles.grid}>
          <Heading level={2} size="display">
            Move your WordPress site to Next.js, checked page by page.
          </Heading>
          <Heading level={2} size="1">
            Step 3: Create accounts
          </Heading>
          <Heading level={2}>How you know nothing was lost</Heading>
          <Heading level={3}>If something goes wrong</Heading>
          <Heading level={4}>Optional extras</Heading>
          <Heading level={3} size="5">
            Typical monthly costs (size 5: a sub-head at reading size)
          </Heading>
          <Heading level={4} size="6">
            Setup (size 6: a label over a group of links)
          </Heading>
          <Heading level={2} size="2" code>
            wp2next migrate
          </Heading>
        </div>
      </Specimen>

      <Specimen
        id="section"
        title="Section and Container"
        note="Section is a full-width band: plain (white) or muted (light gray) ground, vertical rhythm, an optional top rule, and a centered container. bleed paints the ground and rule to the viewport edges from inside a narrower column (one band system: HomeSection and DocBands both use it). Container alone centers content at the page width or one reading column."
        api={`<Section tone="plain|muted" space="sm|md|lg" width="page|text|none" rule? bleed? as? id? aria-labelledby? />\n<Container width="page|text" />`}
      >
        <div className={styles.frame}>
          <Section tone="plain" space="sm" width="text" aria-label="Plain section">
            <p>Plain, space sm, text width.</p>
          </Section>
          <Section tone="muted" space="sm" rule aria-label="Muted section">
            <p>Muted, space sm, page width, with a top rule.</p>
          </Section>
          <Container width="text">
            <p>A bare Container at text width.</p>
          </Container>
        </div>
        <div className={styles.frame}>
          <Container width="text">
            <Section tone="muted" space="sm" width="none" bleed aria-label="Muted bleed section">
              <p>Muted, bleed: inside a text-width column, the ground reaches both edges (this frame clips it). The front page bands and DocBands use it.</p>
            </Section>
            <Section tone="plain" space="sm" width="none" bleed rule aria-label="Plain bleed section with rule">
              <p>Plain, bleed, with a rule: the rule reaches both edges too.</p>
            </Section>
          </Container>
        </div>
      </Specimen>

      <Specimen
        id="copy-field"
        title="CopyField"
        note="The copied state lasts 2.4 s and is announced in a polite live region. If the clipboard is blocked, the text is selected and the reader is told how to copy."
        api={`<CopyField value label? prompt? id? onCopy? />`}
      >
        <div className={styles.row}>
          <State label="label + prompt" wide>
            <CopyField label="Install command" value="npx skills add MTRCio/wp2next -g" prompt />
          </State>
          <State label="no label, on light gray" ground="muted">
            <CopyField value="/wp2next:migrate" />
          </State>
          <State label="long value wraps" wide>
            <CopyField label="Long value" value="npx skills add MTRCio/wp2next -g -a codex && codex --ask-for-approval on-request --sandbox workspace-write" />
          </State>
        </div>
      </Specimen>

      <Specimen
        id="tool-picker"
        title="ToolPicker and ToolCommand"
        note="“Your AI tool”: one choice for the whole site, saved in this browser (falls back to this page view if storage is blocked). Claude desktop is first and marked recommended. ToolCommand shows a tab per tool while unset and one command once set; a tool with no entry is left out. Chip labels wrap inside the chip at large text sizes (never off screen); the hint line stops at the reading measure (68ch); Clear is a quiet sm button with a 44px hit area."
        api={`<ToolProvider>{…}</ToolProvider>  (root layout)\nconst { tool, setTool, clearTool, tools } = useTool()\n<ToolPicker legend? unsetHint? layout="row|stack" />\n<ToolCommand commands={{ "claude-desktop"?, "claude-code"?, codex?, cursor? }} label? prompt? />`}
      >
        <div className={styles.row}>
          <State label="row" wide>
            <ToolPicker />
          </State>
          <State label="stack">
            <ToolPicker legend="Your AI tool (stacked)" layout="stack" />
          </State>
          <State label="ToolCommand: install" wide>
            <ToolCommand label="Install command" commands={INSTALL} />
          </State>
          <State label="ToolCommand: start" wide>
            <ToolCommand label="Start" commands={INIT} />
          </State>
        </div>
      </Specimen>

      <Specimen
        id="os-picker"
        title="OSPicker"
        note="“Your computer”: the operating system for docs os blocks. Starts on what this browser reports, marked “detected”; a pick overrides it and is saved in this browser. Phones and tablets get no suggestion. Same chip grammar as ToolPicker: labels wrap inside the chip at large text sizes."
        api={`<OSProvider>{…}</OSProvider>  (root layout)\nconst { os, picked, detected, setOs, clearOs, oses } = useOs()\n<OSPicker legend? unsetHint? layout="row|stack" />`}
      >
        <div className={styles.row}>
          <State label="row" wide>
            <OSPicker />
          </State>
          <State label="stack">
            <OSPicker legend="Your computer (stacked)" layout="stack" />
          </State>
        </div>
      </Specimen>

      <Specimen
        id="step-list"
        title="StepList and StepMark"
        note="Done = filled ink circle with a check; current = heavy ink ring; not yet = thin mid-gray ring. Every status also has words (“Done”, “You are here”, “Not yet”), shown or announced. The current step's link has aria-current=step."
        api={`<StepList items={[{ id, label, status: "done|current|todo", href?, note? }]} numbered? showStatus? size="sm|md" prefetch? aria-label? />\n<StepMark status number? size="sm|md" label? />\nSTEP_STATUS_LABEL`}
      >
        <div className={styles.row}>
          <State label="none done">
            <StepList items={steps(0)} numbered aria-label="Steps, none done" />
          </State>
          <State label="some done">
            <StepList items={steps(3)} numbered aria-label="Steps, three done" />
          </State>
          <State label="all done, sm, status hidden" ground="muted">
            <StepList items={steps(7)} numbered size="sm" showStatus={false} aria-label="Steps, all done" />
          </State>
          <State label="StepMark">
            <span className={styles.inline}>
              <StepMark status="done" />
              <StepMark status="current" number={4} />
              <StepMark status="todo" number={5} />
              <StepMark status="done" size="sm" />
              <StepMark status="current" size="sm" />
              <StepMark status="todo" size="sm" />
            </span>
          </State>
          <State label="with notes">
            <StepList
              items={[
                { id: "a", label: "Password manager", status: "done", note: "Optional. Keeps your new accounts' passwords in one place." },
                { id: "b", label: "Consent banner", status: "todo", note: "Optional. When you use analytics and have visitors in the EU or UK." },
              ]}
              aria-label="Optional extras"
            />
          </State>
        </div>
      </Specimen>

      <Specimen
        id="scroll-nav"
        title="ScrollNav"
        note="“On this page” for long pages. Phones: a one-line bar that sticks to the top once reached and opens the list over the page (Escape or a click outside closes it). From 960px: a sticky rail in the right margin, always open. The current section (aria-current=location) is ink, 600 weight, with a 2px ink bar on the track; others are mid gray. Never orange. A jump scrolls (instantly under reduced motion), adds one history entry and focuses the section heading. Fixture items; previews fix the current item."
        api={`<ScrollNav items={[{ id, label }]} label?="On this page" layout?="adaptive|bar|rail" current?={id|null} defaultOpen? />`}
      >
        <div className={styles.row}>
          <State label="rail, none current (intro in view)">
            <ScrollNav items={NAV_ITEMS} layout="rail" current={null} />
          </State>
          <State label="rail, middle current">
            <ScrollNav items={NAV_ITEMS} layout="rail" current="lib-sn-checks" />
          </State>
          <State label="rail, last current (page bottom)" ground="muted">
            <ScrollNav items={NAV_ITEMS} layout="rail" current="lib-sn-start" />
          </State>
          <State label="phone bar, closed, none current">
            <ScrollNav items={NAV_ITEMS} layout="bar" current={null} />
          </State>
          <State label="phone bar, closed, long label truncates">
            <ScrollNav items={NAV_ITEMS} layout="bar" current="lib-sn-costs" />
          </State>
          <State label="phone bar, open">
            <ScrollNav items={NAV_ITEMS} layout="bar" current="lib-sn-checks" defaultOpen />
          </State>
        </div>
      </Specimen>

      <Specimen
        id="callout"
        title="Callout"
        note="Note, tip and warning are told apart by icon and label, not color. No colored side borders. The docs' GitHub alerts render through it."
        api={`<Callout kind="note|tip|warning" title?>{…}</Callout>`}
      >
        <div className={styles.grid}>
          <Callout>
            <p>Your WordPress site stays online and unchanged while the new site is built.</p>
          </Callout>
          <Callout kind="tip">
            <p>Pick the Claude desktop app if you have not used a coding tool before.</p>
          </Callout>
          <Callout kind="warning">
            <p>Do not change the domain&apos;s DNS until the checks in step 7 pass.</p>
          </Callout>
          <Callout kind="note" title="If something goes wrong">
            <p>Run status; it says which phase stopped and what to do next.</p>
          </Callout>
        </div>
      </Specimen>

      <Specimen id="facts" title="Facts and Fact" note="Short label / value pairs, as a description list: a step's time, cost and what you need." api={`<Facts layout="row|stack"><Fact label>{value}</Fact></Facts>`}>
        <div className={styles.grid}>
          <Facts>
            <Fact label="Time">About 20 minutes</Fact>
            <Fact label="Cost">Free</Fact>
            <Fact label="You need">An email inbox you check</Fact>
          </Facts>
          <Facts layout="stack">
            <Fact label="Code">Your repository, in your GitHub account</Fact>
            <Fact label="Hosting">Your Vercel team</Fact>
          </Facts>
        </div>
      </Specimen>

      <Specimen
        id="toggletip"
        title="Toggletip"
        note="Opens on click, tap, Enter or Space; Escape, an outside tap or tabbing away closes it. Never hover-only. Glossary terms use the term variant: a dotted underline on an inline role=button span (a native button cannot wrap), so a multi-word term breaks between its words like running text; vertical padding gives it a 44px hit area without moving the line. The note variant is a button with an invisible 44px hit area."
        api={`<Toggletip trigger variant="term|note" triggerLabel? moreHref? moreLabel?>{content}</Toggletip>`}
      >
        <div className={styles.grid}>
          <p className={styles.prose}>
            Each page is compared for{" "}
            <Toggletip trigger="parity" moreHref="/glossary/#parity">
              How closely the new page matches the old one, measured page by page.
            </Toggletip>{" "}
            before anything goes live, and every old URL gets a{" "}
            <Toggletip trigger="redirect" moreHref="/glossary/#redirect">
              A rule that sends visitors and search engines from an old URL to the new one.
            </Toggletip>
            . To paste, right-click in{" "}
            <Toggletip trigger="Windows Terminal" moreHref="/glossary/#windows-terminal">
              The Windows app that holds command tabs, such as PowerShell.
            </Toggletip>
            , then press Enter.
          </p>
          <div className={styles.rowEnd}>
            <Toggletip trigger="About this count" variant="note">
              Opt-in and anonymous: only sites whose owners chose to report are counted.
            </Toggletip>
          </div>
        </div>
      </Specimen>

      <Specimen
        id="consent"
        title="ConsentBanner, CookieSettingsButton and GpcStatus"
        note="The built-in analytics choice. Opens by itself only for visitors in the EU/EEA, the UK and Switzerland (or an unknown country) with no stored choice and no Global Privacy Control signal; everyone can reopen it from Cookie settings in the footer, where it shows the current choice. A white bar fixed to the bottom edge with a mid-gray top rule: no dimming, no focus trap, never takes focus by itself (opened from Cookie settings, focus moves to it, Escape closes it and focus returns). Two equal secondary buttons, no orange. Rises 200ms from just below; none under reduced motion. After a choice the bar closes and a polite status line confirms it. While the bar is open, the page reserves its height at the bottom (scroll padding and body padding), so focus never lands behind it. In a build without analytics (dev, previews) the bar says nothing loads there. GpcStatus is a line in the footer's fine print, shown only when the browser sends Global Privacy Control, saying whether the signal was honored. Drawn in place here with the forced prop."
        api={`<ConsentBanner forced?="first-visit|on|off|gpc" />  (live: rendered by <Analytics /> in the root layout)\n<CookieSettingsButton className? />\n<GpcStatus forced?="honored|overridden" className? />  (live: in SiteFooter)`}
      >
        <div className={styles.row}>
          <State label="First visit (consent region)" wide>
            <ConsentBanner forced="first-visit" />
          </State>
          <State label="Reopened, analytics on" wide>
            <ConsentBanner forced="on" />
          </State>
          <State label="Reopened, analytics off" wide>
            <ConsentBanner forced="off" />
          </State>
          <State label="Reopened, off by Global Privacy Control" wide>
            <ConsentBanner forced="gpc" />
          </State>
          <State label="After a choice (bar closed; read aloud)" wide>
            <p>Saved: analytics is off. You can change this under Cookie settings in the footer.</p>
          </State>
          <State label="Cookie settings (footer)" ground="muted">
            <CookieSettingsButton />
          </State>
          <State label="GpcStatus: signal honored (footer)" ground="muted" wide>
            <GpcStatus forced="honored" />
          </State>
          <State label="GpcStatus: visitor turned analytics on anyway" ground="muted" wide>
            <GpcStatus forced="overridden" />
          </State>
        </div>
      </Specimen>

      <Specimen id="utilities" title="VisuallyHidden, SkipLink, SiteHeader and SiteFooter" note={'SkipLink is the first Tab stop on every page and targets <main id="main">. Docs pages with a side index add a second, “Skip to the page”, just before the index. SiteHeader (wordmark; Move my site, Run migrations, FAQ, GitHub; a Menu button below 960px) and SiteFooter (the MTRC credit, its text and logo on one shared baseline; three labeled link columns, Site from NAV, Project, Legal, side by side from 960px and stacked 44px rows on phones; then the license and trademark lines; no orange) frame this page. The wordmark home link and the footer MTRC link are 44px targets; the footer logo loads lazily.'}>
        <p>
          This sentence ends with hidden text for screen readers.<VisuallyHidden> (This part is only read aloud.)</VisuallyHidden>
        </p>
      </Specimen>

      <HomeLibrary />
      <DocsLibrary />
    </main>
  );
}
