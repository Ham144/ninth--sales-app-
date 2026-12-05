#!/bin/bash
# Menghentikan script jika ada perintah yang error
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"

echo "🚀 Memulai Deployment midcsi (+ System Hub) ke 192.168.169.3..."

PRODUCTION_SERVER="192.168.169.3"
SSH_USER="ham"
REMOTE_DIR="/home/ham/midcsi"

# Prompt password SSH jika belum diset
if [ -z "$SSHPASS" ]; then
  read -s -p "🔑 Masukkan password SSH untuk $SSH_USER@$PRODUCTION_SERVER: " SSHPASS
  echo ""
  export SSHPASS
fi

echo "🎨 0. Build System Hub → backend/public (Express static, tanpa nginx)..."
cd "$FRONTEND_DIR"
if [ ! -x ./node_modules/.bin/vite ]; then
  echo "   pnpm install di frontend..."
  CI=true pnpm install
fi
./node_modules/.bin/vite build
cd "$SCRIPT_DIR"

if [ ! -f "$SCRIPT_DIR/public/index.html" ]; then
  echo "❌ Build gagal: public/index.html tidak ada"
  exit 1
fi

echo "📦 1. Mentransfer backend + public + ai-service ke $PRODUCTION_SERVER..."

# Node Hub (tanpa .env)
sshpass -e rsync -azP --delete \
  -e "ssh -o StrictHostKeyChecking=no" \
  agent middlewares models routes utils public data \
  index.js xml.js package.json package-lock.json \
  $SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/

# Python otak, satu VPS. Jangan kirim .venv / .env
sshpass -e rsync -azP --delete \
  --exclude .venv --exclude .env --exclude .env.* --exclude __pycache__ --exclude .pytest_cache \
  -e "ssh -o StrictHostKeyChecking=no" \
  "$REPO_ROOT/ai-service/" \
  $SSH_USER@$PRODUCTION_SERVER:/home/ham/ai-service/

echo "⚙️ 2. Menjalankan perintah di server..."

sshpass -e ssh -T -o StrictHostKeyChecking=no $SSH_USER@$PRODUCTION_SERVER << 'EOF'
  set -e

  export NVM_DIR="$HOME/.nvm"
  [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

  cd /home/ham/midcsi
  npm install --legacy-peer-deps
  pm2 restart backend

  cd /home/ham/ai-service
  if [ ! -x .venv/bin/python ]; then
    python3 -m venv .venv
  fi
  . .venv/bin/activate
  pip install -e .
  export HUB_ENV_FILE=/home/ham/midcsi/.env
  if pm2 describe ai-service >/dev/null 2>&1; then
    HUB_ENV_FILE=/home/ham/midcsi/.env pm2 restart ai-service --update-env
  else
    HUB_ENV_FILE=/home/ham/midcsi/.env pm2 start .venv/bin/uvicorn --name ai-service \
      --cwd /home/ham/ai-service --update-env -- \
      app.main:app --host 127.0.0.1 --port 7080
  fi

  pm2 logs --lines 20
EOF

echo "✅ Deployment backend + ai-service + System Hub selesai (satu VPS)."
echo "   UI: http://$PRODUCTION_SERVER:<PORT>/  (PORT dari .env server)"
echo "   AI: HUB_ENV_FILE=/home/ham/midcsi/.env  (jangan .env di ai-service)"
