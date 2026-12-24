# syntax=docker/dockerfile:1
# Built for the admin, or with SIDE=listen for the people the admin invites: that one has no admin pages or calls in it
FROM node:24-alpine AS build
ARG SIDE=admin
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# npm says nothing when a package for this system fails to download, so the last part makes sure
RUN --mount=type=cache,target=/root/.npm npm ci --no-fund --no-audit && npx --no-install tsc --version
COPY . .
RUN HOUSETUNE_SIDE=$SIDE npm run build
RUN mkdir /tools && cd node_modules && cp -r --parents kuromoji/package.json kuromoji/LICENSE-2.0.txt kuromoji/NOTICE.md kuromoji/src kuromoji/dict \
  async doublearray zlibjs lodash pinyin-pro /tools

# The listening side: only the pages and what plays music. It fetches nothing and starts no other program
FROM node:24-alpine AS listen
LABEL org.opencontainers.image.source="https://github.com/oguessyky/housetune-public" \
      org.opencontainers.image.description="Housetune: the side for the people you invite. Personal, non-commercial use only" \
      org.opencontainers.image.licenses="LicenseRef-Housetune-Personal-NonCommercial"
COPY LICENSE THIRD-PARTY.md ears/COPYING /usr/share/licenses/housetune/
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 HOUSETUNE_SIDE=listen
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY deploy/server/start.mjs ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=1s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "start.mjs"]

FROM node:24-alpine AS admin
LABEL org.opencontainers.image.source="https://github.com/oguessyky/housetune-public" \
      org.opencontainers.image.description="Housetune: your own side. Personal, non-commercial use only" \
      org.opencontainers.image.licenses="LicenseRef-Housetune-Personal-NonCommercial"
COPY LICENSE THIRD-PARTY.md ears/COPYING /usr/share/licenses/housetune/
# YouTube changes often, and an old yt-dlp stops working: raise this number when imports fail
ARG YTDLP=2026.12.12
RUN apk add --no-cache ffmpeg python3 && python3 -m venv /opt/yt-dlp \
  && /opt/yt-dlp/bin/pip install --no-cache-dir --only-binary=:all: "yt-dlp[default]==$YTDLP" \
  && ln -s /opt/yt-dlp/bin/yt-dlp /usr/local/bin/yt-dlp && yt-dlp --version
RUN mkdir -p /music /data && chown node:node /data
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 HOUSETUNE_TOOLS=/app/tools/lib
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY deploy/server/start.mjs ./
# run beside the server when songs are new: one learns their rhythm, one reads their names
COPY lib/listen.ts lib/watch.ts lib/scene.ts lib/theme.ts lib/rhythm.ts lib/read-names.ts lib/readings.ts lib/sounds.ts ./tools/lib/
COPY --from=build /tools ./tools/node_modules
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=1s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "start.mjs"]
