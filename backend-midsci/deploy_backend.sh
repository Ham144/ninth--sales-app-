#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend-midcsi"

echo "Deploy MIDCSI saja (konsol developer). Tidak merestart Python/NexusCore."

PRODUCTION_SERVER="192.168.169.3"
SSH_USER="ham"
REMOTE_DIR="/home/ham/midcsi"

if [ -z "$SSHPASS" ]; then
  read -s -p "Password SSH $SSH_USER@$PRODUCTION_SERVER: " SSHPASS
  echo ""
  export SSHPASS
fi

echo "0. Build konsol → backend-midsci/public"
cd "$FRONTEND_DIR"
if [ ! -x ./node_modules/.bin/vite ]; then
  CI=true pnpm install
fi
./node_modules/.bin/vite build
cd "$SCRIPT_DIR"

if [ ! -f "$SCRIPT_DIR/public/index.html" ]; then
  echo "Build gagal: public/index.html tidak ada"
  exit 1
fi

echo "1. Rsync kode Hub (tidak mengirim .env, tidak rsync NexusCore)"
sshpass -e ssh -o StrictHostKeyChecking=no "$SSH_USER@$PRODUCTION_SERVER" \
  "mkdir -p $REMOTE_DIR/scripts"

RSYNC_SSH="ssh -o StrictHostKeyChecking=no"
for dir in tools middlewares models routes utils public; do
  if [ ! -d "$SCRIPT_DIR/$dir" ]; then
    echo "Lewati $dir (tidak ada di repo)"
    continue
  fi
  sshpass -e rsync -azP --delete \
    --exclude .env --exclude .env.* \
    -e "$RSYNC_SSH" \
    "$SCRIPT_DIR/$dir/" \
    "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/$dir/"
done
sshpass -e ssh -o StrictHostKeyChecking=no "$SSH_USER@$PRODUCTION_SERVER" \
  "rm -rf $REMOTE_DIR/agent"

sshpass -e rsync -azP -e "$RSYNC_SSH" \
  "$SCRIPT_DIR/index.js" "$SCRIPT_DIR/xml.js" \
  "$SCRIPT_DIR/package.json" "$SCRIPT_DIR/package-lock.json" \
  "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/"

sshpass -e rsync -azP -e "$RSYNC_SSH" \
  "$REPO_ROOT/scripts/check-hub.mjs" \
  "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/scripts/"

echo "2. npm + pm2 backend saja"
sshpass -e ssh -T -o StrictHostKeyChecking=no "$SSH_USER@$PRODUCTION_SERVER" << 'EOF'
  set -e
  export NVM_DIR="$HOME/.nvm"
  [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

  die() {
    echo ""
    echo "❌ DEPLOY GAGAL: $1"
    echo "$2"
    echo ""
    exit 1
  }

  cd /home/ham/midcsi
  npm install --legacy-peer-deps
  node -e "import('mammoth'); import('unpdf'); import('word-extractor'); console.log('npm ok')"

  if pm2 describe backend >/dev/null 2>&1; then
    pm2 restart backend --update-env
  else
    pm2 start index.js --name backend
  fi
  pm2 save
  node scripts/check-hub.mjs
  pm2 status
EOF

echo "Selesai. Hanya pm2 backend. NexusCore/Python tidak disentuh."
echo "Production .env tidak di-rsync."
