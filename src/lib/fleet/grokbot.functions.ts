import { createServerFn } from "@tanstack/react-start";
import { applySync, readSync, type SyncSnapshot } from "@/lib/fleet/sync-store";

function guard(requestSecret: string | null): string | null {
  const secret = process.env.OFFICE_SYNC_SECRET?.trim();
  if (secret && requestSecret !== secret) return "no autorizado";
  return null;
}

export const syncStatus = createServerFn({ method: "GET" }).handler(async () => readSync());

export const syncApply = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as { payload?: unknown; secret?: unknown };
    const secret = typeof data?.secret === "string" ? data.secret : "";
    const blocked = guard(secret || null);
    if (blocked) throw new Error("La sincronización no está autorizada");
    if (!data?.payload || typeof data.payload !== "object") throw new Error("El JSON no tiene agentes ni aprobaciones");
    return { payload: data.payload };
  })
  .handler(async ({ data }): Promise<SyncSnapshot> => applySync(data.payload));
