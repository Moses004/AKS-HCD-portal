# Hostinger Static Vite Deployment Guide (Recommended)

The AKS-HCD Portal compiles to a static React/Vite bundle (`dist/`) with Apache/LiteSpeed routing and caching rules (`public/.htaccess` copied automatically to `dist/.htaccess`). No Node.js backend process needs to stay running in production.

## 1. Hostinger Web App (GitHub Import) Settings

- **Framework preset:** `Vite` (Static Web App)
- **Root directory:** `.` (repository root)
- **Node.js version:** `22` (matches `.nvmrc` and `package.json`)
- **Package manager:** `npm` (`npm ci`)
- **Build command:** `npm run build`
- **Output / Publish directory:** `dist`

## 2. Required Build-Time Environment Variables

Vite embeds client variables into `dist/` during `npm run build`. Configure these in Hostinger **before** triggering a build:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-supabase-anon-or-publishable-key>
```

Never place `SUPABASE_SERVICE_ROLE_KEY` or database passwords in frontend build variables.

## 3. Supabase Auth Redirect URLs

In your Supabase Dashboard (**Authentication → URL Configuration**), add your live Hostinger domain so authentication and password-recovery links resolve cleanly:

- Site URL: `https://<your-hostinger-domain>`
- Redirect URLs:
  - `https://<your-hostinger-domain>/**`
  - `https://<your-hostinger-domain>/reset-password`

## 4. Manual Upload to Hostinger `public_html` (Alternative)

```bash
npm ci
VITE_SUPABASE_URL="https://<your-project-ref>.supabase.co" \
VITE_SUPABASE_ANON_KEY="<your-supabase-anon-key>" \
npm run build
npm run verify:hostinger -- --require-env
```

Upload all contents of `dist/` (including hidden files such as `.htaccess`) into `public_html/`.
