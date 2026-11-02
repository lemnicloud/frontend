import { useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { ClientResponseError } from "pocketbase";
import { Button } from "@/components/ui/button";
import { pb } from "@/lib/pb";

/** A terminal on one running cell. The service's variables are in the environment. */
export function ServiceShell({ serviceId }: { serviceId: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    setClosed(false);
    const selection = withAlpha("--primary", "rgba(88, 28, 180, 0.45)", 0.45);
    const term = new Terminal({
      fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
      fontSize: 13,
      cursorBlink: true,
      theme: {
        background: pageColor("--background", "#111"),
        foreground: pageColor("--foreground", "#eee"),
        cursor: pageColor("--foreground", "#eee"),
        selectionBackground: selection,
        selectionInactiveBackground: selection,
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    fit.fit();
    term.focus();

    let gone = false;
    let socket: WebSocket | undefined;
    const sendSize = (cols = term.cols, rows = term.rows) => {
      if (socket?.readyState === WebSocket.OPEN && cols > 0 && rows > 0) {
        socket.send(JSON.stringify({ cols, rows }));
      }
    };
    const ro = new ResizeObserver(() => fit.fit());
    ro.observe(el);
    term.onResize(({ cols, rows }) => sendSize(cols, rows));
    term.onData((data) => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(new TextEncoder().encode(data));
    });

    let finished = false;
    const finish = (message: string) => {
      if (gone || finished) return;
      finished = true;
      term.options.disableStdin = true;
      term.options.cursorBlink = false;
      term.write(`\r\n${message}`);
      setClosed(true);
    };

    (async () => {
      try {
        const opened = await pb.send<{ ticket: string }>(`/api/services/${serviceId}/shell`, { method: "POST" });
        if (gone) return;
        const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/shells/${opened.ticket}`);
        socket = ws;
        ws.binaryType = "arraybuffer";
        ws.onopen = () => sendSize();
        ws.onmessage = (ev) => {
          if (typeof ev.data === "string") {
            const error = shellError(ev.data);
            term.write(error ? `\r\n${error}` : ev.data);
            return;
          }
          term.write(new Uint8Array(ev.data as ArrayBuffer));
        };
        ws.onerror = () => finish("The shell closed.");
        ws.onclose = () => finish("The shell closed.");
      } catch (err) {
        finish(err instanceof ClientResponseError ? err.message : "The shell didn't open.");
      }
    })();

    return () => {
      gone = true;
      ro.disconnect();
      socket?.close();
      term.dispose();
    };
  }, [serviceId, attempt]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          A shell in this service's working directory. Its variables are in the environment.
        </p>
        {closed && (
          <Button type="button" variant="outline" size="sm" onClick={() => setAttempt((n) => n + 1)}>
            Open again
          </Button>
        )}
      </div>
      <div ref={host} className="h-[max(24rem,calc(100dvh-20rem))] overflow-hidden border bg-background p-2" />
    </div>
  );
}

function pageColor(name: string, fallback: string) {
  const el = document.createElement("span");
  el.style.color = `var(${name})`;
  document.body.appendChild(el);
  const color = getComputedStyle(el).color;
  el.remove();
  return color || fallback;
}

function withAlpha(name: string, fallback: string, alpha: number) {
  const parts = pageColor(name, fallback).match(/\d+(?:\.\d+)?/g);
  if (!parts || parts.length < 3) return fallback;
  return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`;
}

function shellError(data: string) {
  try {
    const msg = JSON.parse(data) as { error?: string };
    return msg.error || "";
  } catch {
    return "";
  }
}
