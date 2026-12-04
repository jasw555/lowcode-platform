import { AutoComplete, Input } from "antd";
import { useState, type ReactElement } from "react";
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from "../utils/canvasViewport";

export interface CanvasZoomControlProps {
  readonly zoom: number;
  readonly onChange: (zoom: number) => void;
}

const options = [10, 25, 50, 75, 100, 125, 150, 200].map((percent: number): { readonly value: string } => ({
  value: `${percent}%`,
}));

/** 输入保留为草稿，回车或失焦时提交，避免逐字输入触发画布跳动。 */
export function CanvasZoomControl({ zoom, onChange }: CanvasZoomControlProps): ReactElement {
  const [draft, setDraft] = useState<{ readonly zoom: number; readonly text: string } | null>(null);
  const value = draft?.zoom === zoom ? draft.text : `${Math.round(zoom * 10000) / 100}%`;

  const commit = (text: string): void => {
    const trimmed = text.trim();
    if (/^\d+(?:\.\d+)?\s*%?$/.test(trimmed)) {
      const percent = Number(trimmed.replace(/\s*%$/, ""));
      if (Number.isFinite(percent)) {
        onChange(Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, percent / 100)));
      }
    }
    setDraft(null);
  };

  return (
    <AutoComplete
      aria-label="画布缩放"
      style={{ width: 100 }}
      value={value}
      options={options}
      defaultActiveFirstOption={false}
      popupMatchSelectWidth={false}
      onChange={(text: string): void => setDraft({ zoom, text })}
      onSelect={(text: string): void => commit(text)}
    >
      <Input
        aria-label="画布缩放"
        inputMode="decimal"
        title="输入缩放百分比（1%–200%），回车或失焦应用"
        onBlur={(event): void => commit(event.currentTarget.value)}
        onPressEnter={(event): void => commit(event.currentTarget.value)}
        onKeyDownCapture={(event): void => {
          // 预设列表默认会拦截 Tab；保留原生焦点切换，让失焦统一提交输入。
          if (event.key === "Tab") event.stopPropagation();
        }}
        onKeyDown={(event): void => {
          if (event.key === "Escape") setDraft(null);
        }}
      />
    </AutoComplete>
  );
}
