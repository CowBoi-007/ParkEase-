# ParkEase — Smart Parking Control & Driver Portal

ParkEase is a showcase-ready smart parking management system split into **3 independent deployable apps**:

1. **`parkease_backend/`** — Flask REST API with SQLite persistence, token-based Admin login, parking lot/zone control, QR check-in, and live activity logs.
2. **`parkease_admin_web/`** — React + Vite **Admin Control Web App** for staff to log in, allot/vacate parking bays, monitor occupancy across zones, generate QR codes, add/remove spots, and reset demo data.
3. **`parkease_user_web/`** — React + Vite **User Web App** for drivers to scan a bay QR code (`/?id=S1`) to claim a spot and receive a digital entry pass, or browse live vacant bays across zones.

*(Legacy Flutter prototypes remain untouched in `park_ease/` and `park_ease_web/`.)*

---

## Sample Admin Login Credentials

| Role | Username | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin` | `admin123` |
| **Gate Operator** | `operator` | `park123` |

*(You can override these via `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `OPERATOR_PASSWORD` environment variables on the backend.)*

---

## Run Locally (All 3 Apps)

### Quick Start (Windows PowerShell)
```powershell
.\start_local.ps1
```

### Manual Start
1. **Backend (`http://localhost:5000`)**
   ```powershell
   cd parkease_backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe app.py
   ```
2. **Admin Web App (`http://localhost:5173`)**
   ```powershell
   cd parkease_admin_web
   npm install
   npm run dev
   ```
3. **User Web App (`http://localhost:5174`)**
   ```powershell
   cd parkease_user_web
   npm install
   npm run dev
   ```

---

## Hosting Guide (Render + Vercel / Netlify)

### 1. Host the Backend (`parkease_backend/`) on Render or Railway
- **Root Directory:** `parkease_backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --threads 4`
- **Environment Variables:**
  - `ADMIN_USERNAME=admin`
  - `ADMIN_PASSWORD=admin123`
  - `SECRET_KEY=<random-secret>`
  - `DATABASE_PATH=/tmp/parkease.db` *(or a mounted persistent disk path)*
  - `CORS_ORIGINS=*` *(or comma-separated Admin & User frontend URLs)*

Note your deployed Backend URL, e.g. `https://parkease-backend.onrender.com`.

### 2. Host the User Web App (`parkease_user_web/`) on Vercel or Netlify
- **Root Directory:** `parkease_user_web`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_URL=https://parkease-backend.onrender.com`

Note your deployed User Web App URL, e.g. `https://parkease-user.vercel.app`.

### 3. Host the Admin Control App (`parkease_admin_web/`) on Vercel or Netlify
- **Root Directory:** `parkease_admin_web`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_API_URL=https://parkease-backend.onrender.com`
  - `VITE_USER_APP_URL=https://parkease-user.vercel.app`

> **Tip for Live Demos:** Both the Admin App and User App include a **Configure URLs / Settings** button in the UI so you can switch API or User App URLs on the fly in `localStorage` without redeploying!

*(Alternatively, the root [`render.yaml`](./render.yaml) lets you deploy all three services via Render Blueprints.)*
