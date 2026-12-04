declare module "monaco-editor/languages/features/json/tokenization" {
  import type { languages } from "monaco-editor/editor/editor.api";

  // Monaco 的独立 JSON 着色器未附带声明，签名对应锁定的 0.56.0 实现。
  export function createTokenizationSupport(supportComments: boolean): languages.TokensProvider;
}
