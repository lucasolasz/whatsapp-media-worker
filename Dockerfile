# Build a partir da raiz do repositório (no Easypanel, Build Path = /).
FROM node:22-alpine

# As verificações derrubam o build se o ffmpeg vier sem H.264 ou sem a correção de HDR.
RUN apk add --no-cache ffmpeg \
 && ffmpeg -hide_banner -encoders | grep -q libx264 \
 && ffmpeg -hide_banner -filters | grep -q zscale

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/saude || exit 1

CMD ["node", "src/servidor.mjs"]
