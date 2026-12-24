import { create } from "zustand";
import { persist } from "zustand/middleware";
import { AGENTS, ROOM_IDS, agentsIn, type RoomId } from "@/lib/fleet/model";

export type TaskStatus = "en-marcha" | "hecho";

export type ProjectTask = {
  id: string;
  title: string;
  status: TaskStatus;
};

export type ProjectMember = {
  id: string;
  name: string;
  role: string;
  note: string;
};

type ProjectsState = {
  tasks: Record<string, ProjectTask[]>;
  members: Record<string, ProjectMember[]>;
  setTasks: (room: RoomId, tasks: ProjectTask[]) => void;
  setMembers: (room: RoomId, members: ProjectMember[]) => void;
  reset: () => void;
};

function defaultTasks(): Record<string, ProjectTask[]> {
  const tasks: Record<string, ProjectTask[]> = {};
  for (const room of ROOM_IDS) {
    tasks[room] = [
      { id: `${room}-t1`, title: "Coordinar el encargo activo", status: "en-marcha" },
      { id: `${room}-t2`, title: "Preparar la siguiente entrega", status: "en-marcha" },
    ];
  }
  return tasks;
}

function defaultMembers(): Record<string, ProjectMember[]> {
  const members: Record<string, ProjectMember[]> = {};
  for (const room of ROOM_IDS) {
    members[room] = agentsIn(room).map((agent) => ({
      id: agent.id,
      name: agent.name,
      role: agent.role,
      note: agent.note,
    }));
  }
  return members;
}

export const useProjects = create<ProjectsState>()(
  persist(
    (set, get) => ({
      tasks: defaultTasks(),
      members: defaultMembers(),
      setTasks: (room, tasks) => set({ tasks: { ...get().tasks, [room]: tasks } }),
      setMembers: (room, members) => set({ members: { ...get().members, [room]: members } }),
      reset: () => set({ tasks: defaultTasks(), members: defaultMembers() }),
    }),
    { name: "the-office-projects-v1" },
  ),
);

export function membersFor(room: RoomId, stored: Record<string, ProjectMember[]>): ProjectMember[] {
  return stored[room] ?? agentsIn(room).map((agent) => ({ id: agent.id, name: agent.name, role: agent.role, note: agent.note }));
}

export function tasksFor(room: RoomId, stored: Record<string, ProjectTask[]>): ProjectTask[] {
  return stored[room] ?? [];
}

void AGENTS;
