# Node.js の版の正は web/package.json の engines.node。init-env.sh が .env に書き、docker-compose.yml から渡る。
ARG NODE_VERSION

# Playwright の版の正は web/package-lock.json。版だけを次の段に渡し、ほかの依存が変わっても入れ直さないようにする。
FROM node:${NODE_VERSION}-bookworm-slim AS playwright-version
COPY web/package-lock.json /tmp/package-lock.json
RUN node -p 'const v = require("/tmp/package-lock.json").packages["node_modules/@playwright/test"]?.version; if (!v) throw new Error("web/package-lock.json に @playwright/test の版がありません"); v' > /playwright-version

FROM node:${NODE_VERSION}-bookworm-slim

WORKDIR /workspace

# git: 以降の commit / clone など（node:-slim には含まれない）
# docker.io: ホストの docker.sock 経由で Docker を操作する CLI
# safe.directory: ボリュームマウントで所有者がずれると Git が dubious ownership で拒否するのを防ぐ
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        docker.io \
        git \
    && git config --system --add safe.directory /workspace \
    && rm -rf /var/lib/apt/lists/*

# WSL + bind mount でも Next.js のホットリロードが効くようにする
ENV WATCHPACK_POLLING=true \
    CHOKIDAR_USEPOLLING=true

# supabase CLI は web/ の npm ci で入る。alias で .devcontainer/supabase-workdir.sh へ向ける。
RUN mkdir -p /usr/local/libexec
COPY .devcontainer/supabase-workdir.sh /usr/local/libexec/omh-supabase.sh
COPY .devcontainer/supabase-alias.sh /etc/profile.d/omh-supabase.sh
RUN chmod +x /usr/local/libexec/omh-supabase.sh \
    && printf '\n. /etc/profile.d/omh-supabase.sh\n' >> /etc/bash.bashrc
ENV BASH_ENV=/etc/profile.d/omh-supabase.sh

# Playwright（chromium）の OS ライブラリ。一般ユーザーでは後から入れられないためイメージに含める。
COPY --from=playwright-version /playwright-version /tmp/playwright-version
RUN npx --yes "playwright@$(cat /tmp/playwright-version)" install-deps chromium \
    && rm -rf /var/lib/apt/lists/* /root/.npm

USER node

# デフォルトは sleep 無限などではなく、compose の command で上書きする想定
CMD ["bash"]
