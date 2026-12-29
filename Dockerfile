# The whole site on one ordinary Linux server: the client, the API, reading drawings and making the files.
#   docker build -t omer .
#   docker run -d -p 8787:8787 -v omer-data:/data -e AUTH_SECRET=<long random text> omer
# Drawings and accounts are kept in /data: without that volume they are gone with the container.

FROM node:22-bookworm-slim AS client
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public public
COPY src src
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

# dwg2dxf reads the architect's DWG (LibreDWG, GPLv3, a separate program)
FROM debian:bookworm-slim AS dwg
RUN apt-get update && apt-get install -y --no-install-recommends build-essential ca-certificates curl pkg-config xz-utils
ARG REDWG=0.15 REDWG_SHA256=0be320387464f1ef272cd0fdfe89ef3cebe2f9e01de53371a98e4baf6e7784ac
RUN curl -fsSL "https://ftp.gnu.org/gnu/libredwg/libredwg-$REDWG.tar.xz" -o /r.tar.xz \
 && echo "$REDWG_SHA256  /r.tar.xz" | sha256sum -c - && mkdir /r && tar xf /r.tar.xz -C /r --strip-components=1 \
 && cd /r && ./configure --disable-shared --disable-bindings --disable-python --disable-docs --disable-dependency-tracking CFLAGS=-O2 >/dev/null \
 && make -j4 -C src >/dev/null && make -C programs dwg2dxf >/dev/null && strip -o /dwg2dxf programs/dwg2dxf

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt ./
RUN python3 -m venv /py && /py/bin/pip install --no-cache-dir -r requirements.txt
# fonts: without them the words of a drawing are missing from its picture (DejaVu holds Hebrew, Liberation stands for Arial)
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core fonts-liberation && rm -rf /var/lib/apt/lists/*
COPY --from=dwg /dwg2dxf /usr/local/bin/dwg2dxf
COPY --from=client /app/node_modules node_modules
COPY --from=client /app/dist dist
COPY package.json vercel.json ./
COPY api api
COPY engine engine
COPY server server
COPY src/app src/app
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production PYTHON=/py/bin/python DWG2DXF=/usr/local/bin/dwg2dxf DATA_DIR=/data UPLOAD_DIR=/data/uploads API_PORT=8787 PYTHONDONTWRITEBYTECODE=1
USER node
VOLUME /data
EXPOSE 8787
CMD ["node", "server/index.js"]
