import styled from "@emotion/styled";
import { forwardRef } from "react";
import type { CSSProperties, ReactNode } from "react";

export type ContainerDirection = "row" | "column";
export type ContainerBackgroundSize = "cover" | "contain" | "stretch" | "auto";
export type ContainerAlignItems = "stretch" | "flex-start" | "center" | "flex-end";
export type ContainerJustifyContent =
  | "flex-start"
  | "center"
  | "flex-end"
  | "space-between"
  | "space-around";

export interface ContainerVisualProps {
  readonly direction: ContainerDirection;
  readonly gap: number;
  readonly padding: number;
  readonly backgroundColor: string;
  readonly backgroundImage: string;
  readonly backgroundSize: ContainerBackgroundSize;
  readonly minHeight: number;
  readonly alignItems: ContainerAlignItems;
  readonly justifyContent: ContainerJustifyContent;
}

export interface ContainerProps extends ContainerVisualProps {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
}

interface ContainerStyleProps {
  readonly $direction: ContainerDirection;
  readonly $gap: number;
  readonly $padding: number;
  readonly $backgroundColor: string;
  readonly $backgroundImage: string;
  readonly $backgroundSize: ContainerBackgroundSize;
  readonly $minHeight: number;
  readonly $alignItems: ContainerAlignItems;
  readonly $justifyContent: ContainerJustifyContent;
}

const ContainerRoot = styled.div<ContainerStyleProps>(
  ({
    $direction,
    $gap,
    $padding,
    $backgroundColor,
    $backgroundImage,
    $backgroundSize,
    $minHeight,
    $alignItems,
    $justifyContent,
  }) => ({
    alignItems: $alignItems,
    backgroundColor: $backgroundColor,
    backgroundImage:
      $backgroundImage.trim().length === 0
        ? "none"
        : `url(${JSON.stringify($backgroundImage)})`,
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundSize: $backgroundSize === "stretch" ? "100% 100%" : $backgroundSize,
    boxSizing: "border-box",
    display: "flex",
    flexDirection: $direction,
    gap: $gap,
    justifyContent: $justifyContent,
    height: "100%",
    isolation: "isolate",
    minHeight: $minHeight,
    minWidth: 0,
    overflow: "hidden",
    padding: $padding,
    position: "relative",
    width: "100%",
  }),
);

/** isolation 将子节点的 z-index 限制在容器内。 */
export const Container = forwardRef<HTMLDivElement, ContainerProps>(function Container(
  {
    direction,
    gap,
    padding,
    backgroundColor,
    backgroundImage = "",
    backgroundSize = "cover",
    minHeight,
    alignItems,
    justifyContent,
    children,
    className,
    style,
  },
  ref,
) {
  return (
    <ContainerRoot
      ref={ref}
      $alignItems={alignItems}
      $backgroundColor={backgroundColor}
      $backgroundImage={backgroundImage}
      $backgroundSize={backgroundSize}
      $direction={direction}
      $gap={gap}
      $justifyContent={justifyContent}
      $minHeight={minHeight}
      $padding={padding}
      className={className}
      style={style}
    >
      {children}
    </ContainerRoot>
  );
});

Container.displayName = "Container";
