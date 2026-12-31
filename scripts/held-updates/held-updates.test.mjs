// CI の web job と scripts/check.sh web で動かす。npm も GitHub も呼ばない。
//   node --test scripts/held-updates/held-updates.test.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  check,
  checkNode,
  judge,
  parseVercel,
  readRepo,
  resolveLatest,
} from "./check.mjs";
import { isHeld, parseHeld } from "./held-list.mjs";
import { plan } from "./report.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));

// ---- dependabot.yml の一覧

const yaml = (ignore, ecosystem = "npm") => `updates:
  - package-ecosystem: ${ecosystem}
    # 理由: ignore の外のコメントは読まない
    ignore:
${ignore}
    groups:
      all:
        patterns:
          - "*"
`;
const notes = `      # 理由: あ
      # 解除: い
      # 点検: 対応範囲
`;
const typescript = `${notes}      - dependency-name: typescript
        versions:
          - ">=6.1"`;

test("実物の dependabot.yml を読め、すべて web/ の依存にある", async () => {
  const { held, nodeMajor } = await readRepo(root);
  assert.ok(Number.isInteger(nodeMajor));
  for (const entry of held) assert.ok(entry.reason && entry.release);
});

test("ignore の書き方 2 つを読む", () => {
  const major = `
      # 理由: う
      # 解除: え
      # 点検: Node.js
      - dependency-name: "@types/node"
        update-types:
          - version-update:semver-major`;
  assert.deepEqual(parseHeld(yaml(typescript + major)), [
    {
      name: "typescript",
      reason: "あ",
      release: "い",
      method: "対応範囲",
      from: [6, 1, 0],
    },
    {
      name: "@types/node",
      reason: "う",
      release: "え",
      method: "Node.js",
      from: null,
    },
  ]);
  assert.deepEqual(parseHeld("updates:\n  - package-ecosystem: npm\n"), []);
});

