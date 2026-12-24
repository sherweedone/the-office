import { useEffect, useState } from "react";
import { BadgeCheck, DoorOpen, Images, LayoutGrid, ScrollText } from "lucide-react";
import { grokStatus } from "@/lib/fleet/draft.functions";
import { isClosed, verdictKey } from "@/lib/fleet/model";
import { useCampaign, useDesk, type ViewId } from "@/lib/fleet/store";
import { Portrait } from "@/components/fleet/pebble";
import { GrokBotButton } from "@/components/fleet/grokbot";
import { HqChannelButton } from "@/components/fleet/hq-channel";
import { Mission } from "@/components/fleet/mission";
import { Rooms } from "@/components/fleet/rooms";
import { Results } from "@/components/fleet/results";
import { Approve } from "@/components/fleet/approve";
import { Brief } from "@/components/fleet/brief";
import { startReplyPolling, useReplies } from "@/lib/fleet/replies";

const NAV: { id: ViewId; label: string; icon: typeof LayoutGrid }[] = [
  { id: "mission", label: "Mesa", icon: LayoutGrid },
  { id: "rooms", label: "Salas", icon: DoorOpen },
  { id: "results", label: "Proyectos", icon: Images },
  { id: "approve", label: "Aprobaciones", icon: BadgeCheck },
  { id: "brief", label: "Brief", icon: ScrollText },
];

export function Desk() {
  const view = useDesk((state) => state.view);
  const setView = useDesk((state) => state.setView);
  const goHome = useDesk((state) => state.goHome);
  const campaign = useCampaign();
  const campaignId = useDesk((state) => state.campaignId);
  const verdicts = useDesk((state) => state.verdicts);
  const [grokOn, setGrokOn] = useState(false);
  const totalUnread = useReplies((state) => state.totalUnread);

  useEffect(() => {
    const finish = () => useDesk.setState({ hydrated: true });
    const unsub = useDesk.persist.onFinishHydration(finish);
    if (useDesk.persist.hasHydrated()) finish();
    return unsub;
  }, []);

  useEffect(() => startReplyPolling(), []);

  useEffect(() => {
    grokStatus()
      .then((result) => setGrokOn(result.enabled))
      .catch(() => setGrokOn(false));
  }, []);

  const done = campaign.packs.reduce((sum, pack) => sum + pack.count, 0);
  const waiting = campaign.reviews.filter((item) => !isClosed(verdicts[verdictKey(campaignId, item.id)])).length;

  return (
    <div className="min-h-dvh bg-ink text-paper">
      <header className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={goHome}
          aria-label="Ir al inicio de The Office"
          className="group flex min-w-0 items-center gap-2.5 rounded-2xl pr-2 text-left transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-apricot"
        >
          <Portrait room="hq" alt="The Office" className="h-10 w-10 shrink-0 rounded-full object-cover" />
          <div className="min-w-0">
            <p className="font-display text-xl leading-none tracking-tight">
              The <span className="italic text-apricot">Office</span>
            </p>
            <p className="truncate text-[11px] text-fog">
              La Oficina · {grokOn ? "Grok en línea" : "Estudio local"}
            </p>
          </div>
        </button>
        <nav className="mx-auto hidden items-center gap-1 rounded-full bg-ink-2 p-1 lg:flex" aria-label="Secciones">
          {NAV.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={view === item.id}
              count={item.id === "approve" ? waiting : item.id === "rooms" && totalUnread > 0 ? totalUnread : undefined}
              onClick={() => setView(item.id)}
            />
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <HqChannelButton />
          <GrokBotButton />
          <div className="hidden gap-2 sm:flex">
            <Count label="listos" value={done} />
            <Count label="esperan un sí" value={waiting} />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 pb-24 lg:pb-10">
        {view === "mission" ? <Mission grokOn={grokOn} /> : null}
        {view === "rooms" ? <Rooms grokOn={grokOn} /> : null}
        {view === "results" ? <Results /> : null}
        {view === "approve" ? <Approve /> : null}
        {view === "brief" ? <Brief /> : null}
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line-dark bg-ink px-2 py-2 lg:hidden"
        aria-label="Secciones"
      >
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setView(item.id)}
            className={`relative flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-xs ${
              view === item.id ? "text-apricot" : "text-fog"
            }`}
          >
            <item.icon className="h-5 w-5" aria-hidden="true" />
            <span>{item.label}</span>
            {item.id === "rooms" && totalUnread > 0 ? (
              <span className="absolute top-0 right-3 grid h-4 min-w-4 place-items-center rounded-full bg-apricot px-1 text-[10px] font-medium text-ink">
                {totalUnread}
              </span>
            ) : null}
          </button>
        ))}
      </nav>
    </div>
  );
}

function NavButton({
  item,
  active,
  count,
  onClick,
}: {
  item: { id: ViewId; label: string; icon: typeof LayoutGrid };
  active: boolean;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm transition ${
        active ? "bg-paper font-medium text-ink" : "text-fog hover:text-paper"
      }`}
    >
      <item.icon className="h-4 w-4" aria-hidden="true" />
      <span>{item.label}</span>
      {count ? (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-apricot px-1.5 text-xs font-medium text-ink">
          {count}
        </span>
      ) : null}
    </button>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline gap-1.5 rounded-full bg-ink-2 px-3 py-2 text-xs">
      <span className="font-display text-base tabular-nums text-paper">{value}</span>
      <span className="text-fog">{label}</span>
    </div>
  );
}
