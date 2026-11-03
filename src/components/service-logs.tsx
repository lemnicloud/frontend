import { FormEvent, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { pb, type ServiceLog } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type LogRange = "15m" | "1h" | "6h" | "24h";
type LiveState = "off" | "connecting" | "connected" | "retrying" | "unavailable";

function mergeLogs(current: ServiceLog[], incoming: ServiceLog[], replace = false) {
  const logs = replace ? [] : [...current];
  const positions = new Map(logs.map((entry, index) => [entry.id, index]));
  for (const entry of incoming) {
    const position = positions.get(entry.id);
    if (position === undefined) {
      positions.set(entry.id, logs.length);
      logs.push(entry);
    } else {
      logs[position] = entry;
    }
  }
  logs.sort((a, b) => a.time.localeCompare(b.time));
  return logs.slice(-1000);
}

function parseSSE(buffer: string, onLog: (log: ServiceLog) => void) {
  let boundary: number;
  while ((boundary = buffer.indexOf("\n\n")) >= 0) {
    const event = buffer.slice(0, boundary);
    buffer = buffer.slice(boundary + 2);
    const data = event
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (data) {
      try {
        onLog(JSON.parse(data) as ServiceLog);
      } catch {
        // A malformed upstream event doesn't end an otherwise healthy live stream.
      }
    }
  }
  return buffer;
}

export function ServiceLogs({ serviceId }: { serviceId: string }) {
  const [range, setRange] = useState<LogRange>("15m");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [live, setLive] = useState(false);
  const [liveState, setLiveState] = useState<LiveState>("off");
  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  const history = useQuery({
    queryKey: ["service-logs", serviceId, range, search],
    queryFn: () => pb.send<{ items: ServiceLog[] }>(`/api/services/${serviceId}/logs?range=${range}&limit=500&q=${encodeURIComponent(search)}`, {}),
    retry: false,
  });

  useEffect(() => {
    if (history.data) setLogs((current) => mergeLogs(current, history.data.items, true));
  }, [history.data]);

  useEffect(() => {
    if (follow.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [logs]);

  useEffect(() => {
    if (!live) {
      setLiveState("off");
      return;
    }
    const controller = new AbortController();
    let stopped = false;
    let retry = 1000;

    const connect = async () => {
      while (!stopped) {
        setLiveState(retry === 1000 ? "connecting" : "retrying");
        try {
          const response = await fetch(`/api/services/${serviceId}/logs/tail?q=${encodeURIComponent(search)}`, {
            headers: { Authorization: pb.authStore.token },
            cache: "no-store",
            signal: controller.signal,
          });
          if (!response.ok || !response.body) {
            if (response.status === 404 || response.status === 503) {
              setLiveState("unavailable");
              return;
            }
            throw new Error(`Live logs returned ${response.status}`);
          }
          setLiveState("connected");
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (!stopped) {
            const { done, value } = await reader.read();
            if (done) break;
            // The stream opens before the backend reaches VictoriaLogs, so only data proves it up.
            retry = 1000;
            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
            buffer = parseSSE(buffer, (entry) => setLogs((current) => mergeLogs(current, [entry])));
          }
          if (stopped) return;
        } catch (error) {
          if (stopped || (error instanceof DOMException && error.name === "AbortError")) return;
        }
        setLiveState("retrying");
        await new Promise((resolve) => window.setTimeout(resolve, retry + Math.random() * retry * 0.5));
        retry = Math.min(retry * 2, 30_000);
      }
    };
    void connect();
    return () => {
      stopped = true;
      controller.abort();
    };
  }, [live, search, serviceId]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSearch(draft);
  };
  const unavailable = history.isError;

  return (
    <div className="flex flex-col border bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <form className="flex min-w-64 flex-1 gap-2" onSubmit={submit}>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9 font-mono" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={256} placeholder="Search log messages" spellCheck={false} />
          </div>
          <Button type="submit" variant="outline">Search</Button>
        </form>
        <Select value={range} onValueChange={(value) => setRange(value as LogRange)}>
          <SelectTrigger className="w-28" aria-label="Log range"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="15m">Last 15m</SelectItem>
            <SelectItem value="1h">Last hour</SelectItem>
            <SelectItem value="6h">Last 6h</SelectItem>
            <SelectItem value="24h">Last 24h</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" aria-label="Refresh logs" onClick={() => history.refetch()} disabled={history.isFetching}>
          <RefreshCw className={cn(history.isFetching && "animate-spin")} />
        </Button>
        <div className="flex items-center gap-2 pl-1">
          <Switch id="live-logs" checked={live} onCheckedChange={setLive} />
          <Label htmlFor="live-logs">Live</Label>
        </div>
      </div>
      <div className="flex min-h-9 items-center border-b px-3 text-xs text-muted-foreground">
        {history.isLoading && <><Loader2 className="mr-2 size-3 animate-spin" />Loading history…</>}
        {!history.isLoading && liveState === "connecting" && "Connecting to live logs…"}
        {!history.isLoading && liveState === "connected" && <span className="text-emerald-600 dark:text-emerald-400">Live · connected</span>}
        {!history.isLoading && liveState === "retrying" && "Live connection lost · retrying…"}
        {!history.isLoading && liveState === "unavailable" && "Live logs are unavailable."}
        {!history.isLoading && liveState === "off" && !unavailable && `${logs.length} ${logs.length === 1 ? "entry" : "entries"}`}
        {!history.isLoading && unavailable && "Logs are unavailable. Try refreshing in a moment."}
      </div>
      <div
        ref={viewport}
        onScroll={(event) => {
          const element = event.currentTarget;
          follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 32;
        }}
        className="h-[calc(100vh-21rem)] min-h-[26rem] overflow-auto bg-muted/20 font-mono text-xs"
      >
        {!history.isLoading && !unavailable && logs.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-muted-foreground">No log entries in this range.</div>
        ) : (
          <div className="min-w-[48rem] divide-y divide-border/60">
            {logs.map((entry) => (
              <div key={entry.id} className="grid grid-cols-[11rem_4.5rem_minmax(0,1fr)] gap-3 px-3 py-1.5 hover:bg-muted/50">
                <time className="text-muted-foreground" dateTime={entry.time}>{entry.time ? new Date(entry.time).toLocaleString() : "—"}</time>
                <span className={cn(
                  "uppercase",
                  entry.level === "error" || entry.level === "crit" || entry.level === "alert" || entry.level === "emerg" ? "text-destructive" :
                    entry.level === "warning" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
                )}>{entry.level || "info"}</span>
                <span className="whitespace-pre-wrap break-words">{entry.message}{entry.truncated && <span className="ml-2 text-amber-600 dark:text-amber-400">[truncated]</span>}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
