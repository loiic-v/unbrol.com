import { check, loadTurnstile } from "./turnstile";

const inbox = "hello@unbrol.com";

export function mountContact(form: HTMLFormElement) {
  const subject = form.querySelector<HTMLInputElement>('[name="subject"]')!;
  const email = form.querySelector<HTMLInputElement>('[name="email"]')!;
  const message = form.querySelector<HTMLTextAreaElement>("textarea")!;
  const button = form.querySelector("button")!;
  const label = button.querySelector("span")!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const initialPrompt = message.placeholder;
  const human = form.querySelector<HTMLElement>(".human")!;
  let suggestion = "";
  let opened = 0;

  /** Shows a message and makes the email address in it a link. */
  function say(text: string) {
    const [before, after] = text.split(inbox);
    status.textContent = before;
    if (after === undefined) return;
    const link = document.createElement("a");
    link.href = `mailto:${inbox}`;
    link.textContent = inbox;
    status.append(link, after);
  }

  form.addEventListener("focusin", () => {
    opened ||= Date.now();
    // Sending tries again and reports a failure.
    loadTurnstile().catch(() => {});
  });

  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="#contact"]')) {
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || button.disabled) return;
      if (!subject.value.trim() || subject.value === suggestion) {
        suggestion = link.dataset.subject ?? "";
        subject.value = suggestion;
        message.placeholder = suggestion ? "Share a link or tell us what happened." : initialPrompt;
      }
      status.textContent = "";
      const field = !email.value ? email : !subject.value ? subject : message;
      requestAnimationFrame(() => field.focus({ preventScroll: true }));
    });
  }

  form.addEventListener("input", () => {
    status.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    if (!subject.value.trim() || !message.value.trim()) {
      status.textContent = "Please fill in the subject and message.";
      (!subject.value.trim() ? subject : message).focus();
      return;
    }
    const data = new URLSearchParams();
    new FormData(form).forEach((value, key) => data.append(key, String(value)));
    if (opened) data.set("seconds", String(Math.round((Date.now() - opened) / 1000)));
    const from = document.referrer;
    if (from && !from.startsWith(`${location.origin}/`)) data.set("referrer", from.slice(0, 500));
    let asked = false;
    const fields = [email, subject, message];
    fields.forEach((field) => (field.readOnly = true));
    button.disabled = true;
    label.textContent = "Sending…";
    status.textContent = "";

    try {
      let token;
      try {
        token = await check(human, form.dataset.sitekey!, () => {
          asked = true;
          say("One more step: complete the check above the button.");
        });
      } catch {
        say(`We couldn’t check that you’re human, so your message wasn’t sent. It’s still here. Try again, or write to ${inbox}.`);
        return;
      }
      status.textContent = "";
      data.set("cf-turnstile-response", token);
      const response = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
        signal: AbortSignal.timeout(25000),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string };
      if (response.ok && result.ok === true) {
        form.reset();
        suggestion = "";
        opened = 0;
        message.placeholder = initialPrompt;
        status.textContent = "Thanks, your message has been sent.";
      } else {
        say(result.message || `We couldn’t send your message. Try again, or write to ${inbox}.`);
      }
    } catch {
      say(`We couldn’t confirm delivery. Your message is still here. You can also write to ${inbox}.`);
    } finally {
      fields.forEach((field) => (field.readOnly = false));
      button.disabled = false;
      label.textContent = "Send message";
      if (asked) button.focus({ preventScroll: true });
    }
  });
}
