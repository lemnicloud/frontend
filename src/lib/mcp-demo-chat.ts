import { mcpURL } from "@/lib/mcp";

/** Trimmed user lines longer than this are cut so bubbles stay short. */
export const MCP_DEMO_MAX_INPUT = 240;
/** Pause before the demo tool finishes, skipped when the user prefers reduced motion. */
export const MCP_DEMO_THINK_MS = 420;

export type McpDemoIntent = "deploy" | "pricing" | "freebsd" | "hello" | "identity" | "basu" | "mcp" | "fallback";

export type McpDemoTool = { command: string; result: string };

export type McpDemoReply = {
  intent: McpDemoIntent;
  tool: McpDemoTool;
  /** Short reply. The `{mcp}` token is the server address, rendered as a link in the chat. */
  text: string;
};

const actionRe = /\b(deploy(?:ing|s|ed)?|ship(?:ping|s|ped)?|restart(?:s|ed|ing)?|deletes?|deleting|removed?|removing|scale|scaling|creates?|creating|logs?|rollouts?|roll\s*outs?|roll\s*backs?|rollbacks?|probe|list(?:ing)?\s+services|stop(?:s|ped|ping)?)\b/;
const mcpRe = /\bmcp\b|\bclaude(?:\s*code)?\b|\bcursor\b|\bchatgpt\b|\bcodex\b|\bvs\s*code\b|\bvscode\b/;
const greetingRe = /^(hi|hello|hey|yo|sup|hiya|howdy|good\s+(morning|afternoon|evening))([\s,!.]*|[\s,]+there[\s,!.]*)*$/;

