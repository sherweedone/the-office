# The Office · *La Oficina*

**Open-source 3D virtual office for AI agent teams & Grok Bots.**  
*Oficina virtual 3D open-source para equipos de agentes de IA y Grok Bots.*

Built with **React 19**, **Three.js / React Three Fiber**, **TanStack Start**, and **Tailwind CSS v4** — designed with a calm Swiss/Scandinavian architectural studio aesthetic and ready to install as a standalone Desktop App (PWA).

---

## ✨ Features / Funcionalidades

- **Architectural 3D Studio:** Warm oak plank floor, vertical acoustic wood slats, daylight architectural windows, frosted-glass zone dividers, oak & matte-black steel desks, studio chairs, monitors, desk lamps, and indoor plants — all procedural at 60fps with zero heavy external downloads.
- **Calm, Intentional Agent Behavior:** Agents stay grounded at their functional department desks when idle, and walk face-to-face with clean spacing to converse and hand off folders only when actively working or receiving a live order.
- **Precision Camera Controls:** Fixed camera with zero auto-orbit drift. Click any agent to inspect or message them without aggressive camera zoom; drag to orbit, scroll to zoom, or click the **The Office** logo anytime to return cleanly to Home.
- **Direct Webhook Bridge (`POST /api/message-hq`):** Message HQ, an entire department, or any individual agent from the 3D studio and forward instructions to Grok Bot, n8n, Make, or any HTTPS webhook.
- **Live Status Sync (`POST /api/status-sync`):** Push live agent tasks, statuses, and approval items from external automations straight into the 3D office.
- **Installable Desktop App (PWA):** Includes `manifest.webmanifest` so you can install **The Office** directly to your Mac Dock (Safari → *Add to Dock* / Chrome → *Install App*) or Windows desktop.
- **2-Minute Team Customization:** Edit one file (`src/config/office-teams.ts`) to plug in your own departments, colors, and AI agents.

---

## 🚀 Quick Start / Inicio rápido

```bash
git clone https://github.com/sherweedone/the-office.git
cd the-office
npm install
npm run dev
```

Open **http://localhost:8080** in your browser.  
*(Optional)* Copy `.env.example` to `.env` to connect your own webhook or `XAI_API_KEY`.

---

## 🧩 Customize Your Team / Personaliza tu equipo

Open `src/config/office-teams.ts` and edit `OFFICE_ROOMS` and `OFFICE_AGENTS`:

```ts
export const OFFICE_ROOMS = [
  { id: "hq", dept: "Dirección · HQ", shortLabel: "HQ", color: "#e36a2f", spot: { x: 50, y: 50 } },
  // Add or rename your departments...
];

export const OFFICE_AGENTS = [
  { id: "nova", name: "Nova", room: "hq", lead: true, role: "Chief of Staff", note: "Una prioridad clara." },
  // Add your own AI agents...
];
```

---

## 🔌 Webhook & Live Sync API

### 1. Outgoing orders from The Office (`POST /api/message-hq`)
Configure `OFFICE_WEBHOOK_URL` (and optional `OFFICE_WEBHOOK_SECRET`) in `.env` or inside the **Hablar con Dirección** panel. Each message sends:

```json
{
  "source": "the-office",
  "message": "Preparen el lanzamiento de hoy",
  "room": "design",
  "targetType": "department",
  "targetId": "kira",
  "targetName": "Diseño",
  "sentAt": "2026-12-24T22:00:00.000Z"
}
```

### 2. Incoming status sync (`POST /api/status-sync`)
Push live agent states and approval cards into the studio (optional header `x-office-sync: <OFFICE_SYNC_SECRET>`):

```json
{
  "agents": [
    { "id": "nova", "task": "Coordina el sprint", "status": "espera" },
    { "id": "kira", "task": "Ajusta iluminación 3D", "status": "trabajando" }
  ],
  "approvals": [
    {
      "id": "release-1",
      "room": "design",
      "agentName": "Kira",
      "title": "Estudio arquitectónico 3D",
      "body": "Listo para tu visto bueno.",
      "verdict": "later"
    }
  ]
}
```

---

## 🖥️ Install as a Desktop App / Instalar como App de Escritorio

- **macOS (Safari):** Open the app → **File → Add to Dock…**
- **Chrome / Edge / Arc:** Click the **Install** icon in the address bar.

---

## 📄 License

MIT © 2026 — Free to fork, customize, and share.
