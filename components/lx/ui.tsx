"use client";

/**
 * The Lexyos design kit, the web twin of the Mac's Design/Shell.swift:
 * circular task markers, pastel tags, grey pill buttons, page headers,
 * floating pills and the progressive blur. Flat and opaque throughout.
 */
import { useState, type ReactNode, type CSSProperties, forwardRef, type ButtonHTMLAttributes } from "react";
import { IoCheckmark } from "react-icons/io5";
import { cn } from "@/lib/utils";
import { PRIORITY_RING, useLxActions, type Task, type Project, type Priority } from "@/lib/lx/data";
import { ProjectGlyph } from "@/components/ui/project-glyph";

/* ─── markers ─── */

export type MarkerState = "open" | "inProgress" | "done" | "repeat";

export function TaskMarker({ state, color, size = 19, hovered = false }: {
  state: MarkerState; color: string; size?: number; hovered?: boolean;
}) {
  if (state === "done") {
    return (
      <span className="flex shrink-0 items-center justify-center rounded-full bg-lx-ink text-white" style={{ width: size, height: size }}>
        <IoCheckmark style={{ width: size * 0.62, height: size * 0.62 }} />
      </span>
    );
  }
  if (state === "repeat") {
    return (
      <span className="shrink-0 rounded-full" style={{ width: size, height: size, border: `1.6px dashed ${color}`, opacity: 0.75 }} />
    );
  }
  return (
    <span className="relative flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, border: `1.6px solid ${color}` }}>
      {state === "inProgress" && (
        <span className="absolute rounded-full" style={{ inset: 3, background: `conic-gradient(${color} 0 50%, transparent 50% 100%)` }} />
      )}
      {hovered && state === "open" && <IoCheckmark style={{ width: size * 0.56, height: size * 0.56, color }} />}
    </span>
  );
}

export const ringOf = (task: Pick<Task, "priority">) => PRIORITY_RING[(task.priority ?? "p4") as Priority] ?? PRIORITY_RING.p4;

/** The clickable circle: completes or reopens the task. */
export function CompletionCircle({ task, size = 19, className }: { task: Task; size?: number; className?: string }) {
  const { toggleComplete } = useLxActions();
  const [hovered, setHovered] = useState(false);
  const state: MarkerState = task.status === "done" ? "done" : task.status === "in_progress" ? "inProgress" : "open";
  return (
    <button
      type="button"
      aria-label={task.status === "done" ? "Reopen" : "Complete"}
      title={task.status === "done" ? "Reopen" : "Complete"}
      className={cn("flex shrink-0 items-center justify-center rounded-full outline-none transition-transform active:scale-90", className)}
      style={{ width: size + 3, height: size + 3 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={(e) => { e.stopPropagation(); void toggleComplete(task); }}
    >
      <TaskMarker state={state} color={ringOf(task)} size={size} hovered={hovered} />
    </button>
  );
}

/* ─── tags ─── */

const PAGE = "#FEFCFB";
export const chipFill = (c: string) => `color-mix(in srgb, ${c} 17%, ${PAGE})`;
export const chipText = (c: string) => `color-mix(in srgb, ${c} 42%, #000)`;
export const TAG_GREY = "#8A8A8C";

export function Tag({ text, icon, tint = TAG_GREY, size = "small", className, style }: {
  text: ReactNode; icon?: ReactNode; tint?: string; size?: "small" | "regular"; className?: string; style?: CSSProperties;
}) {
  const regular = size === "regular";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap font-semibold",
        regular ? "h-[26px] gap-1.5 rounded-[8px] px-2.5 text-[13px]" : "h-[19px] gap-1 rounded-[6px] px-1.5 text-[11.5px]",
        className,
      )}
      style={{ background: chipFill(tint), color: chipText(tint), ...style }}
    >
      {icon && <span className={cn("flex items-center", regular ? "[&_svg]:size-3.5" : "[&_svg]:size-3")}>{icon}</span>}
      {text}
    </span>
  );
}

export function ProjectChip({ project, size = "small" }: { project: Project; size?: "small" | "regular" }) {
  return (
    <Tag
      size={size}
      tint={project.color || "#8b5cf6"}
      text={project.name}
      icon={<ProjectGlyph icon={project.icon} className={size === "regular" ? "size-3.5" : "size-3"} />}
    />
  );
}

/* ─── buttons ─── */

export const PillButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { icon?: ReactNode; chevron?: boolean }>(
  function PillButton({ icon, chevron, children, className, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-lx-pill px-3 text-[13px] font-medium text-lx-secondary outline-none",
          "transition-colors hover:bg-lx-wash active:scale-[0.97]",
          className,
        )}
        {...props}
      >
        {icon && <span className="flex items-center [&_svg]:size-3.5">{icon}</span>}
        {children}
        {chevron && <svg viewBox="0 0 10 10" className="size-2.5 text-lx-muted" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 3.5l3 3 3-3" /></svg>}
      </button>
    );
  },
);

