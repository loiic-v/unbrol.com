export function mountContact(form: HTMLFormElement) {
  const subject = form.querySelector<HTMLInputElement>('[name="subject"]')!;
  const email = form.querySelector<HTMLInputElement>('[name="email"]')!;
  const message = form.querySelector<HTMLTextAreaElement>("textarea")!;
  const button = form.querySelector("button")!;
  const label = button.querySelector("span")!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const initialPrompt = message.placeholder;
  let suggestion = "";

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
    const fields = [email, subject, message];
    fields.forEach((field) => (field.readOnly = true));
    button.disabled = true;
    label.textContent = "Sending…";
    status.textContent = "";

    try {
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
        message.placeholder = initialPrompt;
        status.textContent = "Thanks, your message has been sent.";
      } else {
        status.textContent = result.message || "We couldn’t send your message. Please try again.";
      }
    } catch {
      status.textContent = "We couldn’t confirm delivery. Your message is still here.";
    } finally {
      fields.forEach((field) => (field.readOnly = false));
      button.disabled = false;
      label.textContent = "Send message";
    }
  });
}
