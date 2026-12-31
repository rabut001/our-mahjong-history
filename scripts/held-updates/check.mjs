// 据え置き中の版と Node.js のメジャーを調べ、結果を 1 行の JSON で標準出力に書く。GitHub には書き込まない。
//   node scripts/held-updates/check.mjs | node scripts/held-updates/report.mjs --dry-run
// 調べられなかったときは、「上げられない」とも「上げられる」ともせず失敗にする。
// 決めた理由は docs/changes/022-held-updates-check/。
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { heldLabel, isHeld, parseHeld } from "./held-list.mjs";

const NODE_INDEX = "https://nodejs.org/dist/index.json";
const VERCEL_DOC =
  "https://vercel.com/docs/functions/runtimes/node-js/node-js-versions.md";
const VERSION = /^\d+\.\d+\.\d+$/;

/** 据え置きの一覧と package.json を読む。どちらかに無いものがあればエラー */
export async function readRepo(root) {
  const read = (path) => readFile(join(root, path), "utf8");
  const manifest = JSON.parse(await read("web/package.json"));
  const lock = JSON.parse(await read("web/package-lock.json"));
  const names = { ...manifest.dependencies, ...manifest.devDependencies };
  const held = parseHeld(await read(".github/dependabot.yml")).map((entry) => {
    const current = lock.packages[`node_modules/${entry.name}`]?.version;
    if (!(entry.name in names) || !VERSION.test(current ?? "")) {
      throw new Error(
        `${entry.name} は web/ の依存に無い。dependabot.yml の ignore から消す`,
      );
    }
    return { ...entry, current };
  });
  const node = manifest.engines?.node?.match(/^(\d+)\.x$/);
  if (!node) throw new Error("web/package.json の engines.node を解釈できない");
  return { held, nodeMajor: Number(node[1]) };
}

