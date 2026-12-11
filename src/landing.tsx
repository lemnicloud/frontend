import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "next-themes";
import "@/styles/theme.css";
import { saveDemoDraft } from "@/lib/demo-draft";
import { DemoPerch, HeroHosts, LandingClose, LandingLead, LandingRest, ThemeToggle, VolumeSlider, reveal, readLandingX1Tier } from "@/pages/Landing";
import { HeavenGate } from "@/components/heaven-gate";
import { HeavenSky } from "@/components/heaven-sky";
import { NightSky } from "@/components/night-sky";


// The demo editor is its own chunk, asked for before anything else here renders. Until it
// arrives, the server-rendered textarea is the editor. Narrow screens hide the demo, so they
// load it only if the window grows wide enough to show it.
if (document.getElementById("demo-code")) {
  const wide = window.matchMedia("(min-width: 1024px)");
  const loadEditor = () => {
    if (wide.matches) void import("@/landing-editor").then((m) => m.mountDemoEditor());
  };
  loadEditor();
  wide.addEventListener("change", loadEditor);
}

// Deploy keeps the demo in this browser and opens the console, which fills in the new-service
// form once the visitor is signed in. The backend sends the runtime, file name and start command
// on the form; the editor keeps the code textarea up to date.
const demo = document.getElementById("demo");
if (demo instanceof HTMLFormElement) {
  demo.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = document.getElementById("demo-code");
    const build = document.getElementById("demo-build");
    saveDemoDraft({
      runtime: demo.dataset.runtime ?? "",
      source_filename: demo.dataset.filename ?? "",
      source_code: code instanceof HTMLTextAreaElement ? code.value : "",
      build_script: build instanceof HTMLTextAreaElement ? build.value.trim() : "",
      entrypoint: demo.dataset.entrypoint ?? "",
    });
    window.location.assign(demo.action);
  });
}

// The mascot perches on the demo window (it's shown on wide screens only, and so is she).
if (demo) {
  const perch = document.createElement("div");
  demo.append(perch);
  ReactDOM.createRoot(perch).render(
    <React.StrictMode>
      <DemoPerch form={demo} />
    </React.StrictMode>,
  );
}

const options = { attribute: "class", defaultTheme: "system", enableSystem: true, disableTransitionOnChange: true } as const;

// The backend replaces <!-- angel-domain --> before the page is served.
// Left unfilled, as on the Vite server, the sample uses this domain.
const sampleDomain = "angelbase.ipv64.net";

function sampleHost(raw: string | undefined) {
  if (!raw) return "";
  if (raw.includes("<!-- angel-domain -->")) return raw.replace("<!-- angel-domain -->", `.${sampleDomain}`);
  return raw;
}

// The rail is the console sidebar on wide screens, star field included.
const railSky = document.getElementById("rail-sky");
if (railSky) {
  ReactDOM.createRoot(railSky).render(
    <React.StrictMode>
      <NightSky />
    </React.StrictMode>,
  );
}

// The rail's contents follow the reader, like the console sidebar's active item. The React
// sections mount a moment later, so look them up after.
window.setTimeout(() => {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.landing-header nav a[href^="#"]')];
  if (!links.length) return;
  const byId = new Map(links.map((a) => [a.getAttribute("href")!.slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const a of links) {
        const active = a === byId.get(e.target.id);
        a.classList.toggle("rail-active", active);
        if (active) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    }
  }, { rootMargin: "-30% 0px -60% 0px" });
  byId.forEach((_, id) => {
    const s = document.getElementById(id);
    if (s) spy.observe(s);
  });
}, 600);

