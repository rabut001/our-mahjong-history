---
name: expose-lan
description: >-
  Exposes the Next.js dev server on port 3000 to the same Wi-Fi so a phone can
  open http://<PC-IPv4>:3000, and reverts that exposure. Takes an option:
  `expose` publishes, `unexpose` reverts. Use when the user asks for スマホ確認,
  実機確認, 同一 LAN, ローカルネット, bind 0.0.0.0, expose-lan, unexpose-lan, or
  to undo LAN preview. Source of truth is docs/environment.md
  「同一 LAN のスマホから見る」.
---

# 同一 LAN のスマホ確認

WSL2 は NAT のため、`localhost:3000` だけでは同一 Wi-Fi のスマホに届かない。公開は一時的。確認が終わったら必ず戻す。

手順の正は [docs/environment.md](../../../docs/environment.md#同一-lan-のスマホから見る)。先に読み、本ファイルの分担と注意に従って進める。

ホストで `npm` / `node` を呼ばない。開発サーバは Dev Container 内の `web/`。

## オプション

| 指定 | 動作 |
|------|------|
| `expose` | [公開する](#公開するexpose) |
| `unexpose` | [元に戻す](#元に戻すunexpose) |
| 省略 | `web/package.json` の `dev` の hostname で判断する。`127.0.0.1` なら expose、`0.0.0.0` なら unexpose。ユーザーの意図と食い違いそうなら確認する |

例: `expose-lan expose`、`expose-lan unexpose`。

## 役割分担

| 誰 | できること |
|----|------------|
| エージェント | `web/package.json` の hostname、`web/next.config.ts` の `allowedDevOrigins`、コンテナ内 `npm run dev` の再起動 |
| ユーザー | Windows **管理者** PowerShell で expose / unexpose スクリプト |

エージェントは `.ps1` を WSL / コンテナから実行しない（管理者権限と Windows の portproxy / ファイアウォールが必要）。

## 公開する（expose）

「公開する」の手順どおりに進める。加えて:

- `web/next.config.ts` の既存のキーは残す
- 開発サーバが既に `127.0.0.1` で動いていれば、止めてから起動し直す
- `expose-lan.ps1` の実行はユーザーに頼む。スマホで開く URL は、スクリプトの表示を使ってもらう。推測して渡さない

## 元に戻す（unexpose）

「元に戻す」の手順どおりに進める。`unexpose-lan.ps1` の実行はユーザーに頼み、ファイルを戻したら開発サーバを起動し直す。

## 注意

- コミットしない。hostname と `allowedDevOrigins` は作業用の一時変更。
- 公開したままセッションを終えない。戻す手順をユーザーに残す。
- スマホ確認の対象 URL は、そのとき見ている画面（例: `/communities`）を添える。
