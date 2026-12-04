import type { PageSchema } from "@low-code/core";
import {
  buttonDefaultProps,
  containerDefaultProps,
  textDefaultProps,
} from "@low-code/materials";

export function createNestedPage(): PageSchema {
  return {
    schemaVersion: 1,
    id: "page-roundtrip",
    title: "适配器往返测试",
    canvas: { width: 1200, height: 900 },
    components: [
      {
        id: "container-1",
        componentName: "Container",
        layout: {
          mode: "absolute",
          x: 40,
          y: 30,
          zIndex: 0,
          width: 480,
          height: 360,
        },
        props: {
          ...containerDefaultProps,
          gap: 24,
          backgroundColor: "#F5F7FA",
        },
        children: [
          {
            id: "text-1",
            componentName: "Text",
            layout: {
              mode: "absolute",
              x: 20,
              y: 24,
              zIndex: 0,
              width: 240,
            },
            props: {
              ...textDefaultProps,
              text: "嵌套标题",
              tag: "h2",
            },
            children: [],
          },
          {
            id: "button-1",
            componentName: "Button",
            layout: {
              mode: "absolute",
              x: 20,
              y: 100,
              zIndex: 0,
              width: 120,
            },
            props: {
              ...buttonDefaultProps,
              text: "确认",
            },
            events: {
              click: {
                kind: "action",
                action: "alert",
                args: { message: "已确认" },
              },
            },
            children: [],
          },
        ],
      },
    ],
  };
}

export function createExportPage(): PageSchema {
  return {
    schemaVersion: 1,
    id: "page-export-12345678",
    title: "Golden 导出 页面",
    canvas: { width: 1280, height: 720 },
    components: [
      {
        id: "text-special",
        componentName: "Text",
        layout: {
          mode: "absolute",
          x: 32,
          y: 24,
          zIndex: 0,
          width: 280,
        },
        props: {
          ...textDefaultProps,
          text: "他说：\"<确定>\" & 下一行\\n",
          color: "#123456",
        },
        children: [],
      },
      {
        id: "button-alert",
        componentName: "Button",
        layout: {
          mode: "absolute",
          x: 32,
          y: 100,
          zIndex: 0,
          width: 120,
        },
        props: {
          ...buttonDefaultProps,
          text: "弹窗",
        },
        events: {
          click: {
            kind: "action",
            action: "alert",
            args: { message: "你好，\"Codex\" <&>" },
          },
        },
        children: [],
      },
      {
        id: "button-custom",
        componentName: "Button",
        layout: {
          mode: "absolute",
          x: 180,
          y: 100,
          zIndex: 0,
          width: 160,
        },
        props: {
          ...buttonDefaultProps,
          text: "自定义事件",
          variant: "outline",
        },
        events: {
          click: {
            kind: "customCode",
            source: "function () { window.alert('custom code'); }",
          },
        },
        children: [],
      },
    ],
  };
}
