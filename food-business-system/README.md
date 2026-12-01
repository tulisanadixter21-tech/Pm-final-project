# Sarap Corner Food Hub — Inventory & Sales Management System

A complete, responsive, **permanently frontend-only** Progressive Web App (PWA) for managing a food business's finished menu catalog, counter Point of Sale (POS), raw-ingredient kitchen inventory with FEFO expiration tracking, suppliers, reports, and role-based staff access.

All application logic and records run locally inside the browser using **IndexedDB** and **LocalStorage**, with **Service Worker + Web App Manifest** support for offline operation.

---

## Languages, Stacks & Technologies Used

- **HTML5**: Semantic SPA layout (`<header>`, `<nav>`, `<main>`), accessible `<label>` / `aria-*` attributes, PWA metadata, and print containers in `index.html`.
- **CSS3**: Responsive layout, sidebar/mobile drawer, grid & list cards (`object-fit: cover` thumbnails), shelf-life status badges, and `@media print` receipt styles in `assets/css/style.css`.
- **Vanilla JavaScript (ES6+)**: Modular frontend architecture (`app.js`, `auth.js`, `dashboard.js`, `products.js`, `inventory.js`, `sales.js`, `suppliers.js`, `reports.js`, `users.js`, `settings.js`, `utilities.js`, `storage.js`, `database.js`, `data.js`) handling routing, CRUD, FEFO batch logic, IME-safe search, and CSV/JSON exports.
- **Bootstrap v5.3.3** & **Bootstrap Icons v1.11.3** (`assets/vendor/`): Responsive UI components, modals, tables, and icons bundled locally for offline use.
- **Chart.js v4.4.1** (`assets/vendor/chartjs/`): Interactive Sales Trends and Inventory Status charts on the Dashboard.
- **IndexedDB (`FoodBusinessIMS`)** & **LocalStorage**: Client-side persistence for menu items, raw ingredients, batches, transactions, movements, suppliers, users, preferences, and one-time startup migrations.
- **Service Worker (`sw.js`) & `manifest.json`**: Offline asset caching and PWA installability.
- **Git / GitHub & Vercel**: Source control and automatic static production deployment from `food-business-system/`.

---

## Running the Application

```bash
cd food-business-system
python -m http.server 8080
```

Open `http://localhost:8080/` in Chrome, Edge, or Firefox.

### Demo Accounts (CIA Triad Role-Based Access Control)
| Username | Password | Role | Landing Route | Assigned Modules |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `admin123` | **Administrator** | `#/dashboard` | All 8 modules (`Dashboard`, `Products`, `Inventory`, `Sales`, `Suppliers`, `Reports`, `User Management`, `Settings`) |
| `cashier` | `staff123` | **POS Cashier · Staff** | `#/sales` | `Point of Sale` only (counter checkout & receipt printing; Transaction History, Void & CSV export restricted to Admin) |
| `inventory` | `staff123` | **Inventory & Kitchen · Staff** | `#/inventory` | `Inventory`, `Products` (`Make` servings & recipe view), `Suppliers` (view & stock log) |
