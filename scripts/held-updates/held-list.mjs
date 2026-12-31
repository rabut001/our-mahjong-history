// .github/dependabot.yml の ignore と、そのすぐ上のコメントを読む。据え置きの一覧の正はあちらだけ。
// YAML を広く読むことはせず、決めた書き方以外はエラーにする（読み落としに気づけるように）。

export const METHODS = ["対応範囲", "Node.js"];

const NAME = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const indentOf = (line) => line.length - line.trimStart().length;

/**
 * @returns {{name: string, reason: string, release: string, method: string,
 *   from: number[] | null}[]} from は止めた範囲の下限。null ならメジャーを止めている
 */
export function parseHeld(text) {
  const entries = [];
  let ecosystem = "";
  let ignoreIndent = null;
  let notes = {};
  let entry = null;
  let list = "";

  text.split(/\r?\n/).forEach((line, index) => {
    const fail = (message) => {
      throw new Error(`dependabot.yml ${index + 1} 行目: ${message}`);
    };
    const body = line.trim();
    if (body === "") return;

    if (body.startsWith("#")) {
      const note = body.match(/^# (理由|解除|点検): (.+)$/);
      if (note && ignoreIndent !== null) {
        if (notes[note[1]]) fail(`「${note[1]}」が 2 つある`);
        notes[note[1]] = note[2].trim();
      }
      return;
    }

    if (ignoreIndent !== null && indentOf(line) <= ignoreIndent) {
      ignoreIndent = null;
      entry = null;
    }

    if (ignoreIndent === null) {
      const system = body.match(/^- package-ecosystem: "?([a-z-]+)"?$/);
      if (system) ecosystem = system[1];
      if (/\bignore\b/.test(body)) {
        if (body !== "ignore:") fail("ignore の書き方を解釈できない");
        if (ecosystem !== "npm") fail(`${ecosystem} の ignore は点検できない`);
        ignoreIndent = indentOf(line);
        notes = {};
      } else if (body.includes("dependency-name:")) {
        fail("ignore の外に dependency-name がある");
      }
      return;
    }

    const name = body.match(/^- dependency-name: ("?)([^"\s]+)\1$/);
    if (name) {
      if (!NAME.test(name[2])) fail(`${name[2]} は点検できない名前`);
      if (entries.some((e) => e.name === name[2]))
        fail(`${name[2]} が 2 つある`);
      for (const key of ["理由", "解除", "点検"]) {
        if (!notes[key]) fail(`${name[2]} の上に「# ${key}: …」が無い`);
      }
      if (!METHODS.includes(notes["点検"])) {
        fail(`「点検」は ${METHODS.join(" / ")} のどれか`);
      }
      entry = {
        name: name[2],
        reason: notes["理由"],
        release: notes["解除"],
        method: notes["点検"],
        from: undefined,
      };
      entries.push(entry);
      notes = {};
      list = "";
      return;
    }

    if (entry && (body === "versions:" || body === "update-types:")) {
      list = body;
      return;
    }
    const from = body.match(/^- ">=(\d+(?:\.\d+){0,2})"$/);
    const isMajor = /^- "?version-update:semver-major"?$/.test(body);
    if (
      entry?.from === undefined &&
      ((list === "versions:" && from) || (list === "update-types:" && isMajor))
    ) {
      entry.from = from ? toParts(from[1]) : null;
      return;
    }
    fail("据え置きの書き方を解釈できない");
  });

  for (const { name, from } of entries) {
    if (from === undefined) {
      throw new Error(`dependabot.yml: ${name} の止める範囲が無い`);
    }
  }
  return entries;
}

/** "6.1" → [6, 1, 0] */
export function toParts(version) {
  const parts = version.split(".").map(Number);
  return [parts[0], parts[1] ?? 0, parts[2] ?? 0];
}

/** その版が、止めた範囲に入っているか */
export function isHeld(from, current, version) {
  const parts = toParts(version);
  if (from === null) return parts[0] > toParts(current)[0];
  const diff = parts.map((n, i) => n - from[i]).find((n) => n !== 0) ?? 0;
  return diff >= 0;
}

export function heldLabel(from) {
  if (from === null) return "メジャー";
  const parts = from[2] === 0 ? from.slice(0, 2) : from;
  return `${parts.join(".")} 以上`;
}
