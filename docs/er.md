# 俺たちの雀歴 — ER 詳細

DB の仕様の正。属性・制約・ER 図、RLS の判定経路、関数。SQL は書かない。用語・多重度・誰が何をできるかの正は [overview.md](overview.md)。

---

## 識別子と型の方針

| 項目 | 方針 |
|------|------|
| 主キー | UUID |
| テーブル名 | 英語スネークケース（下表） |
| 日時 | 全テーブルに `created_at`（timestamptz, 必須）。行を更新しうるテーブルは `updated_at`（timestamptz, 必須）も付ける。例外: `community_memberships` は `joined_at` のみ。`activity_logs` と `community_invite_codes` は `created_at` のみ（差し替え・追記で、行の UPDATE は業務操作にしない） |
| **点数** | 整数（例: 25000） |
| **ポイント**・レート・大会修正ポイント | 小数（符号あり。PostgreSQL `numeric`。表示は小数第 1 位を想定するが、DB で桁は切らない） |
| 未使用の名称・タイトル | 空文字・空白のみは未使用（null と同じ）。`is_used` は持たない |
| 認証 | `auth.users` は Supabase Auth。アプリ側のユーザー実体は `profiles`。`profiles.id` は Auth と同一視しない。結びは `auth_user_id`（退会後は NULL） |

| エンティティ | テーブル識別子 |
|--------------|----------------|
| プロフィール | `profiles` |
| 麻雀グループ | `communities` |
| 麻雀グループのメンバーシップ | `community_memberships` |
| 麻雀グループの既定ルール | `community_rules` |
| 麻雀大会 | `tournaments` |
| 大会ルール | `tournament_rules` |
| 大会参加者 | `tournament_participants` |
| 大会修正ポイント | `tournament_point_adjustments` |
| 試合 | `matches` |
| 試合結果 | `match_results` |
| 招待コード | `community_invite_codes` |
| 操作ログ（監査。UI 非表示） | `activity_logs` |

日本語のエンティティ名を変えてもテーブル識別子は変えない。麻雀グループの表は `communities` のまま。

---

## ER 図

```mermaid
erDiagram
    profiles |o--o{ tournament_participants : member
    profiles ||--o{ community_memberships : belongs
    profiles ||--o{ activity_logs : acts
    communities ||--o{ community_memberships : has
    communities ||--o| community_invite_codes : has
    communities ||--o{ community_rules : has
    communities ||--o{ tournaments : has
    tournaments ||--o{ tournament_rules : has
    tournaments ||--o{ tournament_participants : has
    tournaments ||--o{ matches : has
    tournament_participants ||--o| tournament_point_adjustments : has
    tournament_participants ||--o{ match_results : appears_in
    tournament_rules ||--o{ matches : used_by
    matches ||--|{ match_results : has
```

---

