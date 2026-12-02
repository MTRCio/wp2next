import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { HOME_LINKS } from "./links";
import styles from "./Costs.module.css";

// From the cost table and "How long it takes" in docs/start/README.md (checked 2026-12).
// Change both together. Items are the plain term ("Hosting"); the service leads the note ("Vercel Pro. ...").
const COSTS = [
  { item: "wp2next", cost: "$0", services: [], note: "Open source, MIT License" },
  { item: "AI tool", cost: "Usually $20/month", services: ["Claude", "ChatGPT"], note: "Claude Pro or ChatGPT Plus is enough for upkeep. For the migration itself we recommend a plan around $100/month (Claude Max, or ChatGPT Pro for Codex): a $20 plan often runs out of usage on the rebuild" },
  { item: "Hosting", cost: "$20/month", services: ["Vercel"], note: "Vercel Pro. The free plan is for personal, non-commercial sites only" },
  { item: "Content editing", cost: "Usually $0", services: ["Sanity"], note: "Sanity Free fits most small sites" },
  { item: "Form emails", cost: "Usually $0", services: ["Resend"], note: "Resend Free covers 100 emails a day. Not needed if your form submissions already go to another service, such as HubSpot or a form tool you use" },
  { item: "Code storage and site copy", cost: "$0", services: ["GitHub", "Local"], note: "GitHub Free stores the code, and Local runs a copy of your WordPress site on your computer" },
  { item: "Domain name", cost: "No change", services: [], note: "You keep your domain and pay your registrar as today" },
] as const;

const TIMES = [
  { label: "Steps 1 to 4, setup", value: "About 2 to 4 hours if you start with nothing installed, mostly downloads and creating accounts" },
  { label: "Steps 5 to 7, the rebuild", value: "Depends on your site's size and how it was built. There are no measured timings yet, so we don't give a figure" },
  { label: "Waiting at launch", value: "New DNS records usually show everywhere within minutes to hours, up to 48 hours if your DNS provider changes" },
] as const;

/** The note with the first mention of each service in bold, as on /start/ ("**Vercel** Pro. ..."). */
function Note({ text, services }: { text: string; services: readonly string[] }) {
  if (services.length === 0) return <>{text}</>;
  const parts = text.split(new RegExp(`\\b(${services.join("|")})\\b`));
  const seen = new Set<string>();
  return (
    <>
      {parts.map((part, i) => {
        if (services.includes(part) && !seen.has(part)) {
          seen.add(part);
          return (
            <strong key={i} className={styles.service}>
              {part}
            </strong>
          );
        }
        return part;
      })}
    </>
  );
}

/**
 * "What it costs and how long it takes": dated prices and rough setup times, with links to the full tables.
 * The monthly totals are the section's answer, in the home page's HomeSection (src/app/page.tsx).
 */
export function Costs() {
  return (
    <div className={styles.costs}>
      <section className={styles.block} aria-labelledby="costs-money">
        <Heading level={3} size="5" id="costs-money">
          Typical monthly costs
        </Heading>
        <table className={styles.table}>
          <caption className={styles.caption}>
            Prices <time dateTime="2026-12">checked December 2026</time>. They change, so follow the links in the full table before you pay.
          </caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Typical cost</th>
            </tr>
          </thead>
          <tbody>
            {COSTS.map((c) => (
              <tr key={c.item}>
                <th scope="row" className={styles.item}>
                  {c.item}
                  <span className={styles.note}>
                    <Note text={c.note} services={c.services} />
                  </span>
                </th>
                <td className={styles.cost}>
                  <span className={styles.costLabel} aria-hidden="true">
                    Typical cost:{" "}
                  </span>
                  {c.cost}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.sum}>Optional extras can add to that.</p>
        <Link href={HOME_LINKS.costs} variant="chevron" className={styles.link}>
          Full cost table with sources
        </Link>
      </section>

      <section className={styles.block} aria-labelledby="costs-time">
        <Heading level={3} size="5" id="costs-time">
          Approximate times
        </Heading>
        <p className={styles.intro}>A guide, not a promise. You can stop at any checkpoint and carry on later.</p>
        <dl className={styles.times}>
          {TIMES.map((t) => (
            <div key={t.label} className={styles.time}>
              <dt className={styles.timeLabel}>{t.label}</dt>
              <dd className={styles.timeValue}>{t.value}</dd>
            </div>
          ))}
        </dl>
        <Link href={HOME_LINKS.time} variant="chevron" className={styles.link}>
          How long it takes
        </Link>
      </section>
    </div>
  );
}
