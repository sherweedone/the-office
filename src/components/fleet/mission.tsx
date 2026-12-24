import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, RotateCcw, Send, Sparkles } from "lucide-react";
import { draftFleet } from "@/lib/fleet/draft.functions";
import {
  AGENTS,
  CAMPAIGNS,
  ROOM_IDS,
  agentsIn,
  draftFromGoal,
  leadOf,
  roomMeta,
} from "@/lib/fleet/model";
import { useCampaign, useDesk } from "@/lib/fleet/store";
import { Pebble } from "@/components/fleet/pebble";
import { Studio, type AgentMotion } from "@/components/fleet/studio";
import { markAgentRead, useReplies } from "@/lib/fleet/replies";

export function Mission({ grokOn }: { grokOn: boolean }) {
  const campaign = useCampaign();
  const running = useDesk((state) => state.running);
  const pulse = useDesk((state) => state.pulse);
  const banner = useDesk((state) => state.banner);
  const selected = useDesk((state) => state.selectedAgentId);
  const setSelected = useDesk((state) => state.setSelectedAgent);
  const closeToken = useDesk((state) => state.closeOverlaysToken);
  const setGoal = useDesk((state) => state.setGoal);
  const setCampaign = useDesk((state) => state.setCampaign);
  const setRoom = useDesk((state) => state.setRoom);
  const setRunning = useDesk((state) => state.setRunning);
  const setPulse = useDesk((state) => state.setPulse);
  const setBanner = useDesk((state) => state.setBanner);
  const applyDraft = useDesk((state) => state.applyDraft);
  const source = useDesk((state) => state.overrides[state.campaignId]?.source);
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [briefOpen, setBriefOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const unreadByAgent = useReplies((state) => state.unreadByAgent);
  const totalUnread = useReplies((state) => state.totalUnread);
  const replyPulse = useReplies((state) => state.pulse);
  const pulseAgents = useReplies((state) => state.pulseAgents);
  const tasks = useDesk((state) => state.syncTasks);
  const hqOrder = useDesk((state) => state.hqOrder);

  const busyIds = useMemo(
    () => AGENTS.filter((agent) => /trabajando/i.test(tasks[agent.id] ?? "")).map((agent) => agent.id),
    [tasks],
  );

  const lines = useMemo(() => {
    const next: Record<string, string> = {};
    for (const agent of AGENTS) next[agent.id] = agent.note;
    for (const pack of campaign.packs) Object.assign(next, pack.lines);
    return next;
  }, [campaign]);

  useEffect(() => {
    if (closeToken > 0) setBriefOpen(false);
  }, [closeToken]);

  useEffect(() => {
    if (!running) return;
    let index = 0;
    const timer = window.setInterval(() => {
      setPulse(ROOM_IDS[index % ROOM_IDS.length]);
      index += 1;
    }, 1400);
    return () => window.clearInterval(timer);
  }, [running, setPulse]);

  function onActivity(items: AgentMotion[]) {
    const next: Record<string, string> = {};
    for (const item of items) next[item.id] = item.action;
    setMoves(next);
  }

  async function send() {
    const goal = campaign.goal.trim();
    if (goal.length < 8) {
      setBanner("Escribe un poco más el brief.");
      return;
    }
    setRunning(true);
    setBanner(grokOn ? "El equipo está trabajando con Grok…" : "El equipo está trabajando…");
    const started = Date.now();
    let applied = false;
    try {
      const result = await draftFleet({ data: { goal, client: campaign.client } });
      if (result.ok) {
        const wait = Math.max(0, 2200 - (Date.now() - started));
        await new Promise((resolve) => window.setTimeout(resolve, wait));
        applyDraft(result.draft, "grok");
        applied = true;
      }
    } catch {
      applied = false;
    }
    if (!applied) {
      const wait = Math.max(0, 1600 - (Date.now() - started));
      await new Promise((resolve) => window.setTimeout(resolve, wait));
      applyDraft(draftFromGoal(goal, campaign.client), "local");
    }
  }

  function replay() {
    if (running) return;
    setRunning(true);
    setBanner("Repitiendo la ronda de trabajo…");
    window.setTimeout(() => {
      setRunning(false);
      setPulse(null);
    }, 4200);
  }

  const picked = AGENTS.find((agent) => agent.id === selected);

  return (
    <div className="relative">
      <div className="studio-sky relative h-[68dvh] min-h-[26rem] overflow-hidden rounded-3xl border border-line-dark lg:h-[calc(100dvh-7.5rem)]">
        <Studio
          running={running}
          pulse={pulse}
          lines={lines}
          selectedId={selected}
          onSelect={setSelected}
          onActivity={onActivity}
          onOpenRoom={setRoom}
          busyIds={busyIds}
          order={hqOrder}
          onWrite={(target) =>
            useDesk.getState().setHqCompose({ token: Date.now(), type: target.type, id: target.id })
          }
          replyPulse={replyPulse}
          replyAgents={pulseAgents}
          unreadByAgent={unreadByAgent}
          onReplyOpen={(agentId) => {
            setSelected(agentId);
            useDesk.getState().setHqCompose({ token: Date.now(), type: "agent", id: agentId });
            void markAgentRead(agentId);
          }}
        />

        {/* Mobile room quick-select */}
        <div className="absolute inset-x-2 top-2 z-20 flex gap-2 overflow-x-auto lg:hidden">
          {ROOM_IDS.map((id) => {
            const lead = leadOf(id);
            const on = selected === lead.id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelected(on ? null : lead.id)}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-2 pr-3 text-xs font-medium ${
                  on ? "bg-apricot text-ink" : "border border-white/10 bg-ink/80 text-paper backdrop-blur-md"
                }`}
              >
                <Pebble room={id} className="h-7 w-7" />
                {lead.name}
              </button>
            );
          })}
        </div>

        {picked ? (
          <p className="absolute left-2 right-2 top-14 z-20 truncate rounded-full border border-white/10 bg-ink/85 px-3 py-1.5 text-xs text-paper backdrop-blur-md lg:hidden">
            {picked.name}: {moves[picked.id] ?? picked.note}
          </p>
        ) : null}

        {/* Left team panel: collapsed pill by default */}
        {!teamOpen ? (
          <button
            type="button"
            onClick={() => setTeamOpen(true)}
            className={`absolute top-3 left-3 z-20 hidden h-11 items-center gap-2 rounded-full border border-white/10 bg-ink/85 px-3.5 text-sm text-paper shadow-xl backdrop-blur-md transition-all duration-300 ease-out lg:inline-flex ${
              replyPulse > 0 ? "office-nudge" : ""
            }`}
            key={`team-pill-${replyPulse}`}
          >
            <span className="font-display text-base">El equipo</span>
            <span className="text-[11px] text-fog">{AGENTS.length}</span>
            {totalUnread > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center gap-1 rounded-full bg-apricot px-1.5 text-[11px] font-semibold text-ink">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
                {totalUnread}
              </span>
            ) : null}
            <ChevronRight className="h-4 w-4 text-fog" aria-hidden="true" />
          </button>
        ) : (
          <aside
            key={`team-panel-${replyPulse}`}
            className={`absolute top-3 left-3 z-20 hidden max-h-[60%] w-56 origin-top-left flex-col overflow-hidden rounded-3xl border border-white/10 bg-ink/80 text-paper shadow-xl backdrop-blur-md transition-all duration-300 ease-out lg:flex ${
              replyPulse > 0 ? "office-nudge" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-xl">El equipo</h2>
                <p className="text-[11px] text-fog">{AGENTS.length} agentes</p>
              </div>
              <button
                type="button"
                onClick={() => setTeamOpen(false)}
                aria-label="Minimizar El equipo"
                className="grid h-8 w-8 place-items-center rounded-full bg-white/5 text-fog hover:text-paper"
              >
                <ChevronDown className="h-4 w-4 -rotate-90" />
              </button>
            </div>
            <div className="flex flex-col gap-3 overflow-y-auto px-2 pb-3">
              {ROOM_IDS.map((id) => (
                <section key={id}>
                  <h3 className="px-2 text-[11px] font-medium tracking-wide text-fog/80 uppercase">
                    {roomMeta(id).dept}
                  </h3>
                  <ul className="mt-1">
                    {agentsIn(id).map((agent) => {
                      const on = selected === agent.id;
                      const unread = unreadByAgent[agent.id] ?? 0;
                      const nudged = pulseAgents.includes(agent.id) && replyPulse > 0;
                      return (
                        <li key={agent.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(on ? null : agent.id);
                              if (unread > 0) {
                                useDesk.getState().setHqCompose({ token: Date.now(), type: "agent", id: agent.id });
                                void markAgentRead(agent.id);
                              }
                            }}
                            className={`flex w-full items-start gap-2 rounded-2xl px-2 py-1.5 text-left transition ${
                              on ? "bg-apricot text-ink" : "text-paper hover:bg-white/5"
                            } ${nudged ? "office-nudge" : ""}`}
                          >
                            <Pebble room={agent.room} className="mt-0.5 h-7 w-7 shrink-0" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium leading-tight">{agent.name}</span>
                              <span className={`block truncate text-[11px] ${on ? "text-ink/80" : "text-fog"}`}>
                                {tasks[agent.id] || moves[agent.id] || agent.note}
                              </span>
                            </span>
                            {unread > 0 ? (
                              <span className="mt-0.5 inline-flex h-5 min-w-5 items-center gap-1 rounded-full bg-apricot px-1.5 text-[11px] font-semibold text-ink">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
                                {unread}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </aside>
        )}

        {/* Bottom-right Brief / Nuevo objetivo trigger (collapsed by default) */}
        {!briefOpen ? (
          <button
            type="button"
            onClick={() => setBriefOpen(true)}
            className="absolute right-3 bottom-3 z-30 inline-flex h-11 items-center gap-2 rounded-full border border-white/15 bg-paper px-4 text-sm font-medium text-ink shadow-xl transition hover:brightness-95"
          >
            <Sparkles className="h-4 w-4 text-apricot" aria-hidden="true" />
            <span>Nuevo objetivo</span>
          </button>
        ) : (
          <aside className="absolute right-3 bottom-3 z-30 flex max-h-[calc(100%-1.5rem)] w-[min(23rem,calc(100%-1.5rem))] flex-col gap-3.5 overflow-y-auto rounded-3xl border border-line bg-paper p-5 text-ink shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl leading-tight">Nuevo objetivo</h2>
                <p className="mt-0.5 text-xs text-mute">
                  {grokOn ? "Grok redacta el plan. Tú apruebas." : "Borrador local listo para tu aprobación."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBriefOpen(false)}
                aria-label="Minimizar panel de objetivo"
                title="Minimizar"
                className="inline-flex h-9 items-center gap-1 rounded-full border border-line bg-paper-2 px-3 text-xs font-medium text-mute transition hover:text-ink"
              >
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                <span>Minimizar</span>
              </button>
            </div>

            <label className="block text-xs font-medium text-mute">
              Proyecto
              <select
                value={campaign.id}
                onChange={(event) => setCampaign(event.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-line bg-paper-2 px-3 text-sm text-ink"
              >
                {CAMPAIGNS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.menu}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-mute">
              Brief para el equipo
              <textarea
                suppressHydrationWarning
                value={campaign.goal}
                onChange={(event) => setGoal(event.target.value)}
                rows={4}
                className="mt-1 min-h-[7.5rem] w-full resize-y rounded-2xl border border-line bg-paper-2 p-3 text-sm leading-relaxed text-ink"
                aria-label="Brief para el equipo"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void send()}
                disabled={running}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-apricot px-4 text-sm font-medium text-ink transition hover:brightness-105 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {running ? "Trabajando…" : "Enviar equipo"}
              </button>
              <button
                type="button"
                onClick={replay}
                disabled={running}
                title="Repetir animación"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-line bg-paper-2 px-4 text-sm font-medium text-ink transition hover:bg-line/30 disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Repetir
              </button>
            </div>

            {banner ? <p className="text-xs font-medium text-apricot">{banner}</p> : null}
            {source ? (
              <p className="text-xs text-mute">
                {source === "grok" ? "Último pase: redactado por Grok." : "Último pase: borrador local."}
              </p>
            ) : null}

            <div className="border-t border-line pt-3">
              <h3 className="font-display text-lg">Entregas</h3>
              <ul className="mt-2 flex flex-col gap-2.5">
                {campaign.handovers.map((item) => (
                  <li key={item.id} className="rounded-xl bg-paper-2 px-3 py-2 text-xs">
                    <p className="font-medium text-ink">
                      {item.from} → {item.to}
                    </p>
                    <p className="mt-0.5 text-mute">{item.note}</p>
                  </li>
                ))}
                {campaign.handovers.length === 0 ? (
                  <li className="text-xs text-mute">Todavía no hay entregas entre salas.</li>
                ) : null}
              </ul>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
