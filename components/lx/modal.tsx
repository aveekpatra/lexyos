"use client";

/**
 * The modal kit, the web twin of the Mac's Design/Modal.swift: a flat card
 * centred over a flat dim layer, a header with a tinted icon tile, grey
 * fields, colour swatches ringed in their own colour, an icon grid, and
 * capsule buttons (accent for the action, grey for Cancel).
 */
import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { IoSearch } from "react-icons/io5";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { PROJECT_ICONS, searchProjectIcons, projectIcon, DEFAULT_PROJECT_ICON } from "@/lib/ui/project-icons";
import { chipFill } from "@/components/lx/ui";
import type { Project } from "@/lib/lx/data";

export const PALETTE = [
  "#ef4444", "#f43f5e", "#ec4899", "#d946ef", "#a855f7",
  "#8b5cf6", "#6366f1", "#3b82f6", "#0ea5e9", "#06b6d4",
  "#14b8a6", "#10b981", "#22c55e", "#84cc16", "#eab308",
  "#f59e0b", "#f97316", "#78716c", "#64748b", "#71717a",
];

export function Modal({ open, onClose, width = 480, children }: { open: boolean; onClose: () => void; width?: number; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="lx fixed inset-0 z-[80] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/[0.28] animate-in fade-in duration-150" onClick={onClose} />
      <div className="relative rounded-2xl bg-lx-canvas p-6 animate-in fade-in zoom-in-[0.97] duration-150" style={{ width }}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ModalHeader({ title, subtitle, icon, tint }: { title: string; subtitle?: string; icon: ReactNode; tint: string }) {
  return (
    <div className="mb-5 flex items-center gap-3.5">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5" style={{ background: chipFill(tint), color: tint }}>{icon}</div>
      <div className="min-w-0">
        <div className="text-[19px] font-bold text-lx-ink">{title}</div>
        {subtitle && <div className="text-[13.5px] text-lx-muted">{subtitle}</div>}
      </div>
    </div>
  );
}

export function ModalField({ value, onChange, placeholder, large, autoFocus, onSubmit }: {
  value: string; onChange: (v: string) => void; placeholder: string; large?: boolean; autoFocus?: boolean; onSubmit?: () => void;
}) {
  return (
    <input
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") onSubmit?.(); }}
      placeholder={placeholder}
      className={cn(
        "w-full rounded-[10px] bg-lx-card px-3 text-lx-ink outline-none placeholder:text-lx-muted",
        large ? "h-10 text-[15px] font-semibold" : "h-9 text-[13.5px] font-medium",
      )}
    />
  );
}

export function ModalLabel({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-[13px] font-semibold text-lx-muted">{children}</div>;
}

export function PrimaryButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "h-8 rounded-full px-4 text-[13.5px] font-semibold outline-none transition-colors",
        "bg-lx-accent text-white hover:bg-lx-accent-press disabled:bg-lx-pill disabled:text-lx-muted",
        className,
      )}
      {...props}
    />
  );
}

export function SecondaryButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn("h-8 rounded-full bg-lx-pill px-3.5 text-[13.5px] font-medium text-lx-ink outline-none transition-colors hover:bg-lx-wash", className)}
      {...props}
    />
  );
}

export function ColorSwatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="grid grid-cols-10 gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          onClick={() => onChange(c)}
          className="flex size-[26px] items-center justify-center rounded-full outline-none"
          style={{ boxShadow: value === c ? `0 0 0 2px var(--color-lx-canvas), 0 0 0 3.5px ${c}` : undefined }}
        >
          <span className="size-5 rounded-full" style={{ background: c }} />
        </button>
      ))}
    </div>
  );
}

