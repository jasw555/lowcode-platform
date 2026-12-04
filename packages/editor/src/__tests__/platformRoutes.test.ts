import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { editorUrl, resolveAppRoute } from "../app/router";
import { loginWithMockAccount, logoutMockAccount, MOCK_SESSION_STORAGE_KEY, useMockSession } from "../features/auth/mockAuth";

beforeEach((): void => sessionStorage.clear());
afterEach(cleanup);

describe("平台认证与路由", (): void => {
  it("模拟账号校验成功后持久会话，退出后通知订阅者", (): void => {
    const { result } = renderHook(useMockSession);
    expect(result.current).toBe(false);
    expect(() => loginWithMockAccount("admin", "错误密码")).toThrow("账号或密码不正确");
    expect(sessionStorage.getItem(MOCK_SESSION_STORAGE_KEY)).toBeNull();
    act((): void => loginWithMockAccount("admin", "123456"));
    expect(result.current).toBe(true);
    expect(sessionStorage.getItem(MOCK_SESSION_STORAGE_KEY)).toBe("admin");
    act(logoutMockAccount);
    expect(result.current).toBe(false);
  });
  it("平台 URL 保留项目身份并与作品 Hash 路由分开", (): void => {
    expect(resolveAppRoute("/")).toEqual({ name: "workspace" });
    expect(resolveAppRoute("/login")).toEqual({ name: "login" });
    expect(resolveAppRoute(editorUrl("项目 A"))).toEqual({ name: "editor", projectId: "项目 A" });
    expect(resolveAppRoute("/editor/%broken")).toEqual({ name: "not-found" });
    expect(resolveAppRoute("/random")).toEqual({ name: "not-found" });
  });
});
