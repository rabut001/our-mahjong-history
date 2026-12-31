# 026 未ログインで所属と退会の関数を実行できないようにする

状態: **完了**

## 目的

未ログインの `anon` が、SECURITY DEFINER の RPC 4 本を EXECUTE できないようにする。[M-07](../../test-cases.md#メタテスト) を、どの環境でも満たす。

対象は `create_community`、`join_community`、`leave_community`、`withdraw_account`。

## 原因

4 本の migration は、EXECUTE を `PUBLIC` からしか外していなかった。`postgres` が `public` に作る関数に、既定の権限で `anon` の EXECUTE が直接付く環境では、それが残る。

見つかったきっかけは、Supabase CLI を 2.114.0 から 2.122.1 に上げる更新 PR（[#26](https://github.com/rabut001/our-mahjong-history/pull/26)）の CI の失敗。CLI の 2.116.0 で `auto_expose_new_tables` の既定が `true` に変わり、手元と CI でもこの権限が付くようになった。それまでは隠れていた。

影響は小さい。4 本とも、`auth.uid()` に対応する利用中のプロフィールが無ければ失敗するので、未ログインで呼ばれても処理は進まない。本番には、2026-12-31 に反映する前から、`anon` の権限は付いていなかった（[確かめ方](#本番の確認)）。

## 調べた範囲

この権限が付く環境で、`public` と `private` を調べた（2026-12-31）。`anon` に直接の権限が残っていたのは、上の 4 本だけ。

- 表と列: 無い。`20260818120100_rls.sql` が、すべての表から `anon` を外している
- シーケンス: `public` にも `private` にも無い
- `save_match`、`save_point_adjustments`、`delete_tournament`: 作るときに `anon` からも外している
- `private` の関数: 既定の権限の対象は `public` だけ。`PUBLIC` の EXECUTE が残る関数が 6 本ある（trigger など。どれも SECURITY INVOKER）が、`anon` は `private` スキーマを使えないので呼べない

## 決定

| 対象 | 決定 |
|------|------|
| 直し方 | 新しい migration で、4 本の EXECUTE を `anon` から外す。`authenticated` は変えない |
| これから作る関数 | `PUBLIC` と `anon` の両方から外す（[er.md の RPC](../../er.md#rpc)） |

採らなかった案:

- `config.toml` に `auto_expose_new_tables = false` を書く: 検査は通るが、本番に漏れがあっても手元と CI で見えなくなる
- 既定の権限から `anon` を外す（`ALTER DEFAULT PRIVILEGES`）: 今ある 4 本は直らない。外し忘れは、#26 が入れば CI の検査で落ちる

## 検証

| 条件 | 直す前 | 直した後 |
|------|--------|----------|
| CLI 2.114.0、既定の設定 | 合格（問題が隠れている） | `check.sh db` に合格 |
| CLI 2.114.0、`auto_expose_new_tables = true` | `check-definer-grants.sh` と pgTAP の 5 件（M-07、F-create-02、F-join-07、F-leave-02、F-leave-04）が失敗 | `check.sh db` と同じ 5 つの検査に合格 |
| CLI 2.122.1、既定の設定 | 同上 | 同上 |

下の 2 つは、別のプロジェクト名とポートで起動した一時的な DB で行った。適用済みの DB への追加（2.114.0）と、最初からの作り直し（2.122.1）の両方で確かめた。

## 本番の確認

SQL Editor で実行する。読み取りだけ。

```sql
select p.oid::regprocedure as function,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p
where p.pronamespace = 'public'::regnamespace
order by 1;
```

反映の後は、7 本とも `anon` が `false`、`authenticated` が `true` になる。反映は[いつもの手順](../../development.md#本番への-migration-の反映)で行う。アプリは未ログインでこの関数を呼ばないので、デプロイとの順番は問わない。

## 正

| 種類 | ファイル |
|------|----------|
| 関数の権限 | [er.md の RPC](../../er.md#rpc) |
| DB ケース | [test-cases.md](../../test-cases.md#メタテスト)（M-07、M-08。変更なし） |

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- Supabase CLI の版を上げる（[010](../010-dependency-automation/) の更新 PR で行う）
