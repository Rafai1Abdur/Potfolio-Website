# Sarosh Portfolio Website — Gateway Setup, Deployment & Publishing Guide

**Frontend Directory (Vercel):** `sarosh-portfolio/` (Pure static site — no MongoDB credentials on Vercel)  
**API Gateway Directory:** `mongodb-gateway/` (Standalone Node.js + Express gateway with JWT Authentication & Role-Based Authorization)

---

## 1. Architecture Overview

- **Vercel (`sarosh-portfolio/`):** Hosts the static public pages (`index.html`, `portfolio.html`, `about.html`, `services.html`, `awards.html`, `contact.html`) and Admin pages (`admin.html`, `admin-panel.html`). Zero database secrets live on Vercel.
- **MongoDB API Gateway (`mongodb-gateway/`):** Holds `MONGODB_URI` privately and enforces:
  - **Authentication:** `POST /api/auth/login` verifies credentials (`scrypt` / `SHA-256`) and issues a signed **HS256 JWT** access token.
  - **Authorization (`requireAuth` + `requireRole('admin')`):** Only valid `admin` JWT tokens can read drafts, save drafts, publish live, discard, restore snapshots, change passwords, or manage the Contact Inbox.
  - **Public Scope:** `GET /api/public/site-data` (sanitized live content only) and `POST /api/public/contact` (rate-limited inquiry submission).
  - **Security Hardening:** Strict CORS origin allowlist (`ALLOWED_ORIGINS`), security headers, and brute-force rate limiting on login & contact routes.

---

## 2. How to Configure & Run the MongoDB API Gateway

### Step A: Prepare MongoDB Atlas
1. In **MongoDB Atlas → Network Access**, add the IP address of the server hosting `mongodb-gateway` (or `0.0.0.0/0` if hosted on a cloud platform like Render/Railway).
2. Copy your MongoDB connection string and replace `<db_password>` with your database user's password.

### Step B: Configure Gateway Environment Variables
Create a `.env` file inside `mongodb-gateway/` (based on `mongodb-gateway/.env.example`) or add these Environment Variables in your Gateway host (Render, Railway, Fly.io, or VPS):

- `PORT` = `4000`
- `MONGODB_URI` = `mongodb+srv://saroshfaheemsf_db_user:<db_password>@my-portfolio.fqwxj3n.mongodb.net/?retryWrites=true&w=majority`
- `MONGODB_DB` = `sarosh_portfolio`
- `ALLOWED_ORIGINS` = comma-separated allowed frontend URLs (e.g., `https://your-portfolio.vercel.app,http://localhost:5500`)
- `JWT_SECRET` = a long random secret string (32+ characters)
- `JWT_EXPIRES_IN` = `43200` *(12 hours)*

### Step C: Start or Deploy the Gateway
- **Local Test:**
  ```bash
  cd mongodb-gateway
  npm install
  npm start
  ```
- **Cloud Host (Render / Railway / VPS):** Set the root directory to `mongodb-gateway`, build command to `npm install`, and start command to `npm start`.
- Verify it is live by visiting `<your-gateway-url>/api/health` — it should return `{"ok":true,"gateway":"online","connected":true}`.

---

## 3. How to Deploy the Frontend on Vercel

1. Set your deployed Gateway URL in `sarosh-portfolio/js/api-config.js` (`window.DEFAULT_GATEWAY_URL = 'https://<your-gateway-url>';`) so all public visitors automatically load live content from the Gateway.
2. On [Vercel](https://vercel.com), import the repository, set **Root Directory** to `sarosh-portfolio`, leave Build Command/Output Directory empty, and click **Deploy**.
3. No MongoDB environment variables are needed on Vercel.

---

## 4. How to Configure Admin, Preview & Publish

1. Open `https://<your-project>.vercel.app/admin.html`.
2. Sign in with `admin` / `Admin@123` (optionally enter your Gateway URL if not already set in `api-config.js`).
3. You will be redirected to `admin-panel.html` with a verified JWT session.
4. Open **Database & Security**:
   - Confirm the Gateway shows **Connected**.
   - Under **Change Admin Password**, set a strong password (stored using salted `scrypt` in MongoDB Atlas).
5. **Edit & Preview Without Disturbing Clients:**
   - All edits sync to the `draft` document in MongoDB.
   - Click **Preview Draft** to inspect changes privately (`?preview=draft`).
   - Click **Publish Live (Gateway)** when ready to promote `draft` → `live` instantly.
   - Use **Contact Inbox** to read/delete visitor messages and **Snapshots & Backup** to restore previous versions.
