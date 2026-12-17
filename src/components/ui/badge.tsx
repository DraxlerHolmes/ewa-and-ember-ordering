import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#1f5135] text-[#fff6e9]",
        accent: "border-transparent bg-[#e8732a] text-white",
        outline: "border-[#1f5135]/30 text-[#1f5135] bg-transparent",
        muted: "border-[#e2d1b7] bg-[#f5e9d6] text-[#16241c]",
        soldOut: "border-red-800/30 bg-red-950/10 text-red-900",
        paid: "border-[#1f5135]/30 bg-[#1f5135]/12 text-[#1f5135]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
