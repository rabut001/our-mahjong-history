# 012 送信中もボタンが押せる

状態: **完了**

## 目的

ルール、試合、ポイントの補正のフォームで、送信中に保存ボタンを無効にする。文言と保存される値は変えない。

## 原因

`useActionState` の `formAction` を、`onSubmit` やクリックの処理から直接呼んでいた。transition の外で呼ぶと `pending` が更新されず、`disabled={pending}` が効かない。待ち状態も画面全体の読み込み表示に落ち、送信中はフォームが「読み込み中です。」に差し替わっていた。React も開発時に「An async function with useActionState was called outside of a transition」と警告する。

`<form action={formAction}>` の形で渡しているフォームは、React が transition にするので問題ない。

## 直した後の見え方

送信中もフォームが表示されたままになり、ボタンが薄くなって押せない。`<form action>` を使う他のフォームと同じ。

## 正

| 種類 | ファイル |
|------|----------|
| E2E ケース | [e2e-cases.md](../../e2e-cases.md)（E-13 / E-17 / E-18） |

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 確認ダイアログの E2E ケース追加（[e2e-cases.md の切り出す範囲](../../e2e-cases.md#切り出す範囲) の外）
- Phase 6
