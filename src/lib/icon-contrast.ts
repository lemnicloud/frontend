import { useCallback, useEffect, useState, type RefObject } from "react";
import { useTheme } from "next-themes";

// Some uploaded or fetched icons are a single dark color, and vanish on a dark background. In dark
// mode this measures an icon against what is actually behind it, and says when showing it
// greyscaled and inverted would make it readable. Light mode shows every icon as it is: logos are
// made for light backgrounds, and a pale one (Bun's cream bun) would turn black.
//
// Only visible pixels count, weighted by opacity, so a thin logo on a transparent canvas is judged
// by its strokes. A pixel is hard to see when its contrast with the background is under
// LOW_CONTRAST. An icon is inverted when most of it is hard to see, and inverting makes less of it
// hard to see, so colorful logos with a few dark parts are left alone.

const SAMPLE = 32;
const LOW_CONTRAST = 1.6;
const MOSTLY = 0.6;

// Results by icon and background, so a list of the same icon is measured once per theme.
const results = new Map<string, boolean>();

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c.getContext("2d", { willReadFrequently: true });
}

/** The color behind el, as sRGB: its ancestors' backgrounds composited, down to the first opaque one. */
function backdrop(el: Element): [number, number, number] | null {
  const ctx = canvas(1);
  if (!ctx) return null;
  // Each layer goes under what's drawn so far, nearest first, until the pixel is opaque.
  ctx.globalCompositeOperation = "destination-over";
  for (let n: Element | null = el.parentElement; n; n = n.parentElement) {
    const color = getComputedStyle(n).backgroundColor;
    if (!color || color === "transparent" || color === "rgba(0, 0, 0, 0)") continue;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    if (ctx.getImageData(0, 0, 1, 1).data[3] === 255) break;
  }
  if (ctx.getImageData(0, 0, 1, 1).data[3] < 255) {
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor || "#fff";
    ctx.fillRect(0, 0, 1, 1);
  }
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

function channel(v: number) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(r: number, g: number, b: number) {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Whether img, drawn over bg, reads better greyscaled and inverted. */
function needsInvert(img: HTMLImageElement, bg: [number, number, number]) {
  const ctx = canvas(SAMPLE);
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  const px = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;
  const bgL = luminance(...bg);
  let total = 0;
  let low = 0;
  let lowInverted = 0;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    if (a < 0.1) continue;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const over = (v: number, back: number) => a * v + (1 - a) * back;
    if (contrast(luminance(over(r, bg[0]), over(g, bg[1]), over(b, bg[2])), bgL) < LOW_CONTRAST) low += a;
    // CSS grayscale(1) then invert(1): one luma in sRGB, then 255 minus it.
    const grey = 255 - (0.2126 * r + 0.7152 * g + 0.0722 * b);
    if (contrast(luminance(over(grey, bg[0]), over(grey, bg[1]), over(grey, bg[2])), bgL) < LOW_CONTRAST) lowInverted += a;
    total += a;
  }
  return total > 0 && low / total > MOSTLY && lowInverted < low;
}

/** Whether the icon in ref should be shown greyscaled and inverted against what's behind it. Pass
    onLoad to the img, so it is measured once it has loaded, and again when the theme changes. */
export function useIconInvert(ref: RefObject<HTMLImageElement | null>, src?: string) {
  const { resolvedTheme } = useTheme();
  const [loaded, setLoaded] = useState<string>();
  const [invert, setInvert] = useState(false);
  const onLoad = useCallback(() => setLoaded(src), [src]);
  useEffect(() => {
    const img = ref.current;
    // A cached image can finish before its load listener is attached, so a complete one counts too.
    const ready = !!img && (loaded === src || (img.complete && img.naturalWidth > 0));
    if (!img || !src || !ready || resolvedTheme !== "dark") {
      setInvert(false);
      return;
    }
    // After the theme's colors have been applied.
    const frame = requestAnimationFrame(() => {
      const bg = backdrop(img);
      if (!bg) return;
      const key = `${src}|${bg.join(",")}`;
      let result = results.get(key);
      if (result === undefined) {
        try {
          result = needsInvert(img, bg);
        } catch {
          result = false; // An image the page can't read, such as one from another origin.
        }
        results.set(key, result);
      }
      setInvert(result);
    });
    return () => cancelAnimationFrame(frame);
  }, [ref, src, loaded, resolvedTheme]);
  return { invert, onLoad };
}
