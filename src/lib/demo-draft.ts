// What a visitor deployed from the landing page's demo (docs/landing-demo.md). The landing page
// and the console are on the same site, so the draft goes from one to the other in the visitor's
// own browser: nothing is sent to the backend until they create the service. It's kept in
// sessionStorage, so it belongs to the tab and goes when the tab is closed.
// This file is part of the landing bundle, so it imports nothing from the console. The router
// import is for types only and leaves no code behind.
import type {} from "@tanstack/react-router";

export interface DemoDraft {
  runtime: string;
  source_filename: string;
  source_code: string;
  build_script: string;
  entrypoint: string;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    demoDraft?: DemoDraft;
  }
}

const storageKey = "angelbase.demo-draft";

/** Keeps the draft for the console. False when the browser won't store it. */
export function saveDemoDraft(draft: DemoDraft): boolean {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** This tab's draft, or null when there is none. */
export function readDemoDraft(): DemoDraft | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    const valid = typeof d?.runtime === "string" && d.runtime && typeof d.source_filename === "string" && d.source_filename && typeof d.source_code === "string" && typeof d.entrypoint === "string" && d.entrypoint;
    if (valid) return { runtime: d.runtime, source_filename: d.source_filename, source_code: d.source_code, build_script: typeof d.build_script === "string" ? d.build_script : "", entrypoint: d.entrypoint };
  } catch {
    // Unreadable: drop it below.
  }
  forgetDemoDraft();
  return null;
}

export function forgetDemoDraft() {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // Nothing to forget.
  }
}

/** Reads the draft and forgets it, so it fills in one form only. */
export function takeDemoDraft(): DemoDraft | null {
  const draft = readDemoDraft();
  if (draft) forgetDemoDraft();
  return draft;
}

/** The first of demo, demo-2, demo-3, … that isn't taken. */
export function demoServiceName(taken: Iterable<string>) {
  const names = new Set(taken);
  if (!names.has("demo")) return "demo";
  for (let i = 2; ; i++) if (!names.has(`demo-${i}`)) return `demo-${i}`;
}
