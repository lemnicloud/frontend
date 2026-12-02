import { describe, expect, test } from "bun:test";
import { classifyMcpDemoIntent, expandMcpDemoText, mcpDemoReply } from "./mcp-demo-chat";

describe("classifyMcpDemoIntent", () => {
  test("reads deploy-like requests, including the demo's own opening line", () => {
    expect(classifyMcpDemoIntent("Deploy hello and check it's up.")).toBe("deploy");
    expect(classifyMcpDemoIntent("restart the api")).toBe("deploy");
    expect(classifyMcpDemoIntent("delete that service")).toBe("deploy");
    expect(classifyMcpDemoIntent("scale web to 3")).toBe("deploy");
    expect(classifyMcpDemoIntent("create a postgres")).toBe("deploy");
    expect(classifyMcpDemoIntent("check the logs")).toBe("deploy");
    expect(classifyMcpDemoIntent("list services")).toBe("deploy");
    expect(classifyMcpDemoIntent("ship it")).toBe("deploy");
  });

  test("picks out greetings, identity, Basu-chan, pricing, FreeBSD, and MCP", () => {
    expect(classifyMcpDemoIntent("hi")).toBe("hello");
    expect(classifyMcpDemoIntent("Hello!")).toBe("hello");
    expect(classifyMcpDemoIntent("hey there")).toBe("hello");
    expect(classifyMcpDemoIntent("who are you?")).toBe("identity");
    expect(classifyMcpDemoIntent("what's Basu-chan?")).toBe("basu");
    expect(classifyMcpDemoIntent("tell me about Basu")).toBe("basu");
    expect(classifyMcpDemoIntent("how much does it cost?")).toBe("pricing");
    expect(classifyMcpDemoIntent("what's the pricing")).toBe("pricing");
    expect(classifyMcpDemoIntent("does this run on FreeBSD?")).toBe("freebsd");
    expect(classifyMcpDemoIntent("how do I set up MCP?")).toBe("mcp");
    expect(classifyMcpDemoIntent("connect Claude")).toBe("mcp");
  });

  test("does not treat a greeting that also asks to deploy as a hello", () => {
    expect(classifyMcpDemoIntent("hello, deploy my service")).toBe("deploy");
  });

  test("falls back when nothing particular matches", () => {
    expect(classifyMcpDemoIntent("what's the weather in Jakarta?")).toBe("fallback");
    expect(classifyMcpDemoIntent("")).toBe("fallback");
  });
});

describe("mcpDemoReply", () => {
  test("keeps first replies short, on-brand, and pointed at the MCP server", () => {
    const deploy = mcpDemoReply("deploy hello", 0);
    expect(deploy.intent).toBe("deploy");
    expect(deploy.text).toContain("{mcp}");
    expect(deploy.text.toLowerCase()).toContain("cardboard");
    expect(deploy.tool.command).toContain("deploy");
    expect(deploy.text.split(/(?<=[.!?])\s+(?=[A-Z])/).length).toBeLessThanOrEqual(3);

    const hi = mcpDemoReply("hi", 0);
    expect(hi.intent).toBe("hello");
    expect(hi.text).toContain("{mcp}");
    expect(expandMcpDemoText(hi.text, "https://angelbase.ai.id/mcp")).toContain("https://angelbase.ai.id/mcp");

    const basu = mcpDemoReply("who is Basu-chan?", 0);
    expect(basu.intent).toBe("basu");
    expect(basu.text).toContain("Basu-chan");
    expect(basu.tool.command).toContain("mascot");
  });

  test("escalates later turns so the chat does not repeat itself", () => {
    const first = mcpDemoReply("list services", 0).text;
    const second = mcpDemoReply("and check the logs", 1).text;
    const third = mcpDemoReply("ship it again", 2).text;
    expect(second).not.toBe(first);
    expect(third).not.toBe(first);
    expect(third).not.toBe(second);
    expect(second + third).toMatch(/CSS and good vibes|definitely need the real MCP/);
    // Cycling eventually wraps, but neighbouring turns stay distinct.
    const seen = new Set<string>();
    for (let turn = 0; turn < 5; turn++) seen.add(mcpDemoReply("please deploy", turn).text);
    expect(seen.size).toBe(5);
  });

  test("expands the MCP address for plain-text uses", () => {
    expect(expandMcpDemoText("Try {mcp} today.", "https://angelbase.ai.id/mcp")).toBe("Try https://angelbase.ai.id/mcp today.");
  });
});
