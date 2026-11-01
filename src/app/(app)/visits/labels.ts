import "server-only";

import { getTranslations } from "next-intl/server";

import type { ParticipantLabels } from "./participant-list";
import type { VisitFieldLabels } from "./visit-fields";

// The translated labels of the visit forms: server pages pass them to the client forms (docs/app.md, implementation
// notes, Forms).
export async function visitFieldLabels(): Promise<VisitFieldLabels> {
  const t = await getTranslations("visits");
  return {
    host: t("form.host"),
    hostPlaceholder: t("form.hostPlaceholder"),
    type: t("form.type"),
    typePlaceholder: t("form.typePlaceholder"),
    requires: t.raw("form.requires") as string,
    requirements: {
      email: t("requirements.email"),
      phone: t("requirements.phone"),
      company: t("requirements.company"),
      vehicle_plate: t("requirements.vehicle_plate"),
    },
    purpose: t("form.purpose"),
    startDate: t("form.startDate"),
    endDate: t("form.endDate"),
    startTime: t("form.startTime"),
    endTime: t("form.endTime"),
    timesText: t("form.timesText"),
  };
}

export async function participantLabels(): Promise<ParticipantLabels> {
  const t = await getTranslations("visits");
  return {
    participant: t.raw("form.participant") as string,
    add: t("form.addParticipant"),
    remove: t.raw("form.removeParticipant") as string,
    email: t("form.email"),
    firstName: t("form.firstName"),
    lastName: t("form.lastName"),
    company: t("form.company"),
    phone: t("form.phone"),
    plate: t("form.plate"),
    known: t("form.known"),
  };
}
