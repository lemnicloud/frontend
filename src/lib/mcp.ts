/** The hosted MCP server's address. It lives on the site's own origin; local dev servers show the public one. */
export function mcpURL() {
  if (typeof window === "undefined") return "https://angelbase.ai.id/mcp";
  const { origin, hostname } = window.location;
  return hostname === "localhost" || hostname === "127.0.0.1" ? "https://angelbase.ai.id/mcp" : `${origin}/mcp`;
}
