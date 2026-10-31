"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/validation/fields";

// A switch without a confirmation: Activate for a module or a feature, Deactivate for a feature (docs/app.md, W8,
// W11). A form with a Server Action, as in 4d, not a switch control; the deactivation of a module goes through
// DeleteDialog (W9). An error shows under the button.
export function SwitchForm({
  action,
  label,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  label: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <Button type="submit" variant="outline" disabled={pending}>
        {pending && <Spinner />}
        {label}
      </Button>
      <FormMessage message={state?.message} />
    </form>
  );
}
