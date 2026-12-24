import type { RoomId } from "@/lib/fleet/model";

export function Portrait({
  room,
  alt,
  className,
}: {
  room: RoomId;
  alt: string;
  className?: string;
}) {
  return (
    <span role="img" aria-label={alt} className={`inline-block ${className ?? "h-14 w-14"}`}>
      <Pebble room={room} className="h-full w-full" />
    </span>
  );
}

export function Pebble({ room, className }: { room: RoomId; className?: string }) {
  const tint = `var(--room-${room})`;
  return (
    <span className={`relative block ${className ?? "h-8 w-8"}`} aria-hidden="true">
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${tint} 50%, white), ${tint} 42%, color-mix(in srgb, ${tint} 70%, black))`,
          boxShadow: "inset -3px -5px 7px color-mix(in srgb, black 28%, transparent)",
        }}
      />
      <span className="absolute rounded-full bg-ink" style={{ left: "27%", top: "30%", width: "18%", height: "32%" }} />
      <span className="absolute rounded-full bg-ink" style={{ right: "27%", top: "30%", width: "18%", height: "32%" }} />
      <span className="absolute rounded-full bg-paper" style={{ left: "33%", top: "34%", width: "7%", height: "7%" }} />
      <span className="absolute rounded-full bg-paper" style={{ right: "33%", top: "34%", width: "7%", height: "7%" }} />
    </span>
  );
}
