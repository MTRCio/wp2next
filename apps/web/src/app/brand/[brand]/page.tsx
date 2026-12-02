import { notFound } from "next/navigation";
import styles from "@/components/brand/Guide.module.css";
import { StepMark } from "@/components/ui/StepList";
import { getBrand } from "@/lib/brand";

const STATUS = { proposed: "Proposed", approved: "Approved", released: "Released" } as const;
const ITEM_STATUS = { open: "Open", approved: "Approved", declined: "Declined", withdrawn: "Withdrawn" } as const;

export default async function Overview({ params }: PageProps<"/brand/[brand]">) {
  const b = getBrand((await params).brand);
  if (!b) notFound();
  const signOff = b.signOff ?? [];
  const open = signOff.filter((s) => s.status === "open");
  return (
    <>
      <h1 className={styles.title}>{b.name}</h1>
      <p className={styles.edition} data-status={b.edition.status}>
        Edition {b.edition.version}, {b.edition.date}: {STATUS[b.edition.status]}. Sign-off: {signOff.length - open.length} of {signOff.length} closed.
      </p>
      <p>
        One sans (Public Sans) for everything you read, a monospace (Source Code Pro) only for commands, white and light gray grounds, ink text, mid gray for
        secondary text. MTRC orange marks the single main action in a view and nothing else; its label is ink (5.40:1).
      </p>
      <p className={styles.lede}>
        The identity values for the wp2next site. The source is <code>packages/brand/brands/{b.slug}.json</code>; the site tokens repeat its inks as{" "}
        <code>--color-{b.tokenPrefix}-*</code>.
      </p>
      {signOff.length > 0 && (
        <section aria-labelledby="before-release" className={styles.section}>
          <h2 id="before-release">Before release</h2>
          <ul className={styles.checklist}>
            {signOff.map((s) => (
              <li key={s.item}>
                <StepMark status={s.status === "open" ? "todo" : "done"} size="sm" label="" />
                <span>
                  {s.item}
                  {s.detail ? `: ${s.detail}` : ""}
                  <span className={styles.status}>{ITEM_STATUS[s.status]}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