test("dependabot.yml に足したのに点検できないものは、エラーになる", () => {
  const bad = {
    コメントが無い: typescript.replace(notes, ""),
    理由が無い: typescript.replace(/ +# 理由.*\n/, ""),
    点検の方法が違う: typescript.replace("対応範囲", "そのうち"),
    "2 つ目にコメントが無い": `${typescript}\n      - dependency-name: eslint\n        versions:\n          - ">=11"`,
    "同じ名前が 2 つ": `${typescript}\n${typescript}`,
    範囲を解釈できない: typescript.replace(">=6.1", "6.x"),
    "範囲が 2 つ": `${typescript}\n          - ">=8"`,
    範囲が無い: typescript.replace(/\n +versions:[^]*$/, ""),
    名前がワイルドカード: typescript.replace("typescript", '"@types/*"'),
    字下げが違う: typescript.replace(/^ {2}/gm, ""),
  };
  for (const [label, ignore] of Object.entries(bad)) {
    assert.throws(() => parseHeld(yaml(ignore)), /dependabot\.yml/, label);
  }
  assert.throws(
    () => parseHeld(yaml(typescript, "github-actions")),
    /点検できない/,
  );
  assert.throws(
    () => parseHeld(yaml("").replace("ignore:", "ignore: []")),
    /解釈できない/,
  );
});

test("止めた範囲に入る版", () => {
  assert.equal(isHeld([6, 1, 0], "6.0.3", "6.0.9"), false);
  assert.equal(isHeld([6, 1, 0], "6.0.3", "6.1.0"), true);
  assert.equal(isHeld([6, 1, 0], "6.0.3", "7.0.0"), true);
  assert.equal(isHeld(null, "24.1.0", "24.9.0"), false);
  assert.equal(isHeld(null, "24.1.0", "26.0.0"), true);
});

// ---- 対応範囲。入力は、2026-12-31 に npm 11 で得た形

const entry = { name: "typescript", current: "6.0.3", from: [6, 1, 0] };
const range = ">=4.8.4 <6.1.0";
const config = "node_modules/eslint-config-next";

function npmResult({ latest = "7.1.2", invalid = false, nested } = {}) {
  const typescriptNode = { version: latest };
  if (invalid) {
    typescriptNode.invalid = `"${range}" from ${config}, "${range}" from ${config}/node_modules/typescript-eslint`;
  }
  return {
    lock: {
      packages: {
        "": {},
        "node_modules/typescript": { version: latest },
        ...(nested && {
          [`${config}/node_modules/typescript`]: { version: nested },
        }),
      },
    },
    ls: {
      code: invalid ? 1 : 0,
      stderr: "",
      stdout: JSON.stringify({
        ...(invalid && { problems: [`invalid: typescript@${latest} /tmp/x`] }),
        dependencies: {
          "eslint-config-next": {
            dependencies: { typescript: typescriptNode },
          },
          typescript: typescriptNode,
        },
      }),
    },
  };
}

test("対応範囲から外れる版は、上げられない。求めている依存も分かる", () => {
  const result = judge(entry, npmResult({ invalid: true }));
  assert.equal(result.canRaise, false);
  assert.deepEqual(result.blockers, [
    { range, names: ["eslint-config-next", "typescript-eslint"] },
  ]);
});

test("対応範囲に収まる版は、上げられる", () => {
  assert.equal(judge(entry, npmResult()).canRaise, true);
});

test("別の版も入るとき、止めた範囲の版がまだ無いときは、上げられない", () => {
  assert.equal(judge(entry, npmResult({ nested: "6.0.3" })).canRaise, false);
  assert.equal(judge(entry, npmResult({ latest: "6.0.9" })).canRaise, false);
});

test("npm の結果を解釈できないときは、エラーになる", () => {
  const bad = {
    "JSON でない": (r) => (r.ls.stdout = ""),
    "不一致なのに終了コードが 0": (r) => (r.ls.code = 0),
    "問題が無いのに終了コードが 1": (r) =>
      (r.ls.stdout = npmResult().ls.stdout),
    ほかの種類の問題: (r) =>
      (r.ls.stdout = r.ls.stdout.replace("invalid: ", "missing: ")),
    最新版が無い: (r) => (r.lock.packages = {}),
    正式版でない: (r) =>
      (r.lock.packages["node_modules/typescript"].version = "8.0.0-beta"),
  };
  for (const [label, breakIt] of Object.entries(bad)) {
    const result = npmResult({ invalid: true });
    breakIt(result);
    assert.throws(() => judge(entry, result), /typescript: /, label);
  }
});

test("npm install が失敗したら、エラーになる", async () => {
  const npm = async () => ({ code: 1, stdout: "", stderr: "ENOTFOUND" });
  await assert.rejects(resolveLatest(root, "typescript", npm), /ENOTFOUND/);
});

// ---- Node.js

const nodeIndex = JSON.stringify([
  { version: "v27.0.0-alpha.0.6.0", lts: false },
  { version: "v26.15.1", lts: "Krypton" },
  { version: "v25.9.0", lts: false },
  { version: "v24.24.0", lts: "Jod" },
]);
const vercelDoc = (rows) =>
  `# T\n\n- **99.x**\n\n## Default and available versions\n\n${rows.map((r) => `- ${r}\n`).join("")}\n## Next\n\n- **98.x**\n`;
const get = (rows) => async (url) =>
  url.includes("nodejs.org") ? nodeIndex : vercelDoc(rows);

test("新しい LTS に Vercel が対応していれば、上げられる", async () => {
  const candidate = async (current, rows) =>
    (await checkNode(current, get(rows))).candidate;
  assert.equal(await candidate(24, ["**26.x** (default)", "**24.x**"]), 26);
  assert.equal(await candidate(26, ["**26.x** (default)", "**24.x**"]), null);
  assert.equal(await candidate(24, ["**24.x** (default)"]), null);
  assert.equal(await candidate(24, ["**26.x** (beta)", "**24.x**"]), null);
  // Vercel が対応していても、LTS でなければ対象にしない
  assert.equal(await candidate(24, ["**25.x**", "**24.x**"]), null);
});

test("Node.js の情報を読めないときは、エラーになる", async () => {
  await assert.rejects(checkNode(24, get([])), /Vercel/);
  await assert.rejects(checkNode(24, get(["24.x"])), /Vercel/);
  await assert.rejects(checkNode(23, get(["**23.x**"])), /LTS/);
  await assert.rejects(
    checkNode(24, async () => "<html>"),
    SyntaxError,
  );
  assert.deepEqual(parseVercel("").listed, []);
});

test("1 つでも調べられなければ、全体が失敗する", async () => {
  const resolve = async (_root, name) => {
    throw new Error(`${name} を取得できない`);
  };
  const failing = async () => {
    throw new Error("HTTP 503");
  };
  await assert.rejects(check(root, { resolve, get: failing }));
  await assert.rejects(checkNode(24, failing), /503/);
  // 据え置きが 0 件でないときだけ、npm の失敗も見られる
  const { held, nodeMajor } = await readRepo(root);
  const ok = async (url) =>
    url.includes("nodejs.org")
      ? JSON.stringify([{ version: `v${nodeMajor}.0.0`, lts: "Name" }])
      : vercelDoc([`**${nodeMajor}.x**`]);
  if (held.some((e) => e.method === "対応範囲")) {
    await assert.rejects(check(root, { resolve, get: ok }), /取得できない/);
  }
});

// ---- Issue

const context = { repo: "owner/repo", date: "2027-01-01" };
const item = {
  name: "typescript",
  held: "6.1 以上",
  reason: "あ",
  release: "い",
  method: "対応範囲",
  current: "6.0.3",
  latest: "7.1.2",
  canRaise: false,
  blockers: [{ range, names: ["typescript-eslint"] }],
  otherVersions: [],
};
const typesNode = {
  name: "@types/node",
  held: "メジャー",
  reason: "う",
  release: "え",
  method: "Node.js",
  current: "24.1.0",
};
const noNode = { current: 24, candidate: null };
const held = { items: [item, typesNode], node: noNode };
const raisable = {
  items: [{ ...item, canRaise: true }, typesNode],
  node: noNode,
};
const empty = { items: [], node: noNode };

/** 書き込みを 1 回分あてはめた Issue */
function apply(result, issues = []) {
  const { writes } = plan(result, issues, context);
  const last = writes.at(-1);
  const comments = writes.filter((w) => w.path.endsWith("/comments"));
  const number = issues[0]?.number ?? 1;
  return {
    issue: { number, state: "open", ...last?.data },
    comments: comments.map((w) => w.data.body),
    writes,
  };
}

test("Issue が無ければ作る。担当を付け、理由と解除の条件を書く", () => {
  const { writes } = plan(held, [], context);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, "/issues");
  assert.deepEqual(writes[0].data.assignees, ["owner"]);
  assert.match(writes[0].data.body, /理由: あ\n- 解除: い\n.*まだ上げられない/);
});

