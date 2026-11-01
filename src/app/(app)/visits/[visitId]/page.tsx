import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { DeleteDialog } from "@/components/delete-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrent } from "@/lib/auth/current";
import { VISITS_PATH } from "@/lib/auth/nav";
import { rowId } from "@/lib/validation/fields";
import { accessOf, canChooseHost, canEditVisit } from "@/lib/visits/access";
import { loadHosts, loadOfficeTypes, loadVisit } from "@/lib/visits/data";
import { dateRange, shortDate, shortTime, timeRange } from "@/lib/visits/format";

import { DoneAlerts } from "../done-alerts";
import { visitFieldLabels } from "../labels";
import { cancelParticipantAction, cancelVisitAction, updateVisitAction } from "./actions";
import { EditVisitForm } from "./edit-visit-form";

const STATUSES = ["expected", "checked_out", "refused", "cancelled", "no_show"] as const;

// A visit, its edit and its participants (docs/app.md, Y4, X1 to X3, X7): a visit RLS does not return is a 404; its
// editors edit an office visit that is not cancelled, add and cancel participants and cancel it; anyone else who can
// read it sees it read-only, and a gate visit is read-only until step 6d.
export default async function VisitPage({ params, searchParams }: PageProps<"/visits/[visitId]">) {
  const { visitId } = await params;
  if (!rowId.safeParse(visitId).success) {
    notFound();
  }
  const query = await searchParams;
  const { supabase, actor } = await getCurrent();
  const visit = await loadVisit(supabase, visitId);
  if (visit === null) {
    notFound();
  }
  const t = await getTranslations("visits");
  const access = accessOf(visit);
  const editable = canEditVisit(actor, access);
  const join = (start: string, end: string) => t("dateRange", { start, end });
  const dates = dateRange(visit.start_date, visit.expected_end_date, shortDate, join);
  const times = timeRange(visit.expected_start_time, visit.expected_end_time);
  const title = `${visit.type?.label ?? ""}, ${dates}`;

  let form = null;
  if (editable) {
    const chooseHost = canChooseHost(actor, visit.site_id, visit.created_by);
    const [hosts, types] = await Promise.all([
      chooseHost ? loadHosts(supabase, visit.site_id) : Promise.resolve(null),
      loadOfficeTypes(supabase),
    ]);
    // Z6: a visit keeps its type once the type is deactivated, so the current type stays in the list.
    const current = visit.type;
    const typeOptions =
      current === null || types.some((option) => option.value === visit.visit_type_id)
        ? types
        : [{ value: visit.visit_type_id, label: current.label, ...pickFlags(current) }, ...types];
    form = (
      <EditVisitForm
        action={updateVisitAction.bind(null, visit.id)}
        labels={{ ...(await visitFieldLabels()), submit: t("form.save") }}
        hosts={hosts}
        fixedHost={
          chooseHost ? null : { value: visit.host_user_id, label: visit.host?.display_name ?? "", text: t("visit.hostFixed") }
        }
        types={typeOptions}
        defaults={{
          hostUserId: visit.host_user_id,
          visitTypeId: visit.visit_type_id,
          purpose: visit.purpose,
          startDate: visit.start_date,
          endDate: visit.expected_end_date,
          startTime: visit.expected_start_time === null ? "" : shortTime(visit.expected_start_time),
          endTime: visit.expected_end_time === null ? "" : shortTime(visit.expected_end_time),
        }}
      />
    );
  }

  const cancelledOn =
    visit.cancelled_at === null
      ? null
      : new Intl.DateTimeFormat("en", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: visit.site?.time_zone ?? "UTC",
        }).format(new Date(visit.cancelled_at));

  return (
    <AppPage
      crumbs={[{ label: t("title"), href: VISITS_PATH }, { label: title }]}
      title={title}
      actions={
        editable ? (
          <div className="flex flex-wrap gap-2">
            <Link href={`${VISITS_PATH}/${visit.id}/participants/new`} className={buttonVariants({ variant: "outline" })}>
              {t("visit.addParticipant")}
            </Link>
            <DeleteDialog
              action={cancelVisitAction.bind(null, visit.id)}
              labels={{
                open: t("visit.cancelOpen"),
                title: t("visit.cancelTitle"),
                text: t("visit.cancelText"),
                confirm: t("visit.cancelConfirm"),
                cancel: t("visit.cancelKeep"),
              }}
            />
          </div>
        ) : undefined
      }
    >
      <DoneAlerts done={query.done} mail={query.mail} />
      {cancelledOn !== null && (
        <Alert>
          <AlertDescription>
            {t("visit.cancelledBy", { name: visit.canceller?.display_name ?? "", date: cancelledOn })}
          </AlertDescription>
        </Alert>
      )}
      {cancelledOn === null && !editable && (
        <Alert>
          <AlertDescription>{access.zone === "gate" ? t("visit.gateReadOnly") : t("visit.readOnly")}</AlertDescription>
        </Alert>
      )}
      <dl className="grid max-w-3xl grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{t("site")}</dt>
        <dd>{visit.site?.name}</dd>
        <dt className="text-muted-foreground">{t("host")}</dt>
        <dd>{visit.host?.display_name}</dd>
        <dt className="text-muted-foreground">{t("type")}</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {visit.type?.label}
          {access.zone === "gate" && <Badge variant="secondary">{t("gate")}</Badge>}
        </dd>
        <dt className="text-muted-foreground">{t("dates")}</dt>
        <dd>{dates}</dd>
        <dt className="text-muted-foreground">{t("times")}</dt>
        <dd>{times === null ? t("noTimes") : t("timeRange", times)}</dd>
        <dt className="text-muted-foreground">{t("visit.purpose")}</dt>
        <dd className="whitespace-pre-wrap">{visit.purpose}</dd>
        <dt className="text-muted-foreground">{t("visit.createdBy")}</dt>
        <dd>{visit.creator?.display_name}</dd>
      </dl>
      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-semibold">{t("visit.participantsTitle")}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("visit.name")}</TableHead>
              <TableHead>{t("visit.email")}</TableHead>
              <TableHead>{t("visit.company")}</TableHead>
              <TableHead>{t("visit.plate")}</TableHead>
              <TableHead>{t("visit.status")}</TableHead>
              {editable && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visit.participants.map((p) => {
              const name = p.firstName === null ? t("visit.anonymized") : `${p.firstName} ${p.lastName ?? ""}`.trim();
              const status = STATUSES.find((s) => s === p.status);
              return (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{name}</TableCell>
                  <TableCell>{p.email}</TableCell>
                  <TableCell>{p.companyName}</TableCell>
                  <TableCell>{p.vehiclePlate}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === "expected" ? "secondary" : "outline"}>
                      {status === undefined ? p.status : t(`visit.statuses.${status}`)}
                    </Badge>
                  </TableCell>
                  {editable && (
                    <TableCell className="text-right">
                      {p.status === "expected" && (
                        <DeleteDialog
                          size="sm"
                          action={cancelParticipantAction.bind(null, visit.id, p.id)}
                          labels={{
                            open: t("visit.participantCancelOpen"),
                            title: t("visit.participantCancelTitle", { name }),
                            text: t("visit.participantCancelText", { name }),
                            confirm: t("visit.participantCancelConfirm"),
                            cancel: t("visit.participantCancelKeep"),
                          }}
                        />
                      )}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
      {form !== null && (
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>
              <h2>{t("visit.editTitle")}</h2>
            </CardTitle>
            <CardDescription>{t("visit.editText")}</CardDescription>
          </CardHeader>
          <CardContent>{form}</CardContent>
        </Card>
      )}
    </AppPage>
  );
}

function pickFlags(type: {
  requires_email: boolean;
  requires_phone: boolean;
  requires_company: boolean;
  requires_vehicle_plate: boolean;
}) {
  return {
    requires_email: type.requires_email,
    requires_phone: type.requires_phone,
    requires_company: type.requires_company,
    requires_vehicle_plate: type.requires_vehicle_plate,
  };
}
