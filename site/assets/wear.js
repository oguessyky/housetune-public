// The theme that was picked last, put on again before a page is drawn. It is kept in this browser and sent nowhere. Without this script a page
// wears the first theme, and picking another one still works on it.
const KEPT = "housetune-help-theme";
function wear() {
  let kept; try { kept = localStorage.getItem(KEPT); } catch { return true; }      // a browser that keeps nothing
  const one = kept && document.getElementById(`wear-${kept}`);
  if (one) one.checked = true;
  return !kept || !!one;
}
if (!wear()) {
  const look = new MutationObserver(() => { if (wear()) look.disconnect(); });
  look.observe(document, { childList: true, subtree: true });
  addEventListener("DOMContentLoaded", () => look.disconnect());
}
addEventListener("change", (e) => {
  if (e.target.name !== "theme") return;
  document.documentElement.classList.add("picked");                              // from now on the colours fade into each other
  try { localStorage.setItem(KEPT, e.target.id.replace("wear-", "")); } catch { /* then for this page only */ }
});
addEventListener("pageshow", (e) => { if (e.persisted) wear(); });               // back to a page that was left open
addEventListener("storage", (e) => { if (e.key === KEPT) wear(); });              // picked in another tab
