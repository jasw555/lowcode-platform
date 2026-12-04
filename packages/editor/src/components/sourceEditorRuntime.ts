import { editor, languages, type Position } from "monaco-editor/editor/editor.api";
import "monaco-editor/codicon.css";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import "monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching";
import "monaco-editor/editor/contrib/clipboard/browser/clipboard";
import "monaco-editor/editor/contrib/find/browser/findController";
import "monaco-editor/editor/contrib/folding/browser/folding";
import "monaco-editor/editor/contrib/suggest/browser/suggestController";
import "monaco-editor/editor/contrib/snippet/browser/snippetController2";
import "monaco-editor/languages/definitions/typescript/register";
import { createTokenizationSupport } from "monaco-editor/languages/features/json/tokenization";

globalThis.MonacoEnvironment = {
  getWorker: (): Worker => new EditorWorker(),
};

// 仅注册 JSON 着色器，完整 JSON 语言服务会额外引入编辑器功能和 Worker。
languages.register({ id: "json", extensions: [".json"], aliases: ["JSON"] });
languages.setTokensProvider("json", createTokenizationSupport(false));
languages.setLanguageConfiguration("json", {
  brackets: [["{", "}"], ["[", "]"]],
});

// 仅注册公开事件接口的补全，不为函数面板引入完整 TypeScript 语言服务和额外 Worker。
languages.registerCompletionItemProvider("javascript", {
  triggerCharacters: ["."],
  provideCompletionItems(model: editor.ITextModel, position: Position): languages.CompletionList {
    const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
    const match = /\b(?:ctx|context)\.(?:(router|components)\.)?\w*$/.exec(line);
    if (match === null) return { suggestions: [] };
    const word = model.getWordUntilPosition(position);
    const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
    const entries = match[1] === "router" ? [
      ["navigate", 'navigate("${1:/details}")', "按页面路径跳转，可传入 { replace: true }"],
      ["navigateTo", 'navigateTo("${1:pageId}")', "按稳定页面 ID 跳转"],
      ["back", "back()", "返回浏览器上一条历史记录"],
      ["currentPath", "currentPath", "读取当前页面路径"],
      ["routes", "routes", "读取项目页面目录"],
    ] : match[1] === "components" ? [
      ["getProps", 'getProps("${1:componentId}")', "读取组件属性"],
      ["setProps", 'setProps("${1:componentId}", { ${2:text}: ${3:"内容"} })', "合并组件属性"],
      ["getLayout", 'getLayout("${1:componentId}")', "读取组件布局"],
      ["setLayout", 'setLayout("${1:componentId}", { ${2:zIndex}: ${3:1} })', "合并组件布局"],
      ["toggleProp", 'toggleProp("${1:componentId}", "${2:property}", ${3:true})', "切换属性与设计值"],
      ["toggleLayout", 'toggleLayout("${1:componentId}", "zIndex", ${2:1})', "切换图层层级"],
      ["invoke", 'invoke("${1:componentId}", "${2:focus}", [])', "调用物料声明的方法"],
    ] : [
      ["router", "router", "页面路由命令"], ["components", "components", "组件命令"],
      ["signal", "signal", "页面离开时取消的 AbortSignal"], ["sourceId", "sourceId", "事件来源组件 ID"],
      ["eventName", "eventName", "当前事件名称"],
    ];
    return { suggestions: entries.flatMap(([label, insertText, detail]) => label === undefined || insertText === undefined ? [] : [{
      label, insertText, detail: detail ?? "", range,
      kind: languages.CompletionItemKind.Method,
      insertTextRules: languages.CompletionItemInsertTextRule.InsertAsSnippet,
    }]) };
  },
});

export { editor };
