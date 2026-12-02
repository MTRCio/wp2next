import type { ReactNode } from "react";
import styles from "./Icon.module.css";

// Authored on a 24-unit grid, one stroke weight (1.75), round caps and joins, no fills.
// github: the Feather "github" outline (MIT), redrawn at this weight.
const PATHS = {
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="12" rx="1.5" />
      <path d="M15.5 8.5V5A1.5 1.5 0 0 0 14 3.5H6A1.5 1.5 0 0 0 4.5 5V14A1.5 1.5 0 0 0 6 15.5H8.5" />
    </>
  ),
  check: <path d="M5 12.5 9.5 17 19 7.5" />,
  external: <path d="M13.5 4.5H19.5V10.5M19.5 4.5 11 13M17 13.5V18A1.5 1.5 0 0 1 15.5 19.5H6A1.5 1.5 0 0 1 4.5 18V8.5A1.5 1.5 0 0 1 6 7H10.5" />,
  // Chevrons, not arrows, for every "go there" affordance (MTRC: chevrons over arrows). One shape,
  // turned: the down chevron opens a list, right goes forward, left goes back.
  chevron: <path d="M6 9.5 12 15.5 18 9.5" />,
  "chevron-right": <path d="M9.5 6 15.5 12 9.5 18" />,
  "chevron-left": <path d="M14.5 6 8.5 12 14.5 18" />,
  menu: <path d="M4 7H20M4 12H20M4 17H20" />,
  close: <path d="M6 6 18 18M18 6 6 18" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11V16.5M12 7.75V8" />
    </>
  ),
  tip: (
    <>
      <path d="M9 17.5H15M10 20.5H14" />
      <path d="M8.5 14.5A6 6 0 1 1 15.5 14.5C15 15 14.75 15.75 14.75 16.5V17.5H9.25V16.5C9.25 15.75 9 15 8.5 14.5Z" />
    </>
  ),
  warning: (
    <>
      <path d="M10.7 4.25 3.2 17.5A1.5 1.5 0 0 0 4.5 19.75H19.5A1.5 1.5 0 0 0 20.8 17.5L13.3 4.25A1.5 1.5 0 0 0 10.7 4.25Z" />
      <path d="M12 9.5V13.5M12 16.5V16.75" />
    </>
  ),
  github: (
    <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

export type IconProps = {
  name: IconName;
  /** Accessible name. Without it the icon is decorative (aria-hidden). */
  label?: string;
  className?: string;
};

/** Sized from the parent's font-size (1em). Color is currentColor. */
export function Icon({ name, label, className }: IconProps) {
  return (
    <svg
      className={className ? `${styles.icon} ${className}` : styles.icon}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {PATHS[name]}
    </svg>
  );
}
