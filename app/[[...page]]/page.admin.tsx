import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AdminGate } from "../../components/AdminGate.tsx";
import { AdminHouse } from "../../components/AdminHouse.tsx";
import { pageOf } from "../../lib/pages.ts";

export default async function Page({ params }: { params: Promise<{ page?: string[] }> }) {
  if (!pageOf(`/${((await params).page ?? []).join("/")}`, "admin")) notFound();
  const door = (await headers()).get("x-housetune-door");      // proxy.ts says so, nobody else can
  return door === "in" ? <AdminHouse /> : <AdminGate first={door === "new"} />;
}
