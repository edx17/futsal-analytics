#!/bin/bash
# Analizador de futsal (Mac / Linux): doble clic (Mac) o ./"Abrir Analizador.command"
cd "$(dirname "$0")" || exit 1
UV="$(command -v uv || echo "$HOME/.local/bin/uv")"
if [ ! -x "$UV" ]; then
  echo "Primera vez: instalando uv, el que se encarga de Python..."
  curl -LsSf https://astral.sh/uv/install.sh | sh || { echo "No se pudo instalar uv."; read -r; exit 1; }
  UV="$HOME/.local/bin/uv"
fi
if [ -x .venv/bin/python ] && ! .venv/bin/python -c 'import sys; sys.exit(0 if (3,10) <= sys.version_info[:2] <= (3,12) else 1)'; then
  echo "La carpeta .venv tiene otra versión de Python: la rehago con la 3.12."
  rm -rf .venv
fi
if [ ! -x .venv/bin/python ]; then
  echo "Preparando Python 3.12 para el Analizador..."
  "$UV" venv .venv --python 3.12 --seed || { echo "No se pudo preparar Python."; read -r; exit 1; }
fi
exec .venv/bin/python lanzador.py --uv "$UV"
