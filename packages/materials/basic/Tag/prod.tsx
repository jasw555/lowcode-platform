import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";

export interface TagVisualProps {
  readonly text: string;
  readonly textColor: string;
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly borderRadius: number;
  readonly fontSize: number;
}

export interface TagProps extends TagVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

export const Tag = forwardRef<HTMLSpanElement, TagProps>(function Tag(
  { text, textColor, backgroundColor, borderColor, borderRadius, fontSize, className, style }: TagProps,
  ref: ForwardedRef<HTMLSpanElement>,
): ReactElement {
  return (
    <span ref={ref} className={className} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      boxSizing: "border-box", width: "100%", height: "100%", padding: "3px 10px",
      color: textColor, backgroundColor, border: `1px solid ${borderColor}`,
      borderRadius, fontSize, lineHeight: 1.4, overflowWrap: "anywhere", ...style,
    }}>{text}</span>
  );
});

Tag.displayName = "Tag";
