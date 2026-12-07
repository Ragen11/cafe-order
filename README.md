# QR Self-Order Web App for a Cafe

A monorepo web application enabling table-based QR self-ordering for cafe customers and real-time order management for cashiers and staff.

![QR Self-Order UI Preview](./docs/preview.svg)

## Problem & Solution

Customers seated in a quiet reading room far from the main counter previously had to leave their seats to place orders. With table-specific QR codes, customers scan and order directly from their browser (no app install or account required), and orders appear immediately on the cashier's dashboard.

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
- Table-specific QR entry flow with zero login friction
- Menu browsing with categories, photos, variants, and clear "sold out" states
- State management with Zustand and data fetching with TanStack React Query

### Staff & Cashier Dashboard (`apps/dashboard`)
- Live order queue with sound alerts and order history
- Menu & product management with photo upload
- Table & QR code management and cashier account management
- Sales report view with Excel/CSV export

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack React Query, Zustand
- **Workspace & Infra:** pnpm Workspaces, Docker Compose

## Getting Started

```bash
pnpm install
```

Run individual apps from their respective directories (or via pnpm workspace filters):

```bash
pnpm --filter customer dev
pnpm --filter dashboard dev
```
