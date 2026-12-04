import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Container } from "../basic/Container/prod";
import { Image } from "../basic/Image/prod";

afterEach(cleanup);

describe("media material production rendering", () => {
  it("图片地址清空后移除 src，不传入会触发 React 警告的空地址", () => {
    const error = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    try {
      const view = render(<Image src="https://example.com/photo.png" alt="已清空图片" objectFit="contain" borderRadius={0} />);
      view.rerender(<Image src="" alt="已清空图片" objectFit="contain" borderRadius={0} />);
      expect(view.getByRole("img", { name: "已清空图片" }).hasAttribute("src")).toBe(false);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it("renders a stretched container background without losing its color", () => {
    const { container } = render(
      <Container
        alignItems="stretch"
        backgroundColor="#123456"
        backgroundImage="https://example.com/background.png"
        backgroundSize="stretch"
        direction="column"
        gap={0}
        justifyContent="flex-start"
        minHeight={120}
        padding={0}
      />,
    );
    const element = container.firstElementChild;
    if (!(element instanceof HTMLElement)) {
      throw new Error("容器物料未渲染根元素");
    }
    const style = window.getComputedStyle(element);

    expect(style.backgroundColor).toBe("rgb(18, 52, 86)");
    expect(style.backgroundImage).toContain(
      "https://example.com/background.png",
    );
    expect(style.backgroundSize).toBe("100% 100%");
  });

  it("renders image semantics and visual fit settings", () => {
    const { getByRole } = render(
      <Image
        alt="风景图"
        borderRadius={12}
        objectFit="contain"
        src="https://example.com/photo.png"
      />,
    );
    const image = getByRole("img", { name: "风景图" });
    const style = window.getComputedStyle(image);

    expect(image.getAttribute("src")).toBe("https://example.com/photo.png");
    expect(image.getAttribute("draggable")).toBe("false");
    expect(style.borderRadius).toBe("12px");
    expect(style.objectFit).toBe("contain");
  });
});
