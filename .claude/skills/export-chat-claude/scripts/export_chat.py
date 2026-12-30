#!/usr/bin/env python3
"""Claude Code session transcript (JSONL) to chat-exports Markdown.

Format matches existing chat-exports/<session>/transcript.md.
"""

import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
REPO = Path(__file__).resolve().parents[4]

# 公開リポジトリに入るため、値の形で分かるものは伏せる。
REDACTIONS = [
    (re.compile(r"eyJ[\w-]{10,}\.[\w-]{10,}(?:\.[\w-]+)?"), "[伏せ字: JWT]"),
    (
        re.compile(
            r"\b(?:sb_secret_|sbp_|gh[pousr]_|github_pat_|GOCSPX-|sk-)[\w-]{16,}"
        ),
        "[伏せ字: トークン]",
    ),
    (
        re.compile(
            r"[\w.%+-]+@(?!(?:[\w-]+\.)*example\.(?:com|net|org)\b)"
            r"(?!users\.noreply\.github\.com\b)(?!anthropic\.com\b)"
            r"(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}\b"
        ),
        "[伏せ字: メール]",
    ),
]


def fail(message):
    sys.exit(message)


def transcripts_dir():
    base = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
    # Claude Code は作業フォルダのパスの英数字以外を - に置き換えて使う
    return base / "projects" / re.sub(r"[^A-Za-z0-9]", "-", str(REPO))


def resolve_jsonl(args):
    if args.jsonl:
        path = Path(args.jsonl).resolve()
        if not path.is_file():
            fail(f"JSONL not found: {path}")
        return path
    folder = transcripts_dir()
    if args.latest:
        files = sorted(folder.glob("*.jsonl"), key=lambda p: p.stat().st_mtime)
        if not files:
            fail(f"No transcript in {folder}. Pass --jsonl <path>.")
        return files[-1]
    session = os.environ.get("CLAUDE_CODE_SESSION_ID")
    if not session:
        fail("CLAUDE_CODE_SESSION_ID is not set. Pass --latest or --jsonl <path>.")
    path = folder / f"{session}.jsonl"
    if not path.is_file():
        fail(f"JSONL not found: {path}. Pass --jsonl <path>.")
    return path


def clean_user_text(text):
    text = re.sub(r"<system-reminder>.*?</system-reminder>", "", text, flags=re.S)
    text = re.sub(r"</?pasted_content\b[^>]*>", "", text)
    return text.strip()


def user_body(record):
    # origin が human 以外（サブエージェントや通知）は会話ではない
    origin = record.get("origin")
    if origin and origin.get("kind") != "human":
        return ""
    content = record["message"].get("content")
    if isinstance(content, str):
        return clean_user_text(content)
    texts = [part.get("text", "") for part in content or [] if part.get("type") == "text"]
    return clean_user_text("\n".join(texts))


def fenced(text):
    longest = max((len(run) for run in re.findall(r"`{3,}", text)), default=2)
    fence = "`" * (longest + 1)
    return f"{fence}json\n{text}\n{fence}"


def assistant_body(record):
    content = record["message"].get("content")
    if isinstance(content, str):
        return content.strip()
    chunks = []
    for part in content or []:
        if part.get("type") == "text" and part.get("text", "").strip():
            chunks.append(part["text"].strip())
        elif part.get("type") == "tool_use":
            args = json.dumps(part.get("input") or {}, ensure_ascii=False, indent=2)
            chunks.append(f"**[tool: {part.get('name')}]**\n\n{fenced(args)}")
    return "\n\n".join(chunks)


def read_turns(path):
    """(role, timestamp, body) の並び。続けて届いたアシスタントの記録は 1 つにまとめる。"""
    turns = []
    with path.open(encoding="utf-8") as lines:
        for line in lines:
            try:
                record = json.loads(line)
            except json.JSONDecodeError:
                continue
            role = record.get("type")
            if role not in ("user", "assistant"):
                continue
            if record.get("isMeta") or record.get("isSidechain"):
                continue
            body = user_body(record) if role == "user" else assistant_body(record)
            if not body:
                continue
            if role == "assistant" and turns and turns[-1][0] == "assistant":
                turns[-1][2] += f"\n\n{body}"
                continue
            stamp = datetime.fromisoformat(record["timestamp"].replace("Z", "+00:00"))
            turns.append([role, stamp.astimezone(JST), body])
    return turns


def redact(text):
    total = 0
    for pattern, label in REDACTIONS:
        text, count = pattern.subn(label, text)
        total += count
    return text, total


def to_markdown(path, turns):
    now = datetime.now(JST).strftime("%Y-%m-%d %H:%M:%S")
    lines = [
        "# Claude Code チャットエクスポート（生ログ）",
        "",
        "> 個人保管用のアーカイブ。プロジェクト開発の参照用ドキュメントではありません。",
        "",
        f"- **セッション ID**: `{path.stem}`",
        f"- **エクスポート日時**: {now}",
        f"- **元ファイル**: `{path}`",
        "",
        "---",
        "",
    ]
    for index, (role, stamp, body) in enumerate(turns, start=1):
        lines += [f"## {index}. {'ユーザー' if role == 'user' else 'アシスタント'}", ""]
        if role == "user":
            lines += [f"**{stamp:%Y-%m-%d %H:%M} (UTC+9)**", ""]
        lines += [body, "", "---", ""]
    return "\n".join(lines).rstrip("\n") + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slug", required=True, help="folder suffix, kebab-case")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--jsonl", help="source JSONL (default: current session)")
    source.add_argument("--latest", action="store_true", help="newest JSONL for this repo")
    parser.add_argument("--force", action="store_true", help="overwrite an existing export")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.slug):
        fail(f"--slug must be kebab-case (got {args.slug})")

    path = resolve_jsonl(args)
    turns = read_turns(path)
    first = next((stamp for role, stamp, _ in turns if role == "user"), None)
    if first is None:
        fail(f"No user messages in {path}")

    out_dir = REPO / "chat-exports" / f"{first:%Y-%m-%d_%H-%M}-{args.slug}-session"
    if out_dir.exists() and not args.force:
        fail(f"Already exists: {out_dir}\nPass --force to overwrite.")
    markdown, redacted = redact(to_markdown(path, turns))
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / "transcript.md"
    out_file.write_text(markdown, encoding="utf-8")
    print(out_file)
    print(f"伏せた箇所: {redacted}", file=sys.stderr)


if __name__ == "__main__":
    main()
