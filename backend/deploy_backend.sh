#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"

echo "Memulai deploy midcsi + Hub + ai-service + Qdrant ke 192.168.169.3..."

PRODUCTION_SERVER="192.168.169.3"
SSH_USER="ham"
REMOTE_DIR="/home/ham/midcsi"

if [ -z "$SSHPASS" ]; then
  read -s -p "Password SSH $SSH_USER@$PRODUCTION_SERVER: " SSHPASS
  echo ""
  export SSHPASS
fi

echo "0. Build System Hub → backend/public"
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

echo "1. Rsync kode (tidak mengirim .env)"
sshpass -e ssh -o StrictHostKeyChecking=no "$SSH_USER@$PRODUCTION_SERVER" \
  "mkdir -p $REMOTE_DIR/scripts $REMOTE_DIR/infra/qdrant $REMOTE_DIR/data/qdrant/storage"

RSYNC_SSH="ssh -o StrictHostKeyChecking=no"
for dir in agent middlewares models routes utils public; do
  sshpass -e rsync -azP --delete \
    --exclude .env --exclude .env.* \
    -e "$RSYNC_SSH" \
    "$SCRIPT_DIR/$dir/" \
    "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/$dir/"
done

sshpass -e rsync -azP -e "$RSYNC_SSH" \
  "$SCRIPT_DIR/index.js" "$SCRIPT_DIR/xml.js" \
  "$SCRIPT_DIR/package.json" "$SCRIPT_DIR/package-lock.json" \
  "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/"

sshpass -e rsync -azP -e "$RSYNC_SSH" \
  "$REPO_ROOT/scripts/start-qdrant.sh" \
  "$REPO_ROOT/scripts/check-hub.mjs" \
  "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/scripts/"

sshpass -e rsync -azP -e "$RSYNC_SSH" \
  "$REPO_ROOT/infra/qdrant/docker-compose.yml" \
  "$SSH_USER@$PRODUCTION_SERVER:$REMOTE_DIR/infra/qdrant/docker-compose.yml"

echo "1b. Rsync ai-service (kode saja; .env / .venv dilindungi)"
sshpass -e rsync -azP --delete \
  --filter 'P .env' --filter 'P .env.*' --filter 'P .venv' \
  --exclude .venv --exclude .env --exclude .env.* --exclude __pycache__ --exclude .pytest_cache \
  -e "$RSYNC_SSH" \
  "$REPO_ROOT/ai-service/" \
  "$SSH_USER@$PRODUCTION_SERVER:/home/ham/ai-service/"

echo "2. Install + start di server"
sshpass -e ssh -T -o StrictHostKeyChecking=no "$SSH_USER@$PRODUCTION_SERVER" << 'EOF'
  set -e
  export NVM_DIR="$HOME/.nvm"
  [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

  echo "Qdrant :6333"
  chmod +x /home/ham/midcsi/scripts/start-qdrant.sh
  /home/ham/midcsi/scripts/start-qdrant.sh
  curl -sf -m 5 http://127.0.0.1:6333/readyz >/dev/null

  die() {
    echo ""
    echo "❌ DEPLOY GAGAL: $1"
    echo "$2"
    echo ""
    exit 1
  }

  echo "npm Hub"
  cd /home/ham/midcsi
  npm install --legacy-peer-deps
  node -e "import('mammoth'); import('unpdf'); import('word-extractor'); console.log('npm ok')"

  echo "Python ai-service"
  if ! command -v python3 >/dev/null; then
    die "python3 belum terpasang di .3" "sudo apt-get update && sudo apt-get install -y python3 python3-venv python3-pip"
  fi
  if ! python3 -c "import venv, ensurepip" 2>/dev/null; then
    die "python3-venv / ensurepip belum terpasang" "sudo apt-get install -y python3-venv python3-pip"
  fi
  cd /home/ham/ai-service
  if [ ! -f .venv/bin/activate ] || [ ! -x .venv/bin/python ]; then
    rm -rf .venv
    python3 -m venv .venv || die "python3 -m venv gagal" "sudo apt-get install -y python3-venv python3-pip"
  fi
  . .venv/bin/activate || die ".venv/bin/activate tidak ada" "hapus /home/ham/ai-service/.venv lalu deploy lagi"
  python -m pip install -U pip
  pip install -e . || die "pip install ai-service gagal" "cek python3-venv dan jaringan ke PyPI"

  echo "pm2"
  export HUB_ENV_FILE=/home/ham/midcsi/.env
  cd /home/ham/midcsi
  if pm2 describe backend >/dev/null 2>&1; then
    pm2 restart backend --update-env
  else
    pm2 start index.js --name backend
  fi
  cd /home/ham/ai-service
  PY=/home/ham/ai-service/.venv/bin/python
  [ -x "$PY" ] || die "python venv tidak ada" "ulangi langkah Python ai-service"
  if pm2 describe ai-service >/dev/null 2>&1; then
    HUB_ENV_FILE=/home/ham/midcsi/.env pm2 delete ai-service || true
  fi
  HUB_ENV_FILE=/home/ham/midcsi/.env pm2 start "$PY" --name ai-service \
    --cwd /home/ham/ai-service --update-env -- \
    -m uvicorn app.main:app --host 127.0.0.1 --port 7080
  for i in 1 2 3 4 5 6 7 8 9 10; do
    if curl -sf -m 2 http://127.0.0.1:7080/health >/dev/null; then
      break
    fi
    sleep 1
  done
  curl -sf -m 5 http://127.0.0.1:7080/health >/dev/null \
    || die "ai-service :7080 tidak menjawab" "pm2 logs ai-service --lines 40 --nostream"
  pm2 save

  echo "3. Cek semua proses"
  sleep 2
  cd /home/ham/midcsi
  node scripts/check-hub.mjs
  pm2 status
EOF

echo "Selesai. Wajib: Hub, pm2, Mongo, Redis, Qdrant, ai-service, AI_SERVICE_KEY, token LLM."
echo "Opsional: LDAP, petty-cash. NAV SOAP tidak di-ping (berat / tulis)."
echo "Production .env tidak di-rsync dan tidak diedit."
