import { Section } from "@/components/layout/Section";
import { Heading } from "@/components/ui/Heading";
import { StartingPoints } from "./StartingPoints";
import styles from "./Intro.module.css";

/** The first view: one sentence on what wp2next does, then "Is this for me?" with the two ways in. */
export function Intro() {
  return (
    <Section aria-labelledby="intro-title" className={styles.intro}>
      <div className={styles.body}>
        <Heading level={1} size="display" id="intro-title" className={styles.statement}>
          wp2next rebuilds your WordPress site as a fast, modern site you own, and checks every page against the original.
        </Heading>

        <section className={styles.fit} aria-labelledby="fit-title">
          <Heading level={2} size="2" id="fit-title">
            Is this for me?
          </Heading>
          <StartingPoints idPrefix="intro" groupLabelId="fit-title" />
        </section>
      </div>
    </Section>
  );
}
