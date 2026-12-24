// Two small things: a copy button, and menus that close when something else is pressed. The pages work without it.
for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", async () => {
  const from = document.getElementById(button.dataset.copy);
  try { await navigator.clipboard.writeText(`${from.textContent}\n`); button.textContent = "Copied"; }
  catch { getSelection().selectAllChildren(from); button.textContent = "Selected: copy it now"; }
  setTimeout(() => { button.textContent = "Copy"; }, 2500);
});
const menus = [...document.querySelectorAll("header details")], close = (but) => menus.forEach((m) => { if (m !== but) m.open = false; });
addEventListener("click", (e) => close(menus.find((m) => m.contains(e.target))));
addEventListener("keydown", (e) => { if (e.key === "Escape") { const open = menus.find((m) => m.open); close(); open?.querySelector("summary").focus(); } });
