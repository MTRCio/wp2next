// Front-page link targets. The docs routes render docs/**/*.md (start/, guides/, reference/, faq);
// anchors follow the headings in those files (github-slugger).

export const HOME_LINKS = {
  ownerStart: "/start/1-pick-your-ai-tool/",
  ownerOverview: "/start/",
  quickStart: "/guides/quick-start/",
  goLive: "/start/7-go-live/",
  handoff: "/guides/handoff/",
  costs: "/start/#what-it-costs",
  time: "/start/#how-long-it-takes",
  accounts: "/guides/accounts-and-plans/",
  parity: "/guides/concepts/#the-parity-gate",
  seoParity: "/guides/seo/#before-launch-the-parity-check",
  seoAudit: "/guides/seo/#after-launch-the-audit",
  formsTest: "/guides/forms-and-crm/#testing",
  compliance: "/guides/compliance/#what-it-checks",
  lighthouse: "/guides/concepts/#phases-and-checkpoints",
  counting: "/guides/handoff/#counting-the-finished-migration",
  faq: "/faq/",
} as const;

/** The install command the freelancer and agency row copies (any tool that supports Agent Skills). */
export const INSTALL_COMMAND = "npx skills add MTRCio/wp2next -g";
