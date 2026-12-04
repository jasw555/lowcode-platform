import styled from "@emotion/styled";
import { forwardRef } from "react";
import type { CSSProperties, MouseEventHandler } from "react";

export type ButtonVariant = "solid" | "outline" | "ghost";
export type ButtonSize = "small" | "medium" | "large";

export interface ButtonVisualProps {
  readonly text: string;
  readonly variant: ButtonVariant;
  readonly size: ButtonSize;
  readonly backgroundColor: string;
  readonly textColor: string;
  readonly disabled: boolean;
}

export interface ButtonProps extends ButtonVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onClick?: MouseEventHandler<HTMLButtonElement>;
}

interface ButtonStyleProps {
  readonly $variant: ButtonVariant;
  readonly $size: ButtonSize;
  readonly $backgroundColor: string;
  readonly $textColor: string;
}

const sizeStyles: Readonly<
  Record<ButtonSize, { readonly height: number; readonly padding: string; readonly fontSize: number }>
> = {
  small: { height: 28, padding: "0 12px", fontSize: 13 },
  medium: { height: 36, padding: "0 18px", fontSize: 14 },
  large: { height: 44, padding: "0 24px", fontSize: 16 },
};

const ButtonRoot = styled.button<ButtonStyleProps>(
  ({ $variant, $size, $backgroundColor, $textColor }) => {
    const dimensions = sizeStyles[$size];
    const isSolid = $variant === "solid";
    const isOutline = $variant === "outline";

    return {
      alignItems: "center",
      appearance: "none",
      backgroundColor: isSolid ? $backgroundColor : "transparent",
      border: isOutline ? `1px solid ${$backgroundColor}` : "1px solid transparent",
      borderRadius: 6,
      color: isSolid ? $textColor : $backgroundColor,
      cursor: "pointer",
      display: "inline-flex",
      fontFamily: "inherit",
      fontSize: dimensions.fontSize,
      fontWeight: 500,
      height: dimensions.height,
      justifyContent: "center",
      lineHeight: 1,
      overflow: "hidden",
      padding: dimensions.padding,
      textOverflow: "ellipsis",
      transition: "filter 160ms ease, opacity 160ms ease",
      userSelect: "none",
      whiteSpace: "nowrap",
      width: "100%",
      "&:hover:not(:disabled)": {
        filter: "brightness(0.94)",
      },
      "&:active:not(:disabled)": {
        filter: "brightness(0.88)",
      },
      "&:disabled": {
        cursor: "not-allowed",
        opacity: 0.45,
      },
    };
  },
);

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    text,
    variant,
    size,
    backgroundColor,
    textColor,
    disabled,
    className,
    style,
    onClick,
  },
  ref,
) {
  return (
    <ButtonRoot
      ref={ref}
      $backgroundColor={backgroundColor}
      $size={size}
      $textColor={textColor}
      $variant={variant}
      className={className}
      disabled={disabled}
      style={style}
      type="button"
      onClick={onClick}
    >
      {text}
    </ButtonRoot>
  );
});

Button.displayName = "Button";