// Home is a collapsible category over the page's sections, as in the docs sidebar: on wide
// screens, clicking it (the page you're on) folds the list away or opens it again. Narrow
// screens have no list, so there Home is a plain link.
const railToggle = document.querySelector<HTMLAnchorElement>("[data-rail-toggle]");
if (railToggle) {
  const wide = window.matchMedia("(min-width: 1024px)");
  const item = railToggle.closest("li")!;
  const syncRail = () => {
    if (wide.matches) {
      railToggle.setAttribute("aria-controls", "rail-contents");
      railToggle.setAttribute("aria-expanded", String(!item.classList.contains("rail-collapsed")));
    } else {
      railToggle.removeAttribute("aria-controls");
      railToggle.removeAttribute("aria-expanded");
    }
  };
  syncRail();
  wide.addEventListener("change", syncRail);
  railToggle.addEventListener("click", (e) => {
    if (!wide.matches) return;
    e.preventDefault();
    item.classList.toggle("rail-collapsed");
    syncRail();
  });
}

const themeToggle = document.getElementById("theme-toggle");
if (themeToggle) {
  ReactDOM.createRoot(themeToggle).render(
    <React.StrictMode>
      <ThemeProvider {...options}>
        <ThemeToggle />
      </ThemeProvider>
    </React.StrictMode>,
  );
}

const sky = document.getElementById("hero-sky");
if (sky) {
  ReactDOM.createRoot(sky).render(
    <React.StrictMode>
      <HeavenSky />
    </React.StrictMode>,
  );
}

const hosts = document.getElementById("hero-hosts");
if (hosts) {
  ReactDOM.createRoot(hosts).render(
    <React.StrictMode>
      <HeroHosts production={sampleHost(hosts.dataset.host)} dev={sampleHost(hosts.dataset.devHost)} />
    </React.StrictMode>,
  );
}

const gate = document.getElementById("hero-gate");
if (gate) {
  ReactDOM.createRoot(gate).render(
    <React.StrictMode>
      <HeavenGate />
    </React.StrictMode>,
  );
}

const before = document.getElementById("landing-before");
if (before) {
  ReactDOM.createRoot(before).render(
    <React.StrictMode>
      <ThemeProvider {...options}>
        <LandingLead x1={readLandingX1Tier()} />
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

const close = document.getElementById("landing-close");
if (close) {
  ReactDOM.createRoot(close).render(
    <React.StrictMode>
      <LandingClose />
    </React.StrictMode>,
  );
}

// The backend writes the volume prices as text, with the rates to price the slider from.
const volume = document.getElementById("volume-price");
if (volume) {
  ReactDOM.createRoot(volume).render(
    <React.StrictMode>
      <VolumeSlider perMBHour={Number(volume.dataset.perMbHour) || 0} s3PerMBHour={Number(volume.dataset.s3PerMbHour) || 0} exportPerMB={Number(volume.dataset.exportPerMb) || 0} />
    </React.StrictMode>,
  );
}

// With several regions, the sizes table has a switch: it shows the chosen region's tier groups.
const regionSwitch = document.querySelector<HTMLElement>("#sizes .sizes-regions");
if (regionSwitch) {
  const buttons = Array.from(regionSwitch.querySelectorAll<HTMLButtonElement>(".sizes-region"));
  const choose = (button: HTMLButtonElement, focus = false) => {
    const region = button.dataset.region;
    for (const b of buttons) {
      const on = b === button;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    document.querySelectorAll<HTMLElement>("#sizes tbody[data-region]").forEach((body) => {
      body.hidden = body.dataset.region !== region;
    });
    if (focus) button.focus();
  };
  buttons.forEach((button, i) => {
    button.addEventListener("click", () => choose(button));
    button.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      choose(buttons[(i + step + buttons.length) % buttons.length], true);
    });
  });
}

// The sizes block is server-rendered HTML, so its headings and cards are marked here.
document.querySelectorAll("#sizes h2, #sizes h2 + p, #sizes .sizes-scroll, #volume-price").forEach((el) => reveal(el));
// No stagger on the cards: the delay would also hold back their hover lift.
document.querySelectorAll("#sizes .tier-card").forEach((el) => reveal(el));
