import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "next-themes";
import "@/styles/theme.css";
import { HeroHosts, LandingClose, LandingLead, LandingRest, ThemeToggle, VolumeSlider, reveal } from "@/pages/Landing";
import { PixelScene } from "@/components/pixel-scene";
import { CloudSky } from "@/components/cloud-sky";
import { Companion, Embers } from "@/components/descent";

const options = { attribute: "class", defaultTheme: "system", enableSystem: true, disableTransitionOnChange: true } as const;

// The backend replaces <!-- angel-domain --> before the page is served.
// Left unfilled, as on the Vite server, the sample uses this domain.
const sampleDomain = "in.angelcloud.lemniskett.moe";

function sampleHost(raw: string | undefined) {
  if (!raw) return "";
  if (raw.includes("<!-- angel-domain -->")) return raw.replace("<!-- angel-domain -->", `.${sampleDomain}`);
  return raw;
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
      <CloudSky />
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

const scene = document.getElementById("hero-scene");
if (scene) {
  ReactDOM.createRoot(scene).render(
    <React.StrictMode>
      <ThemeProvider {...options}>
        <PixelScene cells={["web", "api", "worker", "postgres", "cron"]} />
      </ThemeProvider>
    </React.StrictMode>,
  );
}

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

const close = document.getElementById("landing-close");
if (close) {
  ReactDOM.createRoot(close).render(
    <React.StrictMode>
      <LandingClose />
    </React.StrictMode>,
  );
}

const fx = document.getElementById("underworld-fx");
if (fx) {
  ReactDOM.createRoot(fx).render(
    <React.StrictMode>
      <Embers />
    </React.StrictMode>,
  );
}

const companion = document.getElementById("companion");
if (companion) {
  ReactDOM.createRoot(companion).render(
    <React.StrictMode>
      <Companion />
    </React.StrictMode>,
  );
}

// The backend writes the volume prices as text, with the rates to price the slider from.
const volume = document.getElementById("volume-price");
if (volume) {
  ReactDOM.createRoot(volume).render(
    <React.StrictMode>
      <VolumeSlider perMBHour={Number(volume.dataset.perMbHour) || 0} s3PerMBHour={Number(volume.dataset.s3PerMbHour) || 0} />
    </React.StrictMode>,
  );
}

// The sizes block is server-rendered HTML, so its headings and cards are marked here.
document.querySelectorAll("#sizes h2, #sizes h2 + p, #volume-price").forEach((el) => reveal(el));
// No stagger on the cards: the delay would also hold back their hover lift.
document.querySelectorAll("#sizes .tier-card").forEach((el) => reveal(el));
