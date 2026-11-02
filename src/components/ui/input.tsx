import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <span
      data-slot="input"
      className={cn(
        "inline-flex h-8 w-full min-w-0 items-center px-2.5 text-base md:text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        className,
      )}
    >
      <input
        type={type}
        className="w-full min-w-0 bg-transparent text-inherit outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        {...props}
      />
    </span>
  )
}

export { Input }
