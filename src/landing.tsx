import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "next-themes";
import "@/styles/theme.css";
import { LandingLead, LandingRest, reveal } from "@/pages/Landing";

const options = { attribute: "class", defaultTheme: "system", enableSystem: true, disableTransitionOnChange: true } as const;

const before = document.getElementById("landing-before");
if (before) {
  ReactDOM.createRoot(before).render(
    <React.StrictMode>
      <ThemeProvider {...options}>
        <LandingLead />
      </ThemeProvider>
    </React.StrictMode>,
  );
}

const after = document.getElementById("landing-after");
if (after) {
  ReactDOM.createRoot(after).render(
    <React.StrictMode>
      <ThemeProvider {...options}>
        <LandingRest />
      </ThemeProvider>
    </React.StrictMode>,
  );
}

// The sizes block is server-rendered HTML, so its headings and cards are marked here.
document.querySelectorAll("#sizes h2, #sizes h2 + p").forEach((el) => reveal(el));
document.querySelectorAll("#sizes .grid > div").forEach((el, i) => reveal(el, (i % 4) * 70));
