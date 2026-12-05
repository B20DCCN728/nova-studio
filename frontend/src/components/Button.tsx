import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "../lib/cn";

const button = cva(
  "inline-flex cursor-pointer items-center gap-2 px-3 py-1 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-on-accent [clip-path:polygon(6px_0,100%_0,100%_calc(100%-6px),calc(100%-6px)_100%,0_100%,0_6px)] hover:brightness-110",
        outline: "border border-line bg-surface-2 text-fg hover:border-accent",
        ghost: "text-muted hover:text-fg",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof button> & { asChild?: boolean };

export function Button({ asChild, variant, className, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      {...(asChild ? {} : { type: "button" })}
      {...props}
      className={cn(button({ variant }), className)}
    />
  );
}
