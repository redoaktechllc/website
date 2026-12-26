import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"
import { X } from "lucide-react"
import { cn } from "cn"

// shadcn-style Sheet on Base UI's Dialog (base-nova). Slides up from the bottom; focus is trapped and returned.
const Sheet = SheetPrimitive.Root
const SheetTrigger = SheetPrimitive.Trigger

function SheetContent({ className, children, ...props }: SheetPrimitive.Popup.Props) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Backdrop className="fixed inset-0 z-50 bg-char/60 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none" />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-[13px] bg-paper px-5 pt-[21px] pb-[max(34px,env(safe-area-inset-bottom))] text-ink outline-none transition-transform duration-300 ease-[var(--ease-out)] data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full motion-reduce:transition-none",
          className
        )}
        {...props}
      >
        {children}
        <SheetPrimitive.Close
          aria-label="Close"
          className="absolute top-[13px] right-[13px] inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-ink-70 transition-colors duration-200 hover:bg-sand hover:text-ink"
        >
          <X aria-hidden="true" className="size-5" />
        </SheetPrimitive.Close>
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  )
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return <SheetPrimitive.Title data-slot="sheet-title" className={cn("font-heading text-[1.5rem] font-extrabold", className)} {...props} />
}

export { Sheet, SheetTrigger, SheetContent, SheetTitle }
