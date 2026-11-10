"use client";

import { useActionState } from "react";

import { FormMessage, TextAreaField } from "@/components/form-field";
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
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { NOTICE_MAX } from "@/lib/validation/limits";

import { publishNoticeAction } from "./actions";

const FORM_ID = "privacy-notice-form";

// A new version of the privacy notice (docs/app.md, J3, K9): the text, prefilled with the current version, and
// "Publish version N" behind a confirmation that every visitor accepts it again at the next arrival.
export function NoticeForm({
  current,
  labels,
}: {
  current: string;
  labels: { body: string; publish: string; title: string; text: string; confirm: string; cancel: string };
}) {
  const [state, formAction, pending] = useActionState(publishNoticeAction, null);
  return (
    <form id={FORM_ID} action={formAction} noValidate aria-label={labels.publish}>
      <FieldGroup>
        <FormMessage message={state?.message} />
        <TextAreaField
          name="body"
          label={labels.body}
          maxLength={NOTICE_MAX}
          defaultValue={state?.values.body ?? current}
          error={state?.errors.body}
        />
        <div>
          <Dialog>
            <DialogTrigger render={<Button type="button" />}>{labels.publish}</DialogTrigger>
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>{labels.title}</DialogTitle>
                <DialogDescription>{labels.text}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="outline" />}>{labels.cancel}</DialogClose>
                <DialogClose render={<Button type="submit" form={FORM_ID} disabled={pending} />}>
                  {pending && <Spinner />}
                  {labels.confirm}
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </FieldGroup>
    </form>
  );
}
