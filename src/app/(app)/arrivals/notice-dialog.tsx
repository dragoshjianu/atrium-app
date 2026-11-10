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

import { acceptNoticeAction } from "./actions";

export type NoticeLabels = { open: string; title: string; text: string; accept: string; cancel: string };

// The privacy notice at the desk (docs/app.md, J6, K5): the full text of the current version, read by the visitor on
// the screen, then the acceptance of that version. A newer version published meanwhile is refused, and the message
// shows here.
export function NoticeDialog({
  participantId,
  notice,
  labels,
}: {
  participantId: string;
  notice: { version: number; body: string };
  labels: NoticeLabels;
}) {
  const [state, formAction, pending] = useActionState(acceptNoticeAction, null);
  return (
    <Dialog>
      <DialogTrigger render={<Button size="sm" />}>{labels.open}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>{labels.text}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] overflow-y-auto rounded-md border p-4 text-sm whitespace-pre-wrap" tabIndex={0}>
          {notice.body}
        </div>
        <form action={formAction} aria-label={labels.title} className="grid gap-4">
          <input type="hidden" name="participant" value={participantId} />
          <input type="hidden" name="version" value={notice.version} />
          <FormMessage message={state?.message} />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{labels.cancel}</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              {labels.accept}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
