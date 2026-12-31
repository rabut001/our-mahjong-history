// check.mjs の結果を標準入力で受け取り、Issue に書く。npm は動かさない。
//   --dry-run  書き込む内容を出すだけ。GITHUB_REPOSITORY があれば、今の Issue を読んで比べる
// 新しく上げられるようになったときだけコメントする。本文の書き直しでは通知が飛ばない。
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";

const LABEL = "held-updates";
const TITLE = "据え置き中の版";

/** 外から来た文字列をコードとして出す。リンクやメンションにならないようにする */
const code = (value) =>
  `\`${String(value)
    .replace(/[`\s]+/g, " ")
    .slice(0, 200)}\``;

/** 上げられるもの。state は、前回の結果と比べるための目印 */
function findRaisable({ items, node }) {
  const found = items
    .filter((item) => item.canRaise)
    .map((item) => ({
      key: `${item.name}@${item.latest.split(".")[0]}`,
      text: `${code(item.name)} を ${code(item.latest)} に上げられる見込みです。`,
    }));
  if (node.candidate !== null) {
    found.push({
      key: `node@${node.candidate}`,
      text: `Node.js を ${node.candidate} に上げられます（今は ${node.current}）。`,
    });
  }
  return found;
}

function describe(item, node) {
  if (item.method === "Node.js") {
    return node.candidate === null
      ? "Node.js のメジャーと一緒に上げる"
      : `**Node.js ${node.candidate} と一緒に上げる**`;
  }
  if (item.canRaise) return `**${code(item.latest)} に上げられる見込み**`;
  const reasons = item.blockers.map(
    ({ range, names }) =>
      `${code(range)} を求めている: ${names.map(code).join("、")}`,
  );
  if (item.otherVersions.length > 0) {
    reasons.push(`別の版も入る: ${item.otherVersions.map(code).join("、")}`);
  }
  if (reasons.length === 0) reasons.push("止めた範囲の版がまだ出ていない");
  return `最新の ${code(item.latest)} にはまだ上げられない。${reasons.join("。")}`;
}

export function renderBody(result, { repo, date }) {
  const { items, node } = result;
  const doc = `https://github.com/${repo}/blob/main/docs/development.md#据え置き中の版の通知`;
  const lines = [
    "Dependabot の更新を止めている依存と、Node.js のメジャーの点検結果です。週 1 回、自動で書き直します（手で書いても消えます）。",
    "",
    `- 進め方: [development.md](${encodeURI(doc)})`,
    `- 最終点検: ${date}（2 週間より前なら、点検が止まっています）`,
    "",
  ];
  if (items.length === 0) lines.push("据え置き中の依存はありません。", "");
  for (const item of items) {
    lines.push(
      `## ${code(item.name)}`,
      "",
      `- 止めている範囲: ${item.held}（今は ${code(item.current)}）`,
      `- 理由: ${item.reason}`,
      `- 解除: ${item.release}`,
      `- 点検: ${describe(item, node)}`,
      "",
    );
  }
  lines.push(
    "## Node.js",
    "",
    node.candidate === null
      ? `- 点検: 今の ${node.current} より新しい LTS で、Vercel が対応しているものはまだ無い`
      : `- 点検: **${node.candidate} に上げられる**（今は ${node.current}。LTS で、Vercel も対応している）`,
    "",
    `<!-- ${LABEL}: ${JSON.stringify(findRaisable(result).map(({ key }) => key))} -->`,
  );
  return lines.join("\n");
}

/** 前回、上げられると書いたもの。読めなければ「無し」として通知する側に倒す */
function readState(body) {
  const found = (body ?? "").match(new RegExp(`<!-- ${LABEL}: (\\[.*\\]) -->`));
  try {
    return found ? JSON.parse(found[1]) : [];
  } catch {
    return [];
  }
}

/** 今ある Issue（ラベルで探したもの）と結果から、書き込む内容を決める */
export function plan(result, issues, context) {
  const byNumber = issues.toSorted((a, b) => a.number - b.number);
  const open = byNumber.filter((issue) => issue.state === "open");
  const issue = open[0] ?? byNumber[0];
  const body = renderBody(result, context);
  const raisable = findRaisable(result);
  const needed = result.items.length > 0 || raisable.length > 0;
  const writes = [];

  if (!issue) {
    if (needed) {
      const [owner] = context.repo.split("/");
      // 担当にしておくと、リポジトリの Watch の設定によらず通知が届く
      writes.push({
        method: "POST",
        path: "/issues",
        data: { title: TITLE, body, labels: [LABEL], assignees: [owner] },
      });
    }
  } else if (needed || issue.state === "open") {
    const known = readState(issue.body);
    const comment = raisable
      .filter(({ key }) => !known.includes(key))
      .map(({ text }) => `- ${text}`);
    if (comment.length > 0) comment.push("", "詳しくは本文を見てください。");
    if (!needed) {
      comment.push("据え置き中のものがなくなったので閉じます。");
    } else if (issue.state === "closed") {
      comment.unshift("据え置き中のものが残っているので開き直します。", "");
    }
    // コメントを先に書く。途中で失敗しても、次の回にもう一度通知される
    if (comment.length > 0) {
      writes.push({
        method: "POST",
        path: `/issues/${issue.number}/comments`,
        data: { body: comment.join("\n").trim() },
      });
    }
    writes.push({
      method: "PATCH",
      path: `/issues/${issue.number}`,
      data: { body, state: needed ? "open" : "closed" },
    });
  }
  return { writes, duplicates: open.slice(1).map(({ number }) => number) };
}

/** GitHub の API。allow404 のときだけ、無ければ null を返す */
async function request(repo, method, path, { data, allow404 = false } = {}) {
  const api = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`${api}/repos/${repo}${path}`, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "held-updates",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(30_000),
  });
  if (allow404 && response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`${method} ${path}: HTTP ${response.status}`);
  }
  return response.json();
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo && !dryRun) throw new Error("GITHUB_REPOSITORY が無い");

  const result = JSON.parse(await text(process.stdin));
  if (!Array.isArray(result.items) || !Number.isInteger(result.node?.current)) {
    throw new Error("点検の結果を解釈できない");
  }
  const date = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Tokyo",
  });
  const found = repo
    ? await request(
        repo,
        "GET",
        `/issues?labels=${LABEL}&state=all&sort=created&direction=asc&per_page=100`,
      )
    : [];
  const { writes, duplicates } = plan(
    result,
    found.filter((issue) => !issue.pull_request),
    { repo: repo ?? "OWNER/REPO", date },
  );

  if (writes.length === 0) console.log("書き込むことは無い");
  if (dryRun) {
    for (const { method, path, data } of writes) {
      const { body, ...rest } = data;
      console.log(`== ${method} ${path} ${JSON.stringify(rest)}\n${body}\n`);
    }
  } else {
    if (writes.some(({ path }) => path === "/issues")) {
      const path = `/labels/${LABEL}`;
      if (!(await request(repo, "GET", path, { allow404: true }))) {
        await request(repo, "POST", "/labels", {
          data: { name: LABEL, color: "fbca04", description: TITLE },
        });
      }
    }
    for (const { method, path, data } of writes) {
      await request(repo, method, path, { data });
      console.log(`${method} ${path}`);
    }
  }
  if (duplicates.length > 0) {
    throw new Error(
      `ラベル ${LABEL} の Issue が 2 つ以上開いている。余分なものを閉じる: ${duplicates.join(", ")}`,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(`Issue に書けなかった: ${error.stack}`);
    process.exitCode = 1;
  }
}
