#!/bin/bash
# The same as "Start on Windows", for a Mac: opened with a double click
cd "$(dirname "$0")" || exit 1
stop() { echo; echo "  $1"; echo; read -r -p "  Press Enter to close." _; exit 1; }
echo
docker info >/dev/null 2>&1 || stop "Docker Desktop is not running. Start it, wait until it says that it is running, and open this again."
ts=$(command -v tailscale || echo /Applications/Tailscale.app/Contents/MacOS/Tailscale)
[ -x "$ts" ] || stop "Tailscale is not on this computer. Get it from tailscale.com, sign in, and open this again."
EARS_ON=$("$ts" ip -4 2>/dev/null | head -1)
[ -n "$EARS_ON" ] || stop "Tailscale is not connected. Open it, sign in, and open this again."
if [ ! -s key.txt ]; then
  echo "  In Housetune, open Settings, go to \"A computer that helps\", and press Copy beside the key."
  read -r -p "  Then paste it here and press Enter: " key
  [ -n "$key" ] || stop "There was no key."
  (umask 077; printf '%s\n' "$key" > key.txt)
fi
EARS_KEY=$(tr -d '[:space:]' < key.txt)
export EARS_ON EARS_KEY
echo "  Starting. The first time this downloads about 800 MB, which can take a while."
docker compose up -d --wait || stop "It did not start. What stands above says why. If the key was wrong, delete key.txt and open this again."
echo
echo "  It is running, and starts by itself with Docker Desktop."
echo "  Now type this address into Housetune, under \"A computer that helps\":"
echo
echo "      $EARS_ON"
echo
read -r -p "  Press Enter to close." _
