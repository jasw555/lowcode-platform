import { useSyncExternalStore } from "react";

export const MOCK_SESSION_STORAGE_KEY = "low-code:mock-session:v1";
const AUTH_CHANGE_EVENT = "low-code:auth-change";

/** 固定本地账号。会话仅在当前标签页有效。 */
export function loginWithMockAccount(username: string, password: string): void {
  if (username.trim() !== "admin" || password !== "123456") {
    throw new Error("账号或密码不正确");
  }
  window.sessionStorage.setItem(MOCK_SESSION_STORAGE_KEY, "admin");
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function logoutMockAccount(): void {
  window.sessionStorage.removeItem(MOCK_SESSION_STORAGE_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

function readSession(): boolean {
  try {
    return window.sessionStorage.getItem(MOCK_SESSION_STORAGE_KEY) === "admin";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(AUTH_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return (): void => {
    window.removeEventListener(AUTH_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useMockSession(): boolean {
  return useSyncExternalStore(subscribe, readSession, (): boolean => false);
}
