import { Heading } from "@/components/ui/Heading";
import { Link } from "@/components/ui/Link";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden";
import { HOME_LINKS } from "./links";
import styles from "./CommonQuestions.module.css";

// Short versions of answers in docs/faq.md; each links to the full answer (heading anchors).
const QUESTIONS = [
  {
    q: "Do I need to know how to code?",
    a: "No. You answer the AI tool's questions and now and then paste a command it gives you. The AI tool writes the code; you decide, review and approve.",
    anchor: "do-i-need-to-know-how-to-code",
  },
  {
    q: "Will my Google rankings drop?",
    a: "wp2next keeps your URLs, redirects any page that changes, and compares every page's search details before launch. It can't promise rankings, because search engines decide those.",
    anchor: "will-my-google-rankings-drop",
  },
  {
    q: "Can I still edit my content?",
    a: "Yes. Your content goes into Sanity, and you edit it in Sanity Studio, a website you sign in to instead of the WordPress admin.",
    anchor: "can-i-still-edit-my-content",
  },
  {
    q: "What happens to my WordPress site, email and domain?",
    a: "Your live WordPress site is only read, never changed, and keeps running until the domain is switched at launch. Email records are left alone, and the domain stays yours.",
    anchor: "what-happens-to-my-wordpress-site-email-and-domain",
  },
  {
    q: "What isn't supported?",
    a: "Online shops (WooCommerce), membership sites and online courses aren't covered yet. Sites built with page builders such as Elementor or Divi have starter notes only, so expect more checking.",
    anchor: "what-isnt-supported",
  },
] as const;

/** "Common questions": the top five from the FAQ, short, each linked to its full answer. */
export function CommonQuestions() {
  return (
    <div className={styles.questions}>
      <ul className={styles.list}>
        {QUESTIONS.map((x) => (
          <li key={x.anchor} className={styles.item}>
            <Heading level={3} size="4">
              {x.q}
            </Heading>
            <p className={styles.a}>{x.a}</p>
            <Link href={`${HOME_LINKS.faq}#${x.anchor}`} standalone className={styles.more}>
              Full answer<VisuallyHidden>: {x.q}</VisuallyHidden>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={HOME_LINKS.faq} variant="chevron" className={styles.all}>
        All questions
      </Link>
    </div>
  );
}
