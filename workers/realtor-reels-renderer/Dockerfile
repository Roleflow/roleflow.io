FROM node:22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg chromium fonts-liberation fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/realtor-reels
COPY workers/realtor-reels-renderer/package.json ./package.json
RUN npm install --omit=dev
COPY workers/realtor-reels-renderer ./

ENV REMOTION_CHROME_EXECUTABLE=/usr/bin/chromium
ENV NODE_ENV=production

CMD ["node", "src/worker.mjs"]
