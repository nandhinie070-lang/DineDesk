# DineDesk – Restaurant Ordering & Management Platform

DineDesk is a full-stack restaurant ordering, table reservation, kitchen operations, and management platform built with React, TypeScript, Tailwind CSS, Express, Drizzle ORM, Firebase Authentication, and PostgreSQL.

---

## Features

- **Customer Storefront**:
  - Editorial homepage with featured dishes, seasonal offers, categories, and verified guest reviews from PostgreSQL.
  - Searchable, filterable Menu with category tabs, Vegetarian / Non-Vegetarian filters, and real-time availability status.
  - Dish Details view with ingredients, prep times, custom instructions, and guest reviews.
  - Slide-over Shopping Bag and Checkout supporting Dine-In (with table selection), Pickup, and Delivery, server-calculated totals/taxes, Cash at Restaurant, and clearly labelled DEMO online payment verification.
  - Table Reservations with date/time/party-size filtering and PostgreSQL transactional + unique-index overlap prevention.
  - Live Order Tracking polling kitchen progress (`Pending → Confirmed → Preparing → Ready → Completed`).
  - Guest Profile management, order history, and reservation history.
- **Kitchen Dashboard** (`KITCHEN` & `ADMIN`):
  - Live auto-polling incoming ticket queue with new-order alerts.
  - Order cards displaying items, quantities, special notes, service type, and table assignments.
  - One-click preparation status progression persisted to PostgreSQL.
- **Admin Dashboard** (`ADMIN` only):
  - Overview KPIs & Revenue Reports (Today's sales, 7-day revenue breakdown, 30-day revenue, popular dishes, reservation statistics).
  - Menu & Category CRUD with secure food image upload (`/api/admin/upload-image`).
  - Full Order management, Table floor-plan management, Reservation approval/rejection, Customer account status control, and Kitchen Staff provisioning.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Vite 8
- **Backend**: Node.js, Express 4, Zod validation, `tsx`
- **Database**: PostgreSQL (Google Cloud SQL) with Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `pg`)
- **Authentication & Security**: Firebase Authentication (Google Sign-In + Admin ID Token verification), `scrypt` password hashing, HMAC-SHA256 session tokens, role-based access control (`CUSTOMER`, `KITCHEN`, `ADMIN`), sliding-window rate limiting.

> **Environment Note**: AI Studio's Node.js + Cloud SQL environment runs Express + Drizzle ORM on PostgreSQL rather than Next.js + Prisma, preserving full relational schema integrity, migrations, transactions, and REST APIs.

---

## Project Structure

```text
├── server.ts                       # Express server entry point + Vite dev middleware
├── index.html                      # HTML shell & typography imports
├── src/
│   ├── App.tsx                     # SPA router & shell
│   ├── index.css                   # Tailwind v4 design system tokens
│   ├── shared/types.ts             # Shared DTOs & domain constants
│   ├── db/
│   │   ├── schema.ts               # Normalized 11-table PostgreSQL schema
│   │   ├── index.ts                # pg.Pool + Drizzle instance
│   │   ├── drizzle.config.ts       # Drizzle Kit migration config
│   │   └── seed.ts                 # Idempotent database seed script
│   ├── lib/
│   │   ├── firebase.ts             # Client Firebase Auth + Bearer helper
│   │   ├── firebase-admin.ts       # Server Firebase Admin token verifier
│   │   └── security.ts             # scrypt hashing, HMAC sessions, rate limiter
│   ├── server/
│   │   ├── middleware/auth.ts      # Server auth & RBAC middleware
│   │   ├── validators.ts           # Zod request schemas & URL sanitizer
│   │   └── routes/                 # authRoutes, menuRoutes, orderRoutes, reservationRoutes, adminRoutes
│   ├── context/AppContext.tsx      # Auth, cart, routing & toast state
│   ├── components/                 # Navbar, Footer, CartDrawer, DishMedia, ToastContainer
│   └── pages/                      # Home, Menu, DishDetail, Reservation, Orders, Profile, Auth, Kitchen, Admin
└── tests/
    └── api.test.ts                 # Unit & live API integration test suite
```

---

## Database Schema (PostgreSQL)

1. `roles` (`CUSTOMER`, `KITCHEN`, `ADMIN`)
2. `users` (Firebase UID / scrypt password hash, role FK, active flag)
3. `food_categories`
4. `menu_items` (FK to `food_categories`, availability, featured, dietary flags)
5. `restaurant_tables` (table number, capacity, dining area)
6. `reservations` (FKs to `users` and `restaurant_tables`, partial unique index `uniq_active_table_slot` preventing overlapping bookings)
7. `orders` (order number, type, totals calculated server-side)
8. `order_items` (snapshots `item_name_snapshot` and `unit_price_cents_snapshot` so historical orders stay intact if a menu item is later deleted)
9. `payments` (method, status, transaction ref, `is_demo` flag)
10. `reviews` (guest & dish reviews)
11. `auth_bootstrap` (locks one-time first-run admin setup after claimed)

---

## Setup & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables** (see `.env.example`):
   - `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`
   - Optional: `ADMIN_PASSCODE`
3. **Push schema / generate migrations & seed**:
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
4. **Run development server** (port `3000`):
   ```bash
   npm run dev
   ```
5. **Run TypeScript check, production build, and tests**:
   ```bash
   npm run lint
   npm run build
   npm test
   ```

---

## REST API Overview

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`, `GET /api/auth/bootstrap-status`, `POST /api/auth/claim-admin`, `POST /api/auth/admin-passcode`
- **Menu & Reviews**: `GET /api/menu`, `GET /api/menu/:id`, `GET /api/reviews`, `POST /api/reviews`, `POST /api/admin/categories`, `POST /api/admin/menu`, `PATCH /api/admin/menu/:id`, `DELETE /api/admin/menu/:id`, `POST /api/admin/upload-image`
- **Orders & Payments**: `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/cancel`, `GET /api/payments/:orderId`, `POST /api/payments/:orderId/verify`
- **Tables & Reservations**: `GET /api/tables`, `GET /api/reservations`, `POST /api/reservations`, `POST /api/reservations/:id/cancel`, `PATCH /api/reservations/:id/status`
- **Admin**: `GET /api/admin/overview`, `GET /api/admin/customers`, `PATCH /api/admin/customers/:id`, `GET /api/admin/staff`, `POST /api/admin/staff`, `PATCH /api/admin/staff/:id`, `GET/POST/PATCH/DELETE /api/admin/tables`

---

## Deployment & GitHub Notes

- **Production start**: `npm run build && npm start` (runs `tsx server.ts` serving the built Vite client from `dist/` and REST APIs on `PORT=3000`).
- **GitHub**: Never commit `.env` or secret credentials; `.gitignore` excludes `.env*` while preserving `.env.example`.
