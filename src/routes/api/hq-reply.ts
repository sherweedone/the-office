import { createFileRoute } from "@tanstack/react-router";
import { addReply, markRepliesRead, readReplies } from "@/lib/fleet/reply-store";

function authorized(request: Request): boolean {
  const secret = process.env.OFFICE_SYNC_SECRET?.trim();
  if (!secret) return true;
  const header = request.headers.get("x-office-sync")?.trim() ?? "";
  const auth = request.headers.get("authorization")?.trim() ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  return header === secret || bearer === secret;
}

export const Route = createFileRoute("/api/hq-reply")({
  server: {
    handlers: {
      GET: async () => Response.json(readReplies()),
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 8_000) return Response.json({ ok: false, error: "El cuerpo supera 8000 caracteres" }, { status: 413 });
        let body: { action?: unknown; agentId?: unknown; agentName?: unknown; room?: unknown; message?: unknown };
        try {
          body = JSON.parse(raw) as typeof body;
        } catch {
          return Response.json({ ok: false, error: "El cuerpo no es JSON" }, { status: 400 });
        }
        if (body.action === "markRead") {
          return Response.json(markRepliesRead(body.agentId));
        }
        if (!authorized(request)) {
          return Response.json({ ok: false, error: "no autorizado" }, { status: 401 });
        }
        const saved = addReply(body);
        if (!saved.ok) return Response.json(saved, { status: 400 });
        return Response.json(saved);
      },
    },
  },
});
