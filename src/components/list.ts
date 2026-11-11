// One look for the console's lists (Services, Storage, Activity): a bordered frame, and a
// muted bar of column names above the rows. Lists set their own columns and padding; the bar
// uses px-5, so rows line up when they use px-5 too.

/** The list's outer frame. */
export const listFrame = "console-panel min-w-0 border bg-card";

/** The column-name bar. Hidden from screen readers where rows label themselves. */
export const listHeader = "border-b bg-muted/30 px-5 py-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground";
