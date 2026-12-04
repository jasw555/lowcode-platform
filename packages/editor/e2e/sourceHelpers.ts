import type { Page } from "@playwright/test";

export async function copyCurrentSource(page: Page): Promise<string> {
  // 通过真实复制按钮读取完整源码，避免只检查 Monaco 当前渲染的可见行。
  await page.evaluate((): void => {
    let copiedText = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        readText: (): Promise<string> => Promise.resolve(copiedText),
        writeText: (text: string): Promise<void> => {
          copiedText = text;
          return Promise.resolve();
        },
        // Monaco 在 WebKit 的用户手势中使用 ClipboardItem，保留该 API 的正常行为。
        write: async (items: ClipboardItem[]): Promise<void> => {
          const item = items.find((entry: ClipboardItem): boolean => entry.types.includes("text/plain"));
          if (item !== undefined) copiedText = await (await item.getType("text/plain")).text();
        },
      },
    });
  });
  await page.getByRole("button", { name: "复制当前源码" }).click();
  return page.evaluate(async (): Promise<string> => navigator.clipboard.readText());
}
