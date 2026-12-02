import { Fact, Facts } from "@/components/ui/Facts";
import { Link } from "@/components/ui/Link";
import { HOME_LINKS } from "./links";
import styles from "./Ownership.module.css";

const ITEMS = [
  { label: "Code", value: "A repository in your own GitHub account or organization" },
  { label: "Hosting", value: "Your own Vercel team" },
  { label: "Content editing", value: "Your own Sanity project, edited in Sanity Studio" },
  { label: "Form emails", value: "Your own Resend account, sending from your domain" },
  { label: "Domain", value: "Stays with your current registrar" },
  { label: "Handoff notes", value: "HANDOFF.md in your repository: what you own, where everything lives, how to edit content and how to undo a release" },
] as const;

/** "What you'll own": every account and file, each one in the owner's name. */
export function Ownership() {
  return (
    <div className={styles.ownership}>
      <Facts layout="stack" className={styles.facts}>
        {ITEMS.map((i) => (
          <Fact key={i.label} label={i.label}>
            {i.value}
          </Fact>
        ))}
      </Facts>
      <p className={styles.more}>
        Building it for a client? <Link href={HOME_LINKS.handoff}>Handing a site over</Link> explains how the accounts end up in their name.
      </p>
    </div>
  );
}
