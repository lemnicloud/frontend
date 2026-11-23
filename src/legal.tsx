import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider, useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import "@/styles/theme.css";
import "@/styles/legal.css";

// The privacy and terms pages are static HTML. This entry only enhances them: the theme
// toggle (the same one as the landing page's), scroll spy for the contents, and the reveal
// motion. With JavaScript off, every word is still on the page.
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

// Scroll spy: mark the contents link of the section being read.
const links = new Map<string, HTMLAnchorElement>();
document.querySelectorAll<HTMLAnchorElement>(".legal-toc ol a[href^='#']").forEach((a) => links.set(a.hash.slice(1), a));
const headings = [...document.querySelectorAll<HTMLHeadingElement>(".legal h2[id]")].filter((h) => links.has(h.id));
function spy() {
  const line = Math.min(window.innerHeight * 0.3, 260);
  let current = headings[0];
  for (const h of headings) {
    if (h.getBoundingClientRect().top - line <= 0) current = h;
    else break;
  }
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (atEnd) current = headings[headings.length - 1];
  links.forEach((a, id) => {
    const active = id === current?.id;
    a.classList.toggle("is-active", active);
    if (active) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  });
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

// Reveal cards as they scroll in, unless the reader prefers less motion.
const reveal = document.querySelectorAll<HTMLElement>("[data-reveal]");
if (reveal.length && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.documentElement.classList.add("legal-motion");
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target as HTMLElement;
      const siblings = el.parentElement ? [...el.parentElement.children] : [el];
      el.style.transitionDelay = `${Math.min(siblings.indexOf(el), 5) * 70}ms`;
      el.classList.add("is-visible");
      // Drop the stagger once it has played, so hover feedback stays immediate.
      window.setTimeout(() => { el.style.transitionDelay = ""; }, 900);
      observer.unobserve(el);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  reveal.forEach((el) => observer.observe(el));
}
