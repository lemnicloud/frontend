import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider } from "next-themes";
import "@/styles/theme.css";
import { LandingLead, LandingRest, VolumeSlider, ResourceEstimator, type PricingTier, reveal } from "@/pages/Landing";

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

// The backend writes the volume price as text, with the rate to price the slider from.
const volume = document.getElementById("volume-price");
if (volume) {
  ReactDOM.createRoot(volume).render(
    <React.StrictMode>
      <VolumeSlider perMBHour={Number(volume.dataset.perMbHour) || 0} />
    </React.StrictMode>,
  );
}

// The sizes block is server-rendered HTML, so its headings and cards are marked here.
document.querySelectorAll("#sizes h2, #sizes h2 + p, #volume-price").forEach((el) => reveal(el));
// No stagger on the cards: the delay would also hold back their hover lift.
document.querySelectorAll("#sizes .tier-card").forEach((el) => reveal(el));

// Read the server-rendered prices; never invent or cache a second pricing catalog.
const estimator = document.getElementById("pricing-estimator");
const tiers: PricingTier[] = Array.from(document.querySelectorAll<HTMLElement>("#sizes [data-per-hour]")).map((el) => ({
  name: el.dataset.tierName || "", model: el.dataset.modelName || "", cpu: Number(el.dataset.cpu), memoryMB: Number(el.dataset.memoryMb), perHour: Number(el.dataset.perHour),
})).filter((tier) => Number.isFinite(tier.perHour) && tier.perHour >= 0 && tier.cpu > 0 && tier.memoryMB > 0);
if (estimator && tiers.length && volume) {
  ReactDOM.createRoot(estimator).render(<ThemeProvider {...options}><ResourceEstimator tiers={tiers} perMBHour={Number(volume.dataset.perMbHour) || 0} /></ThemeProvider>);
}