test("対応していない間は、本文を直すだけで通知しない", () => {
  const { issue } = apply(held);
  const next = apply(held, [issue]);
  assert.deepEqual(next.comments, []);
  assert.deepEqual(
    next.writes.map((w) => w.method),
    ["PATCH"],
  );
});

test("上げられるようになったら 1 回だけ通知し、戻ってからまた上げられたら通知する", () => {
  const first = apply(held).issue;
  const second = apply(raisable, [first]);
  assert.equal(second.comments.length, 1);
  assert.match(second.comments[0], /`typescript` を `7\.1\.2` に上げられる/);

  const patch = {
    ...raisable,
    items: [{ ...raisable.items[0], latest: "7.1.3" }],
  };
  assert.deepEqual(apply(raisable, [second.issue]).comments, []);
  assert.deepEqual(apply(patch, [second.issue]).comments, []);

  const back = apply(held, [second.issue]);
  assert.deepEqual(back.comments, []);
  assert.equal(apply(raisable, [back.issue]).comments.length, 1);
});

test("Node.js も 1 回だけ通知し、@types/node の行にも出す", () => {
  const node26 = { ...held, node: { current: 24, candidate: 26 } };
  const next = apply(node26, [apply(held).issue]);
  assert.match(next.comments[0], /Node\.js を 26 に/);
  assert.match(next.issue.body, /Node\.js 26 と一緒に上げる/);
  assert.deepEqual(apply(node26, [next.issue]).comments, []);
});

