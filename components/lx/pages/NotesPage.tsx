"use client";

/**
 * Notes (Notes/NotesViews.swift): notebooks as tabs under the title, their
 * notes as cards; a note opens as a full page with a breadcrumb back to its
 * notebook. Search looks through every notebook.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { IoAdd, IoChevronForward, IoCloseCircle, IoCreateOutline, IoEllipsisHorizontal, IoPencil, IoSearch, IoTrashOutline, IoReorderFourOutline } from "react-icons/io5";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { PageHeader, RoundIconButton, Tag, EmptyState, PillButton } from "@/components/lx/ui";
import { LxMenu, LxMenuItem, LxMenuSeparator } from "@/components/lx/menu";
import { Modal, ModalHeader, ModalField, ModalLabel, ColorSwatches, IconGrid, PrimaryButton, SecondaryButton, ConfirmModal, PALETTE } from "@/components/lx/modal";
import { ProjectGlyph } from "@/components/ui/project-glyph";
import { projectIcon } from "@/lib/ui/project-icons";
import { NotePage, type Notebook, type NoteSummary } from "@/components/notes/NotesView";
import { usePersisted } from "@/lib/lx/store";

export function NotesPage({ noteId }: { noteId: string | null }) {
  const notebooks = useQuery(api.notebooks.list, {}) as Notebook[] | undefined;
  const note = useQuery(api.notes.get, noteId ? { id: noteId as Id<"notes"> } : "skip");
  if (noteId) {
    if (note === undefined) return null;
    if (note === null) return <EmptyState title="Note not found" subtitle="It may have been deleted." />;
    const book = notebooks?.find((b) => b._id === note.notebookId);
    return (
      <div className="flex h-full flex-col">
        <Breadcrumb book={book} title={note.title} />
        <div className="min-h-0 flex-1"><NotePage key={note._id} note={note} notebooks={notebooks ?? []} /></div>
      </div>
    );
  }
  return <Gallery notebooks={notebooks} />;
}

function Breadcrumb({ book, title }: { book?: Notebook; title: string }) {
  const router = useRouter();
  const [, setChosen] = usePersisted<string | null>("lx.notes.notebook", null);
  return (
    <div className="flex items-center gap-1.5 px-[26px] pt-[18px]">
      <PillButton onClick={() => router.push("/notes")}>Notes</PillButton>
      {book && (
        <>
          <IoChevronForward className="size-3 text-lx-muted" />
          <PillButton icon={<ProjectGlyph icon={book.icon ?? "IoBook"} style={{ color: book.color ?? "#8b5cf6" }} />}
            onClick={() => { setChosen(book._id); router.push("/notes"); }}>{book.name}</PillButton>
        </>
      )}
      <IoChevronForward className="size-3 text-lx-muted" />
      <span className="truncate text-[13px] font-medium text-lx-secondary">{title || "Untitled"}</span>
    </div>
  );
}

function Gallery({ notebooks }: { notebooks?: Notebook[] }) {
  const router = useRouter();
  const [chosen, setChosen] = usePersisted<string | null>("lx.notes.notebook", null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Notebook | "new" | null>(null);
  const [deleting, setDeleting] = useState<Notebook | null>(null);
  const createNote = useMutation(api.notes.create);
  const removeBook = useMutation(api.notebooks.remove);
  const selected = notebooks?.find((b) => b._id === chosen) ?? notebooks?.[0] ?? null;
  const searching = query.trim().length > 0;
  const notes = useQuery(api.notes.list, selected && !searching ? { notebookId: selected._id } : "skip") as NoteSummary[] | undefined;
  const results = useQuery(api.notes.search, searching ? { query: query.trim(), limit: 40 } : "skip") as NoteSummary[] | undefined;
  const newNote = async () => {
    if (!selected) return;
    const id = await createNote({ notebookId: selected._id });
    router.push(`/notes/${id}`);
  };
  const count = selected?.noteCount ?? notes?.length ?? 0;
  const subtitle = searching ? "Every notebook" : !selected ? "No notebook yet" : count === 1 ? "1 note" : `${count} notes`;
  const list = searching ? results : notes;

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Notes" subtitle={subtitle}>
        <label className="flex h-7 w-[190px] items-center gap-1.5 rounded-full bg-lx-pill px-3">
          <IoSearch className="size-3 text-lx-secondary" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}
            placeholder="Search notes" className="min-w-0 flex-1 bg-transparent text-[13px] text-lx-ink outline-none placeholder:text-lx-secondary" />
          {searching && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><IoCloseCircle className="size-3.5 text-lx-muted" /></button>}
        </label>
        {selected && <RoundIconButton label="New note" onClick={() => void newNote()}><IoCreateOutline /></RoundIconButton>}
        {selected && (
          <LxMenu trigger={<RoundIconButton label="More"><IoEllipsisHorizontal /></RoundIconButton>}>
            <LxMenuItem icon={<IoPencil />} onClick={() => setEditing(selected)}>Edit notebook</LxMenuItem>
            <LxMenuItem icon={<IoAdd />} onClick={() => setEditing("new")}>New notebook</LxMenuItem>
            <LxMenuSeparator />
            <LxMenuItem icon={<IoTrashOutline />} destructive onClick={() => setDeleting(selected)}>Delete notebook</LxMenuItem>
          </LxMenu>
        )}
      </PageHeader>

      {!searching && (
        <div className="lx-noscroll flex shrink-0 gap-1.5 overflow-x-auto px-[26px] pb-3.5">
          {(notebooks ?? []).map((b) => {
            const on = selected?._id === b._id;
            return (
              <button key={b._id} type="button" onClick={() => setChosen(b._id)}
                onContextMenu={(e) => { e.preventDefault(); setEditing(b); }}
                className={cn("flex h-7 shrink-0 items-center gap-1.5 rounded-full px-[11px] outline-none transition-colors",
                  on ? "bg-lx-canvas ring-[1.2px] ring-inset ring-lx-border" : "bg-lx-pill hover:bg-lx-wash")}>
                <ProjectGlyph icon={b.icon ?? "IoBook"} className="size-[11px]" style={{ color: b.color ?? "#8b5cf6" }} />
                <span className={cn("text-[13px] font-semibold", on ? "text-lx-ink" : "text-lx-secondary")}>{b.name}</span>
                {(b.noteCount ?? 0) > 0 && <span className="text-[11.5px] font-medium text-lx-muted">{b.noteCount}</span>}
              </button>
            );
          })}
          <button type="button" aria-label="New notebook" title="New notebook" onClick={() => setEditing("new")}
            className="flex size-7 shrink-0 items-center justify-center rounded-full border-[1.2px] border-dashed border-lx-border text-lx-secondary outline-none hover:bg-lx-pill">
            <IoAdd className="size-3" />
          </button>
        </div>
      )}

      <div className="lx-scroll min-h-0 flex-1 overflow-y-auto px-[26px] pb-7">
        {list && list.length > 0 && (
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" }}>
            {list.map((n) => <NoteCard key={n._id} note={n} book={searching ? notebooks?.find((b) => b._id === n.notebookId) : undefined} />)}
          </div>
        )}
        {list && list.length === 0 && (
          <EmptyState title={searching ? "No notes match" : notebooks?.length ? "An empty notebook" : "No notebooks yet"}
            subtitle={searching ? undefined : notebooks?.length ? "Start a new note with the pencil." : "Make a notebook to start writing."} />
        )}
        {notebooks && notebooks.length === 0 && !searching && (
          <div className="flex justify-center"><PrimaryButton onClick={() => setEditing("new")}>New notebook</PrimaryButton></div>
        )}
      </div>

      <NotebookModal open={editing !== null} book={editing === "new" ? null : editing} onClose={() => setEditing(null)} onCreated={(id) => setChosen(id)} />
      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name ?? "notebook"}?`}
        message={`Its ${deleting?.noteCount ?? 0} notes are deleted with it. This cannot be undone.`} action="Delete notebook"
        onConfirm={async () => { if (deleting) await removeBook({ id: deleting._id }); }} />
    </div>
  );
}

const relative = (ms: number) => {
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const diff = (ms - Date.now()) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [u, s] of units) if (Math.abs(diff) >= s) return rtf.format(Math.round(diff / s), u);
  return "just now";
};

function NoteCard({ note, book }: { note: NoteSummary; book?: Notebook }) {
  const router = useRouter();
  return (
    <button type="button" onClick={() => router.push(`/notes/${note._id}`)}
      className="flex flex-col gap-1.5 rounded-[14px] bg-lx-card p-3.5 text-left outline-none transition-colors hover:bg-lx-pill">
      <span className="flex items-center gap-[7px]">
        <IoReorderFourOutline className="size-[11px] shrink-0 text-lx-muted" />
        <span className={cn("truncate text-[14.5px] font-semibold", note.title ? "text-lx-ink" : "text-lx-muted")}>{note.title || "Untitled"}</span>
      </span>
      <span className="line-clamp-3 min-h-[3lh] text-[12.5px] leading-[1.4] text-lx-secondary">{note.snippet}</span>
      <span className="flex items-center gap-1.5">
        <span className="text-[11.5px] text-lx-muted">{relative(note.updatedAt)}</span>
        {book && <Tag text={book.name} icon={<ProjectGlyph icon={book.icon ?? "IoBook"} />} />}
      </span>
    </button>
  );
}

function NotebookModal({ open, book, onClose, onCreated }: { open: boolean; book: Notebook | null; onClose: () => void; onCreated: (id: string) => void }) {
  return (
    <Modal open={open} onClose={onClose}>
      {open && <NotebookForm key={book?._id ?? "new"} book={book} onClose={onClose} onCreated={onCreated} />}
    </Modal>
  );
}

function NotebookForm({ book, onClose, onCreated }: { book: Notebook | null; onClose: () => void; onCreated: (id: string) => void }) {
  const create = useMutation(api.notebooks.create);
  const update = useMutation(api.notebooks.update);
  const [name, setName] = useState(book?.name ?? "");
  const [color, setColor] = useState(book?.color ?? PALETTE[5]);
  const [icon, setIcon] = useState(book?.icon ?? "IoBook");
  const Glyph = projectIcon(icon).Icon;
  const save = async () => {
    const n = name.trim();
    if (!n) return;
    if (book) await update({ id: book._id, name: n, color, icon });
    else onCreated((await create({ name: n, color, icon })) as string);
    onClose();
  };
  return (
    <>
      <ModalHeader title={book ? "Edit notebook" : "New notebook"} icon={<Glyph />} tint={color} />
      <ModalField value={name} onChange={setName} placeholder="Notebook name" large autoFocus onSubmit={save} />
      <div className="mt-5"><ModalLabel>Colour</ModalLabel><ColorSwatches value={color} onChange={setColor} /></div>
      <div className="mt-5"><IconGrid value={icon} onChange={setIcon} color={color} rows={3} /></div>
      <div className="mt-6 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton onClick={save} disabled={!name.trim()}>{book ? "Save changes" : "Create notebook"}</PrimaryButton>
      </div>
    </>
  );
}