export function IconGrid({ value, onChange, color, rows = 4 }: { value: string; onChange: (v: string) => void; color: string; rows?: number }) {
  const [query, setQuery] = useState("");
  const current = projectIcon(value).name;
  const list = query ? searchProjectIcons(query) : PROJECT_ICONS;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <ModalLabel>Icon</ModalLabel>
        <label className="flex h-7 items-center gap-1.5 rounded-full bg-lx-pill px-3">
          <IoSearch className="size-3 text-lx-secondary" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search icons"
            className="w-28 bg-transparent text-[12.5px] text-lx-ink outline-none placeholder:text-lx-secondary" />
        </label>
      </div>
      <div className="lx-noscroll grid grid-cols-10 gap-1.5 overflow-y-auto" style={{ maxHeight: rows * 34 + (rows - 1) * 6 }}>
        {list.map(({ name, label, Icon }) => {
          const picked = current === name;
          return (
            <button key={name} type="button" title={label} onClick={() => onChange(name)}
              className="flex h-[34px] items-center justify-center rounded-[9px] outline-none transition-colors"
              style={{ background: picked ? chipFill(color) : "var(--color-lx-card)", color: picked ? color : "var(--color-lx-secondary)" }}>
              <Icon className="size-[15px]" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** New project, or editing one: the same screen. */
export function ProjectModal({ open, onClose, project }: { open: boolean; onClose: () => void; project?: Project | null }) {
  return (
    <Modal open={open} onClose={onClose}>
      {open && <ProjectForm key={project?._id ?? "new"} onClose={onClose} project={project} />}
    </Modal>
  );
}

function ProjectForm({ onClose, project }: { onClose: () => void; project?: Project | null }) {
  const create = useMutation(api.projects.create);
  const update = useMutation(api.projects.update);
  const router = useRouter();
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [color, setColor] = useState(project?.color ?? PALETTE[6]);
  const [icon, setIcon] = useState(project?.icon ?? DEFAULT_PROJECT_ICON);
  const [saving, setSaving] = useState(false);
  const Glyph = projectIcon(icon).Icon;

  const save = async () => {
    const n = name.trim();
    if (!n || saving) return;
    setSaving(true);
    try {
      if (project) {
        await update({ id: project._id, name: n, description: description.trim() || undefined, color, icon } as never);
      } else {
        const id = (await create({ name: n, description: description.trim() || undefined, color, icon } as never)) as Id<"projects">;
        router.push(`/project/${id}`);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalHeader title={project ? "Edit project" : "New project"} subtitle={project ? undefined : "Group related tasks in one place."} icon={<Glyph />} tint={color} />
      <div className="space-y-2.5">
        <ModalField value={name} onChange={setName} placeholder="Project name" large autoFocus onSubmit={save} />
        <ModalField value={description} onChange={setDescription} placeholder="Description (optional)" onSubmit={save} />
      </div>
      <div className="mt-5"><ModalLabel>Colour</ModalLabel><ColorSwatches value={color} onChange={setColor} /></div>
      <div className="mt-5"><IconGrid value={icon} onChange={setIcon} color={color} /></div>
      <div className="mt-6 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton onClick={save} disabled={!name.trim() || saving}>{project ? "Save changes" : "Create project"}</PrimaryButton>
      </div>
    </>
  );
}

/** A flat confirmation: what happens, then Cancel and the action. */
export function ConfirmModal({ open, onClose, title, message, action, onConfirm }: {
  open: boolean; onClose: () => void; title: string; message: string; action: string; onConfirm: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} width={380}>
      <div className="text-[17px] font-bold text-lx-ink">{title}</div>
      <div className="mt-1.5 text-[13.5px] leading-relaxed text-lx-secondary">{message}</div>
      <div className="mt-6 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
        <button type="button" disabled={busy}
          onClick={async () => { setBusy(true); try { await onConfirm(); onClose(); } finally { setBusy(false); } }}
          className="h-8 rounded-full bg-lx-due px-4 text-[13.5px] font-semibold text-white outline-none disabled:opacity-60">
          {action}
        </button>
      </div>
    </Modal>
  );
}
