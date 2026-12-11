import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider, useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NightSky } from "@/components/night-sky";
import { markRailLink, setupRailToggle } from "@/lib/rail";
import "@/styles/theme.css";
import "@/styles/legal.css";

// The privacy and terms pages are static HTML on the landing page's layout. This entry only
// enhances them: the theme toggle (the same one as the landing page's), the rail's star field,
// the rail's collapse and its scroll spy. With JavaScript off, every
// word is still on the page.
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <Button variant="ghost" size="icon" aria-label={dark ? "Use light mode" : "Use dark mode"} onClick={() => setTheme(dark ? "light" : "dark")}>
      <Sun className="dark:hidden" />
      <Moon className="hidden dark:block" />
    </Button>
  );
}

const themeToggle = document.getElementById("theme-toggle");
if (themeToggle) {
  ReactDOM.createRoot(themeToggle).render(
    <React.StrictMode>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <ThemeToggle />
      </ThemeProvider>
    </React.StrictMode>,
  );
}

const railSky = document.getElementById("rail-sky");
if (railSky) {
  ReactDOM.createRoot(railSky).render(
    <React.StrictMode>
      <NightSky />
    </React.StrictMode>,
  );
}

setupRailToggle();

// Scroll spy: mark the rail link of the section being read.
const links = [...document.querySelectorAll<HTMLAnchorElement>("#rail-contents a[href^='#']")];
const byId = new Map(links.map((a) => [a.hash.slice(1), a]));
const headings = [...document.querySelectorAll<HTMLHeadingElement>(".legal h2[id]")].filter((h) => byId.has(h.id));
function spy() {
  const line = Math.min(window.innerHeight * 0.3, 260);
  let current: HTMLHeadingElement | undefined;
  for (const h of headings) {
    if (h.getBoundingClientRect().top - line <= 0) current = h;
    else break;
  }
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (atEnd) current = headings[headings.length - 1];
  markRailLink(links, current && byId.get(current.id));
}
if (headings.length) {
  let queued = false;
  window.addEventListener("scroll", () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; spy(); });
  }, { passive: true });
  spy();
}
