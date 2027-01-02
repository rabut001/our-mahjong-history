import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// 決まりは docs/auth.md の「ログインの確認」

const CHECKS = ["requireSession", "requireActiveProfile"];
const CHECKS_FROM = "@/lib/data/auth";

/** Supabase のクライアントを作るファイル。ほかは、ログインの確認が返すものを受け取って使う */
const CLIENT_FILES = [
  "app/auth/callback/route.ts",
  "lib/data/auth-actions.ts",
  "lib/data/auth.ts",
  "lib/data/home.ts",
  "lib/supabase/client.ts",
  "lib/supabase/server.ts",
  "lib/supabase/update-session.ts",
];

/** ログインしていない人も使うので、確かめないもの。ログイン用とログアウト用だけ */
const WITHOUT_CHECK = [
  "sendLoginCodeAction",
  "verifyLoginCodeAction",
  "startOAuthAction",
  "signOutToLoginAction",
  "signOutEverywhereAction",
];

function descendants(node: ts.Node): ts.Node[] {
  const nodes: ts.Node[] = [];
  const visit = (child: ts.Node) => {
    nodes.push(child);
    ts.forEachChild(child, visit);
  };
  ts.forEachChild(node, visit);
  return nodes;
}

/** 呼ぶか、決まったファイルから import するだけなら true。同じ名前で別のものを作ると false */
function usesRealCheck({ parent }: ts.Identifier) {
  return (
    ts.isCallExpression(parent) ||
    (ts.isImportSpecifier(parent) &&
      !parent.propertyName &&
      (parent.parent.parent.parent.moduleSpecifier as ts.StringLiteral).text ===
        CHECKS_FROM)
  );
}

/**
 * Server Action のファイルを読み、ログインを確かめない Server Action の名前を返す。
 * 最初に待つものが、関数のすぐ下にある確認なら、確かめていると見る。
 * 待たずに呼ぶ別のファイルの関数は、CLIENT_FILES を決めておくことで、確かめる前に DB に触れない。
 * 同じファイルの関数に任せているときは、その関数を見る
 */
function inspect(text: string) {
  const file = ts.createSourceFile("a.tsx", text, ts.ScriptTarget.Latest, true);
  const problems: string[] = [];
  const actions: string[] = [];
  const functions = new Map<string, ts.FunctionDeclaration>();

  for (const statement of file.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      functions.set(statement.name.text, statement);
    }
    const exported =
      ts.canHaveModifiers(statement) &&
      ts
        .getModifiers(statement)
        ?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isFunctionDeclaration(statement) && exported) {
      actions.push(statement.name?.text ?? "default");
    } else if (
      (exported &&
        !ts.isTypeAliasDeclaration(statement) &&
        !ts.isInterfaceDeclaration(statement)) ||
      ts.isExportDeclaration(statement) ||
      ts.isExportAssignment(statement)
    ) {
      problems.push("export async function のほかの形で書き出している");
    }
  }

  function checksFirst(name: string, seen: string[] = []): boolean {
    const body = functions.get(name)?.body;
    if (!body || seen.includes(name)) {
      return false;
    }
    const nodes = descendants(body);
    const calls = (node: ts.Node | undefined, names: Iterable<string>) =>
      node &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      [...names].includes(node.expression.text)
        ? node.expression.text
        : undefined;
    // return f() も、f を待つのと同じ
    const first = nodes.find(
      (node) =>
        ts.isAwaitExpression(node) ||
        (ts.isForOfStatement(node) && node.awaitModifier) ||
        (ts.isReturnStatement(node) &&
          calls(node.expression, functions.keys())),
    );
    if (!first) {
      return false;
    }
    // 条件や式の中に入っていると、確かめずに進むことがある
    const holder = ts.isVariableDeclaration(first.parent)
      ? first.parent.parent.parent
      : ts.isExpressionStatement(first.parent)
        ? first.parent
        : first;
    if (holder.parent !== body) {
      return false;
    }
    const value =
      ts.isAwaitExpression(first) || ts.isReturnStatement(first)
        ? first.expression
        : undefined;
    if (calls(value, CHECKS)) {
      return true;
    }
    const delegate = calls(value, functions.keys());
    return Boolean(delegate) && checksFirst(delegate!, [...seen, name]);
  }

  const unchecked = actions.filter((name) => !checksFirst(name));
  // クライアントを自分で作ると、確かめずに DB に触れる
  for (const [name, declaration] of functions) {
    if (
      !WITHOUT_CHECK.includes(name) &&
      descendants(declaration).some(
        (node) =>
          ts.isIdentifier(node) &&
          ["createClient", "createSupabaseClient"].includes(node.text),
      )
    ) {
      problems.push(`${name} がクライアントを作っている`);
    }
  }
  for (const node of descendants(file)) {
    if (
      ts.isIdentifier(node) &&
      CHECKS.includes(node.text) &&
      !usesRealCheck(node)
    ) {
      problems.push(`${node.text} が ${CHECKS_FROM} のものではない`);
    }
  }
  return { actions, unchecked, problems };
}

