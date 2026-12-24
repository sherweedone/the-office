import { useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { ROOM_IDS, leadOf, roomMeta, type RoomId } from "@/lib/fleet/model";
import { membersFor, tasksFor, useProjects, type ProjectMember, type ProjectTask } from "@/lib/fleet/projects";
import { Portrait } from "@/components/fleet/pebble";

export function Results() {
  const tasks = useProjects((s) => s.tasks);
  const members = useProjects((s) => s.members);
  const setTasks = useProjects((s) => s.setTasks);
  const setMembers = useProjects((s) => s.setMembers);
  const reset = useProjects((s) => s.reset);
  const [room, setRoom] = useState<RoomId | "all">("all");
  const visible = ROOM_IDS.filter((id) => room === "all" || id === room);

  return (
    <section>
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-4xl text-paper">Proyectos</h2>
          <p className="text-fog">Proyectos, tareas, departamentos y roles del equipo. Los cambios se guardan en este navegador.</p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-line-dark bg-ink-2 px-4 text-sm text-paper"
        >
          <RotateCcw className="h-4 w-4" />
          Restablecer
        </button>
      </header>
      <div className="mb-4 flex gap-2 overflow-x-auto">
        <Filter label="Todos" active={room === "all"} onClick={() => setRoom("all")} />
        {ROOM_IDS.map((id) => (
          <Filter key={id} label={roomMeta(id).dept} active={room === id} onClick={() => setRoom(id)} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {visible.map((id) => (
          <ProjectCard
            key={id}
            room={id}
            tasks={tasksFor(id, tasks)}
            members={membersFor(id, members)}
            onTasks={(next) => setTasks(id, next)}
            onMembers={(next) => setMembers(id, next)}
          />
        ))}
      </div>
    </section>
  );
}

function ProjectCard({
  room,
  tasks,
  members,
  onTasks,
  onMembers,
}: {
  room: RoomId;
  tasks: ProjectTask[];
  members: ProjectMember[];
  onTasks: (tasks: ProjectTask[]) => void;
  onMembers: (members: ProjectMember[]) => void;
}) {
  const lead = leadOf(room);
  return (
    <article className="rounded-3xl bg-paper p-4 text-ink">
      <div className="flex items-center gap-3">
        <Portrait room={room} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
        <div>
          <h3 className="font-display text-2xl leading-none">{roomMeta(room).dept}</h3>
          <p className="mt-1 text-sm text-mute">
            {lead.name} · {members.length} integrantes
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium">Tareas y proyectos</h4>
          <button
            type="button"
            onClick={() =>
              onTasks([...tasks, { id: `${room}-${Date.now()}`, title: "Nueva tarea", status: "en-marcha" }])
            }
            className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-xs text-paper"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar tarea/proyecto
          </button>
        </div>
        <ul className="mt-2 flex flex-col gap-2">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-center gap-2 rounded-2xl bg-paper-2 px-2 py-1.5">
              <button
                type="button"
                onClick={() =>
                  onTasks(tasks.map((item) => (item.id === task.id ? { ...item, status: item.status === "hecho" ? "en-marcha" : "hecho" } : item)))
                }
                className={`h-8 shrink-0 rounded-full px-2.5 text-[11px] font-medium ${
                  task.status === "hecho" ? "bg-moss text-paper" : "bg-apricot text-ink"
                }`}
              >
                {task.status === "hecho" ? "Hecho" : "En marcha"}
              </button>
              <input
                value={task.title}
                onChange={(event) =>
                  onTasks(tasks.map((item) => (item.id === task.id ? { ...item, title: event.target.value } : item)))
                }
                className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-paper px-2 text-sm"
                aria-label="Título de la tarea"
              />
              <button
                type="button"
                aria-label="Eliminar tarea"
                onClick={() => onTasks(tasks.filter((item) => item.id !== task.id))}
                className="grid h-8 w-8 place-items-center rounded-full text-mute hover:text-ink"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium">Equipo y roles</h4>
          <button
            type="button"
            onClick={() =>
              onMembers([
                ...members,
                { id: `member-${Date.now()}`, name: "Nuevo integrante", role: "Rol", note: "Función" },
              ])
            }
            className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-xs text-paper"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar integrante
          </button>
        </div>
        <ul className="mt-2 flex flex-col gap-2">
          {members.map((member) => (
            <li key={member.id} className="grid gap-1.5 rounded-2xl bg-paper-2 p-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input
                value={member.name}
                onChange={(event) =>
                  onMembers(members.map((item) => (item.id === member.id ? { ...item, name: event.target.value } : item)))
                }
                className="h-9 rounded-xl border border-line bg-paper px-2 text-sm"
                aria-label="Nombre"
              />
              <input
                value={member.role}
                onChange={(event) =>
                  onMembers(members.map((item) => (item.id === member.id ? { ...item, role: event.target.value } : item)))
                }
                className="h-9 rounded-xl border border-line bg-paper px-2 text-sm"
                aria-label="Rol"
              />
              <input
                value={member.note}
                onChange={(event) =>
                  onMembers(members.map((item) => (item.id === member.id ? { ...item, note: event.target.value } : item)))
                }
                className="h-9 rounded-xl border border-line bg-paper px-2 text-sm"
                aria-label="Función"
              />
              <button
                type="button"
                aria-label="Eliminar integrante"
                onClick={() => onMembers(members.filter((item) => item.id !== member.id))}
                className="grid h-9 w-9 place-items-center rounded-full text-mute hover:text-ink"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

function Filter({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 shrink-0 rounded-full px-3 text-sm ${active ? "bg-apricot text-ink" : "bg-ink-2 text-paper"}`}
    >
      {label}
    </button>
  );
}
