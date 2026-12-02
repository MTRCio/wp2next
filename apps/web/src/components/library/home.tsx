// Front-page pieces for the /components/ library, each shown with fixture data before it goes
// into src/app/page.tsx.

import { Specimen, State } from "@/app/components/Specimen";
import { Checks } from "@/components/home/Checks";
import { CommonQuestions } from "@/components/home/CommonQuestions";
import { Costs } from "@/components/home/Costs";
import { ExampleReport } from "@/components/home/ExampleReport";
import { HomeSection } from "@/components/home/HomeSection";
import { HomeSteps, type HomeStep } from "@/components/home/HomeSteps";
import { Intro } from "@/components/home/Intro";
import { MadeBy } from "@/components/home/MadeBy";
import { MigrationCount } from "@/components/home/MigrationCount";
import { Ownership } from "@/components/home/Ownership";
import { StartingPoints } from "@/components/home/StartingPoints";
import { EXAMPLE_SUMMARY } from "@/components/home/sample";
import type { CountState } from "@/components/home/useCount";
import styles from "./HomeLibrary.module.css";

const COUNT_STATES: [string, CountState][] = [
  ["loading", { status: "loading" }],
  ["zero", { status: "ok", total: 0 }],
  ["ok (fixture: 12)", { status: "ok", total: 12 }],
  ["API down, last count this browser saw (fixture)", { status: "stale", total: 12, at: "2026-11-30T09:00:00Z" }],
  ["API down, nothing known (renders nothing)", { status: "unavailable" }],
];

const FIXTURE_STEPS: HomeStep[] = [
  { route: "/start/1-pick-your-ai-tool/", title: "Pick your AI tool", note: "Install the Claude desktop app (recommended) or another AI tool, and get a plan." },
  { route: "/start/2-install-wp2next/", title: "Install wp2next", note: "Install the basic tools, then wp2next." },
  { route: "/start/3-create-accounts/", title: "Create accounts", note: "GitHub, Vercel, Sanity and Resend, in your name." },
];

/** Rendered by src/app/components/page.tsx. */
export function HomeLibrary() {
  return (
    <>
      <Specimen
        id="home-intro"
        title="Intro (home, first view)"
        note="One sentence on what wp2next does, then “Is this for me?” with the two starting points. Holds the page's one orange button."
        api="<Intro />"
      >
        <Intro />
      </Specimen>

      <Specimen
        id="home-starting-points"
        title="StartingPoints (home)"
        note="Two rows: site owners get the orange Start (step 1); freelancers and agencies get the install command and a quiet Quick start link. Shown in the first view and again at the close, where the first Start is off-screen."
        api={`<StartingPoints idPrefix level?={2|3} width?={"page"|"measure"} />`}
      >
        <StartingPoints idPrefix="lib-sp" />
      </Specimen>

      <Specimen
        id="home-section"
        title="HomeSection (home)"
        note="One front-page band: the question as the heading, the answer in one 21px sentence (40ch), muted supporting lines, then the detail. Bands alternate white and light gray, painted edge to edge; a top rule only where two white bands meet. The heading takes focus when the ScrollNav jumps to it."
        api={`<HomeSection id title answer? lede? tone?="plain|muted" rule?>{…}</HomeSection>`}
      >
        <div className={styles.frame}>
          <HomeSection
            id="lib-home-section"
            title="A question as the heading"
            answer="The answer in one sentence, with the key figure in it."
            lede={<p>Supporting lines in mid gray: the condition, the source, the detail.</p>}
            tone="muted"
          />
          <HomeSection id="lib-home-section-plain" title="A question as the heading" answer="Plain ground, answer and supporting line." lede={<p>Supporting line.</p>} />
          <HomeSection id="lib-home-section-rule" title="Heading only, with a top rule" rule lede={<p>No answer: a short intro stays ink, as before.</p>} />
        </div>
      </Specimen>

      <Specimen
        id="home-steps"
        title="HomeSteps (home)"
        note="The seven steps as a linked StepList. Steps ticked on the step pages (this browser) show as done and the first open one as “You are here”; with nothing ticked, the status words stay hidden. Fixture: three steps."
        api={`<HomeSteps steps={{ route, title, note }[]} />`}
      >
        <HomeSteps steps={FIXTURE_STEPS} />
      </Specimen>

      <Specimen id="home-checks" title="Checks (home)" note="The checks in plain words, each linked to the doc behind it, then one example summary." api="<Checks />">
        <Checks />
      </Specimen>

      <Specimen
        id="home-example-report"
        title="ExampleReport (home)"
        note="A small check summary on the light gray ground, always labeled “Example”. Rows stack on phones; a table from 960px."
        api={`<ExampleReport rows={ExampleRow[]} caption />`}
      >
        <ExampleReport rows={EXAMPLE_SUMMARY.slice(3)} caption="Fixture: two rows, one passed and one waiting for an answer." />
      </Specimen>

      <Specimen id="home-ownership" title="Ownership (home)" note="What the owner keeps: every account and the handoff file." api="<Ownership />">
        <Ownership />
      </Specimen>

      <Specimen
        id="home-costs"
        title="Costs (home)"
        note="Dated monthly costs and rough times, from docs/start/README.md (checked 2026-12). Links to the full table with sources."
        api="<Costs />"
      >
        <Costs />
      </Specimen>

      <Specimen
        id="home-count"
        title="MigrationCount (home)"
        note="Reads GET /api/count/ once per page view. Loading shows a quiet line; zero says “No migrations reported yet”; unavailable with nothing known renders nothing. Fixture states, then the live one."
        api={`<MigrationCount state?={CountState} />`}
      >
        <div className={styles.states}>
          {COUNT_STATES.map(([label, state]) => (
            <State key={label} label={label}>
              <MigrationCount state={state} />
            </State>
          ))}
          <State label="live (/api/count/)">
            <MigrationCount />
          </State>
        </div>
      </Specimen>

      <Specimen id="home-made-by" title="MadeBy (home)" note="The detail under “Who made it”: the count and the code. The not-named note is in the section’s support line. The origin sentence is the section’s answer, set in HomeSection on the home page." api={`<MadeBy countState?={CountState} />`}>
        <MadeBy countState={{ status: "ok", total: 0 }} />
      </Specimen>

      <Specimen id="home-questions" title="CommonQuestions (home)" note="Five short answers from docs/faq.md, each linked to the full answer." api="<CommonQuestions />">
        <CommonQuestions />
      </Specimen>
    </>
  );
}
