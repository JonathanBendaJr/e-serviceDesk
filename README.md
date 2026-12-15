# e-ServiceDesk — MISD IT Support Ticketing System

A full-featured IT helpdesk and e-ticketing web application built for the **Management Information Systems Division (MISD)** of **LIST** (Liberia Institute of Statistics and Geo-Information Services). It provides end-to-end ticket lifecycle management, live dashboards, SLA tracking, and multi-role access control.

---

## Features

- **Ticket Management** — Create, assign, track, and resolve support tickets with priority levels and SLA enforcement
- **Role-Based Access** — Admin, Agent, and End-User roles with scoped views and permissions
- **Live Display Dashboard** — TV-optimized real-time overview of open tickets, agent activity, and queue status
- **Knowledge Base** — Self-service articles to reduce repeat ticket volume
- **Announcements** — Broadcast system-wide notices to all users
- **Team & User Management** — Manage agents, teams, departments, divisions, and units
- **SLA Reports & Scorecards** — Track response/resolution times and agent performance
- **Organization Settings** — Upload org logo (updates sidebar, display board, and browser favicon instantly), set timezone, contact info
- **Theme System** — Preset colour themes (Christmas, Easter, etc.), custom colour pickers for navbar/sidebar and page background, and dark/light mode toggle
- **Working Hours Configuration** — Define support hours that affect SLA calculations
- **Notifications** — In-app notification centre with unread badge

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 |
| Language | TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS v3 (class-based dark mode) |
| Icons | Lucide React |
| State | React Context API |
| Persistence | localStorage + BroadcastChannel (cross-tab sync) |

---

## Getting Started

### Prerequisites

- Node.js 18+
- npm 9+

### Installation

```bash
# Clone the repository
git clone https://github.com/JonathanBendaJr/e-serviceDesk.git
cd e-serviceDesk

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`.

### Build for Production

```bash
npm run build      # outputs to /dist
npm run preview    # preview the production build locally
```

---

## Project Structure

```
src/
├── components/
│   ├── layout/        # AppLayout, Header, Sidebar
│   └── ui/            # Shared UI components
├── context/           # React Context providers
│   ├── AuthContext     # Authentication & session
│   ├── OrgContext      # Organisation profile, logo, favicon
│   ├── ThemeContext    # Dark mode, colour presets, custom colours
│   ├── TicketContext   # Ticket CRUD and state
│   └── WorkingHoursContext
├── data/              # Mock seed data
├── pages/
│   ├── tickets/       # AllTickets, MyTickets, AssignedTickets, TeamTickets, TicketDetail
│   ├── Dashboard.tsx
│   ├── Display.tsx    # Live TV dashboard
│   ├── KnowledgeBase.tsx
│   ├── Settings.tsx
│   └── ...
└── types/             # Shared TypeScript interfaces
```

---

## Default Login

> These are mock credentials for development. Replace with real authentication before deploying to production.

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@list.gov.lr | password |
| Agent | agent@list.gov.lr | password |
| User | user@list.gov.lr | password |

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push to the branch: `git push origin feature/your-feature`
5. Open a Pull Request

---

## License

This project is proprietary software developed for internal use by LIST MISD. All rights reserved.

---

*Developed and maintained by the Management Information Systems Division (MISD), LIST.*
