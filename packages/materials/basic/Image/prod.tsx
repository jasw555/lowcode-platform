import styled from "@emotion/styled";
import { forwardRef } from "react";
import type { CSSProperties } from "react";

export type ImageObjectFit = "cover" | "contain" | "fill" | "none" | "scale-down";

export interface ImageVisualProps {
  readonly src: string;
  readonly alt: string;
  readonly objectFit: ImageObjectFit;
  readonly borderRadius: number;
}

export interface ImageProps extends ImageVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

interface ImageStyleProps {
  readonly $borderRadius: number;
  readonly $objectFit: ImageObjectFit;
}

const ImageRoot = styled.img<ImageStyleProps>(
  ({ $borderRadius, $objectFit }) => ({
    backgroundColor: "#F5F5F5",
    borderRadius: $borderRadius,
    display: "block",
    height: "100%",
    maxWidth: "100%",
    objectFit: $objectFit,
    overflow: "hidden",
    width: "100%",
  }),
);

/** 空地址省略 src，避免浏览器回请求当前文档。 */
export const Image = forwardRef<HTMLImageElement, ImageProps>(function Image(
  { src, alt, objectFit, borderRadius, className, style },
  ref,
) {
  return (
    <ImageRoot
      ref={ref}
      $borderRadius={borderRadius}
      $objectFit={objectFit}
      alt={alt}
      className={className}
      draggable={false}
      src={src || undefined}
      style={style}
    />
  );
});

Image.displayName = "Image";
