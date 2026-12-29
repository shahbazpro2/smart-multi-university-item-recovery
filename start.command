#!/bin/bash

# Smart Multi-University Item Recovery System - macOS Launcher (Single Terminal)
# Prefer Homebrew Node 22+ (required for Expo SDK 58) if current node is older
if [ -x "/opt/homebrew/bin/node" ]; then
  NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)
  if [ "$NODE_MAJOR" -lt 22 ]; then
    export PATH="/opt/homebrew/bin:$PATH"
  fi
fi

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
FRONTEND_DIR="$ROOT_DIR/frontend"
BACKEND_PID=""

cleanup() {
  echo ""
  echo " Stopping servers..."
  if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null
    wait "$BACKEND_PID" 2>/dev/null
  fi
}

trap cleanup INT TERM EXIT

clear
printf '\e]0;SMUIRS - Backend & Frontend\a'
echo ""
echo " ============================================================"
echo "  SMART MULTI-UNIVERSITY ITEM RECOVERY SYSTEM"
echo " ============================================================"
echo ""

echo " [1/2] Starting Backend Server (Port 5001)..."
cd "$ROOT_DIR" || exit 1
node backend/server.js &
BACKEND_PID=$!

sleep 3

echo ""
echo " ============================================================"
echo "  Backend API : http://localhost:5001"
echo "  Frontend    : http://localhost:8081  (or as shown in Expo)"
echo "  Press Ctrl+C to stop both servers."
echo " ============================================================"
echo ""

echo " [2/2] Starting Frontend Web App (Expo)..."
cd "$FRONTEND_DIR" || exit 1
npx expo start --web
