#!/bin/sh
# Builds the React app into public/, which Express serves (see app.js).
# The frontend is its own GitHub repo, so Render can't see it: we download it first.
# Render runs this through its build command: npm install && npm run build

# Stop at the first command that fails, so a broken build never goes live
set -e

# Start fresh, then download only the latest commit (--depth 1), not the whole history
rm -rf frontend
git clone --depth 1 https://github.com/sskadaliG/pairly-web.git frontend

cd frontend
# npm ci installs exactly what package-lock.json lists.
# --include=dev: Vite is a dev dependency, and with NODE_ENV=production (on Render)
# npm would skip dev dependencies.
npm ci --include=dev
# Same as the frontend's npm run build, but writes into the backend's public/ folder
npx vite build --outDir ../public --emptyOutDir

# The downloaded copy isn't needed anymore, only the built files in public/
cd ..
rm -rf frontend
