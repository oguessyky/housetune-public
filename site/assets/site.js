// Three small things: a copy button, menus, and the list of steps that says where you are. The pages work without it.
for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", async () => {
  const from = document.getElementById(button.dataset.copy);
  try { await navigator.clipboard.writeText(`${from.textContent}\n`); button.textContent = "Copied"; button.classList.add("done"); }
  catch { getSelection().selectAllChildren(from); button.textContent = "Selected: copy it now"; }
  setTimeout(() => { button.textContent = "Copy"; button.classList.remove("done"); }, 2500);
});

// A menu opens when the mouse is over it, and closes a moment after it left, so that a slip does not lose it. One that was pressed stays.
const menus = [...document.querySelectorAll("header details")], close = (but) => menus.forEach((m) => { if (m !== but) m.open = false; });
for (const menu of menus) {
  let hovered = false, late;
  menu.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse") return; clearTimeout(late); if (!menu.open) { close(menu); hovered = menu.open = true; } });
  menu.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && hovered) late = setTimeout(() => { if (!menu.querySelector(":focus-visible")) menu.open = false; }, 220); });
  menu.querySelector("summary").addEventListener("click", (e) => { if (hovered && menu.open) { e.preventDefault(); hovered = false; } });
  menu.addEventListener("toggle", () => { if (!menu.open) hovered = false; });
}
addEventListener("click", (e) => close(menus.find((m) => m.contains(e.target))));
addEventListener("keydown", (e) => { if (e.key === "Escape") { const open = menus.find((m) => m.open); close(); open?.querySelector("summary").focus(); } });

const rail = document.querySelector("aside"), steps = [...rail?.querySelectorAll("a") ?? []].map((a) => [a, document.getElementById(a.hash.slice(1))]);
let asked = false;
function follow() {
  asked = false;
  const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4, at = end ? steps.length - 1 : steps.findLastIndex(([, head]) => head.getBoundingClientRect().top < innerHeight * 0.35);
  steps.forEach(([a], i) => { a.classList.toggle("past", i < at); if (i === at) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
  const now = steps[at]?.[0]; if (now) rail.scrollTop = now.offsetTop - rail.clientHeight / 2;
}
if (steps.length) { follow(); addEventListener("scroll", () => { if (!asked) { asked = true; requestAnimationFrame(follow); } }, { passive: true }); }
