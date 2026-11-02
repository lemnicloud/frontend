import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <span data-slot="textarea" className={cn("flex w-full min-w-0 px-2.5 py-2 text-base md:text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50", className)}>
      <textarea
        className="field-sizing-content min-h-16 w-full min-w-0 resize-y bg-transparent text-inherit outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        {...props}
      />
    </span>
  )
}

export { Textarea }
