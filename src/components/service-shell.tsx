import { useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { ClientResponseError } from "pocketbase";
import { RotateCcw, Terminal as TerminalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pb } from "@/lib/pb";

/** A terminal on one starting or running cell, opened only after an explicit Connect click. */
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
      lineHeight: 1.25,
      cursorBlink: true,
      cursorStyle: "bar",
      cursorWidth: 2,
      theme: SHELL_THEME,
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
        ws.onopen = () => {
          sendSize();
        };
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
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--shell-bg)] [--shell-bg:#13101c]">
      {/* The padding sits on the frame: the fit addon sizes the terminal to fill its host. */}
      <div className="relative min-h-0 flex-1 p-3 pr-1">
        <div ref={host} className="h-full overflow-hidden" />
        {(attempt === 0 || closed) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[var(--shell-bg)]/85 p-6 text-center backdrop-blur-[2px]">
            <p className="text-sm text-[#e9e4f5]">{closed || "Connect to open a shell on a starting or running cell."}</p>
            <Button type="button" onClick={() => setAttempt((n) => n + 1)}>
              {attempt === 0 ? <TerminalIcon /> : <RotateCcw />} {attempt === 0 ? "Connect" : "Reconnect"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Night-sky palette: violet-black ground, turquoise and lilac accents, softened ANSI colours. */
const SHELL_THEME = {
  background: "#13101c",
  foreground: "#e9e4f5",
  cursor: "#5fe0cf",
  cursorAccent: "#13101c",
  selectionBackground: "#7c6af766",
  selectionInactiveBackground: "#7c6af744",
  scrollbarSliderBackground: "#ffffff14",
  scrollbarSliderHoverBackground: "#ffffff24",
  scrollbarSliderActiveBackground: "#ffffff30",
  black: "#2a2440",
  red: "#ff7a93",
  green: "#7fdcae",
  yellow: "#f2cf87",
  blue: "#8ea6ff",
  magenta: "#c39cff",
  cyan: "#5fe0cf",
  white: "#d9d3ea",
  brightBlack: "#6e6690",
  brightRed: "#ff9db0",
  brightGreen: "#a3ecc8",
  brightYellow: "#f8e0a8",
  brightBlue: "#b2c2ff",
  brightMagenta: "#d9bfff",
  brightCyan: "#92eee2",
  brightWhite: "#ffffff",
};

function shellError(data: string) {
  try {
    const msg = JSON.parse(data) as { error?: string };
    return msg.error || "";
  } catch {
    return "";
  }
}
