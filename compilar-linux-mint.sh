#!/usr/bin/env bash
set -e

echo "=== Preparando ArtPedidos para Linux Mint ==="
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Necesitás Node.js y npm instalados en Linux Mint."
  echo "Podés instalarlos con: sudo apt update && sudo apt install -y nodejs npm"
  exit 1
fi

npm install
npm run dist:linux

echo ""
echo "¡Listo! Tus archivos para Linux Mint quedaron en la carpeta dist/:"
ls -lh dist/
echo ""
echo "Podés instalar el .deb con doble clic o ejecutar directamente el .AppImage (chmod +x dist/*.AppImage)."
