import { useEffect, useRef } from "react";
import bg from "@/assets/descent/descent-bg.webp";
import jump from "@/assets/descent/descent-jump.webp";
import fall from "@/assets/descent/descent-fall.webp";
import land from "@/assets/descent/descent-land.webp";

/** Whether CSS turns the scroll through the section into --p itself (theme.css, .descent-stage). */
const pInCss = typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()") && CSS.supports("view-timeline-name: --a");

/** Her path down the window, as fractions of it: where she is at p (0 at the gate, 1 at the forge). Mirrored in theme.css. */
function at(p: number) {
  return { x: 50 + 14 * Math.sin((p * 540 * Math.PI) / 180) - 12 * p, y: 14 + p * 68 };
}

/** The commits she leaves behind on the way down, from the first push to the deploy. */
const COMMITS: { t: number; hash: string; message: string }[] = [
  { t: 0.06, hash: "a1f3c9e", message: "init: hello, heaven" },
  { t: 0.19, hash: "4be07d2", message: "add a health check" },
  { t: 0.32, hash: "9c2e1aa", message: "bump runtime" },
  { t: 0.45, hash: "e77b310", message: "fix: cache headers" },
  { t: 0.58, hash: "2d9f6c4", message: "feat: billing page" },
  { t: 0.71, hash: "f0a8b5e", message: "release v1.0" },
];

const TRAIL = Array.from({ length: 41 }, (_, i) => at(i / 40));

const CAPTIONS = [
  { title: "git push", body: "She leaps from the gate the moment you push." },
  { title: "Through the horizon", body: "Down past the clouds, building as she falls." },
  { title: "Landed in the forge", body: "Built, forged, and live. She made it." },
];

/**
 * The descent: a tall section where the mascot falls from heaven's gate to the underworld's forge as
 * the reader scrolls through it. The stage sticks to the screen; the scroll through the section is --p,
 * from a view timeline where the browser has one and from a scroll listener where it doesn't. The
 * background slides up behind her, her pose changes at the horizon and near the bottom, and the commits
 * she passes fade in along a trail behind her.
 */
export function DescentStory() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pInCss || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = section.current?.getBoundingClientRect();
      if (!box || !stage.current) return;
      const run = box.height - window.innerHeight;
      const p = run > 0 ? Math.min(1, Math.max(0, -box.top / run)) : 0;
      stage.current.style.setProperty("--p", p.toFixed(4));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <section id="descent-story" ref={section} className="descent-story" aria-label="The descent: from push to production">
      <div ref={stage} className="descent-stage">
        <img src={bg} alt="" aria-hidden="true" loading="lazy" decoding="async" className="descent-backdrop" />
        <div className="descent-layout">
          <div className="descent-copy">
            <p className="eyebrow font-mono text-xs uppercase tracking-[0.3em]">The descent</p>
            <div className="descent-captions">
              {CAPTIONS.map((c, i) => (
                <div key={c.title} className="descent-caption" style={{ ["--i" as string]: i }}>
                  <h2 className="text-2xl sm:text-3xl">{c.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed sm:text-base">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="descent-window">
            <img src={bg} alt="" aria-hidden="true" loading="lazy" decoding="async" className="descent-bg" />
            <svg className="descent-trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="descent-trail-ink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
                  <stop offset="0.35" stopColor="var(--brand-turquoise, #2ee6d6)" />
                  <stop offset="0.6" stopColor="#b57cff" />
                  <stop offset="1" stopColor="#ff8a3d" />
                </linearGradient>
              </defs>
              {TRAIL.slice(1).map((q, i) => (
                <line key={i} x1={TRAIL[i].x} y1={TRAIL[i].y} x2={q.x} y2={q.y} style={{ ["--t" as string]: (i + 1) / (TRAIL.length - 1) }} />
              ))}
            </svg>
            <ol className="descent-commits" aria-label="Commits on the way down">
              {COMMITS.map((c) => {
                const q = at(c.t);
                return (
                  <li key={c.hash} className="descent-commit" data-side={q.x > 46 ? "left" : "right"} style={{ left: `${q.x}%`, top: `${q.y}%`, ["--t" as string]: c.t }}>
                    <span className="descent-dot" style={{ background: c.t < 0.45 ? "var(--brand-turquoise, #2ee6d6)" : c.t < 0.7 ? "#b57cff" : "#ff8a3d" }} />
                    <span className="descent-label"><b>{c.hash}</b> {c.message}</span>
                  </li>
                );
              })}
            </ol>
            <div className="descent-girl" aria-hidden="true">
              <img src={jump} alt="" loading="lazy" decoding="async" className="descent-pose descent-pose-jump" />
              <img src={fall} alt="" loading="lazy" decoding="async" className="descent-pose descent-pose-fall" />
              <img src={land} alt="" loading="lazy" decoding="async" className="descent-pose descent-pose-land" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
