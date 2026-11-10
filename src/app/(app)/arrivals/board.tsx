"use client";

import { MoreHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bulkKind, type BoardAction, type BulkKind } from "@/lib/arrivals/board";

import { boardAction } from "./actions";
import { NoticeDialog, type NoticeLabels } from "./notice-dialog";

export type BoardRow = {
  participantId: string;
  arrivalId: string | null;
  name: string;
  company: string | null;
  plate: string | null;
  status: string;
  tone: "default" | "secondary" | "outline" | "destructive";
  marks: string[];
  actions: BoardAction[];
};

export type BoardVisit = { id: string; title: string; host: string; rows: BoardRow[] };

export type BoardLabels = {
  select: string; // "Select {name}"
  name: string;
  company: string;
  plate: string;
  state: string;
  actions: string;
  more: string; // "More actions for {name}"
  action: Record<BoardAction, string>;
  bar: Record<BulkKind, string>; // "Notify the host ({count})"
  chosen: string; // "{count} chosen"
  notice: NoticeLabels;
};

const NOTIFY_MAX = 20;

function Submit({ children, variant = "default", disabled = false }: { children: string; variant?: "default" | "outline"; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant={variant} disabled={disabled || pending}>
      {pending && <Spinner />}
      {children}
    </Button>
  );
}

// One action of the board on the given ids (participants, or one arrival for Send away).
function ActionForm({ kind, ids, children, variant, disabled, onSubmit }: {
  kind: string;
  ids: string[];
  children: string;
  variant?: "default" | "outline";
  disabled?: boolean;
  onSubmit?: () => void;
}) {
  return (
    <form action={boardAction} onSubmit={onSubmit}>
      <input type="hidden" name="kind" value={kind} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="id" value={id} />
      ))}
      <Submit variant={variant} disabled={disabled}>
        {children}
      </Submit>
    </form>
  );
}

// The board of the day (docs/app.md, J8, K2 to K5, K7): a card per office visit, a row per participant with his state,
// the main action and a menu with the others; a bar for the chosen participants of the visit. The database decides;
// the actions shown follow rowActions.
export function Board({
  visits,
  notice,
  labels,
}: {
  visits: BoardVisit[];
  notice: { version: number; body: string } | null;
  labels: BoardLabels;
}) {
  const [chosen, setChosen] = useState<Record<string, string[]>>({});

  const toggle = (visitId: string, participantId: string, on: boolean) =>
    setChosen((current) => {
      const list = (current[visitId] ?? []).filter((id) => id !== participantId);
      return { ...current, [visitId]: on ? [...list, participantId] : list };
    });
  const clear = (visitId: string) => setChosen((current) => ({ ...current, [visitId]: [] }));

  return (
    <div className="flex flex-col gap-6">
      {visits.map((visit) => {
        const selected = new Set(chosen[visit.id] ?? []);
        const eligible = (kind: BulkKind) =>
          visit.rows
            .filter((row) => selected.has(row.participantId) && row.actions.some((a) => bulkKind(a) === kind))
            .map((row) => row.participantId);
        const selectable = visit.rows.some((row) => row.actions.some((a) => bulkKind(a) !== null));
        const picked = visit.rows.filter((row) => selected.has(row.participantId)).length;
        return (
          <Card key={visit.id} role="region" aria-label={visit.title}>
            <CardHeader>
              <CardTitle>{visit.title}</CardTitle>
              <CardDescription>{visit.host}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>{labels.name}</TableHead>
                    <TableHead>{labels.company}</TableHead>
                    <TableHead>{labels.plate}</TableHead>
                    <TableHead>{labels.state}</TableHead>
                    <TableHead>{labels.actions}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visit.rows.map((row) => {
                    const [main, ...others] = row.actions;
                    const canPick = row.actions.some((a) => bulkKind(a) !== null);
                    return (
                      <TableRow key={row.participantId}>
                        <TableCell>
                          {canPick && (
                            <Checkbox
                              aria-label={labels.select.replace("{name}", row.name)}
                              checked={selected.has(row.participantId)}
                              onCheckedChange={(on) => toggle(visit.id, row.participantId, on === true)}
                            />
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{row.name}</TableCell>
                        <TableCell>{row.company}</TableCell>
                        <TableCell>{row.plate}</TableCell>
                        <TableCell>
                          <span className="flex flex-wrap gap-1">
                            <Badge variant={row.tone}>{row.status}</Badge>
                            {row.marks.map((mark) => (
                              <Badge key={mark} variant="outline">
                                {mark}
                              </Badge>
                            ))}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-2">
                            {main === "notice" && notice !== null && (
                              <NoticeDialog participantId={row.participantId} notice={notice} labels={labels.notice} />
                            )}
                            {main !== undefined && main !== "notice" && (
                              <ActionForm kind={bulkKind(main) ?? main} ids={[main === "sendAway" ? (row.arrivalId ?? "") : row.participantId]}>
                                {labels.action[main]}
                              </ActionForm>
                            )}
                            {others.length > 0 && (
                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  render={<Button size="icon-sm" variant="outline" aria-label={labels.more.replace("{name}", row.name)} />}
                                >
                                  <MoreHorizontalIcon />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {others.map((action) => (
                                    <DropdownMenuItem
                                      key={action}
                                      onClick={() =>
                                        (document.getElementById(`${action}-${row.participantId}`) as HTMLFormElement | null)?.requestSubmit()
                                      }
                                    >
                                      {labels.action[action]}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                            {others.map((action) => (
                              <form key={action} id={`${action}-${row.participantId}`} action={boardAction} hidden>
                                <input type="hidden" name="kind" value={bulkKind(action) ?? action} />
                                <input
                                  type="hidden"
                                  name="id"
                                  value={action === "sendAway" ? (row.arrivalId ?? "") : row.participantId}
                                />
                              </form>
                            ))}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
            {selectable && (
              <CardFooter className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground">{labels.chosen.replace("{count}", String(picked))}</span>
                {(["notify", "checkIn", "checkOut"] as const).map((kind) => {
                  const idsFor = eligible(kind);
                  return (
                    <ActionForm
                      key={kind}
                      kind={kind}
                      ids={idsFor}
                      variant="outline"
                      disabled={idsFor.length === 0 || (kind === "notify" && idsFor.length > NOTIFY_MAX)}
                      onSubmit={() => clear(visit.id)}
                    >
                      {labels.bar[kind].replace("{count}", String(idsFor.length))}
                    </ActionForm>
                  );
                })}
              </CardFooter>
            )}
          </Card>
        );
      })}
    </div>
  );
}
