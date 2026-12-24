// What each side of Housetune is called (D93). On a PC the admin side is only ever localhost; on a NAS each side is a device of its own
// in the tailnet, with a name of its own.

type Said = Record<string, string | undefined>;
/** `made-up`, `made-up.ts.net` or the address as it was copied. Nothing when it is not a tailnet, such as the words that stand there until it is filled in. */
function tailnet(said = ""): string | null {
  const name = /^(?:https?:\/\/)?([a-z0-9][a-z0-9-]*)(?:\.ts\.net)?[./]*$/.exec(said.trim().toLowerCase())?.[1];
  return name ? `${name}.ts.net` : null;
}
function named(device: string | undefined, said: Said): string[] {
  const at = tailnet(said.HOUSETUNE_TAILNET), name = device?.trim().toLowerCase();
  return at && name && /^[a-z0-9][a-z0-9-]*$/.test(name) ? [`${name}.${at}`] : [];
}

/** The tailnet this Housetune is in, when it runs on a NAS. */
export const tailnetOf = (said: Said = process.env) => tailnet(said.HOUSETUNE_TAILNET);
/** The one name the admin side answers to besides localhost. None on a PC. */
export const adminNames = (said: Said = process.env) => named(said.HOUSETUNE_ADMIN_NAME, said);
/** What the listening side is called for the people who are invited. */
export const listenNames = (said: Said = process.env) => {
  const whole = (said.HOUSETUNE_LISTEN_ADDRESS ?? "").split(",").map((n) => n.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[:/].*$/, "")).filter(Boolean);
  return whole.length ? whole : named(said.HOUSETUNE_LISTEN_NAME, said);
};
