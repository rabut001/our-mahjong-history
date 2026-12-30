FROM node:24-bookworm-slim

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

# 手元と CI を揃える。バージョンを上げるときは Dockerfile と .github/workflows/ci.yml を同時に直す。
ARG SUPABASE_CLI_VERSION=2.114.0
RUN ARCH="$(dpkg --print-architecture)" \
    && curl -fsSL "https://github.com/supabase/cli/releases/download/v${SUPABASE_CLI_VERSION}/supabase_linux_${ARCH}.tar.gz" \
        | tar -xz -C /usr/local/bin supabase \
    && chmod +x /usr/local/bin/supabase

# GitHub CLI（Phase 5-1。公開リポジトリの作成と push）
ARG GH_CLI_VERSION=2.97.0
RUN ARCH="$(dpkg --print-architecture)" \
    && curl -fsSL "https://github.com/cli/cli/releases/download/v${GH_CLI_VERSION}/gh_${GH_CLI_VERSION}_linux_${ARCH}.tar.gz" \
        | tar -xz -C /tmp \
    && mv "/tmp/gh_${GH_CLI_VERSION}_linux_${ARCH}/bin/gh" /usr/local/bin/gh \
    && chmod +x /usr/local/bin/gh \
    && rm -rf "/tmp/gh_${GH_CLI_VERSION}_linux_${ARCH}"

# Docker-from-Docker: 公式 CLI は /usr/local/bin/supabase のまま。
# alias で .devcontainer/supabase-workdir.sh へ向ける。
RUN mkdir -p /usr/local/libexec
COPY .devcontainer/supabase-workdir.sh /usr/local/libexec/omh-supabase.sh
COPY .devcontainer/supabase-alias.sh /etc/profile.d/omh-supabase.sh
RUN chmod +x /usr/local/libexec/omh-supabase.sh \
    && printf '\n. /etc/profile.d/omh-supabase.sh\n' >> /etc/bash.bashrc
ENV BASH_ENV=/etc/profile.d/omh-supabase.sh

# Playwright（chromium）の OS ライブラリ。一般ユーザーでは後から入れられないためイメージに含める。
# web/package-lock.json の @playwright/test と揃える。
ARG PLAYWRIGHT_VERSION=1.62.1
RUN npx --yes "playwright@${PLAYWRIGHT_VERSION}" install-deps chromium \
    && rm -rf /var/lib/apt/lists/* /root/.npm

USER node

# デフォルトは sleep 無限などではなく、compose の command で上書きする想定
CMD ["bash"]
