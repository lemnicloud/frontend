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
    const subscriptions: Array<() => void> = [];

    const schedule = (keys: QueryKey[], delay = defaultDebounceMs) => {
      for (const key of keys) {
        const id = JSON.stringify(key);
        const pending = timers.get(id);
        if (pending) clearTimeout(pending);
        timers.set(id, setTimeout(() => {
          timers.delete(id);
          void qc.invalidateQueries({ queryKey: key });
        }, delay));
      }
    };

    rulesRef.current.forEach((rule, index) => {
      if (!rule.topic) return;
      void pb.collection(rule.collection).subscribe(rule.topic, (event) => {
        // Read the current rule: a namespace or service change can update the matcher and
        // keys without changing the topic, so the subscription is reused.
        const current = rulesRef.current[index];
        const record = (event as { record?: RecordModel } | undefined)?.record;
        if (!current || !record) return;
        if (current.match && !current.match(record)) return;
        schedule(current.keys, current.debounceMs);
      }, { query: { fields: rule.fields } }).then((off) => {
        if (cancelled) void off();
        else subscriptions.push(off);
      }).catch((error) => {
        if (!cancelled && import.meta.env.DEV) console.warn(`Realtime subscription failed for ${rule.collection}/${rule.topic}`, error);
      });
    });

    return () => {
      cancelled = true;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      for (const off of subscriptions) void off();
    };
  }, [enabled, userID, signature, qc]);
}
