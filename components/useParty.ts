"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Party } from "../lib/parties.ts";
import { upNext } from "../lib/queue.ts";
import { ask } from "./kept.ts";
import type { Player } from "./usePlayer.ts";

const LOOK = 4000;
type Answer = { party: Party | null; online?: boolean; address?: string };
const mine = (to?: boolean): boolean => { try { if (to !== undefined) sessionStorage.setItem("party", to ? "on" : "off"); return sessionStorage.getItem("party") === "on"; } catch { return !!to; } };

/** The party on this screen (D87). It is this tab's own: another one that is open goes on by itself. */
export function useParty({ awake, queue, wish }: Player) {
  const [on, setOn] = useState(false), [party, setParty] = useState<Party | null>(null), [where, setWhere] = useState({ online: false, address: "" });
  const turn = useRef(0), told = useRef({ is: null as string | null, at: 0 });
  const show = useCallback((to: boolean) => { mine(to); setOn(to); }, []);

  /** `at`: what was already changed here when it was asked. An older answer would put things back for a moment. */
  const take = useCallback((answer: Answer | null, at: number) => {
    if (!answer || at !== turn.current) return;
    if (answer.address) setWhere({ online: !!answer.online, address: answer.address });
    setParty(answer.party); wish(answer.party?.wishes ?? [], answer.party?.now ?? null);
    if (!answer.party) show(false);
  }, [wish, show]);
  const tell = useCallback(async (method: string, body?: object, path = "/api/party") => {
    const at = ++turn.current, answer = await ask<Answer>(path, { method, ...(body && { body: JSON.stringify(body) }) });
    take(answer, at);
    return !!answer;
  }, [take]);

  useEffect(() => { if (awake && mine()) setOn(true); }, [awake]);      // a reload does not end it
  useEffect(() => {
    if (!on || !awake) return;
    const look = () => { const at = turn.current; void ask<Answer>("/api/party").then((a) => take(a, at)); };
    look();
    const again = setInterval(look, LOOK);
    return () => clearInterval(again);
  }, [on, awake, take]);

  useEffect(() => {      // the phones see what is sung
    if (!on || !party || !queue.now) return;
    const is = queue.now.wish ?? null, was = party.now?.id ?? null;
    if (is === was || (told.current.is === is && Date.now() - told.current.at < LOOK - 500)) return;
    told.current = { is, at: Date.now() };
    void tell("PATCH", { now: is, again: !!was && upNext(queue).some((e) => e.wish === was) });
  }, [on, party, queue, tell]);

  const start = useCallback(async () => { const made = await tell("POST"); if (made) show(true); return made; }, [tell, show]);
  const end = useCallback(() => tell("DELETE"), [tell]);
  const order = useCallback((ids: string[]) => void tell("PATCH", { order: ids }), [tell]);
  const out = useCallback((id: string) => void tell("DELETE", undefined, `/api/party/${id}`), [tell]);
  return { party: on ? party : null, ...where, start, end, order, out };
}
export type PartyHere = ReturnType<typeof useParty>;
