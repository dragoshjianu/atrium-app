"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/validation/fields";

// The delete of a catalog entry, behind a short confirmation (docs/app.md, G2, U5). The database refuses an entry
// in use (23503), and the message shows in the dialog. The cancellations of a visit and of a participant use it too
// (X7).
export function DeleteDialog({
  action,
  labels,
  size = "default",
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  labels: { open: string; title: string; text: string; confirm: string; cancel: string };
  size?: "default" | "sm";
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="destructive" size={size} />}>{labels.open}</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>{labels.text}</DialogDescription>
        </DialogHeader>
        <form action={formAction} aria-label={labels.title} className="grid gap-4">
          <FormMessage message={state?.message} />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{labels.cancel}</DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending && <Spinner />}
              {labels.confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
