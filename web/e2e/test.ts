import { test as base, expect, type BrowserContext } from "@playwright/test";

/**
 * どのケースでも、決めた相手のほかから読み込もうとしていないことを見る
 * （docs/e2e-cases.md の「どのケースでも見ること」）。
 * わざと起こしたケースは、violations から取り出す
 */
export const test = base.extend<{ violations: string[] }>({
  violations: [
    async ({ browser }, use) => {
      const violations: string[] = [];
      const watch = (context: BrowserContext) => {
        context.on("console", (message) => {
          if (/Content Security Policy/i.test(message.text())) {
            violations.push(message.text());
          }
        });
      };
      browser.on("context", watch);
      await use(violations);
      browser.off("context", watch);
      expect(violations).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
