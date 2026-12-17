# Project Log & Prompt History — Sarosh Portfolio Website

**Repository:** `https://github.com/Rafai1Abdur/Potfolio-Website.git`  
**Active Working Branch:** `website-edit`  
**Hosting Target:** Vercel (Static Site + GitHub Auto-Deploy)

---

## 1. Summary of Everything Done in This Project

### Phase 1: Repository Setup & Branching
1. Cloned `Potfolio-Website.git` into `G:\@Work\WD Practice\Potfolio-Website`.
2. Created and checked out the `website-edit` branch, committed the extracted `sarosh-portfolio/` folder (removing `sarosh-portfolio.zip`), and pushed `website-edit` to `origin`.

### Phase 2: Prompt & Codebase Audit
- Analyzed `Portfolio-prompts.docx` (a 12-step prompt plan for Muhammad Sarosh Faheem's portfolio) against the existing `sarosh-portfolio/` static site.
- Confirmed all 6 public pages (`index.html`, `portfolio.html`, `about.html`, `services.html`, `awards.html`, `contact.html`) were built with matching dark-charcoal/orange/blue styling and scroll-reveal animations, but **Step 8 (the Admin Panel, dynamic data layer, image management, and theme switcher)** was completely missing.

### Phase 3: Dynamic Data Architecture & Theme System
- **`sarosh-portfolio/data/site-data.json`**  
  Extracted all website content (theme selection, brand identity, Home hero/stats/services/featured work/testimonials/brands, Portfolio projects, About narrative/timeline/skills, Services & pricing, Awards & achievements, Contact/social links, and Admin credentials hash) into a single structured JSON file.
- **`sarosh-portfolio/js/site-data.js`**  
  Built a dynamic loader & renderer included on all 6 public pages:
  - Normal visitors load live content from `data/site-data.json` (with `cache: 'no-store'`).
  - Admin **Draft Preview** (`?preview=draft`) loads unpublished edits from the admin's local `localStorage` and displays a floating *"Draft Preview (Not Live)"* banner.
  - Gracefully falls back to static HTML if opened directly via `file://` without a local server.
- **`sarosh-portfolio/css/style.css`**  
  Added 5 full-site color themes (`charcoal-orange`, `midnight-blue`, `slate-purple`, `emerald-dark`, `crimson-gold`) controlled via `[data-theme="..."]`, plus styles for uploaded images and the Draft Preview banner.
- **Updated `js/main.js`, `js/portfolio.js`, `js/about.js` & all 6 HTML pages**  
  Wired all pages to wait for `window.SiteDataReady` before initializing scroll observers, stat counters, testimonial sliders, portfolio filters, lightbox (with uploaded image support), and skill progress bars.

### Phase 4: Admin Panel (Option 1 — Local Draft + GitHub One-Click Publish)
- **`sarosh-portfolio/admin.html`** (Login Page) & **`sarosh-portfolio/admin-panel.html`** (Protected Dashboard), **`sarosh-portfolio/css/admin.css`**, **`sarosh-portfolio/js/admin.js`**
  - **Dedicated Login & Redirect:** `admin.html` is now a standalone login page; entering valid credentials (`admin` / `Admin@123` default) sets the session and redirects to `admin-panel.html`. Visiting `admin-panel.html` without an active session redirects back to `admin.html`.
  - **Edit Without Disturbing Clients (Draft vs. Live):** All edits save to `localStorage` (`msf_draft_data`) on the admin's device only. Live visitors never see changes until **Publish to GitHub** is clicked.
  - **Private Draft Preview:** Opens `index.html?preview=draft` in a new tab to inspect all pages and theme changes before publishing.
  - **One-Click Publish to GitHub:** Uses a GitHub Personal Access Token (stored **only** in the admin's local browser `localStorage`, never in `site-data.json`) to:
    1. Compress and upload any newly added images directly to `sarosh-portfolio/assets/images/` via the GitHub Contents API.
    2. Commit the updated `sarosh-portfolio/data/site-data.json` to the configured branch (`website-edit`), triggering Vercel's automatic redeploy.
  - **Full Content Editors:**
    - *GitHub & Security* (Repo connection + Test Connection + Password Change)
    - *Theme & Brand* (5 live color themes + monogram/brand/footer text)
    - *Home Page* (Hero + headshot upload, Stats, Services Teaser, Featured Work + thumbnails, Testimonials, Brand Marquee)
    - *Portfolio Projects* (Add/Edit/Delete/Hide projects + image upload + lightbox details)
    - *About Page* (Hero, 3 Narrative blocks, Quote, Timeline Milestones, Core Skills & percentages)
    - *Services & Pricing* (Add/Edit/Delete/Hide services, prices, units, tags, featured badge)
    - *Awards & Achievements* (Add/Edit/Delete/Hide awards, years, issuers, descriptions)
    - *Contact & Socials* (Email, WhatsApp, Response time, Instagram/YouTube/LinkedIn/GitHub URLs)
    - *Snapshots & Backup* (Auto-saves last 5 published versions for 1-click rollback + manual JSON Export/Import)

---

## 2. How to Use the Admin Panel on Vercel
1. Deploy the `website-edit` branch (root directory: `sarosh-portfolio`) on Vercel.
2. Visit `https://<your-vercel-url>/admin.html` and sign in with `admin` / `Admin@123`.
3. Go to **GitHub & Security**:
   - Enter your GitHub Personal Access Token (fine-grained token with **Contents: Read and write** on `Rafai1Abdur/Potfolio-Website`).
   - Click **Test Connection** to verify, then **Save GitHub Settings**.
   - Change the default password and click **Update Password in Draft**.
4. Make any content, image, or theme edits, click **Preview Draft** to verify, and click **Publish to GitHub** when ready.

---

## 3. History of Prompts Used in This Chat

1. **Prompt 1 — Clone Repository**  
   > *"Clone is repository from my Github on my local Workspace which is: G:\@Work\WD Practice  
   > https://github.com/Rafai1Abdur/Potfolio-Website.git"*
2. **Prompt 2 — Create & Push Branch**  
   > *"great, now create a branch on my github repo naming it website-edit and then update the branch."*
3. **Prompt 3 — Confirm Checkout**  
   > *"No most of the changes needs to done on 'website-edit' branch so make sure to checkout into it."*
4. **Prompt 4 — Analyze Prompt Document & Existing Site**  
   > *"Great, now i want you to analyze a prompt which is in a this Portfolio-prompts.docx file and explain to me what the prompt you to make and then analyze this folder 'sarosh-portfolio' and then give me your analysis."*
5. **Prompt 5 — Admin Panel Requirements**  
   > *"my friend was facing difficulty in making Admin panel for his Portfolio website which only he could access, in the Admin Panel he want to edit the content of his portfolio without disturbing the content shown to the Clients until the changes have been made. If there is anything that is Prompt that says wht to include in the Admin panel then include it, otherwise recommend me what you could add in the Admin Panel that could help him edit his portfolio accordinly to his desire."*
6. **Prompt 6 — Vercel & Local Storage Architecture Discussion**  
   > *"yes, it needs to build on wewbsite-edit branch and It will be hosted on Vercel but backend could be a minor issue, let's discuss it first, since he does not know much about backend, can we make his local device the storage for the content for his website while keeping website dynamic and user-friendly?"*
7. **Prompt 7 — Build Option 1 & Create Project Log**  
   > *"Let's go with option 1 and keep other options on back burner, also make sure to create a markup file explaining everything we have done in the project and the history of the prompt used in this chat."*
