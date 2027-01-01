#!/bin/sh
# YouTube changes often; yt-dlp ships fixes frequently. Pull the newest build
# every time the container starts, not just when it was built, so breakage
# gets fixed on the next restart instead of needing a redeploy.
export PATH="$HOME/.local/bin:$PATH"
pip3 install --user --no-cache-dir -q -U "yt-dlp[default]" || true
exec node backend/server.js
