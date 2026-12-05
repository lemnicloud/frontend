import { pb } from "@/lib/pb";

// Cloudflare Turnstile for the sign-in page. The backend checks the token; see docs/captcha.md.

interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  remove(widget: string): void;
  reset(widget: string): void;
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
  // The SDK sends any stored session, even an expired one, and the backend answers 401 to a
  // session it doesn't know. The sign-in page has no use for it.
  if (!pb.authStore.isValid) pb.authStore.clear();
  for (let attempt = 0; ; attempt++) {
    try {
      const info = await pb.send<{ site_key?: string }>("/api/auth/captcha", { method: "GET", requestKey: null });
      return info.site_key ?? "";
    } catch (err: any) {
      // A session revoked before it expired, like after a password change elsewhere.
      if (err?.status === 401 && pb.authStore.token && attempt === 0) {
        pb.authStore.clear();
        continue;
      }
      // An older backend has no such route. If the captcha is on after all, the request says so.
      return "";
    }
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

export interface CaptchaWidget {
  /** A single-use token for `action`. The box then fetches the next one on its own. */
  token(action: string): Promise<string>;
  remove(): void;
}

/** Shows Cloudflare's box in `container`. It checks the visitor straight away, so a token is
 * usually ready by the time the form is sent. */
export async function mountCaptcha(container: HTMLElement, siteKey: string, action: string, theme: "light" | "dark"): Promise<CaptchaWidget> {
  const turnstile = await loadTurnstile();
  let widget = "";
  let current = action;
  let ready: string | null = null;
  let waiting: { resolve: (token: string) => void; reject: (error: Error) => void }[] = [];
  const settle = (error: Error | null, token = "") => {
    const list = waiting;
    waiting = [];
    for (const w of list) {
      if (error) w.reject(error);
      else w.resolve(token);
    }
  };

  const render = () => {
    ready = null;
    widget = turnstile.render(container, {
      sitekey: siteKey,
      action: current,
      theme,
      size: "flexible",
      appearance: "always",
      "refresh-expired": "auto",
      callback: (token: string) => {
        if (waiting.length) {
          settle(null, token);
          setTimeout(() => widget && turnstile.reset(widget));
        } else {
          ready = token;
        }
      },
      "expired-callback": () => {
        ready = null;
      },
      "error-callback": () => {
        ready = null;
        settle(new Error("The security check didn't pass. Try again."));
      },
      "timeout-callback": () => {
        ready = null;
        settle(new Error("The security check timed out. Try again."));
      },
    });
  };
  render();

  return {
    token(action) {
      // The box is made for one action; sign-up then signs in, which needs a fresh one.
      if (action !== current) {
        current = action;
        turnstile.remove(widget);
        render();
      }
      if (ready) {
        const token = ready;
        ready = null;
        setTimeout(() => widget && turnstile.reset(widget));
        return Promise.resolve(token);
      }
      return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    },
    remove() {
      settle(new Error("The security check was closed."));
      if (widget) turnstile.remove(widget);
      widget = "";
    },
  };
}