/** npm を一時フォルダで動かす。終了コードは呼ぶ側で見る */
function runNpm(cwd, args) {
  return new Promise((resolve, reject) => {
    const options = { cwd, timeout: 180_000, maxBuffer: 64 * 1024 * 1024 };
    execFile("npm", args, options, (error, stdout, stderr) => {
      // code が数でないのは、起動できない、時間切れなど
      if (error && typeof error.code !== "number") reject(error);
      else resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

/** 最新版を入れたときの lockfile と npm ls の結果を得る。パッケージのコードは動かさない */
export async function resolveLatest(root, name, npm = runNpm) {
  const dir = await mkdtemp(join(tmpdir(), "held-updates-"));
  try {
    // 今の lockfile は使わない。間接の依存も、範囲の中で最新にして調べる
    await copyFile(join(root, "web/package.json"), join(dir, "package.json"));
    const install = await npm(dir, [
      "install",
      "--package-lock-only",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      // 対応範囲の不一致で止まらないようにする。不一致は npm ls で見る
      "--force",
      `${name}@latest`,
    ]);
    if (install.code !== 0) {
      throw new Error(`${name}: npm install に失敗した\n${install.stderr}`);
    }
    const lock = JSON.parse(
      await readFile(join(dir, "package-lock.json"), "utf8"),
    );
    const ls = await npm(dir, ["ls", name, "--package-lock-only", "--json"]);
    return { lock, ls };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** 最新版が、ほかの依存の対応範囲に収まるか */
export function judge(entry, { lock, ls }) {
  const { name, current, from } = entry;
  const fail = (message) => {
    throw new Error(`${name}: ${message}`);
  };
  const latest = lock.packages?.[`node_modules/${name}`]?.version;
  if (!VERSION.test(latest ?? "")) fail(`最新版が分からない（${latest}）`);

  let tree;
  try {
    tree = JSON.parse(ls.stdout);
  } catch {
    fail(`npm ls の結果を読めない\n${ls.stderr}`);
  }
  const problems = tree.problems ?? [];
  const mismatched = problems.length > 0;
  if (tree.dependencies?.[name]?.version !== latest) {
    fail("npm ls の結果に最新版が無い");
  }
  if (
    ls.code !== (mismatched ? 1 : 0) ||
    !problems.every((p) => p.startsWith(`invalid: ${name}@`))
  ) {
    fail(`npm ls の結果を解釈できない\n${problems.join("\n")}\n${ls.stderr}`);
  }

  // 別の版も一緒に入るなら、最新版を使えない依存が残っている
  const otherVersions = Object.entries(lock.packages)
    .filter(([path]) => path.endsWith(`/node_modules/${name}`))
    .map(([, pkg]) => pkg.version)
    .filter((version) => version !== latest);

  return {
    latest,
    // 止めた範囲の版がまだ出ていなければ、上げるものが無い
    canRaise:
      isHeld(from, current, latest) &&
      !mismatched &&
      otherVersions.length === 0,
    blockers: findBlockers(tree, name),
    otherVersions: [...new Set(otherVersions)],
  };
}

/** npm ls の invalid（例: "<6.1.0" from node_modules/a/node_modules/b）から、範囲ごとに依存名を集める */
function findBlockers(tree, name) {
  const byRange = new Map();
  const visit = (dependencies) => {
    for (const [key, node] of Object.entries(dependencies ?? {})) {
      if (key === name && typeof node.invalid === "string") {
        for (const [, range, path] of node.invalid.matchAll(
          /"([^"]*)" from ([^\s,]+)/g,
        )) {
          const names = byRange.get(range) ?? new Set();
          byRange.set(range, names.add(path.split("node_modules/").pop()));
        }
      }
      visit(node.dependencies);
    }
  };
  visit(tree.dependencies);
  return [...byRange].map(([range, names]) => ({
    range,
    names: [...names].sort(),
  }));
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

/** 今より新しい LTS のうち、Vercel が対応しているいちばん新しいメジャー */
export async function checkNode(current, get = fetchText) {
  const lts = new Set();
  for (const { version, lts: codename } of JSON.parse(await get(NODE_INDEX))) {
    const major = version.match(/^v(\d+)\.\d+\.\d+$/);
    if (major && typeof codename === "string") lts.add(Number(major[1]));
  }
  const vercel = parseVercel(await get(VERCEL_DOC));
  // 今の版が見つからないなら、読み方が合っていないか、今の版が対象から外れている
  if (!lts.has(current))
    throw new Error(`Node.js ${current} が LTS の一覧に無い`);
  if (!vercel.listed.includes(current)) {
    throw new Error(`Node.js ${current} が Vercel の対応の一覧に無い`);
  }
  const newer = vercel.supported.filter((m) => m > current && lts.has(m));
  return { current, candidate: newer.length > 0 ? Math.max(...newer) : null };
}

/** 「Default and available versions」の箇条書き（例: - **26.x** (default)）を読む */
export function parseVercel(markdown) {
  const section = markdown
    .split(/^## /m)
    .find((part) => part.startsWith("Default and available versions"));
  const rows = [
    ...(section ?? "").matchAll(/^- \*\*(\d+)\.x\*\*[ \t]*(.*?)[ \t]*$/gm),
  ];
  return {
    listed: rows.map((row) => Number(row[1])),
    // (beta) などの但し書きがあるものは、対応済みとしない
    supported: rows
      .filter((row) => ["", "(default)"].includes(row[2]))
      .map((row) => Number(row[1])),
  };
}

export async function check(root, { resolve = resolveLatest, get } = {}) {
  const { held, nodeMajor } = await readRepo(root);
  const [items, node] = await Promise.all([
    Promise.all(
      held.map(async (entry) => {
        const { name, reason, release, method, current } = entry;
        const item = {
          name,
          held: heldLabel(entry.from),
          reason,
          release,
          method,
          current,
        };
        if (method === "Node.js") return item;
        return { ...item, ...judge(entry, await resolve(root, name)) };
      }),
    ),
    checkNode(nodeMajor, get),
  ]);
  return { items, node };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  try {
    console.log(JSON.stringify(await check(root)));
  } catch (error) {
    console.error(`点検できなかった: ${error.stack}`);
    process.exitCode = 1;
  }
}
