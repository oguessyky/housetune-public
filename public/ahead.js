// Runs in the browser, beside the page (D120): it stands between the player and Housetune, and has the next minute of what plays
// ready before the player asks for it. A browser by itself has some 10 seconds of a video. What it holds is in memory only.
(() => {
  const PIECE = 1024 * 1024, AHEAD = 60, FIRST = 25, BEHIND = 10;      // bytes; seconds of what plays, of the next song, and of what was just heard
  const MOST = 40 * PIECE, MOST_NEXT = 12 * PIECE, HOLD = 96 * PIECE, TRIES = 4;      // HOLD: all of it, with what was played, for whoever jumps back (D125)

  /** `rest`: how long to wait before it is asked again. `quiet`: after how long without a word the player stands still. */
  self.makeAhead = ({ fetch, rest, quiet, late = 5000 }) => {
    const files = new Map();      // address -> { size, type, tag, pieces: number -> piece }
    let wish = { now: [], next: [] }, told = 0, waited = 0, running = null, ahead = null;

    const fileOf = (url) => { let f = files.get(url); if (!f) files.set(url, (f = { url, size: null, type: "", tag: null, pieces: new Map(), gone: false, asked: 0, near: 0 })); return f; };
    const drop = (f) => { for (const p of f.pieces.values()) p.stop.abort(); f.pieces.clear(); if (files.get(f.url) === f) files.delete(f.url); };

    /** One piece of a file. It is read as it comes, by whoever waits for it. */
    function piece(f, n) {
      const had = f.pieces.get(n);
      if (had && !had.failed) return had;
      const p = { parts: [], length: 0, done: false, failed: null, stop: new AbortController(), waits: [] };
      const wake = () => { for (const go of p.waits.splice(0)) go(); };
      p.more = () => new Promise((go) => p.waits.push(go));
      f.pieces.set(n, p);
      let word = Date.now();      // a connection that died says nothing: without this it is waited for without end
      const watch = setInterval(() => { if (Date.now() - word > late) p.stop.abort(); }, late / 5);
      p.job = (async () => {
        const answer = await fetch(f.url, { headers: { range: `bytes=${n * PIECE}-${(n + 1) * PIECE - 1}` }, credentials: "same-origin", signal: p.stop.signal });
        if (answer.status !== 206) throw Object.assign(new Error("not a part of it"), { final: answer.status < 500 && answer.status !== 429 });
        const size = Number(answer.headers.get("content-range")?.split("/")[1]), tag = answer.headers.get("etag");
        if (!size || (f.size !== null && (f.size !== size || f.tag !== tag))) { drop(f); throw Object.assign(new Error("another version"), { final: true }); }
        f.size = size; f.tag = tag; f.type = answer.headers.get("content-type") ?? "";
        const reader = answer.body.getReader(), all = Math.min(PIECE, size - n * PIECE);
        for (;;) { const { value, done } = await reader.read(); if (done) break; word = Date.now(); p.parts.push(value); p.length += value.length; wake(); }
        if (p.length !== all) throw new Error("cut off");
        p.done = true;
      })().catch((e) => { p.failed = e; if (f.pieces.get(n) === p) f.pieces.delete(n); }).finally(() => { clearInterval(watch); wake(); });
      return p;
    }

    /** Whether the player has something to play yet: while it plays it says so each second, and paused it waits. */
    const fine = (f) => wish.now.some((w) => w.url === f.url) && (!wish.playing || Date.now() - told < quiet);

    /** The piece the player waits for. A break in the connection is tried over, and told of only once the player stands still: a browser stops at once then, whatever it has left. */
    async function wanted(f, n, look) {
      waited++;
      try {
        for (let turn = 1; ; turn++) {
          const p = piece(f, n);
          for (;;) { const there = look(p); if (there) return there; if (p.failed) break; if (p.done) return null; await p.more(); }
          if (p.failed.final || (turn >= TRIES && !fine(f))) throw p.failed;
          await rest(Math.min(turn, 3));
        }
      } finally { waited--; }
    }

    /** What the player asked for, as Housetune itself would answer. Null: the browser is to ask for it itself. */
    async function answer(url, range) {
      const m = /^bytes=(\d+)-(\d*)$/.exec(range ?? "");
      if (!m) return null;
      const from = Number(m[1]), f = fileOf(url);
      f.asked = Date.now(); f.near = Math.floor(from / PIECE);
      // after a jump the line is for the new place: what is still on its way for the old one is given up
      if (ahead && !f.pieces.has(f.near) && (ahead.f === f ? Math.abs(ahead.n - f.near) > 1 : !wish.now.some((w) => w.url === ahead.f.url))) ahead.p.stop.abort();
      try { if (f.size === null) await wanted(f, Math.floor(from / PIECE), () => f.size !== null); } catch { if (f.size === null) files.delete(url); return null; }
      if (from >= f.size) return null;
      const to = Math.min(m[2] ? Number(m[2]) : f.size - 1, f.size - 1), headers = { "content-type": f.type, "accept-ranges": "bytes", "content-length": String(to - from + 1), "content-range": `bytes ${from}-${to}/${f.size}`, "cache-control": "no-store", ...(f.tag && { etag: f.tag }) };
      let at = from;
      const body = new ReadableStream({
        // gives what there is from `at` on, and is only asked while the player has room
        async pull(to_) {
          try {
            const n = Math.floor(at / PIECE), within = at - n * PIECE;
            f.asked = Date.now(); f.near = n;
            if (![...wish.now, ...wish.next].some((w) => w.url === url)) for (const old of f.pieces.keys()) if (old < n - 1) f.pieces.delete(old);      // nobody tells where this one is
            const next = await wanted(f, n, (p) => {
              let past = 0;
              for (const part of p.parts) { if (within < past + part.length) return part.subarray(within - past); past += part.length; }
              return null;
            });
            if (!next) throw new Error("cut off");
            const some = next.subarray(0, to - at + 1);
            at += some.length; to_.enqueue(some.slice());
            if (at > to) to_.close();
          } catch (e) { to_.error(e); }
          run();
        },
      }, { highWaterMark: 0 });
      return new Response(body, { status: 206, headers });
    }

    /** The pieces of a file for these seconds. How long a piece plays is known only about. */
    function span({ url, at = 0, length }, before, after, most) {
      const f = files.get(url), size = f?.size;
      if (!size || !length) return { url, first: 0, last: 0 };
      const each = size / length, first = Math.floor(Math.max(0, (at - before) * each) / PIECE), here = Math.floor(Math.min(size - 1, at * each) / PIECE);
      return { url, first, here, last: Math.floor(Math.min(size - 1, (at + after) * each, at * each + most) / PIECE), ahead: (n) => (n * PIECE) / each - at };
    }
    function spans() {
      const { now, next, spare } = wish;
      return { now: now.map((w) => span(w, BEHIND, spare ? 0 : AHEAD, MOST / now.length)), next: spare ? [] : next.map((w) => span(w, 0, FIRST, MOST_NEXT / next.length)) };
    }
    /** What to load next: of what plays, the one that has least ahead; then the start of the next song. */
    function choose() {
      if (wish.spare) return null;
      const { now, next } = spans();
      for (const group of [now, next]) {
        let best = null;
        for (const s of group) {
          const f = fileOf(s.url);
          if (f.gone) continue;
          for (let n = s.here ?? s.first; n <= s.last; n++) if (!f.pieces.has(n)) { const ahead = s.ahead ? s.ahead(n) : -1; if (!best || ahead < best.ahead) best = { f, n, ahead }; break; }
        }
        if (best) return best;
      }
      return null;
    }
    const held = () => [...files.values()].reduce((n, f) => n + [...f.pieces.values()].reduce((m, p) => m + p.length, 0), 0);
    /** Lets go of songs that are not to come, and of what is farthest from the place once it is too much. */
    function tidy() {
      const { now, next } = spans(), all = [...now, ...next], far = [];
      for (const f of [...files.values()]) {
        const s = all.find((w) => w.url === f.url);
        if (!s) { if (Date.now() - f.asked > 3000) drop(f); continue; }      // a song that just began is asked for before it is told of
        const now = Date.now() - f.asked < 3000;      // after a jump the player is there before the page says so
        for (const [n, p] of f.pieces) if (p.done && (n < s.first || n > s.last + 1) && !(now && Math.abs(n - f.near) <= 1)) far.push({ f, n, p, by: s.ahead ? Math.abs(s.ahead(n)) : Infinity });
      }
      let much = held();
      for (const { f, n, p } of far.sort((a, b) => b.by - a.by)) { if (much <= HOLD) break; f.pieces.delete(n); much -= p.length; }
    }

    function run() {
      if (running) return;
      running = (async () => {
        for (let missed = 0; missed < TRIES;) {
          if (waited) { await rest(0); continue; }      // the player comes first
          const it = choose();
          if (!it) return;
          const p = piece(it.f, it.n);
          ahead = { ...it, p }; await p.job; ahead = null;
          if (!p.failed) { missed = 0; tidy(); }
          else if (p.failed.final) it.f.gone = true;
          else { missed++; await rest(missed); }
        }
      })().finally(() => { running = null; });
    }
    function tell(what) { wish = what; told = Date.now(); tidy(); run(); }
    return { answer, tell, idle: async () => { while (running) await running; }, held };
  };

  if (!self.clients) return;
  const ahead = self.makeAhead({ fetch: (...a) => self.fetch(...a), rest: (turn) => new Promise((r) => setTimeout(r, turn ? 500 * 2 ** (turn - 1) : 60)), quiet: 3000 });
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
  self.addEventListener("message", (e) => { if (Array.isArray(e.data?.now)) ahead.tell(e.data); });
  self.addEventListener("fetch", (e) => {
    const { request } = e, url = new URL(request.url), range = request.headers.get("range");
    // everything else, and whatever asks to go straight there, is not touched
    if (request.method !== "GET" || !range || url.origin !== self.location.origin || url.search || !/^\/api\/songs\/[^/]+\/(audio|video|band|voice)$/.test(url.pathname)) return;
    e.respondWith(ahead.answer(url.pathname, range).then((a) => a ?? self.fetch(request)));
  });
})();
