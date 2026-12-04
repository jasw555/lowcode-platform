import "@ant-design/v5-patch-for-react-19";
import "antd/dist/reset.css";
import "allotment/dist/style.css";
import "./styles/editor.css";
import "./styles/platform.css";

import { App as AntdApp, ConfigProvider } from "antd";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("无法找到应用挂载节点 #root");
}

createRoot(rootElement).render(
  <StrictMode>
    <ConfigProvider
      theme={{
        token: {
          colorBgContainer: "#ffffff",
          colorBgLayout: "#f6f7f8",
          colorBorder: "#ccd1d7",
          colorBorderSecondary: "#dfe2e6",
          colorPrimary: "#235bb7",
          colorText: "#25292f",
          colorTextSecondary: "#525b67",
          fontFamily: '"Segoe UI", "Microsoft YaHei UI", "PingFang SC", Roboto, sans-serif',
          borderRadius: 6,
          controlHeight: 32,
        }
      }}
    >
      <AntdApp>
        <App />
      </AntdApp>
    </ConfigProvider>
  </StrictMode>
);
