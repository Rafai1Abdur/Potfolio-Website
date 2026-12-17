# Sarosh Portfolio Website — Setup, Deployment & Publishing Guide

**Site Directory:** `sarosh-portfolio/`  
**Hosting Target:** Vercel (Static Site + GitHub Auto-Deploy)

---

## 1. What Is Included

- **6 Dynamic Public Pages:** `index.html`, `portfolio.html`, `about.html`, `services.html`, `awards.html`, and `contact.html`, all powered by `data/site-data.json` and `js/site-data.js`.
- **5 Full-Site Color Themes:** `charcoal-orange` (default), `midnight-blue`, `slate-purple`, `emerald-dark`, and `crimson-gold`.
- **Separate Admin Login & Admin Panel:**
  - `admin.html` — Standalone password-protected login page (redirects upon sign-in).
  - `admin-panel.html` — Full dashboard to edit all page text, upload images, switch themes, manage portfolio projects/services/awards, and preview drafts privately before publishing.
- **Draft vs. Live Separation:** Edits stay saved locally as a **Draft** on your device so live visitors never see unfinished work until you click **Publish to GitHub**.

---

## 2. How to Deploy on Vercel

1. Sign in to [Vercel](https://vercel.com) with your GitHub account.
2. Click **Add New → Project** and import your portfolio repository.
3. Under **Root Directory**, click **Edit** and select `sarosh-portfolio`.
4. Leave the Build Command and Output Directory blank (no build step is required for this static site).
5. Click **Deploy**.
6. Once deployed:
   - **Live Website:** `https://<your-project>.vercel.app/`
   - **Admin Login:** `https://<your-project>.vercel.app/admin.html`

---

## 3. How to Configure the Admin Panel (One-Time Setup)

### Step A: Create a GitHub Personal Access Token
This token lets your Admin Panel commit content and image updates straight to your GitHub repository (which triggers Vercel to redeploy automatically).

1. On GitHub, open **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and select your portfolio repository.
3. Under **Permissions → Repository permissions**, set **Contents** to **Read and write**.
4. Click **Generate token** and copy the token.

### Step B: Sign In & Connect GitHub
1. Visit `https://<your-project>.vercel.app/admin.html`.
2. Sign in with the initial test credentials:
   - **Username:** `admin`
   - **Password:** `Admin@123`
3. You will be redirected to `admin-panel.html`. Open the **GitHub & Security** tab:
   - **GitHub Username / Owner:** Your GitHub username
   - **Repository Name:** Your repository name
   - **Branch:** Your live branch (e.g. `main`)
   - **Site Subfolder in Repo:** `sarosh-portfolio`
   - **GitHub Personal Access Token:** Paste the token you generated *(stored only in your browser's `localStorage`, never committed to `site-data.json`)*.
4. Click **Test Connection**, then **Save GitHub Settings**.

### Step C: Change the Default Password
1. Still under **GitHub & Security**, scroll to **Change Admin Password**.
2. Enter `Admin@123` as the current password, type your new password, and click **Update Password in Draft**.
3. Click **Publish to GitHub** in the top bar so your new password hash is saved to the live site.

---

## 4. How to Edit, Preview & Publish Updates

1. **Edit Safely in Draft:** Make any changes across **Theme & Brand**, **Home Page**, **Portfolio Projects**, **About Page**, **Services & Pricing**, **Awards & Achievements**, or **Contact & Socials**. Changes are automatically saved to your local Draft without affecting live visitors.
2. **Preview Privately:** Click **Preview Draft** in the top bar to open `index.html?preview=draft` and inspect your changes across every page. Click **Exit Preview** or **Back to Admin** when done.
3. **Discard (Optional):** Click **Discard Draft** at any time to reset unfinished edits back to what is currently live.
4. **Publish Live:** Click **Publish to GitHub**. Any newly uploaded images are compressed and committed to `assets/images/`, `data/site-data.json` is updated, and Vercel automatically redeploys your live site within seconds.
5. **Rollback / Backup:** Each publish automatically saves a local snapshot (up to 5 recent versions) under **Snapshots & Backup**, where you can also download or import `site-data.json` manually.
