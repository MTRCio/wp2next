import type { Metadata } from "next";
import { Checks } from "@/components/home/Checks";
import { CommonQuestions } from "@/components/home/CommonQuestions";
import { Costs } from "@/components/home/Costs";
import { HomeSection } from "@/components/home/HomeSection";
import { HomeSteps, type HomeStep } from "@/components/home/HomeSteps";
import { Intro } from "@/components/home/Intro";
import { HOME_LINKS } from "@/components/home/links";
import { MadeBy } from "@/components/home/MadeBy";
import { Ownership } from "@/components/home/Ownership";
import { StartingPoints } from "@/components/home/StartingPoints";
import { Container } from "@/components/layout/Container";
import { Link } from "@/components/ui/Link";
import { ScrollNav, type ScrollNavItem } from "@/components/ui/ScrollNav";
import { moveSteps } from "@/lib/docs";
import { homeMetadata } from "@/lib/seo";
import { MTRC_URL } from "@/lib/site";
import styles from "./page.module.css";

export const metadata: Metadata = homeMetadata;

// One line per step, from the "What you do" column of the table in docs/start/README.md.
const STEP_NOTES: Record<number, string> = {
  1: "Install the Claude desktop app (recommended) or another AI tool, and get a plan.",
  2: "Install the basic tools, then wp2next.",
  3: "GitHub, Vercel, Sanity and Resend, in your name.",
  4: "Get a copy of your site running in Local on your computer.",
  5: "Answer about 15 questions to save your defaults.",
  6: "Answer questions about your site, then approve each part of the rebuild.",
  7: "Final checks, then point your domain at the new site.",
};

// The bands after the intro, in order. One list drives the headings and the "On this page" labels, so they can't drift apart.
const SECTIONS = [
  { id: "what-happens", label: "What happens" },
  { id: "checks", label: "How you know nothing was lost" },
  { id: "ownership", label: "What you'll own" },
  { id: "costs", label: "What it costs and how long it takes" },
  { id: "who-made-it", label: "Who made it" },
  { id: "questions", label: "Common questions" },
  { id: "start", label: "Where to start" },
] as const satisfies readonly ScrollNavItem[];

type SectionId = (typeof SECTIONS)[number]["id"];
const section = (id: SectionId) => ({ id, title: SECTIONS.find((s) => s.id === id)?.label ?? id });

export default function Home() {
  const steps: HomeStep[] = moveSteps().required.map((p) => ({
    route: p.route,
    title: p.shortTitle,
    note: (p.stepNumber !== undefined && STEP_NOTES[p.stepNumber]) || p.description,
  }));

  return (
    <main id="main" className={styles.main}>
      <Intro />

      <Container width="page">
        <div className={styles.layout}>
          <ScrollNav items={[...SECTIONS]} className={styles.nav} />

          <div className={styles.bands}>
            <HomeSection
              {...section("what-happens")}
              tone="muted"
              answer="Seven steps: you do the first four, and from step 5 the AI tool does the rebuild, stopping for your approval at every checkpoint."
              lede={<p>Every step has a page of its own. You do steps 1 to 4; from step 5 the AI tool asks the questions.</p>}
            >
              <HomeSteps steps={steps} />
              <p className={styles.after}>
                <Link href={HOME_LINKS.ownerOverview}>Read the overview</Link> before you begin, or start with step 1.
              </p>
            </HomeSection>

            <HomeSection
              {...section("checks")}
              wide
              answer="Each check writes a report into your project, and anything it can't confirm stays open for you to decide."
              lede={<p>You can read what each check compared and what it found.</p>}
            >
              <Checks />
            </HomeSection>

            <HomeSection
              {...section("ownership")}
              tone="muted"
              answer="Everything is set up in accounts that belong to you."
              lede={<p>There is no platform to rent and no fee for wp2next itself.</p>}
            >
              <Ownership />
            </HomeSection>

            <HomeSection
              {...section("costs")}
              answer={
                <>
                  wp2next is free. A typical small business site costs about <strong>$40 a month while you build</strong>, and <strong>$20 a month afterwards</strong>{" "}
                  if you stop the AI plan.
                </>
              }
              lede={<p>The services your new site runs on are not all free: a business site needs at least two paid plans, the AI tool and Vercel Pro. A $20 AI plan is enough for upkeep; for the rebuild itself we recommend a plan around $100 a month.</p>}
            >
              <Costs />
            </HomeSection>

            <HomeSection
              {...section("who-made-it")}
              tone="muted"
              answer={
                <>
                  wp2next was built for bulk migrations of about 45 WordPress sites. It is now an open-source project by{" "}
                  <Link href={MTRC_URL} external>
                    MTRC
                  </Link>
                  .
                </>
              }
              lede={<p>It is free under the MIT License. No client sites or details from that work are shown here.</p>}
            >
              <MadeBy />
            </HomeSection>

            <HomeSection {...section("questions")}>
              <CommonQuestions />
            </HomeSection>

            <HomeSection {...section("start")} rule>
              <StartingPoints idPrefix="closing" width="measure" />
            </HomeSection>
          </div>
        </div>
      </Container>
    </main>
  );
}
