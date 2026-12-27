import { call } from "./kept.ts";

/** Saves a file that Housetune makes. The page fetches it, as whoever is signed in: a browser, or a program that downloads for it, may ask without saying who it is, and is turned away. False: it did not come. */
export async function saveFile(url: string, name: string): Promise<boolean> {
  try {
    const answer = await call(url);
    if (!answer.ok) return false;
    const at = URL.createObjectURL(await answer.blob()), link = document.createElement("a");
    link.href = at; link.download = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "")?.[1] ?? name;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(at), 60_000);
    return true;
  } catch { return false; }
}
