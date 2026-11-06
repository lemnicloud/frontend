import { useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { ClientResponseError } from "pocketbase";
import { RotateCcw, Terminal as TerminalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pb } from "@/lib/pb";

/** A terminal on one running cell, opened only after an explicit Connect click. */
export function ServiceShell({ serviceId }: { serviceId: string }) {
  // A different service always starts disconnected, even if this component is reused.
  return <ShellSession key={serviceId} serviceId={serviceId} />;
}

function ShellSession({ serviceId }: { serviceId: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [closed, setClosed] = useState("");

  useEffect(() => {
    if (attempt === 0) return;
    const el = host.current;
    if (!el) return;
    setClosed("");
    const term = new Terminal({
      fontFamily: '"Geist Mono", ui-monospace, monospace',
      fontSize: 13,
      cursorBlink: true,
      theme: {
        background: "#141414",
        foreground: "#f2f2f2",
        cursor: "#f2f2f2",
        selectionBackground: "#7c6af7aa",
        selectionInactiveBackground: "#7c6af7aa",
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
    let lastError = "";
    const finish = (message: string) => {
      if (gone || finished) return;
      finished = true;
      term.options.disableStdin = true;
      term.options.cursorBlink = false;
      setClosed(lastError || message);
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
            if (error) lastError = error;
            else term.write(ev.data);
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
    // The padding sits on the frame: the fit addon sizes the terminal to fill its host.
    <div className="pixel-corners relative h-[max(24rem,calc(100dvh-20rem))] border bg-[#141414] p-3">
      <div ref={host} className="h-full overflow-hidden" />
      {(attempt === 0 || closed) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#141414]/85 p-6 text-center backdrop-blur-[2px]">
          <p className="text-sm text-[#f2f2f2]">{closed || "Connect to open a shell on a running cell."}</p>
          <Button type="button" onClick={() => setAttempt((n) => n + 1)}>
            {attempt === 0 ? <TerminalIcon /> : <RotateCcw />} {attempt === 0 ? "Connect" : "Reconnect"}
          </Button>
        </div>
      )}
    </div>
  );
}

function shellError(data: string) {
  try {
    const msg = JSON.parse(data) as { error?: string };
    return msg.error || "";
  } catch {
    return "";
  }
}
