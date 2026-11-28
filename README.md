# Sarap Corner Food Hub — Project Guide

A frontend-only Inventory and Point of Sale (POS) web app for a food business. Everything runs directly in the browser—no backend server or cloud database is needed.

---

## Tech Stack (Quick Summary)

- **Languages:** HTML5, CSS3, Vanilla JavaScript (ES6+)
- **UI & Icons:** Bootstrap `v5.3.3` + Bootstrap Icons `v1.11.3` (saved locally in `assets/vendor/`)
- **Charts:** Chart.js `v4.4.1` (saved locally in `assets/vendor/chartjs/`)
- **Browser Storage:** IndexedDB (all business records) + LocalStorage (settings, session, migrations)
- **Offline / PWA:** Service Worker (`sw.js`) + Web App Manifest (`manifest.json`)
- **Hosting & Source Control:** GitHub + Vercel (`food-business-system/` as root folder)

---

## Security & Role-Based Access Control (CIA Triad)

The system enforces **Role-Based Access Control (RBAC)** and the **Principle of Least Privilege** modeled around the **CIA Triad**:

1. **Confidentiality (Preventing Unauthorized Disclosure)**
   - **Dashboard (`dashboard`)**, **Reports (`reports`)**, **User Management (`users`)**, and **Settings (`settings`)** are **strictly Administrator-only**. Staff accounts can never view store-wide revenue, profit margins, business analytics, or system backups.
   - **POS Cashier** can only see and print receipts from **their own POS orders**—never other cashiers' or the Administrator's sales.
   - **Inventory & Kitchen Staff** see ingredient stock, expiration dates, and recipes, while **unit costs, inventory valuation, and product sales revenue** remain hidden.

2. **Integrity (Preventing Unauthorized Modification)**
   - **POS Cashier** can ring up sales, but **cannot void completed transactions**, change prices, or edit stock.
   - **Inventory & Kitchen Staff** can add brand-new raw ingredients (from `#/inventory` or directly inside `Add / Edit Supplier`), receive deliveries (`Stock In`) **only from active suppliers assigned to that ingredient**, deduct non-expired stock via **FEFO**, discard expired batches, and **`Make` menu servings** from non-expired raw ingredients—but **cannot** edit/delete menu items, permanently delete ingredients/suppliers, or manually overwrite stock via `Stock Adjustment`.
   - Suppliers can **only supply raw ingredients** (`ING-*`), never finished menu products (`P*`), and expired batches are strictly blocked from kitchen production.

3. **Availability (Reliable Access to Role Tools)**
   - Works **100% offline** after first load via **IndexedDB** + **Service Worker (`sw.js`)**.
   - Each user lands directly on their primary workspace on sign-in: **Administrator → `#/dashboard`**, **POS Cashier → `#/sales`**, and **Inventory & Kitchen Staff → `#/inventory`**.

---

## What Each File Does

### 1. Main Shell, Styling & Offline Files (`food-business-system/`)
| File / Folder | What It Does |
| :--- | :--- |
| `index.html` | The main entry page. Holds the login screen, sidebar, top bar, empty page container, script/CSS imports, and cache-version check (`BUILD`) so browsers load fresh updates. |
| `assets/css/style.css` | All custom styling: colors, sidebar/mobile drawer layout, grid/list product cards (`object-fit: cover` images), expiration status badges, and receipt print layout. |
| `manifest.json` | Tells browsers the app name, theme color, and icons (`icons/`) so it can be installed like an app (PWA). |
| `sw.js` | Service Worker that caches pages, scripts, vendor libraries, and images so the app works offline. |
| `assets/vendor/` | Local copies of **Bootstrap 5.3.3**, **Bootstrap Icons 1.11.3**, and **Chart.js 4.4.1** so no internet/CDN is required. |
| `assets/images/foods/` | Local photos for the 10 finished menu items (used in **Products** and **Sales POS**). |
| `assets/images/ingredients/` | Local photos for the 12 raw kitchen ingredients (used in **Inventory**). |

---

### 2. Core Data, Storage & Helper Scripts (`food-business-system/assets/js/`)
| File | What It Does |
| :--- | :--- |
| `database.js` | Wraps **IndexedDB** (`FoodBusinessIMS`) to save, read, update, delete, and run atomic checkout/production transactions. |
| `storage.js` | Wraps **LocalStorage** for user preferences, image path fallbacks, fractional recipes, and safe non-destructive startup migrations. |
| `data.js` | Seeds the initial menu products, raw ingredients, categories, suppliers, demo user accounts, and default business settings on first launch. |
| `utilities.js` | Shared helpers: money/date formatting, pagination, modals, toast alerts, CSV download, image resizing, and FEFO usable vs. expired batch math. |

---

### 3. Navigation & Login (`food-business-system/assets/js/`)
| File | What It Does |
| :--- | :--- |
| `app.js` | Starts the app, builds the role-filtered sidebar, enforces `#/` route guards, and builds the top-right Notifications bell. |
| `auth.js` | Enforces CIA Triad permissions (`ADMIN_ONLY: ['dashboard', 'reports', 'users', 'settings']`), session restore, and role landing routes. |

---

### 4. Feature Pages (`food-business-system/assets/js/`)
| File | What It Does |
| :--- | :--- |
| `dashboard.js` | **Admin-only** executive overview: today's sales, transaction counts, shelf-life alerts, and Chart.js sales/inventory charts. |
| `products.js` | Finished menu catalog & **Make Servings** workflow (deducts linked raw ingredients via FEFO, excluding expired batches). Catalog CRUD & costs are Admin-only. |
| `inventory.js` | Raw kitchen ingredients, FEFO batch tracking, expiration badges, supplier-tied `Stock In`, `Stock Out`, `Discard`, and movement history. |
| `sales.js` | Counter **Point of Sale (POS)** and **Transaction History** (scoped to own receipts for Cashier; full store history & Void for Admin). |
| `suppliers.js` | Raw-ingredient supplier directory, ingredient assignments (Admin-only), and **Supplier Stock Log**. |
| `reports.js` | **Admin-only** Sales, Profit, Best-Sellers, Slow-Movers, Inventory, Low-Stock, Expiration, and Supplier Stock Log reports. |
| `users.js` | **Admin-only** user management with locked Admin-only vs. Staff operational permissions. |
| `settings.js` | **Admin-only** business info, currency (`PHP / ₱`), expiration warning thresholds, JSON backup/restore, CSV exports, and demo reset. |

---

## How to Run Locally

```bash
cd food-business-system
python -m http.server 8080
```

Open `http://localhost:8080/` in your browser.

### Demo Logins
| Username | Password | Role | Landing Page | Allowed Modules |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `admin123` | **Administrator** | `#/dashboard` | All 8 modules (`Dashboard`, `Products`, `Inventory`, `Sales`, `Suppliers`, `Reports`, `User Management`, `Settings`) |
| `cashier` | `staff123` | **POS Cashier · Staff** | `#/sales` | `Sales` only (POS checkout & own shift receipts; no Void or CSV export) |
| `inventory` | `staff123` | **Inventory & Kitchen · Staff** | `#/inventory` | `Inventory`, `Products` (`Make` servings & recipe view), `Suppliers` (view & stock log) |