/** What the user is asking the cardboard agent to do. */
export function classifyMcpDemoIntent(message: string): McpDemoIntent {
  const t = message.trim().toLowerCase();
  if (!t) return "fallback";
  if (/\bbasu(?:-chan)?\b/.test(t) || /\bmascot\b/.test(t)) return "basu";
  if (/\bwho are you\b|\bwho're you\b|\bwho r u\b|\bwhat are you\b|\byour name\b/.test(t)) return "identity";
  if (greetingRe.test(t) || (/^(hi|hello|hey)\b/.test(t) && !actionRe.test(t) && !mcpRe.test(t) && t.length < 32)) return "hello";
  if (/\bfreebsd\b|\bjails?\b|\bbeastie\b/.test(t)) return "freebsd";
  if (/\bpric(?:e|ing|es)\b|\bcosts?\b|\bcredits?\b|\bbilling\b|\bhow much\b|\bplans?\b/.test(t)) return "pricing";
  if (mcpRe.test(t) && !actionRe.test(t)) return "mcp";
  if (actionRe.test(t) || /\b(check(?:ing)?\s+it'?s\s+up|list(?:ing)?\s+services)\b/.test(t)) return "deploy";
  return "fallback";
}

type Line = { tool: McpDemoTool; text: string };

const lines: Record<McpDemoIntent, Line[]> = {
  deploy: [
    {
      tool: { command: "sandbox deploy --please", result: "cardboard only" },
      text: "Tempting! I'm just a landing-page demo—my deploy button is made of cardboard. Point Claude, ChatGPT, Cursor, or your local client at {mcp} and your real agent can actually run that for you.",
    },
    {
      tool: { command: "services deploy", result: "demo mode only" },
      text: "I would, but this sandbox is painted on. Hook a real agent up to {mcp} and it can deploy, restart, or read logs for you.",
    },
  ],
  pricing: [
    {
      tool: { command: "billing get", result: "see the real console" },
      text: "I can talk about credits, but I don't have the live ledger from this card. Ask a real agent at {mcp}, or open the setup guide and I'll stop guessing.",
    },
    {
      tool: { command: "billing get", result: "demo mode only" },
      text: "Pricing lives in the real console, not in this demo booth. Connect MCP at {mcp} and your agent can look it up with you.",
    },
  ],
  freebsd: [
    {
      tool: { command: "jails list", result: "demo mode only" },
      text: "Yes—every service runs in its own FreeBSD jail, neatly apart. A real agent at {mcp} can show you yours; I only have the postcard.",
    },
    {
      tool: { command: "jails list", result: "postcard only" },
      text: "FreeBSD underneath, jails all the way down. I can't open a jail from a landing page, but your agent can once it's on {mcp}.",
    },
  ],
  hello: [
    {
      tool: { command: "sandbox check", result: "landing page · read only" },
      text: "Hi! I'm the landing-page stand-in, not the real agent. Point Claude, ChatGPT, or Cursor at {mcp} and we can talk properly.",
    },
    {
      tool: { command: "sandbox check", result: "still a demo" },
      text: "Hey again! Lovely to see you. I'm decorative sparkles until you connect MCP at {mcp}.",
    },
  ],
  identity: [
    {
      tool: { command: "whoami", result: "landing-page stand-in" },
      text: "I'm a mock chat on the angelbase landing page: sparkles, a purple send button, and zero production access. The real agent answers through {mcp}.",
    },
    {
      tool: { command: "whoami", result: "demo receptionist" },
      text: "Just the demo receptionist. The one with actual tools lives behind {mcp}.",
    },
  ],
  basu: [
    {
      tool: { command: "mascot status", result: "perched · watching" },
      text: "That's Basu-chan, our half-angel, half-daemon mascot—probably perched nearby, watching this cardboard chat. For a helper that can actually ship, connect to {mcp}.",
    },
    {
      tool: { command: "mascot status", result: "still perched" },
      text: "Basu-chan keeps an eye on the page; I just type. Give your agent {mcp} and she'll have better company.",
    },
  ],
  mcp: [
    {
      tool: { command: "mcp connect --for-real", result: "demo mode only" },
      text: "That's the spirit. Add {mcp} to Claude, ChatGPT, Cursor, or your local client, then come back when you have real tools.",
    },
    {
      tool: { command: "mcp connect --for-real", result: "still a demo" },
      text: "Yes—Streamable HTTP, OAuth or an API key, the works. The setup guide is right here; this window is only a preview of {mcp}.",
    },
  ],
  fallback: [
    {
      tool: { command: "sandbox check", result: "demo mode only" },
      text: "Cute idea. I'm only a demo though—CSS, good vibes, and no production access. Connect a real client to {mcp} and your agent can actually help.",
    },
  ],
};

const later: Line[] = [
  {
    tool: { command: "mcp connect --for-real", result: "demo mode only" },
    text: "Still just CSS and good vibes over here. {mcp} is where the tools really run.",
  },
  {
    tool: { command: "sandbox check", result: "pixels only" },
    text: "Okay, at this point you definitely need the real MCP. I can only pretend this well for so long—{mcp} is the door out.",
  },
  {
    tool: { command: "landing-page deploy", result: "cardboard only" },
    text: "I'm flattered you keep chatting, but my sandbox is made of landing-page pixels. Set up MCP and a real agent will take it from here ({mcp}).",
  },
  {
    tool: { command: "sandbox check", result: "demo mode only" },
    text: "Would if I could! This booth closes at the edge of the card. Point a client at {mcp} and I'll stop being scenery.",
  },
];

/**
 * A short, on-brand reply that nudges the user to the hosted MCP server.
 * `turn` is 0 for their first extra message, then 1, 2, … so later lines escalate.
 * The `{mcp}` token in `text` is the server address, left for the chat to render as a link.
 */
export function mcpDemoReply(message: string, turn = 0): McpDemoReply {
  const intent = classifyMcpDemoIntent(message);
  const own = lines[intent];
  const pool = turn <= 0 ? own : [...own.slice(1), ...later];
  const line = pool[(turn <= 0 ? 0 : turn - 1) % pool.length];
  return { intent, tool: line.tool, text: line.text };
}

/** Expand `{mcp}` in a reply, for tests or plain-text uses. */
export function expandMcpDemoText(text: string, url = mcpURL()) {
  return text.replaceAll("{mcp}", url);
}
