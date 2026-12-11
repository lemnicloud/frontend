import { useEffect, useRef, useState } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { RecordModel, UnsubscribeFunc } from "pocketbase";
import { currentUser, pb } from "@/lib/pb";

/** One realtime topic and the queries it refreshes. */
export type RealtimeRule = {
  collection: string;
  /** `*` for the collection, or a record ID. */
  topic: string;
  /** Only the fields the matcher needs; keeps source code and other large values out. */
  fields: string;
  keys: QueryKey[];
  match?: (record: RecordModel) => boolean;
  /** Coalescing window for this rule; cells are noisier than deploys. */
  debounceMs?: number;
};

const defaultDebounceMs = 250;

/**
 * Every listener the SDK holds, read from RealtimeService's private `subscriptions` map
 * (topic key -> wrapped listeners). The public API never exposes the wrapper of a rejected
 * subscribe, so diffing this set around the call is the only way to find it. Returns null
 * when the map isn't shaped as in pocketbase 0.28; the failed wrapper then stays registered
 * but inert, which is the pre-fix behaviour minus the stray refetches.
 */
function sdkListeners(): Set<unknown> | null {
  const map = (pb.realtime as unknown as { subscriptions?: unknown }).subscriptions;
  if (!map || typeof map !== "object") return null;
  const listeners = new Set<unknown>();
  for (const list of Object.values(map)) {
    if (!Array.isArray(list)) return null;
    for (const listener of list) listeners.add(listener);
  }
  return listeners;
}

/** The single listener registered since `before`, if exactly one function was added. */
function addedListener(before: Set<unknown> | null): EventListener | undefined {
  const after = before && sdkListeners();
  if (!after) return undefined;
  const added = [...after].filter((listener) => !before.has(listener));
  return added.length === 1 && typeof added[0] === "function" ? (added[0] as EventListener) : undefined;
}

/**
 * Refetches the listed queries when a subscribed record changes. PocketBase enforces the
 * collection rules per event; the matcher narrows wildcard topics to this page's namespace
 * or service. The slow query intervals remain the fallback for a dropped connection.
 *
 * A subscription becoming ready invalidates its queries (events between the initial fetch
 * and the subscription landing are not replayed), as does every reconnect. Failed
 * subscribes remove their own listener and retry with backoff instead of dying silently. The debounce is a window, not
 * a trailing reset: events inside it coalesce into one refetch at its end, so a steady
 * stream still refreshes regularly.
 */
export function useRealtimeInvalidation(rules: RealtimeRule[], enabled = true) {
  const qc = useQueryClient();
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const [userID, setUserID] = useState(() => currentUser()?.id ?? "");
  useEffect(() => pb.authStore.onChange(() => setUserID(currentUser()?.id ?? "")), []);
  const signature = rules.map((rule) => `${rule.collection}/${rule.topic}?${rule.fields}`).join("|");

  useEffect(() => {
    if (!enabled || !userID) return;
    let cancelled = false;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const retryTimers = new Set<ReturnType<typeof setTimeout>>();
    const subscriptions: Array<() => void> = [];

    const schedule = (keys: QueryKey[], delay = defaultDebounceMs) => {
      for (const key of keys) {
        const id = JSON.stringify(key);
        // Window, not trailing debounce: a pending refetch is left to fire on time.
        if (timers.has(id)) continue;
        timers.set(id, setTimeout(() => {
          timers.delete(id);
          void qc.invalidateQueries({ queryKey: key });
        }, delay));
      }
    };

    const invalidateAll = () => {
      for (const rule of rulesRef.current) schedule(rule.keys, 0);
    };

    /**
     * Subscribes and retries with backoff until the subscription lands. A rejected subscribe
     * leaves the SDK's wrapper for the callback registered, and no unsubscribe function to
     * remove it; a retry on top of it would only add a second local listener without posting
     * the topic to the server. So a failed attempt removes exactly its own wrapper first
     * (never by topic alone: that drops every component's listeners for the topic). That
     * changes the submitted topic set, so the retry posts the topic again. (If another
     * component's listener holds the same topic key the set doesn't change; the next set
     * change, reconnect or the fallback poll covers that.)
     */
    const track = (
      label: string,
      topic: string,
      start: (active: () => boolean) => Promise<UnsubscribeFunc>,
      onReady: () => void,
      attempt = 0,
    ) => {
      let failed = false;
      const before = sdkListeners();
      const pending = start(() => !cancelled && !failed);
      // subscribe() registers its wrapper synchronously, before its first await.
      const own = addedListener(before);
      pending.then((off) => {
        if (cancelled) {
          void off();
          return;
        }
        subscriptions.push(off);
        onReady();
      }).catch(async (error) => {
        failed = true;
        if (import.meta.env.DEV) console.warn(`Realtime subscription failed for ${label}; retrying`, error);
        if (own) await pb.realtime.unsubscribeByTopicAndListener(topic, own).catch(() => undefined);
        if (cancelled) return;
        const timer = setTimeout(() => {
          retryTimers.delete(timer);
          track(label, topic, start, onReady, attempt + 1);
        }, Math.min(30_000, 1000 * 2 ** attempt));
        retryTimers.add(timer);
      });
    };

    // Reconnects resubmit subscriptions server-side but never replay missed events.
    track("PB_CONNECT", "PB_CONNECT", (active) => pb.realtime.subscribe("PB_CONNECT", () => {
      if (active()) invalidateAll();
    }), () => undefined);

    rulesRef.current.forEach((rule, index) => {
      if (!rule.topic) return;
      const label = `${rule.collection}/${rule.topic}`;
      track(label, label, (active) => pb.collection(rule.collection).subscribe(rule.topic, (event) => {
        if (!active()) return;
        // Read the current rule: a namespace or service change can update the matcher and
        // keys without changing the topic, so the subscription is reused.
        const current = rulesRef.current[index];
        const record = (event as { record?: RecordModel } | undefined)?.record;
        if (!current || !record) return;
        if (current.match && !current.match(record)) return;
        schedule(current.keys, current.debounceMs);
      }, { query: { fields: rule.fields } }), () => {
        // Events before the subscription landed are lost; refetch once now that it is live.
        const current = rulesRef.current[index];
        if (current) schedule(current.keys, 0);
      });
    });

    return () => {
      cancelled = true;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      for (const timer of retryTimers) clearTimeout(timer);
      retryTimers.clear();
      for (const off of subscriptions) void off();
    };
  }, [enabled, userID, signature, qc]);
}