test("閉じられていたら、据え置きが残っている間は開き直す", () => {
  const closed = { ...apply(held).issue, state: "closed" };
  const next = apply(held, [closed]);
  assert.equal(next.issue.state, "open");
  assert.match(next.comments[0], /開き直します/);
});

test("据え置きが 0 件なら閉じ、その後は何もしない", () => {
  const next = apply(empty, [apply(held).issue]);
  assert.equal(next.issue.state, "closed");
  assert.match(next.comments[0], /閉じます/);
  assert.deepEqual(plan(empty, [next.issue], context).writes, []);
  assert.deepEqual(plan(empty, [], context).writes, []);
});

test("Issue が 2 つ以上開いていたら、古い方を直し、余分なものを知らせる", () => {
  const { body } = apply(held).issue;
  const issues = [
    { number: 9, state: "open", body },
    { number: 5, state: "open", body },
    { number: 2, state: "closed", body },
  ];
  const { writes, duplicates } = plan(held, issues, context);
  assert.deepEqual(
    writes.map((w) => w.path),
    ["/issues/5"],
  );
  assert.deepEqual(duplicates, [9]);
});

test("外から来た文字列は、コードの外に出ない", () => {
  const names = ["a`\n\n@someone <!-- held-updates: [] -->"];
  const evil = { ...item, blockers: [{ range: "`x`", names }] };
  const { body } = plan({ items: [evil], node: noNode }, [], context).writes[0]
    .data;
  assert.match(body, /`a @someone <!-- held-updates: \[\] -->`/);
});

/** report.mjs を、GitHub の代わりに手元のサーバへつないで動かす */
async function runReport(args, { labelExists = false, issues = [] } = {}) {
  const requests = [];
  const server = createServer(async (req, res) => {
    const body = await text(req);
    const path = req.url.replace("/repos/owner/repo", "");
    requests.push({
      call: `${req.method} ${path.split("?")[0]}`,
      auth: req.headers.authorization,
      data: body && JSON.parse(body),
    });
    const missing = path.startsWith("/labels/") && !labelExists;
    res.statusCode = missing ? 404 : 200;
    res.end(JSON.stringify(req.method === "GET" ? issues : {}));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const script = fileURLToPath(new URL("report.mjs", import.meta.url));
  const child = spawn(process.execPath, [script, ...args], {
    env: {
      GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
      GITHUB_REPOSITORY: "owner/repo",
      GITHUB_TOKEN: "dummy",
    },
  });
  child.stdin.end(JSON.stringify(held));
  const [stdout, , [code]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, "close"),
  ]);
  server.close();
  return { requests, calls: requests.map((r) => r.call), stdout, code };
}

test("ラベルが無ければ作ってから、Issue を作る", async () => {
  const { requests, calls, code } = await runReport([]);
  assert.equal(code, 0);
  assert.deepEqual(calls, [
    "GET /issues",
    "GET /labels/held-updates",
    "POST /labels",
    "POST /issues",
  ]);
  assert.ok(requests.every((r) => r.auth === "Bearer dummy"));
  const again = await runReport([], { labelExists: true });
  assert.ok(!again.calls.includes("POST /labels"));
});

test("--dry-run は読むだけで、書き込まない", async () => {
  const { calls, stdout, code } = await runReport(["--dry-run"]);
  assert.equal(code, 0);
  assert.deepEqual(calls, ["GET /issues"]);
  assert.match(stdout, /== POST \/issues/);
});

test("Issue が 2 つ以上開いていたら、書いたうえで失敗にする", async () => {
  const issues = [1, 2].map((number) => ({ number, state: "open", body: "" }));
  const { calls, code } = await runReport([], { issues });
  assert.deepEqual(calls, ["GET /issues", "PATCH /issues/1"]);
  assert.equal(code, 1);
});
