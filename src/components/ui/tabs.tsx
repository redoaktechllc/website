import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cn } from "cn"

// shadcn-style Tabs on Base UI (base-nova). Segmented look; selected tab is a raised white chip.
function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-4", className)} {...props} />
}

function TabsList({ className, ...props }: TabsPrimitive.List.Props) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("inline-flex w-full items-center gap-1 rounded-lg bg-sand p-1", className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium whitespace-nowrap text-ink-70 transition-[color,background-color,box-shadow] duration-200 outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:bg-white aria-selected:text-ink aria-selected:shadow-[0_1px_2px_rgba(23,22,26,0.08)]",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return <TabsPrimitive.Panel data-slot="tabs-content" className={cn("outline-none", className)} {...props} />
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
