#!/bin/bash
# 5173 sudah tembus. 5174 belum. Butuh sudo.
set -e
if command -v ufw >/dev/null 2>&1 && sudo ufw status | grep -qi active; then
  sudo ufw allow 5173/tcp comment 'nexuscore-ui'
  sudo ufw allow 5174/tcp comment 'midcsi-console'
  sudo ufw status | grep -E '5173|5174' || true
  exit 0
fi
sudo iptables -C INPUT -p tcp --dport 5174 -j ACCEPT 2>/dev/null || \
  sudo iptables -I INPUT -p tcp --dport 5174 -j ACCEPT
echo "INPUT tcp/5174 ACCEPT"
sudo iptables -L INPUT -n | grep 5174 || true
