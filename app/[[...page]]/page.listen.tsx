import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Gate } from "../../components/Gate.tsx";
import { Guest } from "../../components/Guest.tsx";
import { ListenHouse } from "../../components/ListenHouse.tsx";
import { pageOf } from "../../lib/pages.ts";
import { atParty } from "../../lib/parties.ts";
import { invited } from "../../lib/people.ts";

export default async function Page({ params }: { params: Promise<{ page?: string[] }> }) {
  const page = pageOf(`/${((await params).page ?? []).join("/")}`, "listen"), pass = (await headers()).get("x-housetune-pass");      // proxy.ts says so, nobody else can
  if (!page) notFound();
  if (page.name === "join") { const known = await invited(page.code); return <Gate join={known ? { code: page.code, name: known.name } : "old"} />; }
  if (page.name === "party") { const at = pass ? await atParty(pass) : null; return <Guest code={page.code} inside={!!at && (!page.code || page.code === at.code)} />; }      // there the pass is a guest's
  return pass ? <ListenHouse /> : <Gate />;
}
