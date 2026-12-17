import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[84px] w-full rounded-md border border-[#e2d1b7] bg-[#fffdf8] px-3 py-2 text-sm text-[#16241c] placeholder:text-[#4c5d52]/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e8732a] focus-visible:border-[#e8732a] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
