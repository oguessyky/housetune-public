import { backupText } from "../../../../lib/links.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(await backupText(), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="housetune-links-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
