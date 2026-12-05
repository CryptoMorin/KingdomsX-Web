import { copyText } from "./clipboard.js";

const resetTimers = new WeakMap();

document.querySelectorAll("[data-copy-command]").forEach((button) => {
  const command = button.dataset.copyCommand;
  const status = button.querySelector("[data-copy-status]");

  if (!command) {
    return;
  }

  button.addEventListener("click", async () => {
    window.clearTimeout(resetTimers.get(button));

    const copied = await copyText(command).catch(() => false);

    button.classList.toggle("is-copied", copied);
    button.setAttribute("aria-label", copied ? `Copied in-game command ${command}` : `Copy failed for ${command}`);
    if (status) {
      status.textContent = copied ? "Copied command!" : "Copy failed";
    }

    resetTimers.set(
      button,
      window.setTimeout(() => {
        button.classList.remove("is-copied");
        button.setAttribute("aria-label", `Copy in-game command ${command}`);
        if (status) {
          status.textContent = "";
        }
      }, 1800)
    );
  });
});
