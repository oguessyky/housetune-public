# The way in (D93): Tailscale as its makers publish it, unchanged, with what each door leads to.
# admin.json: the admin side, for the tailnet only. home.json: the listening side, for the tailnet only.
# internet.json: the listening side on Tailscale Funnel, for everyone. Nothing else is ever on Funnel.
FROM tailscale/tailscale:v1.102.5
LABEL org.opencontainers.image.source="https://github.com/oguessyky/housetune-public" \
      org.opencontainers.image.description="Housetune: the way in, over Tailscale" \
      org.opencontainers.image.licenses="BSD-3-Clause"
COPY admin.json home.json internet.json /config/
# Tailscale's licence, which BSD-3-Clause asks to travel with its programs
COPY TAILSCALE-LICENSE /usr/share/licenses/tailscale/LICENSE
