# Sarosh Portfolio Website — Setup, Deployment & Publishing Guide

**Site Directory:** `sarosh-portfolio/`  
**Hosting Target:** Vercel (Static Site + Serverless Node.js API + MongoDB Atlas)

---

## 1. What Is Included

- **6 Dynamic Public Pages:** `index.html`, `portfolio.html`, `about.html`, `services.html`, `awards.html`, and `contact.html`, all dynamically rendered from MongoDB Atlas (`GET /api/site-data`, with `data/site-data.json` as an automatic fallback).
- **MongoDB Atlas Serverless API (`api/`):**
  - `api/health.js` — Checks MongoDB Atlas connection status.
  - `api/auth.js` — Server-side login, logout, and password update using signed `HttpOnly` session cookies.
  - `api/site-data.js` — Manages separate `live`, `draft`, and `snapshots` documents in MongoDB Atlas (auto-seeded from `data/site-data.json` on first run).
  - `api/contact.js` — Saves Contact Form submissions to MongoDB and powers the Admin **Contact Inbox**.
- **5 Full-Site Color Themes:** `charcoal-orange` (default), `midnight-blue`, `slate-purple`, `emerald-dark`, and `crimson-gold`.
- **Separate Admin Login & Admin Panel:**
  - `admin.html` — Standalone password-protected login page (redirects upon sign-in).
  - `admin-panel.html` — Full dashboard with **Draft Preview**, **Instant Publish to MongoDB**, **Contact Inbox**, **Snapshots/Rollback**, and optional GitHub/JSON backup.

---

## 2. How to Deploy & Connect MongoDB Atlas on Vercel

### Step A: Prepare MongoDB Atlas Network Access
1. In **MongoDB Atlas → Network Access**, click **Add IP Address**.
2. Select **Allow Access from Anywhere (`0.0.0.0/0`)** so Vercel's serverless functions can connect.
3. Have your MongoDB connection string ready (e.g., `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority`).

### Step B: Deploy on Vercel
1. Sign in to [Vercel](https://vercel.com) with your GitHub account.
2. Click **Add New → Project** and import your portfolio repository.
3. Under **Root Directory**, click **Edit** and select `sarosh-portfolio`.
4. Expand **Environment Variables** and add:
   - `MONGODB_URI` = your MongoDB Atlas connection string
   - `MONGODB_DB` = `sarosh_portfolio` *(optional; defaults to `sarosh_portfolio`)*
   - `ADMIN_SESSION_SECRET` = any long random secret string (e.g., 32+ characters)
5. Leave Build Command and Output Directory at their defaults and click **Deploy**.
6. Once deployed:
   - **Live Website:** `https://<your-project>.vercel.app/`
   - **Admin Login:** `https://<your-project>.vercel.app/admin.html`
   - **API Health Check:** `https://<your-project>.vercel.app/api/health`

---

## 3. How to Configure the Admin Panel (First-Time Setup)

1. Visit `https://<your-project>.vercel.app/admin.html`.
2. Sign in with the initial test credentials:
   - **Username:** `admin`
   - **Password:** `Admin@123`
3. You will be redirected to `admin-panel.html`. Open **Database & Security**:
   - Confirm **MongoDB Atlas Connection** shows `Connected to MongoDB Atlas`.
   - Under **Change Admin Password**, enter `Admin@123`, set your new private password, and click **Update Password in Draft** (when MongoDB is connected, this updates your password immediately in the database).
4. *(Optional Backup)* If you also want GitHub JSON backup, you can optionally enter a GitHub Personal Access Token under **Optional Backup: GitHub Repository Connection**.

---

## 4. How to Edit, Preview & Publish Updates

1. **Edit Safely in Draft:** Make any changes across **Theme & Brand**, **Home Page**, **Portfolio Projects**, **About Page**, **Services & Pricing**, **Awards & Achievements**, or **Contact & Socials**. Changes automatically sync to the `draft` document in MongoDB Atlas without disturbing live visitors.
2. **Preview Privately:** Click **Preview Draft** in the top bar to open `index.html?preview=draft` and inspect your changes across every page before publishing.
3. **Discard (Optional):** Click **Discard Draft** at any time to reset unfinished edits back to the live version.
4. **Publish Live:** Click **Publish Live (MongoDB)** in the top bar. MongoDB promotes `draft` → `live` instantly, and all visitors see the updates immediately.
5. **Contact Inbox:** Open **Contact Inbox** in the sidebar to read, mark read/unread, or delete messages submitted through `contact.html`.
6. **Rollback / Backup:** Each publish automatically saves up to 5 recent snapshots under **Snapshots & Backup** for 1-click restore, plus manual `site-data.json` export/import.
