# 023 キックオフ

## 決まっていること

2026-12-31 にユーザーと決めた。

| 項目 | 内容 |
|------|------|
| 構成 | Supabase に検証用のプロジェクトを作り、Vercel の Preview をそちらにつなぐ |
| 分離 | 本番のデータと鍵を、検証用に置かない。Preview に本番の接続情報を入れない |
| 時期 | [021](../021-supabase-cli-v3/) の後、[024](../024-auto-merge-and-claude-fix/) の前 |

## 決めること（着手時にユーザーに確認する）

| # | 論点 | 考えること | 結論 |
|---|------|------------|------|
| A | Dependabot の PR でも Preview を作るか | 作ると、マージ前の新しいパッケージが、ビルド中に検証用の接続情報（service role を含む）を読める。作らないと、更新 PR ではログインなどを確かめられない | 未定 |
| B | どの PR で Preview を作るか | 今は `web/vercel.json` で `main` 以外を止めている（[013](../013-skip-docs-only-ci/)）。ドキュメントだけの変更では要らない | 未定 |
| C | migration をいつ、どう反映するか | 複数の PR が 1 つの検証用 DB を共有する。順番と、取りやめた PR の migration の戻し方が要る | 未定 |
| D | ログインの設定 | Google / LINE に検証用の戻り先を登録する。本番と同じクライアントを使うか、分けるか。Preview の URL は PR ごとに変わる | 未定 |
| E | Preview を見られる人 | 外部の人に見せるか。スマホでの確認のしやすさにも関わる | 未定 |
| F | 確かめる内容 | 毎回手で見るものと、変更に応じて見るもの | 未定 |
| G | 検証用のデータ | 毎回使うテスト用のアカウントと麻雀グループの用意と、消し方 | 未定 |

## 確認した制約

2026-12-31 に公式文書で確認した。

- Supabase の無料プランで持てるプロジェクトは 2 つまで。自分が Owner / Administrator の組織をすべて合わせて数える（[文書](https://supabase.com/docs/guides/platform/billing-on-supabase)）
- Supabase Auth の戻り先の許可リストには、Preview の URL 用にワイルドカードを書ける。本番は正確なパスを書くことが勧められている（[文書](https://supabase.com/docs/guides/auth/redirect-urls)）
- Vercel の Standard Protection は、本番のドメイン以外を保護する。どのプランでも使える（[文書](https://vercel.com/docs/deployment-protection)）

## 未確認のこと

- ユーザーの Supabase の今のプランと、ほかのプロジェクトの数
- 使わない期間が続いたときに、検証用のプロジェクトが止まる条件と、戻し方
- 検証用のプロジェクトで、確認メールを何通まで送れるか
- Preview を保護したとき、Google / LINE のログインから戻る動作に影響が出ないか
