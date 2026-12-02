import type { Root } from "hast";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import type { ComponentProps, ReactNode } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/components/ui/Link";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { Callout, type CalloutKind } from "./Callout";
import { CodeBlock } from "./CodeBlock";
import { DocFact, DocFacts, GlossaryMeta, GlossaryMetaLine, Unconfirmed } from "./DocParts";
import { DocCell, DocCellBody, DocCellTitle, DocCellValue, DocRow, DocTable, type DocTableKind } from "./DocTable";
import { GlossaryTerm } from "./GlossaryTerm";
import { OsPanel, OsTabs, ToolPanel, ToolTabs } from "./ToolTabs";
import styles from "./DocBody.module.css";

// The custom elements the docs pipeline (src/lib/markdown/pipeline.ts) emits, mapped to components.
// Plain Markdown elements (p, h2, ul, blockquote, inline code…) are styled by DocBody.module.css.

type P = { children?: ReactNode } & Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
/** "id:Label|id:Label" (data-tools / data-oses) → tabs. */
const tabList = (v: unknown) =>
  str(v)
    .split("|")
    .filter(Boolean)
    .map((t) => {
      const i = t.indexOf(":");
      return { id: t.slice(0, i), label: t.slice(i + 1) };
    });

/** A rows table cell's part (pipeline.ts rowTables). */
const part = (p: P) => {
  const v = str(p["data-part"]);
  return v === "title" || v === "value" ? v : undefined;
};

function Anchor({ href, children, ...rest }: ComponentProps<"a">) {
  const target = href ?? "";
  if ("data-heading-link" in rest) {
    return (
      <a href={target} className={styles.headingLink}>
        {children}
      </a>
    );
  }
  if (/^https?:\/\//.test(target)) {
    // A bare address shows only its host (pipeline.ts); the path stays in the
    // accessible name, so a screen reader still hears where it goes ("code.claude.com, docs, desktop linux").
    const where = str((rest as Record<string, unknown>)["data-where"]);
    return (
      <Link href={target} external title={where ? target.replace(/^https?:\/\//, "") : undefined}>
        {children}
        {where && <VisuallyHidden>, {where}</VisuallyHidden>}
      </Link>
    );
  }
  return <Link href={target}>{children}</Link>;
}

const COMPONENTS = {
  a: Anchor,
  table: (p: P) => (
    <DocTable kind={(str(p["data-kind"]) || "default") as DocTableKind} caption={str(p["data-label"]) || undefined} stack={"data-stack" in p} rows={p["data-layout"] === "rows"}>
      {p.children}
    </DocTable>
  ),
  thead: (p: P) => <thead role={str(p.role) || undefined}>{p.children}</thead>,
  tbody: (p: P) => <tbody role={str(p.role) || undefined}>{p.children}</tbody>,
  tr: (p: P) => (
    <DocRow step={str(p["data-step"]) || undefined} stepHead={"data-step-head" in p} role={str(p.role) || undefined}>
      {p.children}
    </DocRow>
  ),
  th: (p: P) => (
    <DocCell as="th" scope={str(p.scope) || "col"} role={str(p.role) || undefined} part={part(p)} data-align={str(p["data-align"]) || undefined}>
      {p.children}
    </DocCell>
  ),
  td: (p: P) => (
    <DocCell as="td" role={str(p.role) || undefined} label={str(p["data-label"]) || undefined} lead={"data-lead" in p} part={part(p)} data-align={str(p["data-align"]) || undefined}>
      {p.children}
    </DocCell>
  ),
  "doc-cell-title": (p: P) => <DocCellTitle>{p.children}</DocCellTitle>,
  "doc-cell-body": (p: P) => <DocCellBody>{p.children}</DocCellBody>,
  "doc-cell-value": (p: P) => <DocCellValue>{p.children}</DocCellValue>,
  "doc-sr": (p: P) => <VisuallyHidden>{p.children}</VisuallyHidden>,
  "doc-unverified": (p: P) => <Unconfirmed paren={"data-paren" in p} />,
  "doc-code": (p: P) => <CodeBlock value={str(p["data-value"])} lang={str(p["data-lang"])} />,
  "doc-callout": (p: P) => <Callout kind={(str(p["data-kind"]) || "note") as CalloutKind}>{p.children}</Callout>,
  "doc-term": (p: P) => (
    <GlossaryTerm slug={str(p["data-slug"])} term={str(p["data-term"])} tip={str(p["data-tip"])} tail={str(p["data-tail"])}>
      {p.children}
    </GlossaryTerm>
  ),
  "doc-tools": (p: P) => <ToolTabs tabs={tabList(p["data-tools"])}>{p.children}</ToolTabs>,
  "doc-tool-panel": (p: P) => <ToolPanel tool={str(p["data-tool"])}>{p.children}</ToolPanel>,
  "doc-os": (p: P) => <OsTabs tabs={tabList(p["data-oses"])}>{p.children}</OsTabs>,
  "doc-os-panel": (p: P) => <OsPanel os={str(p["data-os"])}>{p.children}</OsPanel>,
  "doc-details": (p: P) => (
    <details className={styles.details}>
      <summary className={styles.summary}>
        <Icon name="chevron" className={styles.summaryIcon} />
        <span>{str(p["data-summary"])}</span>
      </summary>
      <div className={styles.detailsBody}>{p.children}</div>
    </details>
  ),
  "doc-facts": (p: P) => <DocFacts long={"data-long" in p}>{p.children}</DocFacts>,
  "doc-fact": (p: P) => <DocFact label={str(p["data-label"])}>{p.children}</DocFact>,
  "doc-gloss-meta": (p: P) => <GlossaryMeta>{p.children}</GlossaryMeta>,
  "doc-gloss-line": (p: P) => <GlossaryMetaLine label={str(p["data-label"])}>{p.children}</GlossaryMetaLine>,
} as unknown as Partial<Components>;

export type DocBodyProps = {
  hast: Root;
  /** calm: Move my site (roomier). dense: Run migrations and reference. */
  density?: "calm" | "dense";
  /** intro: a step page's opening (larger first paragraph). glossary: one entry per H2. */
  part?: "main" | "intro" | "glossary";
};

/** A rendered doc page body. */
export function DocBody({ hast, density = "calm", part = "main" }: DocBodyProps) {
  return (
    <div className={styles.body} data-density={density} data-part={part}>
      {toJsxRuntime(hast, { Fragment, jsx, jsxs, components: COMPONENTS, tableCellAlignToStyle: false })}
    </div>
  );
}
