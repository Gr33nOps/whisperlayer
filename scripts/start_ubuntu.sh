#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Starting WHISPERLAYER (Backend + Frontend)..."

# Ensure backend virtual environment exists
if [ ! -d "$ROOT_DIR/backend/.venv" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv "$ROOT_DIR/backend/.venv"
  "$ROOT_DIR/backend/.venv/bin/pip" install --upgrade pip
  "$ROOT_DIR/backend/.venv/bin/pip" install -r "$ROOT_DIR/backend/requirements.txt"
fi

# Ensure frontend node_modules exists
if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "Installing frontend npm dependencies..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

cleanup() {
  echo ""
  echo "Shutting down WHISPERLAYER servers..."
  kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

(cd "$ROOT_DIR/backend" && exec ./.venv/bin/python app.py) &
BACKEND_PID=$!

(cd "$ROOT_DIR/frontend" && exec npx vite) &
FRONTEND_PID=$!

echo ""
echo "  Backend API : http://127.0.0.1:5000"
echo "  Web App UI  : http://localhost:5173"
echo "  Press Ctrl+C to stop both servers."
echo ""

wait