## プロフィール `profiles`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | アプリ側の人の ID。生涯不変。`auth.users.id` とは別 |
| Auth | `auth_user_id` | UUID | 条件 | ログイン中のみ。UNIQUE。Auth 削除時は NULL（墓石）。出鱈目な値は使わない |
| 表示名 | `display_name` | 文字列 | ✓ | メンバーが大会に出るときの名前。退会後は「退会済みユーザ」。麻雀グループ別ニックネームは持たない。最初の値は[登録のときの名前](#登録のときの名前) |
| 表示名を決めた日時 | `display_name_decided_at` | timestamptz | — | 本人が表示名を決めた日時。Google / LINE で登録した人は、登録の日時。空なら、まだ決めていない。付けるのは `handle_new_user` と [`decide_display_name`](#rpc) だけ |
| コメント | `comment` | 文字列 | — | 自己紹介。空なら未設定。退会後は空にする |
| アイコン | `avatar_url` | 文字列 | — | Google / LINE ログイン時に Auth の `user_metadata.avatar_url` または `picture` をコピー（provider が `email` 以外のとき）。メール登録は空。アプリからのアップロードはしない。退会後は空。CHECK で `https://` に限り、2,048 文字まで。登録のときに違う値が来たら空にする（登録は止めない） |
| 退会日時 | `withdrawn_at` | timestamptz | — | 入っていれば墓石。ログイン不可 |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | 表示名・コメントの変更など |

- 利用中: `auth_user_id` ありかつ `withdrawn_at` は空。表示名は「退会済みユーザ」以外
- 退会（墓石）: 行は残す。`auth_user_id` を NULL、`withdrawn_at` を入れる、表示名を「退会済みユーザ」にする、コメントと `avatar_url` は空にする。`auth.users` は消す（Auth 削除で profiles を CASCADE しない）。この形への変更と `auth.users` の削除は `withdraw_account` がまとめて行う（直接 UPDATE は不可）。CHECK で利用中と墓石の形を分ける
- 再登録は新しい `profiles`（別人）。墓石とはつなげない
- 登録: `auth.users` INSERT の trigger `private.handle_new_user` が利用中 `profiles` を 1 行付ける。`profiles.id` は新規 UUID（Auth ID と同一視しない）
- `auth_user_id` → `auth.users` の ON DELETE SET NULL。`id` には張らない。退会は先に墓石にしてから Auth を消す（利用中のまま Auth を消そうとすると trigger が拒否する）。`auth.users` だけが残ることがあれば、1 時間ごとの定期実行 `private.delete_withdrawn_auth_users` が消す

## 麻雀グループ `communities`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 名称 | `name` | 文字列 | ✓ | |
| コメント | `comment` | 文字列 | — | 麻雀グループの説明。空なら未設定 |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

## 麻雀グループのメンバーシップ `community_memberships`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 麻雀グループ | `community_id` | UUID | ✓ | FK → `communities` |
| ユーザー | `user_id` | UUID | ✓ | FK → `profiles` |
| 参加日時 | `joined_at` | timestamptz | ✓ | 作成日時を兼ねる。`created_at` / `updated_at` は持たない |

- UNIQUE (`community_id`, `user_id`)
- **役割カラムは持たない**（全員同等）
- 退会・離脱・除名でこの行は消える。`profiles` は消さない（墓石または利用中のまま）

## ルール共通属性

`community_rules` と `tournament_rules` で同じ列を持つ。親 FK だけが違う。コピー元への参照は持たない（値の複製）。

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 表示名 | `name` | 文字列 | ✓ | 同一親の中で UNIQUE（「四麻標準」「三麻」など） |
| 人数 | `player_count` | 整数 | ✓ | `3` または `4` |
| 持ち点 | `starting_score` | 整数 | ✓ | 点数 |
| 返し点 | `return_score` | 整数 | ✓ | 点数 |
| オカの同着時 | `oka_tie_handling` | 列挙 | ✓ | `kamicha`（上家取り）/ `split`（折半）/ `manual`（手動）。同着は **点数 1 位** の同着。上家取りは家の順（東→南→西→北）。折半の端数は上家が 0.1 多く取る。`manual` のときは 1 位同着なら出場者全員の `match_results.base_points` を手入力 |
| ウマの有無 | `uma_enabled` | 真偽 | ✓ | `false` のとき以下のウマ列は NULL |
| ウマの同着時 | `uma_tie_handling` | 列挙 | 条件 | `kamicha`（上家取り）/ `split`（折半）/ `manual`（手動）。ウマありのとき必須。同着は **点数**（試合順位）の同着。上家取りは家の順（東→南→西→北）。折半の端数は上家が 0.1 多く取る |
| ウマのポイント1 | `uma_points_1` | 整数 | 条件 | 最上位 ⇔ 最下位。ウマありのとき必須 |
| ウマのポイント2 | `uma_points_2` | 整数 | 条件 | 2位 ⇔ 3位。ウマありかつ四麻のとき必須。それ以外は NULL |
| トビの有無 | `tobi_enabled` | 真偽 | ✓ | |
| 焼き鳥の有無 | `yakitori_enabled` | 真偽 | ✓ | ありのとき、実際のポイントは試合で手入力 |
| その他ポイント1〜5の名称 | `other_points_1_name` … `other_points_5_name` | 文字列 | — | 例: 役満ご祝儀。空ならその枠は未使用 |
| レート | `rate` | 小数 | ✓ | 0 以上（[範囲](#値の範囲)）。ポイント計算の係数 |
| メモ | `notes` | 文字列 | — | ハウスルール等。計算には使わない |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

- `community_rules.community_id` → `communities`（必須）
- `tournament_rules.tournament_id` → `tournaments`（必須）
- UNIQUE (`community_id`, `name`) / UNIQUE (`tournament_id`, `name`)
- 大会作成時、麻雀グループの既定を **値コピー** して大会ルールを作る。既定が 0 件なら大会ルールも 0 件で始まり、あとから追加できる
- 試合は大会ルールを 1 つ必須とする。ルール 0 件の大会では試合を作れない
- 1 件でも試合が紐づいた大会ルールは **修正不可**（trigger）。未使用の大会ルールと麻雀グループの既定は修正できる

## 麻雀大会 `tournaments`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 麻雀グループ | `community_id` | UUID | ✓ | FK → `communities` |
| 日付 | `held_on` | date | ✓ | 開催日。時刻は持たない。[範囲](#値の範囲)あり |
| 大会名 | `name` | 文字列 | ✓ | 同一麻雀グループ内の重複は許す |
| 大会修正ポイント1〜5のタイトル | `adjustment_points_1_title` … `adjustment_points_5_title` | 文字列 | — | 例: チップ、会場優遇。空ならその枠は未使用 |
| メモ | `memo` | 文字列 | — | |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

最終順位・最終ポイントは **列にしない**（都度集計）。

## 大会参加者 `tournament_participants`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 大会 | `tournament_id` | UUID | ✓ | FK → `tournaments` |
| ユーザー | `user_id` | UUID | 条件 | メンバーのとき必須。FK → `profiles` |
| ゲスト表示名 | `guest_display_name` | 文字列 | 条件 | ゲストのとき必須。前後に空白を付けない（名前だけで見分けるので、空白の違いで別の人にしない） |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

- XOR: `user_id` と `guest_display_name` のどちらか一方のみ
- UNIQUE (`tournament_id`, `user_id`) WHERE `user_id` IS NOT NULL
- UNIQUE (`tournament_id`, `guest_display_name`) WHERE `guest_display_name` IS NOT NULL（同一大会のゲスト同名は不可）
- **新たに** メンバーとして載せるとき、その `user_id` は当該麻雀グループの **現メンバー**（墓石でない）であること。見る順番は、足す人の所属が先。所属していない人には、載せる相手が誰でも同じエラーを返す
- 既存行は、離脱・除名・退会後も `user_id` を残してよい。ゲストへ載せ替えない。離脱・除名後の表示は現行の `profiles.display_name`。退会後は墓石の「退会済みユーザ」
- 麻雀グループ所属者をゲストとして載せる二重登録はしない（アプリ制約。XOR だけでは検知しない）
- 試合に出すには、先にこのリストへ載せる

## 大会修正ポイント `tournament_point_adjustments`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 大会参加者 | `tournament_participant_id` | UUID | ✓ | FK → `tournament_participants`。UNIQUE（参加者あたり最大 1 行） |
| 修正ポイント1〜5 | `adjustment_points_1` … `adjustment_points_5` | 小数 | ✓ | 大会の同番号のタイトルに対応。タイトルが空なら 0。手入力 |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

- 行が無い参加者は、修正ポイントすべて 0 とみなす
- その人の大会修正ポイント = 1〜5 の合計
- ゼロサム制約なし
- 未出場者にも付けられる

## 試合 `matches`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 大会 | `tournament_id` | UUID | ✓ | FK → `tournaments` |
| 使用ルール | `tournament_rule_id` | UUID | ✓ | FK → `tournament_rules`。**同じ大会の**ルールであること |
| 試合個別ポイント1〜3のタイトル | `manual_points_1_title` … `manual_points_3_title` | 文字列 | — | この試合だけの手動枠。空ならその枠は未使用 |
| コメント | `comment` | 文字列 | — | 試合単位。プレイヤーごとではない |
| 作成日時 | `created_at` | timestamptz | ✓ | 試合一覧の並び。明示的な通し番号は持たない |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

## 試合結果 `match_results`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 試合 | `match_id` | UUID | ✓ | FK → `matches` |
| 大会参加者 | `tournament_participant_id` | UUID | ✓ | FK → `tournament_participants`。**同じ大会の**参加者であること |
| 家 | `seat` | 列挙 | ✓ | `east`（東家）/ `south`（南家）/ `west`（西家）/ `north`（北家）。四麻は 4 種を 1 回ずつ。三麻は `east` / `south` / `west`（`north` は使わない） |
| 点数 | `score` | 整数 | ✓ | 半荘終了時の持ち点。手入力 |
| 基本ポイント | `base_points` | 小数 | ✓ | 点数にオカのみを反映したポイント（レート・ウマ・トビ等は含まない）。自動計算、またはオカ同着が手動のとき手入力。オカ単体の列は持たない |
| ウマ | `uma_points` | 小数 | ✓ | ポイント内訳。ウマなしのときは 0 |
| トビ | `tobi_points` | 小数 | ✓ | ポイント内訳。トビなしのときは 0 |
| 焼き鳥 | `yakitori_points` | 小数 | ✓ | ポイント内訳。焼き鳥なしのときは 0。ありのときは手入力 |
| その他ポイント1〜5 | `other_points_1` … `other_points_5` | 小数 | ✓ | ルールの同番号の名称に対応。名称が空なら 0。手入力 |
| 試合個別ポイント1〜3 | `manual_points_1` … `manual_points_3` | 小数 | ✓ | 試合の同番号のタイトルに対応。タイトルが空なら 0。手入力 |
| ポイント | `points` | 小数 | ✓ | この試合の合計。大会集計の正。基本ポイントにウマ・トビ等とレートを加味する |
| 順位 | `rank` | 整数 | ✓ | **点数（素点）**の高い順で保存時に計算。1 以上。同点は同位で次を飛ばす（1, 2, 2, 4）。オカやウマの上家取りでは順位を分けない。上家は家の順（東→南→西→北） |
| 作成日時 | `created_at` | timestamptz | ✓ | |
| 更新日時 | `updated_at` | timestamptz | ✓ | |

- UNIQUE (`match_id`, `tournament_participant_id`)
- UNIQUE (`match_id`, `seat`)
- [そろっていることの決まり](#試合がそろっていることの決まり)を、確定のときに DB が確かめる
- 点数合計が「持ち点 × 人数」と一致する **DB 制約は持たない**（変則や入力中を許容。[画面で警告する](ui/match.md#点数合計のずれ)）
- 内訳（基本ポイント + ウマ + トビ + 焼き鳥 + その他 + 試合個別）と `points` の関係（レートの掛け方を含む）は [calc-cases.md](calc-cases.md)。ポイント合計のゼロサム制約は持たない

### 試合がそろっていることの決まり

試合と試合結果を変えたトランザクションの確定のときに、trigger（`private.trg_check_match_on_commit`）が試合ごとに確かめる。1 つでも外れていれば、全体を取り消す。確定まで待つのは、`save_match` が試合と結果を順に書くため。

| 決まり | 内容 |
|--------|------|
| 件数 | 結果の件数は、使用ルールの `player_count` と同じ。結果の無い試合も作れない |
| 家 | 三麻では `north` を使わない |
| 順位 | 点数の高い順。同点は同位で次を飛ばす |
| 使わない枠 | 使用ルールで使わない枠の値は 0。対象は、ウマ・トビ・焼き鳥がなしのときのその値と、名称が空のその他ポイント |
| 合計 | `points` = 内訳の合計 × レート。小数の誤差を考えて、0.01 までの差は許す |
| 使用ルールの変更 | 使用ルールを変えるときは、同じトランザクションで結果を全件入れ替える（ポイントを計算し直す） |

同じ試合を同時に変えたときは、試合の行をロックして順番に確かめる。使用ルールの行もロックするので、試合の保存とルールの変更が重なったときは、後から確定する方を断る。前からある試合は、次に変えるときに確かめる。

DB で確かめないもの:

- 基本ポイントとウマが、点数から計算した値と同じか。式の正は [calc-cases.md](calc-cases.md) と `web/src/lib/domain/` の 1 か所にする。同着のときは手入力にもなる
- タイトルが空の試合個別ポイントと、大会修正ポイントの値が 0 か。アプリは、画面と Server Action の[入力の検査](ui/match.md#試合個別pt)で断る。その前に保存した、値だけの枠が残っていることがある
- 点数の合計（上のとおり、画面で警告だけする）

---

## 値の範囲

数と開催日は、CHECK で範囲を決める。`NaN` と無限大もここで断る。ふつうの対局では届かない値で、計算と表示が壊れないことが目的。画面の入力の検査も同じ範囲を使う（`web/src/lib/domain/limits.ts`）。

| 値 | 範囲 |
|----|------|
| 点数（`score`） | −1,000,000〜1,000,000 |
| 持ち点・返し点 | 0〜1,000,000 |
| 手入力のポイント（トビ、焼き鳥、その他、試合個別、大会修正）と、基本ポイント、ウマ（ルールの値と試合結果の値） | −100,000〜100,000 |
| レート | 0〜1,000 |
| 試合のポイント（`points`） | −1,200,000,000〜1,200,000,000。内訳 12 列の上限 × レートの上限 |
| 開催日 | 1900-01-01〜2100-12-31 |
| 小数の桁数 | 小数点以下 50 桁まで。アプリは浮動小数で計算した値をそのまま渡し、誤差の桁が 30 桁を超えることがあるので、余裕を持たせる |

---

## 文字の長さ

文字の列には、CHECK で長さの上限を付ける。画面の入力の検査も同じ値を使う（`web/src/lib/domain/limits.ts`、`text.ts`）。

| 種類 | 列 | 長さ |
|------|----|------|
| 名前（必須） | プロフィールとゲストの表示名、麻雀グループ・大会・ルールの名前 | 1〜50 文字。見える文字が 1 つ以上ある |
| 項目の名称とタイトル | その他ポイントの名称、大会修正ポイントと試合個別ポイントのタイトル | 50 文字まで。空なら使わない枠 |
| コメントとメモ | プロフィール・麻雀グループ・試合のコメント、大会とルールのメモ | 1,000 文字まで |
| アイコンの URL | `avatar_url` | 2,048 文字まで |

- **数え方**: Unicode の符号位置の数。DB は `char_length`、アプリは `[...value].length`（`length` は絵文字などを 2 と数えるので使わない）。見た目で 1 文字でも、結合した絵文字（👨‍👩‍👧 は 5）や濁点を別に持つ文字は 2 以上になる
- **改行**: 1 文字。ブラウザは送信のときに改行を CRLF に変えるので、アプリは LF に戻してから数え、保存する
- **見える文字**: 空白（全角も）、改行、制御文字、ゼロ幅の文字、空白に見える文字のどれでもないもの。これらだけの名前は、空と同じに扱う。DB（`private.is_name`）とアプリで、同じ並びにする。名前の途中にあるのはかまわない（結合した絵文字に要る）
- **前後の空白**: アプリが、すべての文字の列で除いてから保存する。DB が断るのはゲストの表示名だけ

### 登録のときの名前

`handle_new_user` が、登録の方法で分ける。

| 登録の方法 | 表示名 | [決めた日時](#プロフィール-profiles) |
|------------|--------|------|
| Google / LINE | 届いた名前 | 登録の日時 |
| メール | 「名前未設定」 | 空。本人が決めるまでの仮の名前 |

**メール**: 登録を申し込むときに届く情報（`user_metadata`）は、名前にもアイコンにも使わない。表示名は、ログインした本人が決める。メールアドレスの一部も使わない。表示名は、同じ麻雀グループの人に見えるため。

- 本人がログインした後に、[`decide_display_name`](#rpc) が表示名と日時を一緒に書く。日時は 1 度入ったら変わらない
- 表示名の直接の UPDATE（プロフィールの編集）では、日時を変えない。アプリは、まだ決めていない人を、先に[表示名を決める画面](ui/auth.md#表示名の登録display-name)へ送る
- メールで申し込んだ後、確かめる前に、同じアドレスの Google でログインすると、同じ利用者になる。このときも、表示名は本人が決める

**Google / LINE**: 届く名前は、長さも中身も決められない。登録を止めないよう、前後の空白を除き、50 文字に短くしてから使う。

- 候補は `display_name`、`full_name`、`name`、メールの `@` より前の順。見える文字が無いものと「退会済みユーザ」は、次へ進む
- 使える候補が無ければ（LINE でメールアドレスも無いときなど）「名前未設定」にする。本人がプロフィールで変えられる

### 登録のときに届く情報の大きさ

登録とログインで届く情報（`auth.users.raw_user_meta_data`）は、JSON の文字列にして、登録のときは 10,000 バイト、後から変えるときは 20,000 バイトまで。`auth.users` の trigger（`private.trg_limit_user_metadata`）が見る。

- 届くのは、Google / LINE からの名前、アイコンの URL、メールアドレス、ID など。アプリのメールでの登録からは送らない。ふつうは 1,000 バイトに届かないので、上限はその 10 倍以上になる
- 後からの上限が 2 倍なのは、Google / LINE でのログインが、今ある情報に届いた情報を足して書くため。登録のときの上限まで入っていても、ログインできる
- 前より大きくならない更新は、上限を超えていても通す
- この列を変えない更新（トークン、ログインの日時など）と、退会は見ない
- 超えたら、登録も更新も取り消し、Auth の API が状態コード 413 を返す
- `auth.identities.identity_data` は、登録のときは同じ内容を同じトランザクションで書くので、一緒に取り消される

### Auth の利用者

`auth.users` の trigger で、次を守る。アプリからでも、Auth の API からでも同じ。

- **パスワードを持たない**: `encrypted_password` は、登録でも更新でも、いつも空にする（`private.trg_clear_password`）。書く操作は失敗させない。Auth は、メールのコードでの登録でも、使わないパスワードを作って書くため
- **メールアドレスは変えない**: 登録した後に `email` が変わる更新は、管理用の操作でも失敗させる（`private.trg_keep_account_email`。Auth の API は状態コード 403 を返す）。メールのコードで入る人には、メールアドレスがログインの鍵になる。メールアドレスの無い人（LINE）に、後から付けることもできない。別のアドレスにしたい人は、新しく登録する

---

## 件数の上限

行を足すときに、親ごとの件数を trigger（`private.trg_limit_row_count`）が見る。ふつうの使い方では届かない値で、際限なく増えないことが目的。上限の正は、この表と `supabase/migrations/` の trigger の引数。

| 数えるもの | 上限 | 決め方 |
|------------|------|--------|
| 1 人が所属する麻雀グループ | 100 | |
| 麻雀グループのメンバー | 200 人 | |
| 麻雀グループの既定ルール | 50 件 | |
| 麻雀グループの大会 | 1,000 件 | 週 1 回で 19 年分。データ API が 1 度に返すのは 1,000 行までなので、これより多いと一覧に出ない |
| 大会のルール | 50 件 | 既定ルールをすべてコピーできる |
| 大会の参加者（ゲストを含む） | 200 人 | メンバー全員が出られる |
| 大会の試合 | 500 件 | |

招待コード（麻雀グループに 1 つ）、修正ポイント（参加者に 1 行）、試合結果（使用ルールの人数）は、ほかの制約で決まる。

- 超えたら、全体を取り消し、`OM001` と、画面にそのまま出せる文を返す
- 足すときだけ見る。上限に達していても、編集、削除、離脱、退会はできる
- 同時に足しても超えない。数える前に、親の行を `FOR NO KEY UPDATE` でロックする。外部キーの確認（`FOR KEY SHARE`）とは重なってよいロックなので、ほかの操作と互いを待ち合わない。所属は、プロフィール、麻雀グループの順

### 1 日に残せる記録の数

1 人が直近 24 時間に残せる[操作ログ](#操作ログ-activity_logs)は 10,000 行まで。件数の上限とは別に、足しては消す、同じ行を何度も変える、といった操作も数える。

- 行を足す・変える文の前と後に、trigger（`private.trg_limit_daily_writes`）が数える。達していたら書く前に断り、その文で超えたら文ごと取り消す。どちらも `OM001`
- 試合の新規の保存は 5 行、編集は 9 行なので、1 日に 1,000 回の編集でも届かない
- 消す操作、退会、プロフィールの編集は止めない。ログインにも関わらない。消した行も数には入る
- 操作した人が分からないとき（SQL Editor など）は数えない
- 保存どうしを待たせないよう、数えるときにロックは取らない

### 時間のかかる処理

データの量に合わせて時間が延びるのは、次の処理。DB は、ログイン中の人の 1 つの要求を 8 秒で打ち切る（Supabase の既定。未ログインは 3 秒）。画面の側の時間切れより先に、DB が止めて返す。

| 処理 | 延びる元 | 目安（2027-01-03、手元の DB） |
|------|----------|------------------------------|
| 大会の画面の表示 | その大会の全試合と結果を読み、画面を作るときに集計する | 試合 500 件（上限）で約 0.3 秒 |
| 大会の削除 | 配下をまとめて消す | 試合 500 件で約 0.7 秒 |
| 最後の 1 人の離脱と退会 | 麻雀グループの配下をすべて消す | 大会 19 件、試合 9,500 件で約 3.3 秒 |

- 使いすぎで止まらないように、件数の上限と、1 日に残せる記録の数で抑える。データ API が 1 度に返すのは 1,000 行まで
- 上限に近い大会が数十ある麻雀グループでは、最後の 1 人の離脱と退会が、8 秒を超えて失敗しうる。途中まで消えることはない（全体を取り消す）。先に大会をいくつか消せば、離脱できる
- 全部の行を読む処理、配下をまとめて変える処理を足すときは、上限まで入れたデータで時間を見て、この表に足す

---

## 招待コード `community_invite_codes`

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 麻雀グループ | `community_id` | UUID | ✓ | FK → `communities`。UNIQUE（麻雀グループあたり最大 1 行） |
| コード | `code` | 文字列 | ✓ | 麻雀グループ横断で UNIQUE。参加時の入力値。**10 文字・Crockford Base32**（字母 `0123456789ABCDEFGHJKMNPQRSTVWXYZ`。I / L / O / U なし）。保存は大文字。CHECK `^[0-9A-HJKMNP-TV-Z]{10}$` |
| 有効期限 | `expires_at` | timestamptz | ✓ | **期限当日まで使える**（タイムスタンプちょうどを含む）。**その日を過ぎたら**参加に使えない。判定は `Asia/Tokyo` の日付 |
| 作成者 | `created_by` | UUID | ✓ | 発行したメンバー（`profiles.id`）。所有関係ではないので図には描かない。退会後も墓石を指したまま |
| 作成日時 | `created_at` | timestamptz | ✓ | 再発行したら作り直す |

- 所有は麻雀グループ（`community_id`）のみ。`created_by` は属性であり、ER 図のリレーションにはしない
- 再発行は旧行を消して新しい行を入れる（差し替え）。旧コードは無効。期限だけ延ばす操作は持たない（再発行する）
- 行の UPDATE はできない（再発行は差し替え）
- 期限切れまで何度でも使える。使用回数の上限は持たない
- 除名（操作した人と、外れる人が違う `community_memberships` の DELETE）で、その麻雀グループの行を trigger が消す。離脱と退会では消さない。操作した人が取れないとき（SQL Editor など）も消さない
- 未所属者はこの表を SELECT できない
- 参加は `join_community`（引数はコード）。未所属者が `community_memberships` へ直接 INSERT することは許可しない
- 発行は [`issue_invite_code`](#rpc) だけ。直接の INSERT はできない。保存前に大文字化する（小文字で入れても大文字で保存）。I / L / O / U は受け付けない（CHECK）。参加時は大小無視、Crockford の別名（`I`/`L` → `1`、`O` → `0`）を正規化して照合する

## 操作ログ `activity_logs`

アプリの UI には出さない。万が一のときに開発者が確認する監査テーブル。

| 属性 | 識別子 | 型 | 必須 | 制約・備考 |
|------|--------|----|------|------------|
| ID | `id` | UUID | ✓ | |
| 対象種別 | `entity_type` | 文字列 | ✓ | CHECK なし。任意の値を可。trigger は親キーへ寄せるとき `community` / `tournament` / `match` を書く |
| 対象 ID | `entity_id` | UUID | ✓ | 対象行の PK。ポリモーフィック（FK は張らない）。削除後も値は残す |
| 操作 | `action` | 列挙 | ✓ | `insert` / `update` / `delete` |
| 元の表 | `table_name` | 文字列 | — | 実際に変えた行の表の名前。この列ができる前の行は空 |
| 対象の人 | `target_user_id` | UUID | — | `community_memberships` の行だけ。参加した人・外れた人の `profiles.id`。FK は張らない（除名と本人の退会が重なったときに、互いのロックを待たないようにする） |
| 操作者 | `actor_user_id` | UUID | ✓ | FK → `profiles`。図上のリレーションはここだけ。退会後も墓石を指す（SET NULL しない） |
| 記録日時 | `created_at` | timestamptz | ✓ | |

- `community_id` は持たない（麻雀グループとの FK なし。対象は `entity_type` + `entity_id`）
- 値の差分（変更前/後）は持たない
- 子の変更は親キーに寄せる。既定ルール・招待・メンバーシップ → 麻雀グループ ID。大会ルール・参加者・修正ポイント → 大会 ID。試合結果 → 試合 ID
- **書き手は trigger**（`private.trg_append_activity_log`）。対象は `profiles` と `activity_logs` を除くすべての業務表。アプリ（Server Action）も認証ロールも `activity_logs` へ直 INSERT しない
- 操作者はセッションの `auth.uid()` に対応する利用中プロフィール。取れないとき（seed 等）は行を足さない
- CASCADE や「最後の 1 人」で子がまとめて消えるときは、**起点の操作だけ**残す（`pg_trigger_depth() > 1` のときと、親の行がもう無いときは足さない）。例外は麻雀グループの DELETE で、trigger の中でも残す
- RLS: アプリロール（`anon` / `authenticated`）は **SELECT / INSERT / UPDATE / DELETE すべて不可**。GRANT も出さない。開発者の確認は SQL Editor（`postgres`。RLS 外）。trigger はテーブル所有者として書く
- 麻雀グループや対象行を消してもログは残す（CASCADE しない）
- `updated_at` は持たない（追記のみ）

メンバーの出入りの読み方（`entity_id` は麻雀グループ ID）:

| 起きたこと | `table_name` / `action` | 見分け方 |
|------------|-------------------------|----------|
| 参加 | `community_memberships` / `insert` | |
| 除名 | `community_memberships` / `delete` | 操作者と対象の人が違う |
| 離脱 | `community_memberships` / `delete` | 操作者と対象の人が同じ |
| 退会 | `community_memberships` / `delete` | 離脱と同じ形で、`created_at` がその人の `profiles.withdrawn_at` と同じ |
| 麻雀グループが消えた | `communities` / `delete` | 最後の 1 人が抜けたときは、その人の行と日時が同じ |

除名で無効になった招待コードは、別の行にしない。除名の行があれば、コードも無効になっている。

## 削除方針

基本は **RESTRICT**（参照が残っている間は親を消さない）。例外だけ CASCADE。

| 操作 | 方針 |
|------|------|
| 試合を消す | 試合結果は CASCADE |
| 大会参加者を消す | 試合結果がある間は RESTRICT。修正ポイント行は CASCADE |
| 大会ルールを消す | 試合が紐づいている間は RESTRICT |
| 大会を消す | 試合・参加者・ルールが残っている間は RESTRICT。[`delete_tournament`](#rpc) が子から消す |
| 麻雀グループの明示削除 | **空のときだけ**（大会 0 件かつ既定ルール 0 件）。そうでなければ RESTRICT。メンバーシップ・招待コードは CASCADE。操作ログは残す |
| 最後の 1 人の離脱 | 麻雀グループごと消す。大会・既定ルールが残っていても CASCADE（試合・参加者等も含む）。孤児を残さない。入口は `leave_community` / `withdraw_account` / 最後のメンバーシップ DELETE（trigger） |
| ユーザー退会 | `profiles` は消さない（墓石）。メンバーシップはすべての麻雀グループから削除（最後の 1 人なら上の離脱と同じ）。`auth.users` は消す |

---

## RLS 方針

要約は [overview.md の権限モデル](overview.md#権限モデル)。

麻雀グループ配下は **`community_memberships` まで辿って**、呼び出し人の **利用中** プロフィール（`withdrawn_at` 空、`auth_user_id` あり）の行があるかで判定する。`user_id` を持たない表も同じ。大会に出ていなくても、所属していれば配下は読める・書ける。

**直接**: ユーザーセッションの Supabase クライアントによる `select` / `insert` / `update` / `delete`。

**関数**: Server Action から `supabase.rpc`（[RPC](#rpc)）。

「可」は、判定経路を満たせば直接操作してよい、の意味。読み書きできる列は[列ごとの決まり](#列ごとの決まり)で限る。追加条件があれば同じセルに書く。未ログインはすべて不可。墓石はログインできないので「呼び出し人のメンバーシップ」にはならない。

| テーブル | 判定経路 | SELECT | INSERT | UPDATE | DELETE |
|----------|----------|--------|--------|--------|--------|
| `profiles` | SELECT は次のいずれか。（1）この行の `auth_user_id` が呼び出し人。（2）`community_memberships` を共有する。（3）`tournament_participants.user_id` = この行の `id` かつ、その大会の `community_id` について呼び出し人のメンバーシップがある。UPDATE は (1) のみ | 可。所属メンバーは (2)。離脱・退会後の墓石は (3) のみ | 不可（Auth 登録時の trigger `private.handle_new_user`） | 可。表示名を「退会済みユーザ」にすることと、`withdrawn_at` / `auth_user_id` の変更は **`withdraw_account` のみ** | 不可（退会は墓石。行は残す） |
| `communities` | `community_memberships`（`community_id` = この行の `id`） | 可（所属している麻雀グループだけ） | 不可（`create_community` が、麻雀グループと自分のメンバーシップをまとめて作る） | 可 | 可、かつ **空**（大会 0 かつ既定ルール 0） |
| `community_memberships` | 同じ表（この行の `community_id` について、呼び出し人のメンバーシップがある） | 可（同じ麻雀グループのメンバー一覧。抜けた人の行は無い） | 不可（`join_community` または `create_community`） | 不可 | 可（**除名**は他人の行の直接 DELETE。**離脱**の正規経路は `leave_community`。自分の行の直接 DELETE も RLS 上は可）。**最後の 1 行**が消えたら麻雀グループごと消す（trigger。空でない麻雀グループの直接 DELETE は使わない） |
| `community_rules` | `community_memberships`（この行の `community_id`） | 可 | 可 | 可 | 可 |
| `community_invite_codes` | `community_memberships`（この行の `community_id`） | 可。**未所属者は不可**（参加はコードを渡す関数） | 不可（`issue_invite_code`） | 不可（再発行は差し替え） | 可 |
| `tournaments` | `community_memberships`（この行の `community_id`） | 可 | 可 | 可 | 可。試合・参加者・ルールが残っている間は FK で RESTRICT（`delete_tournament` で子から消す） |
| `tournament_rules` | `tournaments`（`tournament_id`）→ `community_memberships`（大会の `community_id`） | 可 | 可 | 可。**試合が 1 件でも紐づいていれば不可**（trigger 等） | 可。試合が紐づいている間は RESTRICT |
| `tournament_participants` | `tournaments`（`tournament_id`）→ `community_memberships`（大会の `community_id`） | 可 | 可。`user_id` を付けるならその人は当該麻雀グループの **現メンバー**（墓石不可）。ゲストは表示名 | 可（ゲスト表示名だけ） | 可。試合結果がある間は RESTRICT。修正ポイントは CASCADE |
| `tournament_point_adjustments` | `tournament_participants` → `tournaments` → `community_memberships`（大会の `community_id`） | 可 | 可 | 可 | 可 |
| `matches` | `tournaments`（`tournament_id`）→ `community_memberships`（大会の `community_id`） | 可 | 可（結果も[そろえる](#試合がそろっていることの決まり)ので、`save_match` を使う） | 可 | 可（試合結果は CASCADE） |
| `match_results` | `matches` → `tournaments` → `community_memberships`（大会の `community_id`） | 可 | 可（[そろっている](#試合がそろっていることの決まり)とき。UPDATE・DELETE も同じ） | 可 | 可 |
| `activity_logs` | 麻雀グループは見ない。アプリロールはすべて不可 | **不可**。開発者は SQL Editor（`postgres`。RLS 外） | **不可**（trigger のみ） | 不可 | 不可 |

`profiles` の SELECT (3) は、所属が切れたあとも対局の名前を出すため。

### 列ごとの決まり

`authenticated` が読み書きできる列は、列の権限で限る。列の一覧の正は [`check-grants.sql`](../supabase/ci/check-grants.sql)。ここに無い操作は、所属していても失敗する。

**読める列**: `profiles` は `id`、`display_name`、`comment`、`avatar_url` だけ。自分の行も同じ。自分のプロフィールは [`get_own_profile`](#rpc) で読む。ほかの表は、行が読めれば全列が読める。

**書ける列**:

| 列 | INSERT | UPDATE | 理由 |
|----|--------|--------|------|
| 値（名前、点数、ポイント、コメントなど） | 可 | 可 | 業務操作 |
| 親（行が指す先。`community_id`、`tournament_id`、`match_id`、`tournament_participant_id`、参加者の `user_id`） | 可 | **不可** | 記録は、作った場所から動かさない。親と子の大会と麻雀グループが、いつもそろう |
| 試合の `tournament_rule_id` | 可 | 可 | 試合の編集でルールを選び直せる。複合 FK で、同じ大会のものに限る。[結果も入れ替える](#試合がそろっていることの決まり) |
| `id` | 可 | 不可 | 省けば DB が決める |
| `created_at` / `updated_at` | **不可** | **不可** | DB が入れる（既定値と trigger）。試合の並びは `created_at` で決まる |
| `profiles` の `avatar_url` | — | **不可** | 登録のときに Google / LINE から入る。変える機能は無い |
| `profiles` の `display_name_decided_at` | — | **不可** | [`decide_display_name`](#rpc) が書く |
| 招待コードの全列 | **不可** | **不可** | 発行は `issue_invite_code` が行い、コード・期限・発行者を決める。再発行は差し替え |

### 権限の付け方

RLS とは別に、ロールごとの権限（GRANT）が要る。どのロールに何を付けているかの正は [`check-grants.sql`](../supabase/ci/check-grants.sql) の一覧。

- 既定の権限は無い。表・シーケンス・関数は、作っただけでは `postgres` しか使えない。どの環境でも同じ
- 作る migration の中で、使うロールにだけ GRANT する。`authenticated` の INSERT と UPDATE は、列を並べて付ける。一覧も同じ変更の中で直す。権限を出さないものも「権限なし」と書く
- `anon` と `PUBLIC` には付けない。例外は、[データ API の入口](#データ-api-の入口)の関数と、それを呼ぶための `private` の USAGE を、`anon` に付けることだけ
- `service_role` にも付けない。アプリは管理用の鍵を使わない。付けるのは、[データ API の入口](#データ-api-の入口)を通るためのものだけ
- policy の式や、SECURITY INVOKER の関数・trigger 関数の中で呼ぶ関数は、呼び出し人の権限で動く。`authenticated` にも EXECUTE が要る

### データ API の入口

データ API（PostgREST）は、どの要求でも、本体の前に `private.check_api_request` を呼ぶ。ここで断った要求は、表にも RPC にも届かない。

| 要求 | 決まり |
|------|--------|
| 利用者のトークン | 次のすべてを満たすものだけを通す。宛先（`aud`）が `authenticated`。トークンの `session_id` のセッションが、本人のもので、続いている（`auth.sessions` に行があり、期限を過ぎていない）。利用者が停止中でない |
| 未ログイン（`anon`）、管理用の鍵（`service_role`） | セッションが無いので、そのまま通す。何ができるかは[権限](#権限の付け方)で決まる |

- ログアウトするとセッションの行が消えるので、その端末のトークンは、期限が残っていても使えない。全端末のログアウトと、`auth.users` の削除でも同じ。トークンを更新してもセッションは変わらない
- 断るときは、状態コード 401、`code` は `session_invalid`。トークンそのものの期限切れと署名の誤りは、この関数より前に PostgREST が 401 で断る
- `session_id` の無いトークンは通さない。テストで作るトークンにも、`auth.sessions` の行を用意する
- 呼ぶ設定は、`authenticator` ロールの `pgrst.db_pre_request`。migration で付ける。関数だけを消すと、データ API のすべての要求が失敗する（[止め方と戻し方](development.md#データ-api-の入口の関数を止める)）
- RLS とは役割が違う。入口はトークンが使えるかだけを見て、どの行を読み書きできるかは RLS が決める

---

## 関数

ユーザーの操作で呼ぶもの（RPC）と、DB の中だけで使うもの（`private`）がある。`search_path` はすべて固定する。公開範囲の検査は [tech-stack.md](tech-stack.md#db-の静的検査)。

### RPC

Server Action から `supabase.rpc` で呼ぶ。`authenticated` だけが実行できる（[権限の付け方](#権限の付け方)）。

**所属と退会**: SECURITY DEFINER。呼び出し人のユーザー ID は引数に取らず、`auth.uid()` に対応する利用中プロフィールから決める。

| 関数 | 戻り | 内容 |
|------|------|------|
| `create_community(name text, comment text 省略可)` | 麻雀グループ ID | `communities` と、自分の `community_memberships` を INSERT |
| `join_community(code text)` | 麻雀グループ ID | 招待コードを正規化して照合し、自分の `community_memberships` を INSERT。既に所属していれば何もしない。除名と重なったときは、除名の確定を待ってから照合する |
| `issue_invite_code(community_id uuid)` | なし | 所属メンバーとして、招待コードを発行する。今のコードがあれば差し替える。コード（暗号用の乱数で 10 文字）、期限（日本時間の 7 日後の正午）、発行者は関数が決める。除名と重なったときは、除名の確定を待ち、その後の所属で判定する |
| `get_own_profile()` | 0 か 1 行 | 自分の利用中プロフィールの `id`、`display_name`、`comment`、`avatar_url`、`display_name_decided_at`。無ければ 0 行 |
| `decide_display_name(display_name text)` | なし | 自分の表示名を書き、[決めた日時](#登録のときの名前)が空なら今の日時を入れる。使えない名前なら失敗する |
| `leave_community(community_id uuid)` | なし | 自分のメンバーシップを DELETE。最後の 1 人なら麻雀グループごと消える |
| `withdraw_account()` | なし | すべての麻雀グループから離脱し（最後の 1 人なら麻雀グループごと消える）、[墓石](#プロフィール-profiles)にする。操作ログに本人が残るよう、この順にする。最後に、自分の `auth.users` を消す。プロフィールがもう墓石なら、`auth.users` を消すだけ |

- 作成と参加を関数にするのは、所属で判定する RLS では、まだ所属していない人がメンバーシップを書けないため。`community_id` が分かれば INSERT できる policy も採らない。麻雀グループ ID を推測して、コードなしで参加できてしまう
- 除名は関数にしない。所属メンバーが `community_memberships` を直接 DELETE する。招待コードを無効にするのは trigger。同じ trigger が、麻雀グループの行をロックした後の状態で、除名する人の所属を見直す。重なった除名・離脱・退会で、もう所属していなければ断る。1 つの文で自分と相手の行を一緒に消すことも断る
- `create_community`、`join_community`、`withdraw_account` は、先に自分の `profiles` の行をロックする。本人の操作が重なっても、退会した人の所属は残らない
- 最後のメンバーシップが消えたら、trigger が麻雀グループごと消す。`leave_community`、`withdraw_account`、直接 DELETE のどれでも孤児を残さない。1 つの文で何人分消えても、文の終わりに 1 度だけ判定する。判定の前に麻雀グループの行をロックし、重なった離脱・除名・参加の確定を待つ

**退会の流れ**

Server Action が、ログイン中の本人として `withdraw_account` を呼ぶ。離脱、墓石、`auth.users` の削除は 1 つのトランザクションなので、途中で失敗したら、退会していない元の状態のまま残る。

- 消す相手は `auth.uid()` だけ。引数では受け取らない
- `auth.users` を消すとセッションも消え、その人のトークンは[データ API の入口](#データ-api-の入口)で断られる。アプリは、この関数をデータ API の最後の呼び出しにする
- 墓石なのに `auth.users` が残っている人は、下の `private.delete_withdrawn_auth_users` か、本人が次にログインしたときの[案内](ui/community.md#トップcommunities)で片付く

**試合と大会**: SECURITY INVOKER。表の RLS と制約が、直接操作するときと同じように効く。関数にするのは、複数の表を 1 つのトランザクションで変えるため。途中で失敗したら、呼ぶ前の状態がそのまま残る。

| 関数 | 戻り | 内容 |
|------|------|------|
| `save_match(tournament_id uuid, tournament_rule_id uuid, results jsonb, match_id uuid 省略可, comment text 省略可, manual_points_1_title text 省略可, …2, …3)` | 試合 ID | `match_id` が無ければ `matches` を INSERT、あれば UPDATE し、`match_results` を `results` の内容に入れ替える |
| `save_point_adjustments(tournament_id uuid, adjustments jsonb, adjustment_points_1_title text 省略可, …2, …3, …4, …5)` | なし | `tournaments` の修正ポイントのタイトルを UPDATE し、`adjustments` の人の `tournament_point_adjustments` を足すか上書きする |
| `delete_tournament(tournament_id uuid)` | なし | 大会を、試合・参加者・ルールごと消す。試合結果と修正ポイントは CASCADE で消える |

`save_match`:

- `results` は、`match_results` の列名（`id`、`match_id`、日時を除く）をキーにしたオブジェクトの配列。ポイントと順位はアプリが計算して渡す。関数では計算しない
- `match_id` の試合が、`tournament_id` の大会に無い（消えた、見えない場合も含む）ときは失敗する
- 省略した文字列は NULL で保存する。編集でも元の値は残さない
- 結果が[そろっていること](#試合がそろっていることの決まり)は、関数ではなく、確定のときの trigger が確かめる。外れていれば失敗し、呼ぶ前の状態が残る

`save_point_adjustments`:

- `adjustments` は、`tournament_participant_id` と `adjustment_points_1`〜`5` をキーにしたオブジェクトの配列。配列に無い人の値は変えない
- 省略したタイトルは NULL で保存する。元の値は残さない
- 大会が無い（消えた、見えない場合も含む）ときと、その大会にいない参加者が 1 人でも含まれるときは失敗する

`delete_tournament`:

- 大会が無い（消えた、見えない場合も含む）ときは失敗する
- 先に大会の行をロックする。同時に追加されている試合があれば、その保存が終わるのを待って一緒に消す

### DB の中だけで使う関数

`private` スキーマは PostgREST の `schemas` に出さないので、API からは呼べない。主なものは次のとおり。`delete_withdrawn_auth_users` 以外は SECURITY DEFINER。このほかに、表の制約を守る trigger 関数などがある（`supabase/migrations/`）。

| 関数 | 呼ばれ方 | 内容 |
|------|----------|------|
| `private.is_community_member(community_id uuid)` | RLS の policy | 呼び出し人の利用中プロフィールが、その麻雀グループに所属しているか。各表の policy はこれに寄せる。policy の式は呼び出し人の権限で評価されるため、`authenticated` には `EXECUTE` を出す。`anon` には出さない |
| `private.check_api_request()` | データ API の、すべての要求の前 | [トークンが使えるか](#データ-api-の入口)を確かめる。要求のロールで呼ばれるため、`anon`、`authenticated`、`service_role` に `EXECUTE` を出す |
| `private.handle_new_user` | `auth.users` の INSERT の trigger | 利用中の `profiles` を 1 行作る |
| `private.trg_limit_user_metadata` | `auth.users` の INSERT と、`raw_user_meta_data` を変える UPDATE の trigger | [大きさ](#登録のときに届く情報の大きさ)を見る。どのロールにも `EXECUTE` を出さない（trigger は、作るときにだけ権限を見るので、Auth の書き込みでも動く） |
| `private.trg_clear_password` | `auth.users` の INSERT と、`encrypted_password` を書く UPDATE の trigger | [パスワードを空にする](#auth-の利用者)。同上 |
| `private.trg_keep_account_email` | `auth.users` の、`email` が変わる UPDATE の trigger | [変更を断る](#auth-の利用者)。同上 |
| `private.trg_check_match_on_commit` | `matches` の INSERT と使用ルールの UPDATE、`match_results` の INSERT / UPDATE / DELETE の、確定のときの trigger | [試合がそろっていること](#試合がそろっていることの決まり)を確かめる。`anon` / `authenticated` に `EXECUTE` を出さない |
| `private.trg_append_activity_log` | 業務表の AFTER INSERT / UPDATE / DELETE の trigger | [操作ログ](#操作ログ-activity_logs)を 1 行足す。`anon` / `authenticated` に `EXECUTE` を出さない |
| `private.trg_limit_row_count` | 親のある表の INSERT の trigger（文ごと） | [件数の上限](#件数の上限)を見る。`anon` / `authenticated` に `EXECUTE` を出さない |
| `private.trg_limit_daily_writes` | 操作ログを残す表の INSERT / UPDATE の trigger（文ごと） | [1 日に残せる記録の数](#1-日に残せる記録の数)を見る。同上 |
| `private.delete_withdrawn_auth_users` | `pg_cron` のジョブ `delete-withdrawn-auth-users`。1 時間ごとに `postgres` として | `profiles.auth_user_id` から指されていない `auth.users` を消す。`anon` / `authenticated` に `EXECUTE` を出さない |

---

## 扱わないもの

ドメイン側の一覧は [overview.md の機能の範囲](overview.md#機能の範囲)。スキーマに載せないもの:

- 局単位の記録、アガリ役・詳細な和了情報
- 写真のアップロード
- 麻雀グループ別ニックネーム、ゲストの名寄せ
- 公開ルーム
- 通算成績・統計用の集計テーブル
- 操作ログの値差分、`community_id`