const SRC = join(import.meta.dirname, "../..");
const sources = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((path) => /(?<!\.test)\.[cm]?[jt]sx?$/.test(path))
  .map((path) => ({ path, text: readFileSync(join(SRC, path), "utf8") }));
const files = sources.filter(({ text }) => /["']use server["']/.test(text));

describe("Server Action", () => {
  it("ファイルの先頭で宣言する。関数の中では宣言しない", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const { path, text } of files) {
      expect(text, path).toMatch(/^"use server";\n/);
      expect(text.match(/["']use server["']/g), path).toHaveLength(1);
    }
  });

  it("Supabase のクライアントを作るファイルを、増やさない", () => {
    expect(
      sources
        .filter(({ text }) => /\bcreate\w*Client\b/.test(text))
        .map(({ path }) => path)
        .sort(),
    ).toEqual(CLIENT_FILES);
  });

  it("ログイン用とログアウト用のほかは、DB に触る前にログインを確かめる", () => {
    const results = files.map(({ path, text }) => ({
      path,
      ...inspect(text),
    }));
    for (const { path, actions, problems } of results) {
      expect(actions.length, path).toBeGreaterThan(0);
      expect(problems, path).toEqual([]);
    }
    expect(results.flatMap(({ unchecked }) => unchecked).sort()).toEqual(
      [...WITHOUT_CHECK].sort(),
    );
  });
});

describe("確かめ忘れを見つける", () => {
  const checked = `const { supabase } = await requireActiveProfile();`;
  const write = `await supabase.from("x").delete();`;
  const action = (body: string, rest = "") =>
    `export async function saveAction() { ${body} }\n${rest}`;

  it.each([
    { name: "確かめてから書く", text: action(`${checked} ${write}`) },
    {
      name: "決まったファイルの確認を読み込む",
      text: `import { requireActiveProfile } from "@/lib/data/auth";\n${action(checked)}`,
    },
    {
      name: "待たない検査が先にある",
      text: action(`if (!isUuid(id)) { return {}; } ${checked} ${write}`),
    },
    {
      name: "同じファイルの関数に任せる",
      text: action(
        "return save();",
        `async function save() { ${checked} ${write} }`,
      ),
    },
  ])("通す: $name", ({ text }) => {
    expect(inspect(text)).toMatchObject({ unchecked: [], problems: [] });
  });

  it.each([
    { name: "確かめない", text: action(write) },
    { name: "何もしない", text: action("return {};") },
    { name: "書いた後で確かめる", text: action(`${write} ${checked}`) },
    {
      name: "条件によって確かめない",
      text: action(`if (x) { ${checked} } ${write}`),
    },
    {
      name: "短絡で確かめない",
      text: action(`const a = x && (await requireSession()); ${write}`),
    },
    {
      name: "任せた関数が確かめない",
      text: action("return save();", `async function save() { ${write} }`),
    },
  ])("止める: $name", ({ text }) => {
    expect(inspect(text).unchecked).toEqual(["saveAction"]);
  });

  it.each([
    {
      name: "自分でクライアントを作る",
      text: action(`createClient().then(write); ${checked}`),
    },
    {
      name: "ほかの形で書き出す",
      text: `export const saveAction = async () => { ${write} };`,
    },
    { name: "ほかから書き出す", text: `export { saveAction } from "./other";` },
    {
      name: "確認と同じ名前の関数を作る",
      text: action(checked, "async function requireActiveProfile() {}"),
    },
    {
      name: "確認と同じ名前の関数を、ほかから読み込む",
      text: `import { requireActiveProfile } from "./other";\n${action(checked)}`,
    },
  ])("止める: $name", ({ text }) => {
    expect(inspect(text).problems).toHaveLength(1);
  });
});
