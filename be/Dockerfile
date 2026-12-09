# Build context: raiz do repositório (.) para incluir tanto o backend quanto
# os componentes de heatmap compartilhados pelo Remotion em fe/src.
FROM node:20-bookworm-slim AS builder

WORKDIR /app
COPY be/package*.json ./
RUN npm ci

COPY be/ ./

# Runtime Debian glibc com as bibliotecas que o chrome-headless-shell do Remotion exige.
# Não usamos o pacote "chromium" do Debian: o Chromium completo renderiza cada
# frame ~5x mais devagar que o chrome-headless-shell (medido: 55 vs 11 ms/frame).
FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      fonts-liberation \
      fonts-dejavu-core \
      libnss3 \
      libgbm1 \
      libasound2 \
      libatk-bridge2.0-0 \
      libatk1.0-0 \
      libcups2 \
      libdrm2 \
      libxcomposite1 \
      libxdamage1 \
      libxfixes3 \
      libxrandr2 \
      libxkbcommon0 \
      libpango-1.0-0 \
      libcairo2 \
      libdbus-1-3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /app ./

# Baixa o chrome-headless-shell no build (fica em node_modules/.remotion),
# para a primeira exportação não depender de download em tempo de execução.
RUN node -e "require('@remotion/renderer').ensureBrowser().then(() => console.log('chrome-headless-shell pronto'))"

# Copia os componentes de heatmap necessários para o Webpack bundle do Remotion em produção
COPY fe/src/components/heatmap /fe/src/components/heatmap
COPY fe/src/utils/heatmapUtils.js /fe/src/utils/heatmapUtils.js

ENV NODE_ENV=production
EXPOSE 3333

CMD ["node", "src/server/server.js"]
