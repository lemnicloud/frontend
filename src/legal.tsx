import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider, useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import "@/styles/theme.css";
import "@/styles/legal.css";

// The privacy and terms pages are static HTML. This entry only adds the stylesheet and the
// theme toggle, the same one as the landing page's, without loading the landing page itself.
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
