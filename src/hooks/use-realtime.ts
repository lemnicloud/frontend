import { useEffect, useRef, useState } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { RecordModel } from "pocketbase";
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
 * Refetches the listed queries when a subscribed record changes. PocketBase enforces the
 * collection rules per event; the matcher narrows wildcard topics to this page's namespace
 * or service. The slow query intervals remain the fallback for a dropped connection.
 *
 * A subscription becoming ready invalidates its queries (events between the initial fetch
 * and the subscription landing are not replayed), as does every reconnect. Failed
 * subscribes retry with backoff instead of dying silently. The debounce is a window, not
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

    // Reconnects resubmit subscriptions server-side but never replay missed events.
    let offConnect: (() => void) | undefined;
    void pb.realtime.subscribe("PB_CONNECT", () => {
      if (!cancelled) invalidateAll();
    }).then((off) => {
      if (cancelled) void off();
      else offConnect = off;
    }).catch(() => { /* the 60 s fallback polls cover a dead realtime channel */ });

    const subscribeRule = (rule: RealtimeRule, index: number, attempt: number) => {
      void pb.collection(rule.collection).subscribe(rule.topic, (event) => {
        // Read the current rule: a namespace or service change can update the matcher and
        // keys without changing the topic, so the subscription is reused.
        const current = rulesRef.current[index];
        const record = (event as { record?: RecordModel } | undefined)?.record;
        if (!current || !record) return;
        if (current.match && !current.match(record)) return;
        schedule(current.keys, current.debounceMs);
      }, { query: { fields: rule.fields } }).then((off) => {
        if (cancelled) {
          void off();
          return;
        }
        subscriptions.push(off);
        // Events before the subscription landed are lost; refetch once now that it is live.
        const current = rulesRef.current[index];
        if (current) schedule(current.keys, 0);
      }).catch((error) => {
        if (import.meta.env.DEV) console.warn(`Realtime subscription failed for ${rule.collection}/${rule.topic}; retrying`, error);
        if (cancelled) return;
        // The SDK registers the listener before connecting, so a rejected subscribe can
        // leave an orphaned listener behind. Drop this topic's listeners before retrying;
        // other components on the same topic resubscribe on their next mount.
        void pb.collection(rule.collection).unsubscribe(rule.topic).catch(() => undefined).then(() => {
          if (cancelled) return;
          const timer = setTimeout(() => {
            retryTimers.delete(timer);
            subscribeRule(rule, index, attempt + 1);
          }, Math.min(30_000, 1000 * 2 ** attempt));
          retryTimers.add(timer);
        });
      });
    };

    rulesRef.current.forEach((rule, index) => {
      if (!rule.topic) return;
      subscribeRule(rule, index, 0);
    });

    return () => {
      cancelled = true;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      for (const timer of retryTimers) clearTimeout(timer);
      retryTimers.clear();
      for (const off of subscriptions) void off();
      offConnect?.();
    };
  }, [enabled, userID, signature, qc]);
}
