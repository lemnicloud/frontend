import { useEffect, useRef } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { ClientResponseError } from "pocketbase";
import { pb } from "@/lib/pb";

/** A terminal on one running cell. The service's variables are in the environment. */
export function ServiceShell({ serviceId }: { serviceId: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const term = new Terminal({
      fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
      fontSize: 13,
      cursorBlink: true,
      theme: { background: pageColor("--background", "#111"), foreground: pageColor("--foreground", "#eee"), cursor: pageColor("--foreground", "#eee") },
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
      } catch (err) {
        if (!gone) term.write(`\r\n${err instanceof ClientResponseError ? err.message : "The shell didn't open."}`);
      }
    })();

    return () => {
      gone = true;
      ro.disconnect();
      socket?.close();
      term.dispose();
    };
  }, [serviceId]);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        A shell in this service's working directory. Its variables are in the environment.
      </p>
      <div ref={host} className="h-96 overflow-hidden border bg-background p-2" />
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

function shellError(data: string) {
  try {
    const msg = JSON.parse(data) as { error?: string };
    return msg.error || "";
  } catch {
    return "";
  }
}
