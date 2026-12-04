/**
 * 使用浏览器原生 Blob 下载，避免第三方 CommonJS/ESM 互操作影响 DSL 与 ZIP 导出。
 * 点击后延迟回收 Object URL，给浏览器下载管理器读取 Blob 的时间；即使点击抛错也回收。
 * 文件名仅清理平台不允许的字符，不改变传入 Blob 的内容或 MIME 类型。
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\p{Cc}/gu, "_")
    .replace(/[. ]+$/g, "") || "download";
  link.hidden = true;

  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    // 浏览器异步读取下载内容，延后回收地址以兼容 Firefox 和 Safari。
    window.setTimeout((): void => URL.revokeObjectURL(url), 40_000);
  }
}
