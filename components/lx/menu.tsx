"use client";

/**
 * Flat menus for the Lexyos shell: a solid white card with one hairline, rows
 * that wash grey on hover. No blur, no shadow (the flat rules).
 */
import { Menu as M } from "@base-ui/react/menu";
import type { ReactNode, ReactElement } from "react";
import { IoCheckmark, IoChevronForward } from "react-icons/io5";
import { cn } from "@/lib/utils";

export function LxMenu({ trigger, children, align = "end", side = "bottom", className, onOpenChange }: {
  trigger: ReactElement;
  children: ReactNode;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <M.Root onOpenChange={onOpenChange ? (o) => onOpenChange(o) : undefined}>
      <M.Trigger render={trigger} />
      <M.Portal>
        <M.Positioner side={side} align={align} sideOffset={6} className="z-[70]">
          <M.Popup
            className={cn(
              "lx min-w-48 max-h-(--available-height) overflow-y-auto rounded-xl border border-lx-border bg-white p-1 outline-none",
              "origin-(--transform-origin) transition-[opacity,scale] duration-150 data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-ending-style:opacity-0",
              className,
            )}
          >
            {children}
          </M.Popup>
        </M.Positioner>
      </M.Portal>
    </M.Root>
  );
}

const row = "flex h-8 cursor-default select-none items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-lx-ink outline-none data-highlighted:bg-lx-pill data-disabled:opacity-40";

export function LxMenuItem({ children, onClick, icon, destructive, disabled }: {
  children: ReactNode; onClick?: () => void; icon?: ReactNode; destructive?: boolean; disabled?: boolean;
}) {
  return (
    <M.Item className={cn(row, destructive && "text-lx-due")} onClick={onClick} disabled={disabled}>
      {icon && <span className={cn("flex size-4 items-center justify-center text-lx-secondary", destructive && "text-lx-due")}>{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
    </M.Item>
  );
}

export function LxMenuCheck({ children, checked, onChange }: { children: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <M.CheckboxItem className={row} checked={checked} onCheckedChange={onChange}>
      <span className="flex size-4 items-center justify-center">
        <M.CheckboxItemIndicator><IoCheckmark className="size-4 text-lx-ink" /></M.CheckboxItemIndicator>
      </span>
      <span className="flex-1 truncate">{children}</span>
    </M.CheckboxItem>
  );
}

export function LxMenuRadio<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: readonly T[] | { value: T; label: string }[]; label?: string;
}) {
  const list = (options as (T | { value: T; label: string })[]).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <M.Group>
      {label && <M.GroupLabel className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-semibold text-lx-muted">{label}</M.GroupLabel>}
      <M.RadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
        {list.map((o) => (
          <M.RadioItem key={o.value} value={o.value} className={row}>
            <span className="flex size-4 items-center justify-center">
              <M.RadioItemIndicator><IoCheckmark className="size-4 text-lx-ink" /></M.RadioItemIndicator>
            </span>
            <span className="flex-1 truncate">{o.label}</span>
          </M.RadioItem>
        ))}
      </M.RadioGroup>
    </M.Group>
  );
}

export function LxMenuSeparator() {
  return <M.Separator className="mx-1 my-1 h-px bg-lx-border" />;
}

export function LxMenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-semibold text-lx-muted">{children}</div>;
}

export function LxSubmenu({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <M.SubmenuRoot>
      <M.SubmenuTrigger className={row}>
        {icon && <span className="flex size-4 items-center justify-center text-lx-secondary">{icon}</span>}
        <span className="flex-1 truncate">{label}</span>
        <IoChevronForward className="size-3.5 text-lx-muted" />
      </M.SubmenuTrigger>
      <M.Portal>
        <M.Positioner side="right" align="start" sideOffset={4} className="z-[71]">
          <M.Popup className="lx min-w-44 max-h-(--available-height) overflow-y-auto rounded-xl border border-lx-border bg-white p-1 outline-none">
            {children}
          </M.Popup>
        </M.Positioner>
      </M.Portal>
    </M.SubmenuRoot>
  );
}
