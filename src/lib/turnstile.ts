import { pb } from "@/lib/pb";

// Cloudflare Turnstile for the sign-in page. The backend checks the token; see docs/captcha.md.

interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  remove(widget: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** The header the backend reads the token from. */
export const captchaHeader = "X-Turnstile-Token";

/** The site key, or "" when the captcha is off. */
export async function captchaSiteKey(): Promise<string> {
  try {
    const info = await pb.send<{ site_key?: string }>("/api/auth/captcha", { method: "GET", requestKey: null });
    return info.site_key ?? "";
  } catch {
    // An older backend has no such route. If the captcha is on after all, the request says so.
    return "";
  }
}

let script: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const tag = document.createElement("script");
    tag.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    tag.async = true;
    tag.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("The security check couldn't load.")));
    tag.onerror = () => {
      script = null;
      tag.remove();
      reject(new Error("The security check couldn't load. Check your connection, then try again."));
    };
    document.head.append(tag);
  });
  return script;
}

/** Runs the check for one action in `container` and resolves with a single-use token.
 * Most visitors never see it; the widget appears only when Cloudflare wants a click. */
export async function solveCaptcha(container: HTMLElement, siteKey: string, action: string, theme: "light" | "dark"): Promise<string> {
  const turnstile = await loadTurnstile();
  return new Promise((resolve, reject) => {
    let widget = "";
    const done = () => setTimeout(() => widget && turnstile.remove(widget));
    widget = turnstile.render(container, {
      sitekey: siteKey,
      action,
      theme,
      size: "flexible",
      appearance: "interaction-only",
      "refresh-expired": "never",
      callback: (token: string) => {
        done();
        resolve(token);
      },
      "error-callback": () => {
        done();
        reject(new Error("The security check didn't pass. Try again."));
        return true;
      },
      "timeout-callback": () => {
        done();
        reject(new Error("The security check timed out. Try again."));
      },
    });
  });
}
