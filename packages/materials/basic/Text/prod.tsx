import styled from "@emotion/styled";
import { forwardRef } from "react";
import type { CSSProperties } from "react";

export type TextTag = "span" | "p" | "h1" | "h2" | "h3";
export type TextAlign = "left" | "center" | "right";

export interface TextVisualProps {
  readonly text: string;
  readonly tag: TextTag;
  readonly fontSize: number;
  readonly fontWeight: number;
  readonly color: string;
  readonly textAlign: TextAlign;
}

export interface TextProps extends TextVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

interface TextStyleProps {
  readonly $fontSize: number;
  readonly $fontWeight: number;
  readonly $color: string;
  readonly $textAlign: TextAlign;
}

const TextRoot = styled.span<TextStyleProps>(
  ({ $fontSize, $fontWeight, $color, $textAlign }) => ({
    color: $color,
    display: "block",
    fontSize: $fontSize,
    fontWeight: $fontWeight,
    lineHeight: 1.5,
    margin: 0,
    overflowWrap: "anywhere",
    textAlign: $textAlign,
  }),
);

export const Text = forwardRef<HTMLSpanElement, TextProps>(function Text(
  { text, tag, fontSize, fontWeight, color, textAlign, className, style },
  ref,
) {
  return (
    <TextRoot
      ref={ref}
      $color={color}
      $fontSize={fontSize}
      $fontWeight={fontWeight}
      $textAlign={textAlign}
      as={tag}
      className={className}
      style={style}
    >
      {text}
    </TextRoot>
  );
});

Text.displayName = "Text";