export const RoundIconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { size?: number; filled?: boolean; label: string }>(
  function RoundIconButton({ size = 28, filled = true, label, children, className, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        title={label}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full text-lx-secondary outline-none transition-colors active:scale-95 disabled:opacity-40",
          filled ? "bg-lx-pill hover:bg-lx-wash" : "hover:bg-lx-pill",
          "[&_svg]:size-[13px]",
          className,
        )}
        style={{ width: size, height: size }}
        {...props}
      >
        {children}
      </button>
    );
  },
);

export function IconSegments<T extends string>({ options, value, onChange }: {
  options: { value: T; icon: ReactNode; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-0.5 rounded-full bg-lx-pill p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex h-6 w-8 items-center justify-center rounded-full outline-none transition-colors [&_svg]:size-[13px]",
            value === o.value ? "bg-lx-ink text-white" : "text-lx-secondary hover:text-lx-ink",
          )}
        >
          {o.icon}
        </button>
      ))}
    </div>
  );
}

/* ─── page pieces ─── */

export function PageHeader({ title, subtitle, titleTint, leading, children }: {
  title: ReactNode; subtitle?: ReactNode; titleTint?: string; leading?: ReactNode; children?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-[26px] pb-3.5 pt-[22px]">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          {leading}
          <h1 className="truncate text-[32px] font-bold leading-tight tracking-[-0.01em]" style={{ color: titleTint ?? "var(--color-lx-ink)" }}>{title}</h1>
        </div>
        {subtitle && <div className="mt-0.5 text-[14px] text-lx-muted">{subtitle}</div>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2 pt-1.5">{children}</div>}
    </div>
  );
}

export function SectionLabel({ children, tint }: { children: ReactNode; tint?: string }) {
  return <div className="px-2 pb-0.5 pt-3.5 text-[13px] font-medium" style={{ color: tint ?? "var(--color-lx-muted)" }}>{children}</div>;
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex h-full min-h-60 flex-col items-center justify-center gap-1.5 text-center">
      <div className="text-[16px] font-semibold text-lx-ink">{title}</div>
      {subtitle && <div className="text-[13px] text-lx-muted">{subtitle}</div>}
    </div>
  );
}

export function DayProgressRing({ done, total, size = 15 }: { done: number; total: number; size?: number }) {
  const r = (size - 2) / 2;
  const c = 2 * Math.PI * r;
  const f = total === 0 ? 0 : done / total;
  return (
    <svg width={size} height={size} className="shrink-0 -rotate-90" aria-label={total === 0 ? "Nothing planned" : `${done} of ${total} done`}>
      <title>{total === 0 ? "Nothing planned" : `${done} of ${total} done`}</title>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-lx-border)" strokeWidth="2" />
      {f > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-lx-accent)" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />}
    </svg>
  );
}

/* ─── floating controls ─── */

/** One flat grey pill holding a few icon buttons, the header buttons' colour. */
export function FloatingPill({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex items-center rounded-full bg-lx-pill p-[3px]", className)}>{children}</div>;
}

export const PillIcon = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: number }>(
  function PillIcon({ label, size = 28, children, className, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        title={label}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full text-lx-secondary outline-none transition-colors hover:bg-lx-border hover:text-lx-ink active:scale-95 [&_svg]:size-[13px]",
          className,
        )}
        style={{ width: size, height: size }}
        {...props}
      >
        {children}
      </button>
    );
  },
);

/** Strongest at the top edge and fading out: content passing under floating controls softens. */
export function ProgressiveBlur({ height = 50, className }: { height?: number; className?: string }) {
  const layers = [
    { blur: 1, stop: 100 },
    { blur: 3, stop: 70 },
    { blur: 8, stop: 40 },
  ];
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 top-0 z-10", className)} style={{ height }}>
      {layers.map((l) => (
        <div
          key={l.blur}
          className="absolute inset-0"
          style={{
            backdropFilter: `blur(${l.blur}px)`,
            WebkitBackdropFilter: `blur(${l.blur}px)`,
            maskImage: `linear-gradient(to bottom, black 0%, transparent ${l.stop}%)`,
            WebkitMaskImage: `linear-gradient(to bottom, black 0%, transparent ${l.stop}%)`,
          }}
        />
      ))}
      <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(254,252,251,0.85), rgba(254,252,251,0))" }} />
    </div>
  );
}
