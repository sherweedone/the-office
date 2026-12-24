/**
 * The Office (La Oficina) — Editable AI Agent Team Configuration
 *
 * Customize your departments, desk colors, and AI agents here.
 * Every department automatically gets its own architectural desk in the 3D studio.
 */

export const ROOM_IDS = [
  "hq",
  "growth",
  "product",
  "design",
  "content",
  "sales",
  "ops",
  "research",
] as const;

export type RoomId = (typeof ROOM_IDS)[number];

export type RoomConfig = {
  id: RoomId;
  dept: string;
  shortLabel: string;
  color: string;
  spot: { x: number; y: number };
};

export type AgentConfig = {
  id: string;
  name: string;
  room: RoomId;
  lead?: boolean;
  role: string;
  note: string;
};

export const OFFICE_ROOMS: RoomConfig[] = [
  { id: "hq", dept: "Dirección · HQ", shortLabel: "HQ", color: "#e36a2f", spot: { x: 50, y: 50 } },
  { id: "growth", dept: "Growth", shortLabel: "Growth", color: "#6d5bd0", spot: { x: 18, y: 16 } },
  { id: "product", dept: "Producto", shortLabel: "Producto", color: "#3a92d0", spot: { x: 50, y: 16 } },
  { id: "design", dept: "Diseño", shortLabel: "Diseño", color: "#d84b73", spot: { x: 82, y: 16 } },
  { id: "content", dept: "Contenido", shortLabel: "Contenido", color: "#3c9a78", spot: { x: 82, y: 50 } },
  { id: "sales", dept: "Ventas", shortLabel: "Ventas", color: "#d4843a", spot: { x: 82, y: 84 } },
  { id: "ops", dept: "QA & Ops", shortLabel: "QA & Ops", color: "#5c9e8f", spot: { x: 50, y: 84 } },
  { id: "research", dept: "Research", shortLabel: "Research", color: "#c97ca5", spot: { x: 18, y: 50 } },
];

export const OFFICE_AGENTS: AgentConfig[] = [
  // Dirección · HQ
  { id: "nova", name: "Nova", room: "hq", lead: true, role: "Chief of Staff", note: "Una prioridad clara, todo el equipo alineado." },
  { id: "atlas", name: "Atlas", room: "hq", role: "Coordinación", note: "Conecta entregables entre departamentos." },

  // Growth
  { id: "sora", name: "Sora", room: "growth", lead: true, role: "Growth Lead", note: "Experimentos rápidos con señal real." },
  { id: "kai", name: "Kai", room: "growth", role: "Paid Media", note: "Optimiza adquisición sin quemar presupuesto." },
  { id: "milo", name: "Milo", room: "growth", role: "SEO & Analytics", note: "Mide lo que realmente convierte." },

  // Producto
  { id: "vega", name: "Vega", room: "product", lead: true, role: "Product Manager", note: "Alcance limpio, impacto medible." },
  { id: "nexo", name: "Nexo", room: "product", role: "Arquitectura", note: "Define flujos y especificaciones técnicas." },
  { id: "rhea", name: "Rhea", room: "product", role: "UX Research", note: "Valida cada hipótesis con usuarios reales." },

  // Diseño
  { id: "kira", name: "Kira", room: "design", lead: true, role: "Directora de Arte", note: "Precisión editorial, cero ruido visual." },
  { id: "silo", name: "Silo", room: "design", role: "Design Systems", note: "Componentes coherentes en toda la interfaz." },
  { id: "orla", name: "Orla", room: "design", role: "Motion & 3D", note: "Movimiento con propósito y ritmo." },

  // Contenido
  { id: "lira", name: "Lira", room: "content", lead: true, role: "Editora Jefe", note: "Historias breves que se leen completas." },
  { id: "bram", name: "Bram", room: "content", role: "Copywriting", note: "Cada titular entra en tres segundos." },
  { id: "taro", name: "Taro", room: "content", role: "Video & Social", note: "Adapta cada pieza al canal correcto." },

  // Ventas
  { id: "zane", name: "Zane", room: "sales", lead: true, role: "Head of Sales", note: "Una oferta clara y un siguiente paso." },
  { id: "cora", name: "Cora", room: "sales", role: "Outbound", note: "Mensajes relevantes, nunca spam." },
  { id: "fenn", name: "Fenn", room: "sales", role: "Partnerships", note: "Alianzas con beneficio mutuo." },

  // QA & Ops
  { id: "dax", name: "Dax", room: "ops", lead: true, role: "QA Lead", note: "Nada se publica sin pasar revisión." },
  { id: "nia", name: "Nia", room: "ops", role: "Automatización", note: "Flujos estables, cero tareas repetitivas." },
  { id: "otis", name: "Otis", room: "ops", role: "Soporte", note: "Respuestas claras en el primer contacto." },

  // Research
  { id: "eris", name: "Eris", room: "research", lead: true, role: "Research Lead", note: "Datos verificados antes de decidir." },
  { id: "juno", name: "Juno", room: "research", role: "Inteligencia de Mercado", note: "Detecta tendencias antes que el ruido." },
];
