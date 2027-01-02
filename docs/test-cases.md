# DB / RLS テストケース

**断言するケースの正**。pgTAP は本ファイルの ID と 1 対 1 で実装する。不足があれば SQL を足す前に本ファイル（必要なら [er.md](er.md)）を直す。

SQL・policy・関数本体は書かない。属性・FK・判定経路・関数の仕様の正は [er.md](er.md)。誰が何をできるかの正は [overview.md](overview.md#権限モデル)。

---

## この文書の読み方

| 列 | 意味 |
|----|------|
| ID | pgTAP が実行するキー。実装で変えない |
| 対象 | テーブルまたは関数 |
| 操作 | SELECT / INSERT / UPDATE / DELETE / RPC / 制約 |
| アクター | 下のフィクスチャ |
| 期待 | 成功・0 件・失敗（制約違反 / RLS で 0 件またはエラー） |
| 根拠 | [er.md](er.md) の節 |

成功判定は **authenticated 相当**（JWT の `auth.uid()` がアクター）で行う。`postgres` で通ったことだけを成功と数えない。`postgres` は seed と `activity_logs` の確認だけに使う。

---

## フィクスチャ（pgTAP 内。本番 seed と混ぜない）

| アクター | 内容 |
|----------|------|
| **A** | 麻雀グループ 1 のメンバー。利用中プロフィール |
| **C** | 麻雀グループ 1 の別メンバー。利用中。除名の対象・プロフィール共有の相手 |
| **B** | 麻雀グループ 2 のみ。グループ 1 は見えない |
| **未ログイン** | セッションなし。すべて不可 |
| **L** | グループ 1 を離脱済み。プロフィールは利用中。グループ 1 の大会参加者としては残っている |
| **T** | 墓石。ログインできない。グループ 1 の大会参加者としては残っている。表示名は「退会済みユーザ」 |

グループ 1 には大会・既定ルール・招待コード・試合がある（空削除や使用中ルールのケース用）。グループ 2 は B だけが所属。

---

## メタテスト

| ID | 対象 | 操作 | アクター | 期待 | 根拠 |
|----|------|------|----------|------|------|
| M-01 | `public` の業務テーブルすべて | 定義 | — | `ENABLE ROW LEVEL SECURITY` | [er.md RLS](er.md#rls-方針) |
| M-02 | 業務テーブル（`activity_logs` 以外） | 定義 | — | 各表に policy が 1 本以上 | 同上 |
| M-02b | `activity_logs` | 定義 | — | RLS 有効。アプリ向け policy は 0 本（デフォルト拒否） | trigger のみが書く |
| M-06 | `private.is_community_member`、`private.check_api_request`、DEFINER の RPC 7 本、`private.trg_append_activity_log` | 定義 | — | SECURITY DEFINER の `search_path` が固定 | [DB の静的検査](tech-stack.md#db-の静的検査) |
| M-10 | DEFINER の RPC 7 本、`private.is_community_member`、`private.check_api_request` | 定義 | — | 引数名に `user_id` / `auth_user_id` / `uid` および `p_` 付きを使わない。本体に `auth.uid()` がある | [DB の静的検査](tech-stack.md#db-の静的検査) |
| M-11 | 業務テーブル | 定義 | — | `community_id` を持たないのは `profiles` / `activity_logs` / `match_results` 等、er.md のとおり。`activity_logs` に `community_id` が無い | [操作ログ](er.md#操作ログ-activity_logs) |
| M-12 | `save_match`、`save_point_adjustments`、`delete_tournament` | 定義 | — | SECURITY INVOKER。`search_path` が固定 | RLS をそのまま効かせる（[RPC](er.md#rpc)） |
| M-13 | スキーマ `public` / `private` と、その中のすべての表・列・シーケンス・関数。これから作るものの既定の権限 | 権限 | PUBLIC / `anon` / `authenticated` / `service_role` | 許可の一覧と完全に一致する。一覧に無い権限があっても、一覧にある権限が無くても失敗 | 一覧の正は [`check-grants.sql`](../supabase/ci/check-grants.sql)。[DB の静的検査](tech-stack.md#db-の静的検査) |
| M-14 | [検証用のテストデータ](../supabase/tests/staging-seed.inc) | 投入 | — | 今の表にエラーなく入り、`public` のすべての表に 1 行以上増える。試合は[そろっている](#試合がそろっていること) | 行の無い表では、migration を[検証用の DB](development.md#db-の変更を確かめる流れ) で試しても意味が無い。表を足したら、データも足す |
| M-15 | `public` の文字の列すべて | 定義 | — | `C-text-*` の一覧に、もれなく載っている | 列を足したら、[長さ](er.md#文字の長さ)も決める |
| M-16 | 操作ログを残す表すべて | 定義 | — | [1 日に残せる記録の数](er.md#1-日に残せる記録の数)を数える trigger も、文の前と後の両方に付いている | 表を足したら、どちらも付ける |

M-03、M-04、M-05、M-07、M-08、M-09、M-09b は [027](changes/027-same-db-privileges/) で M-13 にまとめた。番号は使い回さない。

業務テーブル: `profiles`, `communities`, `community_memberships`, `community_rules`, `community_invite_codes`, `tournaments`, `tournament_rules`, `tournament_participants`, `tournament_point_adjustments`, `matches`, `match_results`, `activity_logs`。

---

## 制約

DB（CHECK / UNIQUE / FK / trigger）で落とすもの。アプリ制約のうち **メンバーのゲスト二重登録** は[本ファイルで扱わない](#本ファイルで扱わないもの)。範囲の値は [er.md の値の範囲](er.md#値の範囲)。点数合計 = 持ち点 × 人数は DB 制約にしない（C-match_results-06）。

### プロフィール `profiles`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| C-profiles-01 | INSERT 2 行で同じ非 NULL `auth_user_id` | seed | UNIQUE 違反 | Auth は UNIQUE |
| C-profiles-02 | 利用中なのに `auth_user_id` NULL、または `withdrawn_at` あり | seed | CHECK 違反 | 利用中: Auth ありかつ退会日時空 |
| C-profiles-03 | 墓石なのに `auth_user_id` あり、または `withdrawn_at` 空、または表示名が「退会済みユーザ」以外 | seed | CHECK 違反 | 墓石の形 |
| C-profiles-04 | 利用中の表示名を「退会済みユーザ」にする | seed | CHECK 違反 | 墓石専用の表示名 |
| C-profiles-05 | 墓石を 2 行（どちらも `auth_user_id` NULL） | seed | UNIQUE は通る | NULL は複数可 |
| C-profiles-06 | `avatar_url` を `https://` で始まらない値にする | seed | CHECK 違反 | アイコンは `https://` だけ |

### 麻雀グループ `communities`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| C-communities-01 | 大会または既定ルールが残っている `communities` を DELETE | A または super | FK RESTRICT で失敗 | 明示削除は空のときだけ |
| C-communities-02 | 空（大会 0・既定ルール 0）の `communities` を DELETE | A | 成功。メンバーシップと招待コードは CASCADE | 同上 |
| C-communities-03 | 麻雀グループを消したあと | super | そのグループ ID を指す `activity_logs` は残る | ログは CASCADE しない |

### メンバーシップ `community_memberships`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| C-memberships-01 | 同じ `(community_id, user_id)` を 2 行 | seed | UNIQUE 違反 | UNIQUE (community_id, user_id) |
| C-memberships-02 | 最後の 1 行を DELETE（グループ 1 に大会・ルールあり） | A（直接または `leave_community`） | 麻雀グループごと消える（試合・参加者も含む）。孤児なし | 最後の 1 人はグループごと消す |
| C-memberships-03 | メンバーが 2 人以上のとき 1 行 DELETE | A が C を除名 | グループは残る。大会参加者の `user_id` は残る | 離脱・除名でメンバーシップだけ消す |
| C-memberships-04 | A が C を除名 | A | グループ 1 の招待コードの行が消える。グループ 2 のコードは残る | 除名で招待コードを無効にする |
| C-memberships-05 | 自分で離脱（`leave_community`、自分の行の直接 DELETE） | C | グループ 1 の招待コードは残る | 離脱では無効にしない |
| C-memberships-06 | 退会 | グループ 1 に所属する別の人 | グループ 1 の招待コードは残る | 退会では無効にしない |
| C-memberships-07 | `auth.uid()` なしで C の行を DELETE | super | グループ 1 の招待コードは残る | 操作した人が分からないときは除名として扱わない |
| C-memberships-08 | 1 つの文で、グループ 1 の自分の行と相手の行を DELETE | A、C | 失敗。どちらの行も残る | 除名できるのは所属メンバーだけ。行の順番によらない |
| C-memberships-09 | 2 人が所属する空の麻雀グループを DELETE | A | 成功。メンバーシップと招待コードも消える | 明示削除は除名として扱わない |

### ルール共通（`community_rules` / `tournament_rules`）

両表に同じ CHECK / UNIQUE を付ける。ID は表名を含む。

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-community_rules-01 / C-tournament_rules-01 | `player_count` が 3 でも 4 でもない | CHECK 違反 | 3 または 4 |
| C-community_rules-02 / C-tournament_rules-02 | 同一親で同じ `name` を 2 行 | UNIQUE 違反 | UNIQUE (親, name) |
| C-community_rules-03 / C-tournament_rules-03 | `uma_enabled = false` なのにウマ列のどれかが非 NULL | CHECK 違反 | ウマなしのときウマ列は NULL |
| C-community_rules-04 / C-tournament_rules-04 | `uma_enabled = true` なのに `uma_tie_handling` または `uma_points_1` が NULL | CHECK 違反 | ウマありのとき必須 |
| C-community_rules-05 / C-tournament_rules-05 | ウマあり四麻なのに `uma_points_2` が NULL | CHECK 違反 | 四麻の 2位⇔3位 |
| C-community_rules-06 / C-tournament_rules-06 | ウマあり三麻なのに `uma_points_2` が非 NULL | CHECK 違反 | 三麻は NULL |
| C-community_rules-07 / C-tournament_rules-07 | `rate < 0` | CHECK 違反 | レートは 0 以上 |
| C-community_rules-08 / C-tournament_rules-08 | `oka_tie_handling` が `kamicha` / `split` / `manual` 以外 | CHECK 違反 | 列挙 |
| C-community_rules-09 / C-tournament_rules-09 | ウマありで `uma_tie_handling` が列挙外 | CHECK 違反 | 列挙 |
| C-community_rules-13 / C-tournament_rules-13 | 持ち点・返し点・ウマ 1・ウマ 2 が範囲の上と下の外。レートが範囲の上の外、`NaN`、`Infinity` | CHECK 違反 | 値の範囲 |
| C-community_rules-14 / C-tournament_rules-14 | 持ち点・返し点・ウマ・レートが範囲の両端。レートが小数（0.5） | 成功 | 同上 |

`tournament_rules` のみ:

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| C-tournament_rules-10 | 試合が 1 件でも紐づいた行を UPDATE | A | 失敗（trigger） | 使用中は修正不可 |
| C-tournament_rules-11 | 試合が紐づいた行を DELETE | A | FK RESTRICT | 使用中は削除不可 |
| C-tournament_rules-12 | 試合 0 件の行を UPDATE / DELETE | A | 成功 | 未使用は修正・削除可 |

`community_rules` はテンプレートなので、既存大会があっても UPDATE / DELETE 可（FK はコミュニティ削除時 RESTRICT）。

### 大会 `tournaments`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-tournaments-01 | 同一 `community_id` で同じ `name` を 2 行 | 成功 | 大会名の重複は許す |
| C-tournaments-02 | 試合または参加者が残っている大会を DELETE | FK RESTRICT | 試合・参加者が残っている間は削除不可。まとめて消すのは [`delete_tournament`](#delete_tournament) |
| C-tournaments-03 | 子を消したあと大会を DELETE | 成功 | 空なら消せる |
| C-tournaments-04 | `held_on` が範囲の前と後、`infinity`、`-infinity` | CHECK 違反 | 値の範囲 |
| C-tournaments-05 | `held_on` が範囲の両端 | 成功 | 同上 |

### 大会参加者 `tournament_participants`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-participants-01 | `user_id` と `guest_display_name` が両方あり、または両方 NULL | CHECK 違反 | XOR |
| C-participants-02 | 同一大会で同じ `user_id` を 2 行 | UNIQUE 違反 | UNIQUE (tournament_id, user_id) |
| C-participants-03 | 同一大会で同じ `guest_display_name` を 2 行 | UNIQUE 違反 | ゲスト同名不可 |
| C-participants-04 | `guest_display_name` が空文字または空白のみ | CHECK 違反 | 空文字不可 |
| C-participants-05 | `user_id` にグループ非メンバー（B や L）を付けて INSERT / UPDATE | 失敗（trigger） | 新たに載せるときは現メンバー |
| C-participants-06 | `user_id` に墓石 T を付けて INSERT | 失敗 | 墓石不可 |
| C-participants-07 | 既存行の `user_id`（離脱した L）は残ったまま UPDATE しない | 行は残ってよい | 既存行は離脱後も user_id を残す |
| C-participants-08 | 試合結果がある参加者を DELETE | 失敗（FK RESTRICT）。参加者と試合結果は残る | 試合結果がある間は RESTRICT |
| C-participants-09 | 試合結果がない参加者を DELETE | 成功。修正ポイント行は CASCADE | 修正ポイントは CASCADE |

### 大会修正ポイント `tournament_point_adjustments`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-adjustments-01 | 同一 `tournament_participant_id` を 2 行 | UNIQUE 違反 | 参加者あたり最大 1 行 |
| C-adjustments-02 | `adjustment_points_1`〜`5` のどれかが NULL | 失敗（NOT NULL） | 未使用タイトルも値は 0 |
| C-adjustments-03 | `adjustment_points_1`〜`5` のそれぞれが範囲の上と下の外、`NaN`、`Infinity` | CHECK 違反 | 値の範囲 |
| C-adjustments-04 | 範囲の両端と、マイナスの小数。タイトルが空の枠の値 | 成功 | 同上。タイトルは DB で見ない |

### 試合 `matches`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-matches-01 | 試合の `tournament_id` と、`tournament_rule_id` が指すルールの `tournament_id` が違う INSERT | 失敗（複合 FK または trigger） | 使用ルールは同じ大会のものであること |
| C-matches-02 | 試合を DELETE | 試合結果は CASCADE | 試合を消す |
| C-matches-03 | ルール 0 件の大会へ試合 INSERT | 失敗（`tournament_rule_id` 必須） | 試合は大会ルールを 1 つ必須 |

### 試合結果 `match_results`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-match_results-01 | 同一試合で同じ `tournament_participant_id` を 2 行 | UNIQUE 違反 | UNIQUE (match_id, participant) |
| C-match_results-02 | 同一試合で同じ `seat` を 2 行 | UNIQUE 違反 | UNIQUE (match_id, seat) |
| C-match_results-03 | 試合の大会と、`tournament_participant_id` が指す参加者の大会が違う INSERT | 失敗（複合 FK または trigger） | 参加者は同じ大会のものであること |
| C-match_results-04 | `seat` が `east` / `south` / `west` / `north` 以外 | 失敗 | 列挙 |
| C-match_results-05 | `rank < 1` | CHECK 違反 | 1 以上 |
| C-match_results-06 | 点数合計が持ち点 × 人数と一致しない | **成功** | DB 制約は持たない |
| C-match_results-07 | 点数が範囲の上と下の外。ポイントの各列が範囲の上と下の外、`NaN`、`Infinity` | CHECK 違反 | 値の範囲 |

### 文字の長さと小数の桁数

[er.md の文字の長さ](er.md#文字の長さ)。アクターは A。種類ごとに、当てはまる列のすべてで見る。

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-text-01 | 名前を、空文字、半角の空白だけ、全角の空白だけ、改行とタブだけ、ゼロ幅の文字だけ、空白に見える文字だけにする | CHECK 違反 | 見える文字が 1 つ以上 |
| C-text-02 | 名前を 51 文字にする。絵文字を含む 51 文字にする | CHECK 違反 | 50 文字まで |
| C-text-03 | 名前を 50 文字、絵文字 50 文字、結合した絵文字、途中に空白のある名前にする | 成功 | 数え方は符号位置 |
| C-text-04 | 項目の名称とタイトルを 51 文字にする。50 文字、空文字、NULL にする | 51 文字だけ CHECK 違反 | 50 文字まで。空は使わない枠 |
| C-text-05 | コメントとメモを 1,001 文字にする。改行と絵文字を含む 1,000 文字、NULL にする | 1,001 文字だけ CHECK 違反 | 1,000 文字まで |
| C-text-06 | ゲストの表示名の前か後に、半角の空白、全角の空白、改行を付ける | CHECK 違反 | 名前だけで見分ける |
| C-text-07 | `avatar_url` を 2,049 文字と 2,048 文字にする（seed） | 2,049 文字だけ CHECK 違反 | 2,048 文字まで |
| C-scale-01 | 小数の列を、小数点以下 51 桁にする | CHECK 違反 | 50 桁まで |
| C-scale-02 | 小数の列を、小数点以下 50 桁にする | 成功 | 同上 |

### 件数の上限

[er.md の件数の上限](er.md#件数の上限)。C-count-01〜03 は、既定ルール、大会、大会ルール、参加者、試合のそれぞれで見る。アクターは A。

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-count-01 | 上限を 1 件だけ超える行を、1 つの文で INSERT。上限に達した後に 1 件 INSERT | 失敗（`OM001`）。文に上限の数が入る | 件数の上限 |
| C-count-02 | 上限ちょうどまで INSERT | 成功 | 同上 |
| C-count-03 | 上限に達した大会を編集する、参加者を 1 人外して 1 人足す、大会を消す | 成功 | 足すときだけ見る |
| C-count-04 | 99 の麻雀グループに所属する人が、`create_community` を 2 回。次に、別のグループへの参加、所属しているグループのコードでの参加、離脱、離脱の後の参加、退会 | 2 回目の作成と、別のグループへの参加だけが失敗（`OM001`） | 1 人の所属は 100 まで。離脱と退会は止めない |
| C-count-05 | 200 人の麻雀グループに、201 人目が参加 | 失敗（`OM001`） | メンバーは 200 人まで |

### 試合がそろっていること

[er.md の決まり](er.md#試合がそろっていることの決まり)。確定のときの検査なので、`SET CONSTRAINTS ALL IMMEDIATE` で、その時点の状態を確かめる。

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-match_commit-01 | 四麻の試合を、結果なし・3 件で INSERT。三麻の試合を 4 件で INSERT | 失敗 | 件数 |
| C-match_commit-02 | そろった試合に、結果を 1 件 DELETE。全件 DELETE | 失敗 | 同上 |
| C-match_commit-03 | 三麻の試合を、東・南・北の 3 件で INSERT | 失敗 | 家 |
| C-match_commit-04 | 順位が点数と合わない（入れ替わり、同点で別の順位、同点の次を飛ばさない） | 失敗 | 順位 |
| C-match_commit-05 | `points` が、内訳の合計 × レートと 0.02 違う | 失敗 | 合計 |
| C-match_commit-06 | 使わない枠（ウマ、トビ、焼き鳥、その他 1〜5 のそれぞれ）に 0 以外。`points` は内訳の合計に合わせる | 失敗 | 使わない枠 |
| C-match_commit-07 | 四麻で、マイナスの点数、同点、小数のレート、すべての枠にプラスとマイナスの小数。点数の合計は持ち点 × 人数と違う | 成功 | ふつうの試合 |
| C-match_commit-08 | 三麻で、全員同点。レート 0 | 成功 | 同上 |
| C-match_commit-09 | タイトルが空の試合個別ポイントに値 | 成功 | タイトルは DB で見ない |
| C-match_commit-10 | `points` が小数の誤差だけ違う（0.1 + 0.2 の計算の結果） | 成功 | 0.01 までは許す |
| C-match_commit-11 | 使用ルールだけを、同じ人数・同じレートの別のルールに UPDATE | 失敗 | 使用ルールの変更 |
| C-match_commit-12 | 使用ルールを変え、結果も全件入れ替える。同じ使用ルールへの UPDATE、コメントだけの UPDATE | 成功 | 同上 |
| C-match_commit-13 | 試合の DELETE、大会の削除（`delete_tournament`）、最後の 1 人の離脱 | 成功 | 試合ごと消えるときは見ない |

### 1 日に残せる記録の数

[er.md](er.md#1-日に残せる記録の数)。A の操作ログを、24 時間より前に 20,000 行、24 時間以内に 9,999 行入れてから見る。

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| C-daily-01 | 1 つの文で 10,000 行を超える UPDATE。10,000 行になった後の、大会の UPDATE、ゲストの INSERT、招待コードの発行 | A | 失敗（`OM001`） | 10,000 行まで |
| C-daily-02 | 10,000 行目になる UPDATE | A | 成功。24 時間より前の行は数えない | 同上 |
| C-daily-03 | C-daily-01 の後の、プロフィールの編集、除名、離脱、試合の削除、大会の削除（`delete_tournament`）、退会 | A | 成功 | 消す操作と退会は止めない |
| C-daily-04 | ほかの人の UPDATE。B が 10,000 行に達した後の、`auth.uid()` なしの UPDATE | B、super | 成功 | 人ごとに数える |
| C-daily-05 | 10,000 行になった後の、大会の名前を空にする UPDATE と、名前が空の大会の INSERT | A | 失敗（`OM001`。CHECK 違反ではない） | 達した後は、行を書く前に断る |

### 招待コード `community_invite_codes`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-invite-01 | 同一 `community_id` を 2 行 | UNIQUE 違反 | 麻雀グループあたり最大 1 |
| C-invite-02 | 別グループでも同じ `code` | UNIQUE 違反 | 横断 UNIQUE |
| C-invite-03 | `code` が 9 文字または 11 文字 | CHECK 違反 | ちょうど 10 |
| C-invite-04 | `code` に I / L / O / U を含む | CHECK 違反 | Crockford 字母 |
| C-invite-05 | `code` が字母外（記号など） | CHECK 違反 | 同上 |
| C-invite-06 | 小文字の正当な 10 文字を INSERT | 大文字化して保存され、成功する | 保存形は大文字 |
| C-invite-07 | `expires_at` NULL | NOT NULL 違反 | 必須 |

### 操作ログ `activity_logs`

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-logs-02 | `action` が `insert` / `update` / `delete` 以外 | 失敗 | 列挙 |
| C-logs-03 | 対象の麻雀グループ / 大会 / 試合を消す | 既存のログ行は残る。`entity_id` は当時の PK | FK を張らない。CASCADE しない |
| C-logs-04 | A が大会を INSERT | `postgres` で見たログに `entity_type = tournament` / `action = insert` / `actor_user_id` = A / その大会 ID が 1 行 | trigger |
| C-logs-05 | A が試合結果を UPDATE | ログは `match` / `update`（試合 ID）。試合結果 ID では残さない | 子は親キーへ寄せる |
| C-logs-06 | A が試合を DELETE（結果が CASCADE） | `match` / `delete` が 1 行。結果件数ぶんのログは増えない | `pg_trigger_depth() > 1` では足さない |
| C-logs-07 | 最後の 1 人離脱でグループごと削除（直接の DELETE、`leave_community`） | メンバーシップの `delete` と、麻雀グループの `delete`（`table_name = communities`）の 2 行だけ。配下の試合・参加者件数ぶんは増えない | 麻雀グループが消えたことは、trigger の中でも残す |
| C-logs-08 | super / seed が大会を INSERT（`auth.uid()` なし） | ログを足さない | 操作者が取れないときは足さない |
| C-logs-09 | A が C を除名 | `community` / `delete` が 1 行。`table_name = community_memberships`、`actor_user_id` = A、`target_user_id` = C | 除名は、操作者と対象の人が違う |
| C-logs-10 | A が既定ルールと招待コードを DELETE | それぞれ 1 行。`table_name` が `community_rules` と `community_invite_codes`。`target_user_id` は空 | 元の表で区別する |
| C-logs-11 | L がグループ 1 に招待コードで参加 | `community` / `insert` が 1 行。`table_name = community_memberships`、`actor_user_id` と `target_user_id` が L | 参加も対象の人を残す |
| C-logs-12 | C-logs-11 の後に L が退会（グループ 1 にはほかのメンバーがいる） | メンバーシップの `delete` が 1 行。`actor_user_id` と `target_user_id` が L。`created_at` が L の `withdrawn_at` と同じ | 退会でも残す |
| C-logs-13 | グループ 2 の最後の 1 人の B が退会 | C-logs-07 と同じ 2 行 | 同上 |
| C-logs-14 | 空の麻雀グループを A が DELETE | 麻雀グループの `delete` の 1 行だけ | CASCADE のぶんは足さない |
| C-logs-15 | 招待コードがあるグループ 1 で A が C を除名 | C-logs-09 の 1 行だけ。招待コードの `delete` は足さない | 除名の行で分かる |

### 削除方針（FK のまとめ）

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| C-fk-01 | 試合結果があるのに大会参加者を消す | RESTRICT | [削除方針](er.md#削除方針) |
| C-fk-02 | 試合があるのに大会ルールを消す | RESTRICT | 同上 |
| C-fk-03 | 試合または参加者が残っている大会を消す | RESTRICT | 同上 |
| C-fk-04 | 空でない麻雀グループを直接 DELETE | RESTRICT | 明示削除は空のときだけ |
| C-fk-05 | 最後のメンバーシップ削除 | グループ配下を CASCADE で全部消す。ログは残す | 最後の 1 人 |

C-fk-01〜04 は上表と重複してよい（実装は 1 本の pgTAP で複数 ID を満たしてよいが、ID は欠かさない）。C-fk-05 のログ残存は C-logs-03 と同一の削除で満たしてよい。

---

## RLS

未ログインは **すべての表・すべての操作で失敗**（0 件またはエラー）。表ごとに ID を付ける（policy 付け忘れ用）。

書き込みの「失敗」は、INSERT/UPDATE/DELETE が 0 件またはエラー。SELECT の「見えない」は 0 件（エラーでもよい）。

未ログインの実装の代表は **SELECT と INSERT**（GRANT 付け忘れは INSERT で出る）。anon の UPDATE / DELETE GRANT は M-13 で見る。

### 未ログイン（全表）

| ID | テーブル | 操作 | 期待 |
|----|----------|------|------|
| R-anon-profiles | `profiles` | SELECT / INSERT | 失敗 |
| R-anon-communities | `communities` | 同上 | 失敗 |
| R-anon-memberships | `community_memberships` | 同上 | 失敗 |
| R-anon-community_rules | `community_rules` | 同上 | 失敗 |
| R-anon-invite | `community_invite_codes` | 同上 | 失敗 |
| R-anon-tournaments | `tournaments` | 同上 | 失敗 |
| R-anon-tournament_rules | `tournament_rules` | 同上 | 失敗 |
| R-anon-participants | `tournament_participants` | 同上 | 失敗 |
| R-anon-adjustments | `tournament_point_adjustments` | 同上 | 失敗 |
| R-anon-matches | `matches` | 同上 | 失敗 |
| R-anon-match_results | `match_results` | 同上 | 失敗 |
| R-anon-logs | `activity_logs` | 同上 | 失敗 |

### プロフィール `profiles`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| R-profiles-01 | SELECT 自分 | A | 読める | SELECT (1) |
| R-profiles-02 | SELECT 同じグループの C | A | 読める | SELECT (2) |
| R-profiles-03 | SELECT B | A | 0 件 | 所属を共有しない |
| R-profiles-04 | SELECT L | A | 読める（グループ 1 の大会参加者） | SELECT (3) |
| R-profiles-05 | SELECT T | A | 読める。表示名は「退会済みユーザ」 | SELECT (3)・墓石 |
| R-profiles-06 | SELECT A | B | 0 件 | B はグループ 1 にいない |
| R-profiles-07 | UPDATE 自分の表示名・コメント | A | 成功 | UPDATE は (1) のみ |
| R-profiles-08 | UPDATE C の表示名 | A | 失敗 | 本人だけ |
| R-profiles-09 | UPDATE 自分の `withdrawn_at` を入れる | A | 失敗 | 墓石化は退会関数 |
| R-profiles-10 | UPDATE 自分の `auth_user_id` を NULL | A | 失敗 | 同上 |
| R-profiles-11 | UPDATE 自分の表示名だけ「退会済みユーザ」 | A | 失敗 | 同上 / C-profiles-04 |
| R-profiles-12 | INSERT | A | 失敗 | trigger のみ |
| R-profiles-13 | DELETE 自分 | A | 失敗 | 行は残す |
| R-profiles-14 | SELECT / UPDATE | L | 自分のプロフィールは読める・直せる。グループ 1 の C や T は読めない（メンバーシップが無いため SELECT (2)(3) を満たさない） | 抜けた本人は配下が不可。自分のプロフィールは従来どおり |

R-profiles-14 の「C は読めない」: L はグループ 1 のメンバーシップが無い。SELECT (3) は「呼び出し人がその大会のコミュニティのメンバー」なので、L からは T や他参加者のプロフィールは読めない。A からは L が読める。

### 麻雀グループ `communities`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| R-communities-01 | SELECT | A | グループ 1 だけ | 所属している麻雀グループだけ |
| R-communities-02 | SELECT グループ 1 | B | 0 件 | 他グループ不可 |
| R-communities-03 | INSERT 直接 | A | 失敗 | 作成関数のみ |
| R-communities-04 | UPDATE グループ 1 の名称 | A | 成功 | 所属なら可 |
| R-communities-05 | UPDATE グループ 1 | B | 失敗 | B は書けない |
| R-communities-06 | DELETE 空のグループ 1 | A | 成功 | 空のときだけ |
| R-communities-07 | DELETE 空でないグループ 1 | A | 失敗 | 直接 DELETE は空のみ。最後の 1 人は関数 |
| R-communities-08 | SELECT / UPDATE / DELETE グループ 1 | L | 失敗 | 離脱済みは配下不可 |

### メンバーシップ `community_memberships`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| R-memberships-01 | SELECT | A | グループ 1 の A と C が見える。L の行は無い | 抜けた人の行は無い |
| R-memberships-02 | SELECT グループ 1 | B | 0 件 | 他グループ |
| R-memberships-03 | INSERT 直接（自分をグループ 1 へ） | B | 失敗 | 参加・作成関数のみ |
| R-memberships-04 | INSERT 直接 | A | 失敗 | 直接 INSERT 不可 |
| R-memberships-05 | UPDATE | A | 失敗 | UPDATE なし |
| R-memberships-06 | DELETE C の行（除名） | A | 成功。C のプロフィールと大会参加者は残る | 他人の除名 |
| R-memberships-07 | DELETE グループ 1 の行 | B | 失敗 | B は書けない |
| R-memberships-08 | DELETE 自分の行 | A（メンバーが C もいる） | 成功（RLS）。グループは残る | 自分の離脱も DELETE 可 |
| R-memberships-09 | SELECT / DELETE グループ 1 | L | 失敗 | 離脱済み |

### 麻雀グループ配下（所属すれば CRUD）

次の表は判定経路が「その行の麻雀グループのメンバー」。A はグループ 1 だけ読め・書ける。B はグループ 1 を読めない・書けない。L はグループ 1 不可。

対象: `community_rules`, `community_invite_codes`, `tournaments`, `tournament_rules`, `tournament_participants`, `tournament_point_adjustments`, `matches`, `match_results`。

各表・各アクターに ID を付ける。拒否側（B / L）の代表は SELECT 1 本 + 書き込み 1 本（INSERT または UPDATE）。表の操作列もこの代表に合わせる。付け忘れ防止のため表ごとに B の SELECT 0 件を必須とする。成功側（A）で INSERT / UPDATE / DELETE を併記した ID は、3 操作とも行が変わることを見る（1 本の `lives_ok` にまとめない。0 行成功を見逃す）。L の「SELECT / 書き込み」は SELECT 0 件 + INSERT 1 本（`R-invite-06` は仕様どおり SELECT のみ）。

| ID | テーブル | 操作 | アクター | 期待 |
|----|----------|------|----------|------|
| R-community_rules-01 | `community_rules` | SELECT | A | グループ 1 の既定が読める |
| R-community_rules-02 | `community_rules` | SELECT | B | グループ 1 は 0 件 |
| R-community_rules-03 | `community_rules` | INSERT / UPDATE / DELETE グループ 1 | A | 成功 |
| R-community_rules-04 | `community_rules` | INSERT グループ 1 | B | 失敗 |
| R-community_rules-05 | `community_rules` | SELECT / INSERT グループ 1 | L | 失敗 |
| R-invite-01 | `community_invite_codes` | SELECT | A | グループ 1 のコードが読める |
| R-invite-02 | `community_invite_codes` | SELECT | B | 0 件 |
| R-invite-03 | `community_invite_codes` | SELECT | 未所属の利用中（コード文字列は知っている B） | 0 件。参加は関数 | 
| R-invite-04 | `community_invite_codes` | INSERT / DELETE グループ 1 | A | INSERT は失敗（発行は `issue_invite_code` だけ）。DELETE は成功 |
| R-invite-05 | `community_invite_codes` | INSERT グループ 1 | B | 失敗 |
| R-invite-06 | `community_invite_codes` | SELECT | L | 0 件 |
| R-tournaments-01 | `tournaments` | SELECT | A | グループ 1 の大会が読める |
| R-tournaments-02 | `tournaments` | SELECT | B | 0 件 |
| R-tournaments-03 | `tournaments` | INSERT / UPDATE / DELETE グループ 1 | A | 成功（DELETE は子が空のとき） |
| R-tournaments-04 | `tournaments` | INSERT グループ 1 | B | 失敗 |
| R-tournaments-05 | `tournaments` | SELECT / INSERT | L | 失敗 |
| R-tournament_rules-01 | `tournament_rules` | SELECT | A | 読める |
| R-tournament_rules-02 | `tournament_rules` | SELECT | B | 0 件 |
| R-tournament_rules-03 | `tournament_rules` | INSERT / 未使用行の UPDATE・DELETE | A | 成功 |
| R-tournament_rules-04 | `tournament_rules` | INSERT | B | 失敗 |
| R-tournament_rules-05 | `tournament_rules` | SELECT / INSERT | L | 失敗 |
| R-participants-01 | `tournament_participants` | SELECT | A | 読める（L と T の参加者行も含む） |
| R-participants-02 | `tournament_participants` | SELECT | B | 0 件 |
| R-participants-03 | `tournament_participants` | INSERT ゲスト / 現メンバー | A | 成功 |
| R-participants-04 | `tournament_participants` | INSERT | B | 失敗 |
| R-participants-05 | `tournament_participants` | SELECT / INSERT | L | 失敗 |
| R-adjustments-01 | `tournament_point_adjustments` | SELECT | A | 読める |
| R-adjustments-02 | `tournament_point_adjustments` | SELECT | B | 0 件 |
| R-adjustments-03 | `tournament_point_adjustments` | INSERT / UPDATE / DELETE | A | 成功 |
| R-adjustments-04 | `tournament_point_adjustments` | INSERT | B | 失敗 |
| R-adjustments-05 | `tournament_point_adjustments` | SELECT / INSERT | L | 失敗 |
| R-matches-01 | `matches` | SELECT | A | 読める |
| R-matches-02 | `matches` | SELECT | B | 0 件 |
| R-matches-03 | `matches` | INSERT / UPDATE / DELETE | A | 成功 |
| R-matches-04 | `matches` | INSERT | B | 失敗 |
| R-matches-05 | `matches` | SELECT / INSERT | L | 失敗 |
| R-match_results-01 | `match_results` | SELECT | A | 読める |
| R-match_results-02 | `match_results` | SELECT | B | 0 件 |
| R-match_results-03 | `match_results` | INSERT / UPDATE / DELETE | A | 成功（[そろっているか](#試合がそろっていること)は確定のときに見るので、ここでは見ない。`matches` も同じ） |
| R-match_results-04 | `match_results` | UPDATE | B | 失敗 |
| R-match_results-05 | `match_results` | SELECT / INSERT | L | 失敗 |

`tournament_participants` の INSERT で `user_id` を付ける追加条件は C-participants-05 / 06（制約）と次:

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| R-participants-06 | INSERT で `user_id` = B | A | 失敗 | 現メンバーであること |
| R-participants-07 | 使用中大会ルールを UPDATE | A | 失敗 | C-tournament_rules-10 と同じ現象。RLS ではなく trigger |
| R-participants-08 | グループ 1 の大会に、`user_id` = C（現メンバー）、L（離脱）、T（墓石）、存在しない ID で INSERT。無い大会にも INSERT | B・L | どれも失敗し、エラーのコードと文が同じ | 足す人の所属を先に見る |

### 列ごとの決まり

[er.md の列ごとの決まり](er.md#列ごとの決まり)。書ける列の過不足は M-13 で見る。ここでは、決まりのとおりに失敗することを、代表の操作で見る。アクターは A。A はグループ 1 のほかに、自分だけの麻雀グループと、その大会・大会ルールを持つ。

| ID | 操作 | 期待 | 根拠 |
|----|------|------|------|
| R-columns-01 | 自分の `avatar_url` を UPDATE | 失敗 | 本人が変えられるのは表示名とコメント |
| R-columns-02 | 大会・既定ルール・招待コードの `community_id` を、A の別の麻雀グループに UPDATE | 失敗 | 親は変えられない |
| R-columns-03 | 未使用の大会ルール・参加者・試合の `tournament_id` を、A の別の大会に UPDATE（試合は使用ルールも同時に変える） | 失敗 | 同上 |
| R-columns-04 | 修正ポイントの参加者、試合結果の試合と参加者、参加者の `user_id` を UPDATE | 失敗 | 同上 |
| R-columns-05 | UPDATE できる表のそれぞれで、`created_at` を UPDATE | 失敗 | 日時は DB が入れる |
| R-columns-06 | INSERT できる表のそれぞれで、`created_at` を付けて INSERT | 失敗 | 同上 |
| R-columns-07 | 招待コードの `code` / `expires_at` / `created_by` を UPDATE | 失敗 | 再発行は差し替え |
| R-columns-08 | 自分の `profiles` の `auth_user_id` / `withdrawn_at` / `created_at` / `updated_at` / `display_name_decided_at` を SELECT | 失敗 | 読めるのは ID・表示名・コメント・アイコン |
| R-columns-09 | 自分の `profiles` の `display_name_decided_at` を UPDATE | 失敗 | 印は `decide_display_name` だけが付ける |

### 操作ログ `activity_logs`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| R-logs-01 | SELECT | A | 失敗 | アプリロールはすべて不可 |
| R-logs-02 | SELECT | B | 失敗 | 同上 |
| R-logs-03 | INSERT（`actor_user_id` = 自分のプロフィール） | A | 失敗 | 直 INSERT しない。trigger のみ |
| R-logs-04 | INSERT（`actor_user_id` = C） | A | 失敗 | 同上 |
| R-logs-05 | UPDATE / DELETE | A | 失敗 | 改ざん防止 |
| R-logs-06 | SELECT | `service_role` | 失敗 | 管理用の鍵は使わない |
| R-logs-07 | SELECT | `postgres` | 読める | 開発者確認 |

---

## 関数

実行ロールは authenticated。`auth.uid()` がその人の Auth ID。未ログインの RPC は失敗（M-13 と重複してよい）。

### `get_own_profile`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-own-01 | RPC | A | A の 1 行。列は `id`、`display_name`、`comment`、`avatar_url`、`display_name_decided_at` だけ。まだ決めていなければ、最後の列は空 | 自分のプロフィール |
| F-own-02 | RPC | L | L の 1 行 | 所属は問わない |
| F-own-03 | 退会した後の RPC | 退会した人 | 0 件 | 利用中だけ |
| F-own-04 | RPC | 未ログイン | 失敗 | 認証 |

### `decide_display_name`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-name-01 | RPC | 表示名をまだ決めていない A | 表示名がその値になり、`display_name_decided_at` に今の日時が入る。ほかの人の行は変わらない | [登録のときの名前](er.md#登録のときの名前) |
| F-name-02 | もう一度、別の名前で RPC | A | 表示名は変わり、`display_name_decided_at` は最初のまま | 決めた日時は 1 回だけ |
| F-name-03 | 空、ゼロ幅の文字だけ、51 文字、「退会済みユーザ」、NULL | まだ決めていない C | 失敗。表示名も印も変わらない | [文字の長さ](er.md#文字の長さ) |
| F-name-04 | 表示名を直接 UPDATE | まだ決めていない C | 表示名は変わり、印は空のまま | 印は関数だけが付ける |
| F-name-05 | 退会した後の RPC | 退会した人 | 失敗 | 利用中だけ |
| F-name-06 | RPC | 未ログイン | 失敗 | 認証 |

### `create_community`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-create-01 | RPC `name` 必須 | A | 麻雀グループが 1 件でき、A が唯一のメンバー。戻りがその `id` | 作成と同時に自分をメンバーに |
| F-create-02 | RPC | 未ログイン | 失敗 | ログイン済みなら誰でも |
| F-create-03 | RPC のあと直接 `communities` INSERT | A | 失敗 | R-communities-03 |
| F-create-04 | 関数内で `auth.uid()` 以外のユーザーをメンバーにしない | A | メンバーは A だけ | 呼び出し人のみ |

### `join_community`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-join-01 | 有効期限内のグループ 1 のコード | B | B がグループ 1 のメンバーになる。戻りがグループ 1 の `id` | 期限内のコード |
| F-join-02 | 同じコードをもう一度 | B | 成功。行は増えない（何もしない） | 既所属なら何もしない |
| F-join-03 | 期限当日（`expires_at` ちょうどを含む） | B | 成功 | その日までは使える |
| F-join-04 | 存在しないコード | B | 失敗 | 検証 |
| F-join-05 | CHECK を満たさない文字列 | B | 失敗 | 形式 |
| F-join-06 | 小文字・Crockford 別名（`I`/`L`/`O`）を含む入力 | B | 正規化後に一致すれば F-join-01 と同じく成功 | 参加時の正規化 |
| F-join-07 | RPC | 未ログイン | 失敗 | コードだけでは参加できない |
| F-join-08 | コードを知っていても `community_memberships` 直接 INSERT | B | 失敗 | R-memberships-03 |
| F-join-09 | 期限日の翌日以降 | B | 失敗 | その日を過ぎたら使えない |
| F-join-10 | 除名の前に発行されたコード | A が C を除名した後の C | 失敗。メンバーシップは増えない | 除名で無効になる |

### `issue_invite_code`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-issue-01 | コードが無いグループ 1 で RPC | A | 1 行できる。`code` は CHECK の形、`created_by` = A、`expires_at` は日本時間の 7 日後の正午。B がそのコードで参加できる | 値はすべて DB が決める |
| F-issue-02 | コードがあるグループ 1 で RPC | C | 前の行は消え、別のコードの 1 行だけになる。`created_by` = C | 再発行は差し替え |
| F-issue-03 | グループ 1 | B・L | 失敗。今の行は変わらない | 所属していない |
| F-issue-04 | 無い麻雀グループ | A | F-issue-03 と同じエラー | 同上 |
| F-issue-05 | RPC | 未ログイン | 失敗 | 認証 |

### `leave_community`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-leave-01 | グループ 1（C も残る） | A | A のメンバーシップだけ消える。グループ・大会は残る。A は配下を読めない | 他にメンバーがいるとき |
| F-leave-02 | グループ 1 の最後の 1 人 | A（C を除名済み） | グループ 1 ごと消える（大会・ルール・試合も含む）。ログは残る | 最後の 1 人 |
| F-leave-03 | 所属していない `community_id` | B がグループ 1 | 失敗 | メンバーだけ |
| F-leave-04 | RPC | 未ログイン | 失敗 | 認証 |
| F-leave-05 | 他人のグループを引数にしても、自分の `auth.uid()` 以外を外さない | A | B のメンバーシップは消えない | 自分の離脱 |

### `withdraw_account`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-withdraw-01 | RPC | A（グループ 1 に C が残る。大会参加者でもある） | 表示名「退会済みユーザ」、コメントと `avatar_url` 空、`withdrawn_at` あり、`auth_user_id` NULL。グループ 1 のメンバーシップは無い。大会参加者の `user_id` は墓石を指す。C からそのプロフィールが読める | 墓石 + 全離脱 |
| F-withdraw-02 | 最後の 1 人のグループだけ所属 | A | そのグループごと消える | 最後の 1 人ならグループ削除 |
| F-withdraw-03 | 複数グループに所属 | A（1 と 2） | すべてのメンバーシップが消える。最後の 1 人だったグループだけ削除 | 全グループから離脱 |
| F-withdraw-04 | RPC | 未ログイン。トークンに本人の ID が無い | 失敗 | 本人 |
| F-withdraw-05 | 直接 UPDATE で F-withdraw-01 と同じ列変更 | A | 失敗 | R-profiles-09〜11 |
| F-withdraw-06 | RPC | A（ログインのセッションがある） | A の `auth.users` とセッションも消える。ほかの人の `auth.users` は残る | 消す相手は `auth.uid()` だけ |
| F-withdraw-07 | RPC | 墓石になったのに `auth.users` が残っている人 | 成功し、その人の `auth.users` だけが消える。墓石の `profiles` は変わらない | 途中で止まった退会の続き |
| F-withdraw-08 | `auth.users` の DELETE が失敗する（テスト用の trigger） | グループ 1 のメンバー | 失敗。プロフィールは利用中で、所属も残る | 途中で失敗したら元のまま |
| F-withdraw-09 | F-withdraw-07 の後にもう一度 RPC。その人の `auth.users` はもう無い | 墓石で、`auth.users` も無い人 | 成功し、ほかの人の `auth.users` も墓石の `profiles` も変わらない | 定期実行と重なっても終えられる |

### `save_match`

「変わらない」は、`matches` の行と `match_results` の全行（ID と日時を含む）が、呼ぶ前と同じであること。

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-save_match-01 | `match_id` なしで、結果 4 件 | A | 試合が 1 件増え、戻りがその `id`。結果は渡した値で 4 件。省略した文字列は NULL | 新規作成 |
| F-save_match-02 | `match_id` ありで、ルール・コメント・参加者・点数を変える | A | 試合の `id` と `created_at` はそのまま。結果は渡した 4 件だけになる | 編集 |
| F-save_match-03 | 新規作成で、結果の 1 件が大会にいない参加者 | A | 失敗。試合も結果も増えない | 途中で失敗したら何も残らない |
| F-save_match-04 | 編集で、結果の 1 件が大会にいない参加者（外された人） | A | 失敗。変わらない | 途中で失敗したら編集前のまま |
| F-save_match-05 | 編集で、同じ家が 2 件 | A | 失敗。変わらない | 同上。UNIQUE (match_id, seat) |
| F-save_match-06 | 編集で、点数が整数の範囲を超える | A | 失敗。変わらない | 同上 |
| F-save_match-07 | 編集で、ほかの大会のルール | A | 失敗。変わらない | 使用ルールは同じ大会のもの |
| F-save_match-08 | `match_id` の試合が、`tournament_id` と違う大会のもの | A | 失敗。変わらない | 大会と試合の組で探す |
| F-save_match-09 | グループ 1 の大会に新規作成 | B・L | 失敗。試合は増えない | 所属していない |
| F-save_match-10 | グループ 1 の試合を編集 | B・L | 失敗。変わらない | 同上 |
| F-save_match-11 | 新規作成・編集 | 未ログイン | 失敗。試合は増えず、変わらない | M-13 |

結果がそろっていないときの失敗は、確定のときに起きるので、P-16 で見る。

### `save_point_adjustments`

「変わらない」は、大会 1 の `tournaments` の行と、`tournament_rules`、`tournament_participants`、`tournament_point_adjustments`、`matches`、`match_results` の全行（ID と日時を含む）が、呼ぶ前と同じであること。`delete_tournament` も同じ。

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-save_point_adjustments-01 | 値がある人とまだ無い人の値を渡し、タイトルは 1 つだけ渡す | A | 値がある人は上書き、無い人は追加。渡していない人の値はそのまま。省略したタイトルは NULL | 補正の保存 |
| F-save_point_adjustments-02 | 1 人が、もういない参加者（外された人） | A | 失敗。変わらない | 途中で失敗したら元のまま |
| F-save_point_adjustments-03 | 1 人が、同じグループのほかの大会の参加者 | A | 失敗。変わらない。ほかの大会の値も増えない | 大会と参加者の組で確かめる |
| F-save_point_adjustments-04 | 1 人の値が NULL | A | 失敗。変わらない | 途中で失敗したら元のまま。C-adjustments-02 |
| F-save_point_adjustments-05 | 無い大会 | A | 失敗 | 見つからない |
| F-save_point_adjustments-06 | グループ 1 の大会 | B・L | 失敗。変わらない | 所属していない |
| F-save_point_adjustments-07 | グループ 1 の大会 | 未ログイン | 失敗。変わらない | M-13 |

### `delete_tournament`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-delete_tournament-01 | グループ 1 の大会 | B・L | 失敗。変わらない | 所属していない |
| F-delete_tournament-02 | グループ 1 の大会 | 未ログイン | 失敗。変わらない | M-13 |
| F-delete_tournament-03 | 無い大会 | A | 失敗 | 見つからない |
| F-delete_tournament-04 | 最後の大会の行の DELETE が失敗する（テスト用の trigger） | A | 失敗。変わらない | 途中で失敗したら元のまま |
| F-delete_tournament-05 | 試合・参加者・ルール・修正ポイントがある大会 | A | 大会と配下がすべて消える。同じグループのほかの大会は残る | 大会の削除 |

### 残った Auth の片付け `private.delete_withdrawn_auth_users`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-authclean-01 | 墓石になったのに `auth.users` が残った状態で実行 | postgres | その `auth.users` が消える。墓石の `profiles` は残る | 退会は Auth も消す |
| F-authclean-02 | 同じ実行 | postgres | 利用中の人の `auth.users` は消えない | 退会した人だけ |
| F-authclean-03 | 利用中の人の `auth.users` を直接 DELETE | postgres | 失敗 | 片付けの条件を誤っても消えない |
| F-authclean-04 | 実行 | 未ログイン・A | 失敗 | 定期実行だけが呼ぶ |
| F-authclean-05 | `cron.job` | postgres | `delete-withdrawn-auth-users` が有効で、1 時間ごと | 定期実行 |

### ヘルパー `private.is_community_member`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-helper-01 | グループ 1 | A | true | 利用中 + メンバーシップ |
| F-helper-02 | グループ 1 | B | false | 未所属 |
| F-helper-03 | グループ 1 | L | false | 離脱済みは利用中でも false |
| F-helper-04 | PostgREST `/rpc/is_community_member` | A | 失敗（`private` は API に出ない） | [er.md](er.md#db-の中だけで使う関数) |

### Auth 登録 `handle_new_user`

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-signup-01 | メールでの `auth.users` INSERT | — | 対応する利用中 `profiles` が 1 行。`auth_user_id` がその Auth ID。表示名は「名前未設定」、アイコンと `display_name_decided_at` は空 | 登録時に profiles が付く |
| F-signup-02 | 認証ロールで `profiles` INSERT | A | 失敗 | R-profiles-12 |
| F-signup-03 | provider が `email` 以外の `auth.users` INSERT。アイコンは `https://` の URL | — | `avatar_url` にその URL が入る | Google / LINE のアイコン |
| F-signup-04 | 同上。アイコンが `https://` で始まらない | — | 登録は成功し、`avatar_url` は空 | アイコンは `https://` だけ |
| F-signup-05 | Google / LINE での登録。名前が 51 文字、1,000 文字の絵文字、50 文字目が空白。名前が無く、メールの `@` より前が 60 文字 | — | 登録は成功し、表示名は先頭の 50 文字まで。後ろに空白は残らない | [登録のときの名前](er.md#登録のときの名前) |
| F-signup-06 | 同上。名前の前後に空白 | — | 空白を除いた名前 | 同上 |
| F-signup-07 | 同上。名前が空、ゼロ幅の文字だけ、空白だけ、「退会済みユーザ」 | — | 次の候補（メールの `@` より前）になる | 同上 |
| F-signup-08 | 同上。使える候補が無い。短くすると「退会済みユーザ」になる | — | 登録は成功し、表示名は「名前未設定」 | 同上 |
| F-signup-09 | アイコンの URL が 2,049 文字 | — | 登録は成功し、`avatar_url` は空 | 2,048 文字まで |
| F-signup-10 | `raw_user_meta_data` が 10,000 バイトと 10,001 バイトの INSERT。多バイトの文字も含む | — | 10,000 は成功、10,001 は失敗（`PT413`）で、`profiles` も増えない | [大きさ](er.md#登録のときに届く情報の大きさ) |
| F-signup-11 | 10,000 バイトの利用者に、Google / LINE から届く情報を足す UPDATE。20,000 バイトと 20,001 バイトにする UPDATE | — | 20,001 だけが失敗（`PT413`） | 同上 |
| F-signup-12 | 20,000 バイトを超えた利用者（trigger を止めて作る）の、同じ大きさ・小さくする・空にする UPDATE、`raw_user_meta_data` が同じ値のままの UPDATE、パスワードとログインの日時の UPDATE、退会。大きくする UPDATE | — | 大きくする UPDATE だけが失敗（`PT413`） | 大きくするときだけ見る |
| F-signup-13 | メールでの登録と、provider が無い登録。届いた情報に `display_name`、`full_name`、`name`、`picture` がある | — | 表示名は「名前未設定」。アイコンと `display_name_decided_at` は空 | [メールでの登録](er.md#登録のときの名前)は、届いた情報を使わない |
| F-signup-14 | Google / LINE での登録 | — | `display_name_decided_at` が入る | 決め済みとする |
| F-signup-15 | メールで登録した人に、後から Google / LINE の情報を足す UPDATE | — | 表示名も印も変わらない | 決めるのは本人だけ |

### Auth の利用者

| ID | 操作 | アクター | 期待 | 根拠 |
|----|------|----------|------|------|
| F-authuser-01 | パスワードを付けた `auth.users` INSERT と、パスワードを書く UPDATE | — | どちらも成功し、`encrypted_password` は空 | [パスワードを持たない](er.md#auth-の利用者) |
| F-authuser-02 | `email` を、別のアドレスにする、空にする、空からアドレスにする UPDATE | — | どれも失敗（`PT403`） | [メールアドレスは変えない](er.md#auth-の利用者) |
| F-authuser-03 | `email` が同じ値のままの UPDATE。`email_change`、確認の日時、ログインの日時、トークンの UPDATE。行の DELETE | — | 成功 | 変わるときだけ断る |

---

## PostgREST（副）

JWT + anon キー。画面テストにはしない。GRANT と RPC 公開、データ API の入口の通し。

| ID | 操作 | アクター | 期待 |
|----|------|----------|------|
| P-01 | `POST /rpc/create_community` | A の JWT | 201/200。麻雀グループ ID が返る |
| P-02 | `POST /rpc/join_community` | B の JWT + 有効コード | 成功 |
| P-03 | `POST /rpc/leave_community` | A の JWT | 成功 |
| P-04 | `POST /rpc/withdraw_account` | （専用フィクスチャ）JWT | 成功 |
| P-05 | 上の 4 RPC と `get_own_profile`、`decide_display_name`、`issue_invite_code`、`save_match`、`save_point_adjustments`、`delete_tournament` | anon キーのみ | 失敗 |
| P-06 | `GET /communities` | A の JWT | グループ 1 のみ |
| P-07 | `GET /community_invite_codes` | B の JWT | グループ 1 のコードは 0 件 |
| P-08 | `GET /activity_logs` | A の JWT | 失敗（GRANT または RLS） |
| P-09 | `POST /community_memberships` | B の JWT | 失敗 |
| P-10 | `POST /activity_logs` | A の JWT | 失敗 |
| P-11 | `POST /rpc/save_match`（新規作成。結果は JSON の配列） | A の JWT | 成功。試合 ID が返る |
| P-12 | `POST /rpc/save_point_adjustments`（値は JSON の配列） | A の JWT | 成功 |
| P-13 | `POST /rpc/delete_tournament` | A の JWT | 成功 |
| P-14 | `POST /rpc/get_own_profile` | A の JWT | 成功。A の 1 行 |
| P-15 | `POST /rpc/issue_invite_code` | A の JWT | 成功。`GET /community_invite_codes` で新しいコードが読める |
| P-16 | `POST /rpc/save_match`。結果が 3 件の新規作成と、順位が点数と合わない編集 | A の JWT | 失敗。試合は増えず、編集の前の結果が残る |
| P-17 | `POST /matches`（結果なし） | A の JWT | 失敗。試合は増えない |
| P-29 | `PATCH /communities`。名前が空文字、51 文字 | A の JWT | 400。`code` は `23514` |
| P-30 | 参加者が 200 人の大会に、`POST /tournament_participants` | A の JWT | 400。`code` は `OM001`、`message` は上限の文。アプリがこの文を画面に出す |
| P-34 | `POST /rpc/decide_display_name` | （専用フィクスチャ）JWT | 成功。`GET /profiles` で新しい表示名が読める |

### Auth の API

`auth.users` の trigger と、`config.toml` の[メールの設定](auth.md#メールの文面)を、本物の Auth を通して見る。メールは Mailpit で受け取る。

| ID | 操作 | 期待 |
|----|------|------|
| P-31 | `POST /signup` と `POST /otp`。`data` が 10,000 バイトより大きい | 413。`auth.users`、`auth.identities`、`profiles` のどれも増えない |
| P-32 | `POST /signup`。`data` は表示名だけ | 成功。`profiles` の表示名は「名前未設定」。その人のログイン、パスワードと `display_name` の変更、変えた後のログインもできる |
| P-33 | P-32 の人の `PUT /user`。`data` が 20,000 バイトより大きい | 413。`raw_user_meta_data` は変わらない |
| P-35 | `POST /signup`、`PUT /user`、`POST /admin/users` でパスワードを付ける。その後に `POST /token?grant_type=password` | 付ける操作は成功し、`encrypted_password` は空。パスワードでのログインは失敗する |
| P-36 | `PUT /user` でメールアドレスの変更を申し込み、今のアドレスと新しいアドレスの両方で確かめる。`PUT /admin/users/{id}` で変える | 確かめ終わるときと、管理用の変更が 403。メールアドレスは前のまま。その後も、ログインできる |
| P-37 | 初めてのアドレスで `POST /otp`。`data` に表示名を付ける。届いたコードを、別の端末として（申し込んだときの Cookie や値なしで）`POST /verify` | メールは[ログイン用のコード](auth.md#メールの文面)の文面のとおりで、コードは数字 8 桁。ログインできる。表示名は「名前未設定」で、`data` の値はメールにも表示名にも出ない |
| P-38 | P-37 の人がもう一度 `POST /otp` | P-37 と同じ件名と文面。違うコード、使ったコード、送り直す前のコード、10 分を過ぎたコードは、どれも 403（`otp_expired`）。新しいコードでログインできる |
| P-39 | `POST /recover`、`PUT /user`（メールアドレスの変更）、`GET /reauthenticate`、`POST /invite` | 届くメールは、どれも[使わない手続き](auth.md#メールの文面)の文面のとおり。コードもリンクも無い。アドレスの変更では、今のアドレスと新しいアドレスの両方に届く |

### 要求を受け付けるトークン

[データ API の入口](er.md#データ-api-の入口)の決まり。「断る」は、読み取り（GET）も書き込み（PATCH）も RPC（POST）も、状態コード 401 と `session_invalid` が返り、何も変わらないこと。「通る」は、3 つとも成功すること。

| ID | トークン | 期待 |
|----|----------|------|
| P-18 | 続いているセッションのもの。`aud` は `authenticated`、または `authenticated` を含む配列 | 通る |
| P-19 | セッションが無い。`session_id` が無い。`session_id` が UUID でない。ほかの人のセッション | 断る |
| P-20 | `aud` が違う、無い、`null`、空の配列 | 断る |
| P-21 | 期限を過ぎたセッション。停止中の利用者 | 断る。期限の前と、停止が明けた後は通る |
| P-22 | トークンそのものの期限切れ | 401（PostgREST が先に断る） |
| P-23 | 利用者のトークンなし（`anon` の鍵だけ）。`service_role` の鍵 | 入口では止まらない。どちらも、表と関数の権限が無くて失敗する |
| P-24 | Auth でログインして受け取ったもの。更新して受け取ったものと、更新の前のもの | 通る |
| P-25 | この端末だけのログアウト（`scope=local`）の後。更新の前のものも含む | 断る。別の端末のものは通る |
| P-26 | 全端末のログアウト（`scope=global`）の後 | どの端末のものも断る |
| P-27 | P-04 で退会した後 | 断る |
| P-28 | `POST /rpc/check_api_request` | 失敗（`private` は API に出ない） |

---

## 同時の操作

2 つの接続で操作を重ねる。先の操作が確定しないうちに後の操作を始め、両方が終わった後の状態を見る。1 つの接続で動く pgTAP では試せないので、`supabase/ci/membership-concurrency.sh` で実行する。アクターは標準フィクスチャ。

| ID | 先の操作 | 後の操作 | 期待 | 根拠 |
|----|----------|----------|------|------|
| X-01 | A が `leave_community` | C が `leave_community`（グループ 1 は A と C だけ） | 両方成功し、グループ 1 が消える | 孤児を残さない |
| X-02 | B が `join_community` | 最後の 1 人の A が `leave_community` | 両方成功し、グループ 1 と B のメンバーシップが残る | 参加した人がいるので、最後の 1 人ではない |
| X-03 | A が C を除名 | C が `join_community` | 参加は「招待コードが無効です」で失敗し、C は所属していない | 除名で無効になる |
| X-05 | A が C を除名 | C が `issue_invite_code` | 発行は失敗し、コードは残らない | 発行は所属メンバーだけ |
| X-06 | A が `issue_invite_code` | C が `issue_invite_code` | 両方成功し、C が発行した 1 行だけが残る | 麻雀グループあたり最大 1 |
| X-07 | A が、3 位の人の点数を、順位が変わらない範囲で下げる | C が、4 位の人の点数を、順位が変わらない範囲で上げる（合わせると順位が入れ替わる） | 後の操作は失敗し、先の操作の結果だけが残る | 同じ試合は順番に確かめる |
| X-08 | A が C を除名 | C が A を除名 | 後の除名は失敗し、A の所属とグループ 1 の大会が残る | 除名できるのは所属メンバーだけ |
| X-09 | C が `withdraw_account` | C が A を除名 | 除名は失敗し、A の所属が残る | 同上 |
| X-10 | L が `withdraw_account` | L が `join_community` | 参加は失敗し、L の所属は残らない | 退会した人は所属しない |
| X-11 | L が `withdraw_account` | L が `create_community` | 作成は失敗し、L の所属は残らない | 同上 |
| X-12 | L が `join_community` | L が `withdraw_account` | 両方成功し、L の所属は残らない | 退会は、確定した参加も消す |
| X-13 | A が、未使用の大会ルールのレートを変える | C が、そのルールの前のレートで計算した試合を `save_match` | 保存は失敗し、試合は残らない | 試合は、確定のときの使用ルールで確かめる |
| X-14 | A が、未使用の大会ルールで試合を `save_match` | C が、そのルールのレートを変える | 変更は失敗する | 使用中のルールは修正できない |
| X-15 | L が `withdraw_account` | L が `withdraw_account` | 両方成功し、L は墓石で、`auth.users` は消えている | 後の退会は、先の確定を待つ |
| X-16 | A が、999 件の大会がある麻雀グループに大会を足す | C が、同じ麻雀グループに大会を足す | 後の操作は失敗し、大会は 1,000 件 | 同時でも上限を超えない |
| X-17 | 99 の麻雀グループに所属する L が `create_community` | L が `join_community` | 参加は失敗し、L の所属は 100 | 同上 |
| X-18 | A が `save_match`（新規） | C が、同じ大会に `save_match`（新規） | 両方成功し、試合が 2 件増える | 順番に数える |
| X-19 | A が `save_match`（新規） | C が、その大会を `delete_tournament` | 両方成功し、大会は消える | 互いのロックを待ち合わない |

X-04 は X-05 に替えた。番号は使い回さない。

---

## 本ファイルで扱わないもの

ID は付けない。

- アプリ側の制約: 麻雀グループ所属者を同じ大会のゲストとして二重登録しない
- 点数合計が持ち点 × 人数と違うときの画面警告（[ui/match.md](ui/match.md#点数合計のずれ)）
- `auth.users` の削除のうち、Server Action と Auth Admin の側
- 画面 E2E（正は [e2e-cases.md](e2e-cases.md)。権限行列は再実装しない）
- ポイント計算（正は [calc-cases.md](calc-cases.md)）

---

## テストとの対応

| 本ファイル | 実装 |
|------------|------|
| 制約 `C-*`、`C-fk-*`（下の行を除く） | `supabase/tests/010_constraints_test.sql` |
| [値の範囲](er.md#値の範囲)のケース | `supabase/tests/060_value_ranges_test.sql` |
| `C-match_commit-*` | `supabase/tests/070_match_commit_test.sql` |
| `C-text-*`、`C-scale-*`、メタ `M-15` | `supabase/tests/080_text_lengths_test.sql` |
| `C-count-*` | `supabase/tests/090_row_counts_test.sql` |
| `C-daily-*`、メタ `M-16` | `supabase/tests/100_daily_writes_test.sql` |
| RLS `R-*`、メタ `M-01`、`M-02`、`M-02b`、`M-11` | `supabase/tests/020_rls_test.sql` |
| 関数 `F-*`（下の 2 行を除く）、メタ `M-06`、`M-10`、`M-12` | `supabase/tests/030_functions_test.sql` |
| `F-signup-*`、`F-authuser-*` | `supabase/tests/040_auth_test.sql` |
| メタ `M-13` | `supabase/ci/check-grants.sh`（本番にも同じものを実行する） |
| メタ `M-14` | `supabase/tests/050_staging_seed_test.sql` |
| PostgREST `P-*`、`F-helper-04` | `supabase/ci/postgrest-smoke.sh` |
| 同時の操作 `X-*` | `supabase/ci/membership-concurrency.sh` |
