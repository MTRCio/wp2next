// SAMPLE data for the front page: a made-up site with made-up figures, shown only to explain how a
// check summary reads. Everything that renders it labels it "Example".

export type ExampleRow = {
  check: string;
  result: string;
  /** passed: the check confirmed it. open: the check could not confirm it, so it waits for the owner. */
  status: "passed" | "open";
};

export const EXAMPLE_SUMMARY: ExampleRow[] = [
  { check: "Pages compared with the original", result: "38 of 38 match", status: "passed" },
  { check: "Old links visited on the new site", result: "112 of 112 work, 27 of them through one redirect", status: "passed" },
  { check: "Search details compared", result: "No blockers; 1 change you approved", status: "passed" },
  { check: "Test messages sent through forms", result: "3 of 3 arrived", status: "passed" },
  { check: "Tracking tags", result: "1 tag is not named in the privacy policy", status: "open" },
];
