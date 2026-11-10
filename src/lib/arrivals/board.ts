// The board of the day and the approvals of a host (docs/app.md, J8, J10 to J12, K2 to K7, K12). Pure, so that Vitest
// covers them. The database stays the judge: these rules only decide what the interface offers.

export type BoardState =
  | "expected"
  | "waiting"
  | "noAnswer"
  | "approved"
  | "onSite"
  | "checkedOut"
  | "refused"
  | "sentAway"
  | "blocked";

export type BoardAction = "notice" | "notify" | "notifyAgain" | "sendAway" | "checkIn" | "checkOut";

// The actions a bar applies to the chosen participants of one visit (K2, K7).
export type BulkKind = "notify" | "checkIn" | "checkOut";

// Who works at the desk: reception, or a site-responsible of the site (J8, J10).
export type Desk = "reception" | "responsible";

export type TodayArrival = { status: string; waitExpiresAt: string | null };

// The state a participant shows today, or null when he is not on the board (a cancelled participant, a no-show).
export function boardState(participantStatus: string, arrival: TodayArrival | null, now: Date): BoardState | null {
  if (participantStatus === "refused") return "refused";
  if (participantStatus === "checked_out") return "checkedOut";
  if (participantStatus !== "expected") return null;
  if (arrival === null || arrival.status === "started") return "expected";
  switch (arrival.status) {
    case "awaiting_host":
      return arrival.waitExpiresAt !== null && now.getTime() < Date.parse(arrival.waitExpiresAt) ? "waiting" : "noAnswer";
    case "approved":
      return "approved";
    case "checked_in":
      return "onSite";
    case "checked_out":
      return "checkedOut";
    case "expired":
      return "sentAway";
    case "refused":
      return "refused";
    case "blocked":
      return "blocked";
    default:
      return null;
  }
}

export type RowFlags = {
  // The client has no privacy notice (J4): nothing goes to the host.
  noNotice: boolean;
  // The visitor has not accepted the current version (J5).
  needsNotice: boolean;
  // The visit type requires an identity document, which reception does not enter before step 6f (J11, K4).
  needsDocument: boolean;
};

// The actions of a row, the main one first (K3). The wait and its renewal belong to reception (J10); a participant
// whose visit type requires an identity document gets no action before he is on site (K4).
export function rowActions(state: BoardState, desk: Desk, flags: RowFlags): BoardAction[] {
  const notice = (then: BoardAction[]): BoardAction[] => (flags.noNotice ? [] : flags.needsNotice ? ["notice"] : then);
  if (flags.needsDocument && state !== "onSite") return [];
  switch (state) {
    case "expected":
      return notice(["notify"]);
    case "noAnswer":
      return desk === "reception" ? [...notice(["notifyAgain"]), "sendAway"] : [];
    case "sentAway":
      return desk === "reception" ? notice(["notifyAgain"]) : [];
    case "approved":
      return ["checkIn"];
    case "onSite":
      return ["checkOut"];
    default:
      return [];
  }
}

// The bar action an action belongs to; Notify again is a notification too (notify_host renews, J7).
export function bulkKind(action: BoardAction): BulkKind | null {
  if (action === "notify" || action === "notifyAgain") return "notify";
  if (action === "checkIn" || action === "checkOut") return action;
  return null;
}

// The counters of the board (K2): Expected, Waiting (with No answer) and On site.
export function counters(states: BoardState[]): { expected: number; waiting: number; onSite: number } {
  return {
    expected: states.filter((s) => s === "expected").length,
    waiting: states.filter((s) => s === "waiting" || s === "noAnswer").length,
    onSite: states.filter((s) => s === "onSite").length,
  };
}

// HH:MM of an instant in the time zone of the site (J8, K12).
export function siteTime(instant: string | Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    typeof instant === "string" ? new Date(instant) : instant,
  );
}

// On site past the end of the visit (K6): every arrival of an earlier day, and on the last day of the visit after its
// end time, when it has one. `nowTime` and `endTime` are HH:MM in the time zone of the site.
export function isOverdue(o: { arrivalDate: string; today: string; lastDay: string; endTime: string | null; nowTime: string }): boolean {
  if (o.arrivalDate < o.today) return true;
  return o.today === o.lastDay && o.endTime !== null && o.nowTime > o.endTime.slice(0, 5);
}

// The visits of the board by start time, those without one last, then by host and id (K2).
export function compareVisits(
  a: { startTime: string | null; host: string; id: string },
  b: { startTime: string | null; host: string; id: string },
): number {
  if (a.startTime !== b.startTime) {
    if (a.startTime === null) return 1;
    if (b.startTime === null) return -1;
    return a.startTime < b.startTime ? -1 : 1;
  }
  return a.host.localeCompare(b.host) || a.id.localeCompare(b.id);
}

// The waiting arrivals a host can still approve (J12): before the end of their wait.
export function approvable(arrivals: TodayArrival[], now: Date): number {
  return arrivals.filter((a) => boardState("expected", a, now) === "waiting").length;
}
