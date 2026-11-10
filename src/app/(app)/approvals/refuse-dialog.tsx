"use client";

import { useActionState } from "react";

import { FormMessage, SelectField } from "@/components/form-field";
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

import { refuseAction } from "./actions";

export type RefuseLabels = {
  open: string; // "Refuse {name}"
  title: string;
  text: string;
  reason: string;
  none: string;
  confirm: string;
  cancel: string;
};

// The refusal of one participant (docs/app.md, J12, K8): a dialog with the active reasons of the client; without
// reasons it says that a refusal is not possible.
export function RefuseDialog({
  arrivalId,
  name,
  reasons,
  labels,
}: {
  arrivalId: string;
  name: string;
  reasons: { value: string; label: string }[];
  labels: RefuseLabels;
}) {
  const [state, formAction, pending] = useActionState(refuseAction, null);
  const title = labels.title.replace("{name}", name);
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="destructive" size="sm" aria-label={labels.open.replace("{name}", name)} />}>
        {labels.confirm}
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{reasons.length === 0 ? labels.none : labels.text}</DialogDescription>
        </DialogHeader>
        <form action={formAction} aria-label={title} className="grid gap-4">
          <input type="hidden" name="arrival" value={arrivalId} />
          <FormMessage message={state?.message} />
          {reasons.length > 0 && <SelectField name="reason" label={labels.reason} items={reasons} error={state?.errors.reason} />}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{labels.cancel}</DialogClose>
            {reasons.length > 0 && (
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending && <Spinner />}
                {labels.confirm}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
