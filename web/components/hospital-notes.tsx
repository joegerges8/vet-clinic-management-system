"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { removeHospitalNote, saveHospitalNote, type NoteResult } from "@/app/hospital-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatTime } from "@/lib/format";

export type HospitalNote = {
  id: string;
  day: string;
  note: string;
  created_at: string;
  author: { full_name: string; role: string | null } | null;
};

/** Runs a note action and shows its errors; `onDone` runs once it is saved. */
function useNoteAction() {
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<NoteResult>, onDone?: () => void) {
    startTransition(async () => {
      let result: NoteResult;
      try {
        result = await action();
      } catch {
        result = { error: "The note could not be saved. Check the connection and try again." };
      }
      if ("error" in result) toast.error(result.error);
      else onDone?.();
    });
  }
  return { pending, run };
}

/**
 * Daily treatment of a hospitalized patient: one or more notes per day, newest first.
 * Used in the vet's visit form and on reception's page, until the visit is closed.
 */
export function HospitalNotes({
  visitId,
  notes,
  today,
  readOnly,
}: {
  visitId: string;
  notes: HospitalNote[];
  today: string;
  readOnly: boolean;
}) {
  const { pending, run } = useNoteAction();
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // A saved note empties the form.
  const [formKey, setFormKey] = useState(0);
  const days = [...new Set(notes.map((n) => n.day))];

  return (
    <div className="space-y-4">
      {!readOnly && (
        <NoteForm
          key={formKey}
          id="new"
          day={today}
          note=""
          today={today}
          pending={pending}
          submitLabel="Add note"
          onSave={(input) => run(() => saveHospitalNote(visitId, input), () => setFormKey((k) => k + 1))}
        />
      )}

      {notes.length === 0 && (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">No daily notes yet.</p>
      )}
      {days.map((day) => (
        <section key={day} className="space-y-1">
          <h3 className="text-sm font-semibold">
            {formatDate(day)}
            {day === today && " (today)"}
          </h3>
          <ul className="divide-y rounded-lg border">
            {notes
              .filter((n) => n.day === day)
              .map((n) => (
                <li key={n.id} className="px-3 py-2 text-sm">
                  {editing === n.id && !readOnly ? (
                    <NoteForm
                      id={n.id}
                      day={n.day}
                      note={n.note}
                      today={today}
                      pending={pending}
                      submitLabel="Save"
                      onSave={(input) => run(() => saveHospitalNote(visitId, input, n.id), () => setEditing(null))}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="whitespace-pre-line wrap-break-word">{n.note}</p>
                        <p className="text-xs text-muted-foreground">
                          {[n.author?.role === "vet" ? "Vet" : n.author?.full_name, formatTime(n.created_at)].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {!readOnly &&
                        (removing === n.id ? (
                          <div className="flex shrink-0 gap-1">
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={pending}
                              onClick={() => run(() => removeHospitalNote(visitId, n.id), () => setRemoving(null))}
                            >
                              Remove
                            </Button>
                            <Button variant="outline" size="sm" disabled={pending} onClick={() => setRemoving(null)}>
                              Keep
                            </Button>
                          </div>
                        ) : (
                          <div className="flex shrink-0">
                            <Button variant="ghost" size="icon-sm" aria-label="Edit note" title="Edit" onClick={() => setEditing(n.id)}>
                              <PencilIcon />
                            </Button>
                            <Button variant="ghost" size="icon-sm" aria-label="Remove note" title="Remove" onClick={() => setRemoving(n.id)}>
                              <Trash2Icon />
                            </Button>
                          </div>
                        ))}
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function NoteForm({
  id,
  day: initialDay,
  note: initialNote,
  today,
  pending,
  submitLabel,
  onSave,
  onCancel,
}: {
  id: string;
  day: string;
  note: string;
  today: string;
  pending: boolean;
  submitLabel: string;
  onSave: (input: { day: string; note: string }) => void;
  onCancel?: () => void;
}) {
  const [day, setDay] = useState(initialDay);
  const [note, setNote] = useState(initialNote);

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ day, note });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`note-${id}`}>Treatment and condition</Label>
        <Textarea
          id={`note-${id}`}
          rows={3}
          maxLength={2000}
          placeholder="e.g. IV fluids, antibiotic injection, ate a little, 38.7 °C"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Input
          type="date"
          aria-label="Day"
          className="w-40"
          max={today}
          value={day}
          required
          onChange={(e) => setDay(e.target.value)}
        />
        <Button type="submit" disabled={pending || !note.trim()}>
          {!onCancel && <PlusIcon />} {pending ? "Saving…" : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
