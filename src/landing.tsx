import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "next-themes";
import "@/styles/theme.css";
import { LandingLead, LandingRest, VolumeSlider, reveal } from "@/pages/Landing";
import { PixelScene } from "@/components/pixel-scene";

const options = { attribute: "class", defaultTheme: "system", enableSystem: true, disableTransitionOnChange: true } as const;

// The hero's pixel scene. The backend writes the sample hostname into data-host.
const scene = document.getElementById("hero-scene");
if (scene) {
  ReactDOM.createRoot(scene).render(
    <React.StrictMode>
      <ThemeProvider {...options}>
        <PixelScene cells={["web", "api", "worker", "postgres", "cron"]} caption={scene.dataset.host?.replace("<!-- angel-domain -->", "")} />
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
