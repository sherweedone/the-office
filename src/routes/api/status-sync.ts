import { createFileRoute } from "@tanstack/react-router";
import { applySync, readSync } from "@/lib/fleet/sync-store";

function denied(request: Request): Response | null {
  const secret = process.env.OFFICE_SYNC_SECRET?.trim();
  if (secret && request.headers.get("x-office-sync") !== secret) {
    return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
  }
  return null;
}

export const Route = createFileRoute("/api/status-sync")({
  server: {
    handlers: {
      GET: async () => Response.json(readSync()),
      POST: async ({ request }) => {
        const blocked = denied(request);
        if (blocked) return blocked;
        const raw = await request.text();
        if (raw.length > 80_000) return Response.json({ ok: false, error: "demasiado grande" }, { status: 413 });
        try {
          const snapshot = applySync(JSON.parse(raw) as unknown);
          return Response.json({ ok: true, snapshot });
        } catch {
          return Response.json({ ok: false, error: "json inválido" }, { status: 400 });
        }
      },
    },
  },
});
