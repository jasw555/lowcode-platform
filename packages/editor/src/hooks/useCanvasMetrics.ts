/**
 * 测量 iframe 原点与工作区可用尺寸，为标尺、居中和适应窗口提供屏幕坐标。
 * ResizeObserver 无法感知 transform 位移，因此还需在渲染提交和滚动之后安排测量。
 */
import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";

export interface CanvasMetrics {
  readonly originX: number;
  readonly originY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly stageWidth: number;
  readonly stageHeight: number;
}

export interface CanvasMetricsOptions {
  readonly workspaceRef: RefObject<HTMLDivElement | null>;
  readonly stageRef: RefObject<HTMLDivElement | null>;
  readonly iframeRef: RefObject<HTMLIFrameElement | null>;
}

/** 合并高频滚动/尺寸通知，并在卸载时取消尚未执行的测量帧，避免读取过期 iframe。 */
export function useCanvasMetrics({ workspaceRef, stageRef, iframeRef }: CanvasMetricsOptions): CanvasMetrics {
  const [metrics, setMetrics] = useState<CanvasMetrics>({ originX: 0, originY: 0, viewportWidth: 0, viewportHeight: 0, stageWidth: 0, stageHeight: 0 });

  const measure = useCallback((): void => {
    const workspace = workspaceRef.current;
    const stage = stageRef.current;
    const iframe = iframeRef.current;
    if (workspace === null || stage === null || iframe === null) return;
    const outer = workspace.getBoundingClientRect();
    const frame = iframe.getBoundingClientRect();
    const next: CanvasMetrics = {
      originX: frame.left - outer.left,
      originY: frame.top - outer.top,
      viewportWidth: workspace.clientWidth,
      viewportHeight: workspace.clientHeight,
      stageWidth: stage.clientWidth,
      stageHeight: stage.clientHeight,
    };
    // 坐标未变化时复用旧引用，避免标尺测量导致额外布局循环。
    setMetrics((previous) => (
      previous.originX === next.originX && previous.originY === next.originY &&
      previous.viewportWidth === next.viewportWidth && previous.viewportHeight === next.viewportHeight &&
      previous.stageWidth === next.stageWidth && previous.stageHeight === next.stageHeight
    ) ? previous : next);
  }, [workspaceRef, stageRef, iframeRef]);

  // 平移、缩放和居中都改变屏幕坐标；尺寸观察器本身不会通知 transform 变化。
  useLayoutEffect(() => {
    const animationFrame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(animationFrame);
  });

  useEffect(() => {
    const workspace = workspaceRef.current;
    const stage = stageRef.current;
    const iframe = iframeRef.current;
    if (workspace === null || stage === null || iframe === null) return;
    let animationFrame = 0;
    const onFrame = (): void => {
      animationFrame = 0;
      measure();
    };
    const schedule = (): void => {
      if (animationFrame === 0) animationFrame = requestAnimationFrame(onFrame);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(workspace);
    observer.observe(stage);
    observer.observe(iframe);
    stage.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      observer.disconnect();
      stage.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(animationFrame);
    };
  }, [workspaceRef, stageRef, iframeRef, measure]);

  return metrics;
}
