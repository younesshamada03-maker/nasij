#!/usr/bin/env bash
# Starts the platform on port 3000 (if it is not already running) and prints the test accounts.
cd "$(dirname "$0")/.."
if ! (echo > /dev/tcp/127.0.0.1/3000) 2>/dev/null; then
  nohup env PORT=3000 node --no-warnings server.js > data/server.log 2>&1 &
  sleep 2
fi
echo ""
echo "=============================================="
echo " Tajer AI BKlika تعمل الآن على المنفذ 3000 (تبويب PORTS)"
echo " الإدارة:   admin@nasij.local  /  $(cat data/admin-password.txt 2>/dev/null)"
echo " المسوّقة:  marketer@demo.ma   /  demo12345"
echo " المصنع:    factory@demo.ma    /  demo12345"
echo " التأكيد:   agent@demo.ma      /  demo12345"
echo " المخزن:    warehouse@demo.ma  /  demo12345"
echo "=============================================="
