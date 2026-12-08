# QR Self-Order Web App for a Cafe

A monorepo web application enabling table-based QR self-ordering for cafe customers and real-time order queue management for cashiers and staff.

![QR Self-Order UI Preview](./docs/cafe-order-preview.jpg)

---

## Problem & Solution

Customers seated in a quiet reading room far from the main counter previously had to leave their seats to place orders, interrupting the quiet experience. With table-specific QR codes, customers scan and order directly from their browser—no app download or account required—and orders appear immediately on the cashier's screen.

## Order Flow

```mermaid
flowchart LR
    A["Customer Scans Table QR"] --> B["Customer Web App (No Login)"]
    B --> C["Backend API Service"]
    C --> D["Staff & Cashier Live Queue (Sound Alerts)"]
    D --> E["Sales Report (Excel/CSV Export)"]
```

## Monorepo Structure

```text
├── apps/
│   ├── customer/     # Customer-facing QR self-order web app (React + TypeScript + Vite)
│   ├── dashboard/    # Staff & cashier management dashboard (React + TypeScript + Vite)
│   └── api/          # Backend API service
├── docker-compose.yml
├── pnpm-workspace.yaml
└── pnpm-lock.yaml
```

## Key Features

### Customer App (`apps/customer`)
- **Zero-Friction QR Entry:** Table-aware URLs open the menu directly in mobile browsers without login or app installation.
- **Interactive Menu:** Category tabs, product photos, size/temperature variants, and clear "sold out" states.
- **Responsive Cart Flow:** Persistent cart state and smooth checkout feedback.

### Staff & Cashier Dashboard (`apps/dashboard`)
- **Live Order Queue:** Incoming order feed with sound alerts and order history tracking.
- **Menu & Inventory Control:** Product management with photo upload and instant availability toggles.
- **Operations & Reporting:** Table & QR code management, cashier account management, and sales report export (Excel/CSV).

## Engineering Highlights

- **Monorepo Workspace (`pnpm` + Docker Compose):** Shared workspace tooling separating customer-facing, staff-facing, and API concerns while keeping local development and deployment consistent.
- **Predictable Client State & Server Cache:** Combined **Zustand** for lightweight cart/UI state with **TanStack React Query** for synchronized API fetching and cache invalidation.
- **AI-Assisted Development Workflow:** Built iteratively from Software Requirements Specification (SRS) into stage-by-stage implementation, backend test verification, and visual review while maintaining full ownership of product and architecture decisions.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack React Query, Zustand
- **Workspace & Infra:** pnpm Workspaces, Docker Compose

## Environment Variables

Configure environment variables in the respective app directories (`apps/customer`, `apps/dashboard`, `apps/api`) as required by your local setup (e.g., API base URL and database connection in `docker-compose.yml`).

## Getting Started

```bash
pnpm install
```

Run the apps individually via `pnpm` workspace filters:

```bash
pnpm --filter customer dev
pnpm --filter dashboard dev
```

Or spin up the full stack using Docker Compose:

```bash
docker compose up --build
```

---

## Author

**Fadhil Ahmad Izzati**  
- LinkedIn: [linkedin.com/in/fadhilahmad](https://www.linkedin.com/in/fadhilahmad)  
- Email: `fadhilizzati11@gmail.com`  
- GitHub: [github.com/Ragen11](https://github.com/Ragen11)
