"use client";

import { useProgress } from "@/components/docs/progress";
import { StepList, type StepItem } from "@/components/ui/StepList";

export type HomeStep = { route: string; title: string; note: string };

/**
 * The seven Move my site steps as a short linked list. Steps the reader ticked on the step pages
 * (remembered in this browser) show as done, and the first open one as "You are here". With
 * nothing ticked, every step is "Not yet" and the status words stay hidden (still announced).
 */
export function HomeSteps({ steps }: { steps: HomeStep[] }) {
  const { done } = useProgress();
  const anyDone = steps.some((s) => done.has(s.route));
  const current = anyDone ? steps.find((s) => !done.has(s.route))?.route : undefined;
  const items: StepItem[] = steps.map((s) => ({
    id: s.route,
    label: s.title,
    href: s.route,
    note: s.note,
    status: done.has(s.route) ? "done" : s.route === current ? "current" : "todo",
  }));
  return <StepList items={items} numbered showStatus={anyDone} aria-label="The seven steps" />;
}
