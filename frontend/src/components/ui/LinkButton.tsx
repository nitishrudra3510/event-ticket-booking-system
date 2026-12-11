import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { getButtonClassName, type ButtonVariant } from "./Button";

interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant;
  icon?: ReactNode;
  className?: string;
}

export function LinkButton({
  variant = "primary",
  icon,
  className = "",
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link
      className={getButtonClassName(variant, className)}
      {...props}
    >
      {icon}
      {children}
    </Link>
  );
}
