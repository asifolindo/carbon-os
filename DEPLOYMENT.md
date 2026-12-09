# Deploying Carbon OS as a Public Web App + PWA

Carbon OS is ready to deploy as a multi-user Web App + Installable PWA.

## Architecture Overview
- **Frontend (React + Vite + PWA)**: Deploy to **Vercel**, **Cloudflare Pages**, or any static host (or use `frontend/Dockerfile`).
- **Backend (`CarbonOS.Api` .NET 10)**: Deploy via `backend/Dockerfile` to **Render**, **Fly.io**, **Railway**, or **Azure Container Apps**.
- **Database**: **Azure SQL Database** (or hosted SQL Server). Every user's data is isolated via `UserId` + EF Core Global Query Filters and JWT Bearer authentication.

---

## Required Production Environment Variables (Backend API)
Set these in your cloud host's secret/environment settings (never commit secrets to Git):

- `ConnectionStrings__DefaultConnection`: Your Azure SQL / SQL Server connection string.
- `Jwt__Secret`: A long random secret string (32+ characters) used to sign JWT sessions.
- `Cors__AllowedOrigins`: Comma-separated list of your live frontend URLs (e.g. `https://carbon-os.vercel.app`).

---

## Required Frontend Environment Variable
- `VITE_API_BASE_URL`: Full URL to your deployed backend `/api` endpoint (e.g. `https://carbon-os-api.onrender.com/api`).

---

## PWA Installation
Once served over **HTTPS**, Chrome, Edge, Android, and iOS automatically enable **"Install Carbon OS"** (manifest at `/manifest.webmanifest` + service worker at `/sw.js`), allowing any user to install Carbon OS as a standalone desktop or mobile app.
