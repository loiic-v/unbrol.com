interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  remove(widget: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | undefined;

/** Fetches Cloudflare's script once. A failed download can be tried again. */
export function loadTurnstile() {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = undefined;
      script.remove();
      reject(new Error("Turnstile did not load"));
    };
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/**
 * Runs 1 check and returns its token, which works once. The widget stays invisible unless
 * Cloudflare wants the visitor to act: `onAsk` then runs, and the visitor gets all the time they need.
 * Focus moves to the container, so the next Tab reaches the check.
 */
export async function check(container: HTMLElement, sitekey: string, onAsk: () => void) {
  let turnstile: Turnstile | undefined;
  let widget: string | undefined;
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error("No Turnstile token"));
      const limit = () => (timer = setTimeout(fail, 20000));
      limit();
      loadTurnstile().then((api) => {
        if (over) return;
        turnstile = api;
        widget = api.render(container, {
          sitekey,
          appearance: "interaction-only",
          theme: "dark",
          language: "en",
          size: container.parentElement!.clientWidth < 300 ? "compact" : "flexible",
          retry: "never",
          "response-field": false,
          callback: resolve,
          "error-callback": fail,
          "timeout-callback": fail,
          "unsupported-callback": fail,
          "before-interactive-callback": () => {
            clearTimeout(timer);
            container.dataset.asks = "";
            container.focus();
            onAsk();
          },
          "after-interactive-callback": limit,
        });
      }).catch(reject);
    });
  } finally {
    over = true;
    delete container.dataset.asks;
    clearTimeout(timer);
    if (widget) turnstile?.remove(widget);
  }
}
