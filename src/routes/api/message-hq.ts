import { createFileRoute } from "@tanstack/react-router";
import { deliverHq, hqPublic, rememberSecret, saveHq, webhookReach } from "@/lib/fleet/hq-relay";

function headerSecret(request: Request): string | undefined {
  return request.headers.get("x-office-webhook-key") ?? undefined;
}

export const Route = createFileRoute("/api/message-hq")({
  server: {
    handlers: {
      GET: async () => Response.json({ ...hqPublic(), reach: await webhookReach() }),
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 8_000) return Response.json({ ok: false, error: "El cuerpo supera 8000 caracteres" }, { status: 413 });
        let body: { message?: unknown; room?: unknown; secret?: unknown; webhookUrl?: unknown; targetType?: unknown; targetId?: unknown };
        try {
          body = JSON.parse(raw) as typeof body;
        } catch {
          return Response.json({ ok: false, error: "El cuerpo no es JSON" }, { status: 400 });
        }
        const carried = headerSecret(request) || (typeof body.secret === "string" ? body.secret : undefined);
        if (carried) rememberSecret(carried);
        if (typeof body.webhookUrl === "string" || (typeof body.secret === "string" && typeof body.message !== "string")) {
          const saved = saveHq({
            secret: typeof body.secret === "string" ? body.secret : carried,
            webhookUrl: typeof body.webhookUrl === "string" ? body.webhookUrl : undefined,
          });
          if (!saved.ok) return Response.json(saved, { status: 400 });
          if (typeof body.message !== "string") return Response.json({ ok: true, ...hqPublic(), reach: await webhookReach() });
        }
        const sent = await deliverHq({
          message: typeof body.message === "string" ? body.message : "",
          room: typeof body.room === "string" ? body.room : undefined,
          targetType: typeof body.targetType === "string" ? body.targetType : undefined,
          targetId: typeof body.targetId === "string" ? body.targetId : undefined,
          secret: carried,
        });
        const status = sent.ok ? 200 : sent.error.startsWith("Falta") || sent.error.startsWith("Escribe") ? 400 : 502;
        return Response.json({ ...sent, ...hqPublic(), reach: await webhookReach() }, { status });
      },
    },
  },
});
