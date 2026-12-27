export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.HOUSETUNE_SIDE === "listen") return;      // nothing is prepared or fetched for listeners by their side
  const [{ scan }, { importWanted }, { nameLinks, restored }, { checkReports, listenAll }] = await Promise.all([
    import("./lib/library.ts"), import("./lib/importer.ts"), import("./lib/links.ts"), import("./lib/words.ts")]);
  const { smallCovers } = await import("./lib/covers.ts");
  void scan().then(() => { void importWanted(); void listenAll(); void smallCovers(); });      // videos found again without the database still need their sound
  restored().then(() => { void nameLinks(); void importWanted(); }, (e) => console.error("links could not be opened:", e));
  // what somebody reports comes in on the other side, which starts no work here (D161)
  setInterval(() => void checkReports().catch((e) => console.error("reports could not be looked at:", e)), 30_000).unref();
  // a folder shared into Docker does not say when it changes, so it is looked at now and then
  setInterval(() => void scan().then(() => { void importWanted(); void listenAll(); void smallCovers(); }), 10 * 60_000).unref();
}
