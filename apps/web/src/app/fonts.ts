import { Public_Sans, Source_Code_Pro } from "next/font/google";

// Both are SIL OFL 1.1 (packages/brand/brands/wp2next.json → type). next/font self-hosts them.
// The CSS variables feed --font-sans / --font-mono in src/styles/tokens.css.

/** Every heading and all reading text. Variable weight; the site uses 400, 600 and 700. The only preloaded font. */
export const publicSans = Public_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-public-sans-face",
});

/**
 * Commands and code only. Not preloaded: code sits below the fold on most pages, so the file
 * loads when a command first renders instead of competing with Public Sans for the first paint.
 */
export const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-source-code-pro-face",
});
