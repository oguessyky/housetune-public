import { rulesFor } from "../lib/password-rules.ts";
import { Icon } from "./Icon.tsx";

/** What a new password has to be, under its field. Each rule is ticked off while someone types. */
export function Rules({ password, name, id }: { password: string; name: string; id: string }) {
  return <ul className="rules" id={id}>{rulesFor(password, name).map((r) => <li key={r.says} data-met={r.met}><Icon name={r.met ? "check" : "dot"} size={16} /><span>{r.says}</span>{r.met && <span className="sr-only">, done</span>}</li>)}</ul>;
}
