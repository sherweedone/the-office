import { useEffect, useState, type ComponentType } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { RoomId } from "@/lib/fleet/model";
import { resetStudioCamera, zoomStudio } from "@/lib/fleet/zoom";
import type { HqOrder } from "@/lib/fleet/store";

export type AgentMotion = { id: string; action: string };

export type StudioProps = {
  running?: boolean;
  pulse?: RoomId | null;
  lines?: Record<string, string>;
  onlyRoom?: RoomId;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onActivity?: (items: AgentMotion[]) => void;
  onOpenRoom?: (room: RoomId) => void;
  busyIds?: string[];
  order?: HqOrder | null;
  onWrite?: (target: { type: "agent" | "department"; id: string }) => void;
  replyPulse?: number;
  replyAgents?: string[];
  unreadByAgent?: Record<string, number>;
  onReplyOpen?: (agentId: string) => void;
};

export function Studio(props: StudioProps) {
  const [Scene, setScene] = useState<ComponentType<StudioProps> | null>(null);

  useEffect(() => {
    let live = true;
    import("./studio-scene").then((mod) => {
      if (live) setScene(() => mod.StudioScene);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      {Scene ? (
        <Scene {...props} />
      ) : (
        <div className="grid h-full place-items-center px-6 text-center text-sm text-fog">
          Preparando el estudio 3D…
        </div>
      )}
      <div className="absolute bottom-3 left-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          aria-label="Acercar"
          title="Acercar"
          onClick={() => zoomStudio(-1)}
          className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-ink/80 text-paper shadow-lg backdrop-blur-md transition hover:bg-ink"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Alejar"
          title="Alejar"
          onClick={() => zoomStudio(1)}
          className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-ink/80 text-paper shadow-lg backdrop-blur-md transition hover:bg-ink"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Restablecer cámara"
          title="Restablecer cámara"
          onClick={() => resetStudioCamera()}
          className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-ink/80 text-fog shadow-lg backdrop-blur-md transition hover:bg-ink hover:text-paper"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
