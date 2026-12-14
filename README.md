# Weike Stat Muse

A football tournament site: 10 teams, a group draw, 2 groups, the top 4 from each group go to the knockout rounds (one or two legs), and goal records are kept.

```
weike-stat-muse/
├── frontend/          → Vercel (static site)
│   ├── index.html     public site
│   ├── admin.html     admin dashboard
│   ├── assets/        css + js (PocketBase SDK included)
│   └── vercel.json
└── backend/           → Railway (PocketBase in Docker)
    ├── Dockerfile
    ├── entrypoint.sh
    ├── railway.json
    └── pb_migrations/ creates the collections automatically
```

## 1. Push to GitHub
```bash
cd weike-stat-muse
git init
git add .
git commit -m "Weike Stat Muse: frontend + PocketBase backend"
git branch -M main
git remote add origin https://github.com/<your-username>/weike-stat-muse.git
git push -u origin main
```

## 2. Backend on Railway
1. Railway → **New Project** → **Deploy from GitHub repo** → pick `weike-stat-muse`.
2. Service **Settings → Source → Root Directory** = `/backend`. Railway then finds the Dockerfile and `railway.json`.
3. **Add a Volume** to the service with **mount path** `/pb/pb_data`. Without it, your data is wiped on every redeploy.
4. **Variables** (these create your admin login):
   - `PB_ADMIN_EMAIL` = your email
   - `PB_ADMIN_PASSWORD` = a strong password (10+ characters)
5. **Settings → Networking → Generate Domain**. Copy the URL, for example `https://weike-backend-production.up.railway.app`.
6. Check it: open `<url>/api/health` and you should see "API is healthy". The PocketBase dashboard is at `<url>/_/`.

## 3. Frontend on Vercel
1. Open `frontend/assets/js/config.js` and set `RAILWAY_URL` to your Railway URL. Commit and push.
2. Vercel → **Add New Project** → import `weike-stat-muse`.
3. **Root Directory** = `frontend`. Framework preset = **Other**. Leave the build command empty.
4. Deploy. Your public site is `https://<project>.vercel.app` and the admin dashboard is `https://<project>.vercel.app/admin`.

## Local development
```bash
# backend (download PocketBase v0.31 for your OS from github.com/pocketbase/pocketbase/releases into backend/)
cd backend
./pocketbase superuser upsert you@mail.com YourPassword
./pocketbase serve            # http://127.0.0.1:8090

# frontend: any static server, e.g. VS Code Live Server on frontend/
```
On localhost, `config.js` automatically uses `http://127.0.0.1:8090`.

## Notes
- **Change the admin password:** update `PB_ADMIN_PASSWORD` on Railway and redeploy. The account is updated on start.
- **Upgrade PocketBase:** change `PB_VERSION` in `backend/Dockerfile`.
- **Schema changes:** add new files to `backend/pb_migrations/`. They run automatically on deploy.
- **CORS:** PocketBase allows all origins by default, so Vercel can reach Railway with no extra setup.
