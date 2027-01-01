import { mailpitUrl } from "./env";

// 同じ宛先へ続けて送れる間隔。supabase/config.toml の max_frequency より少し長く
const SEND_INTERVAL = 1_200;
const lastSent = new Map<string, number>();

function search(email: string, method = "GET") {
  const query = new URLSearchParams({ query: `to:"${email}"` });
  return fetch(`${mailpitUrl()}/api/v1/search?${query}`, { method });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** send で送らせたメールを待ち、コードを返す。前のメールは、取り違えないように先に消す */
export async function receiveCode(email: string, send: () => Promise<void>) {
  const wait = (lastSent.get(email) ?? 0) + SEND_INTERVAL - Date.now();
  await sleep(Math.max(0, wait));
  await search(email, "DELETE");
  await send();

  for (let tries = 0; tries < 100; tries += 1) {
    const { messages } = await (await search(email)).json();
    if (messages.length > 0) {
      lastSent.set(email, Date.now());
      const mail = await fetch(
        `${mailpitUrl()}/api/v1/message/${messages[0].ID}`,
      );
      const code = /\b\d{8}\b/.exec((await mail.json()).Text)?.[0];
      if (!code) {
        throw new Error("Playwright: メールにコードがありません。");
      }
      return code;
    }
    await sleep(100);
  }
  throw new Error("Playwright: メールが届きません。");
}
