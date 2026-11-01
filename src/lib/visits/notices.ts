// Who is told what after a write on a visit (docs/app.md, Y12, X9). Pure, so that Vitest covers it; the server
// action sends the messages after its write (F2, X10).

export type VisitorNotice = "invitation" | "update" | "cancelled";
export type HostNotice = "created" | "assigned" | "removed" | "updated" | "cancelled";

export type Schedule = {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
};

export type NoticePlan = {
  visitors: VisitorNotice | null;
  hosts: { userId: string; notice: HostNotice }[];
};

// Times as the database returns them (HH:MM:SS) or as the form sends them (HH:MM) compare on HH:MM.
const hhmm = (time: string | null) => (time === null || time === "" ? null : time.slice(0, 5));

export function scheduleChanged(before: Schedule, after: Schedule): boolean {
  return (
    before.startDate !== after.startDate ||
    before.endDate !== after.endDate ||
    hhmm(before.startTime) !== hhmm(after.startTime) ||
    hhmm(before.endTime) !== hhmm(after.endTime)
  );
}

// A new visit: the invitation to each participant with an email; the host, when someone else created it.
export function createNotices(hostUserId: string, actorId: string): NoticePlan {
  return { visitors: "invitation", hosts: hostUserId === actorId ? [] : [{ userId: hostUserId, notice: "created" }] };
}

// A participant added later: his invitation only.
export function addNotices(): NoticePlan {
  return { visitors: "invitation", hosts: [] };
}

// An edit. The expected visitors get the update when the dates, the times or the host change (X9: the invitation
// names the host). On a change of host the old host is told he no longer is and the new one that he now is; without
// one, the host is told when someone else changes the dates or times. Nobody is told about his own change; a change
// of the visit type or the purpose tells nobody.
export function editNotices(
  before: { hostUserId: string; schedule: Schedule },
  after: { hostUserId: string; schedule: Schedule },
  actorId: string,
): NoticePlan {
  const moved = scheduleChanged(before.schedule, after.schedule);
  const hostChanged = before.hostUserId !== after.hostUserId;
  const hosts: NoticePlan["hosts"] = [];
  if (hostChanged) {
    if (before.hostUserId !== actorId) hosts.push({ userId: before.hostUserId, notice: "removed" });
    if (after.hostUserId !== actorId) hosts.push({ userId: after.hostUserId, notice: "assigned" });
  } else if (moved && after.hostUserId !== actorId) {
    hosts.push({ userId: after.hostUserId, notice: "updated" });
  }
  return { visitors: moved || hostChanged ? "update" : null, hosts };
}

// The cancellation of the visit: the participants who were expected, and the host when someone else cancelled it.
export function cancelNotices(hostUserId: string, actorId: string): NoticePlan {
  return { visitors: "cancelled", hosts: hostUserId === actorId ? [] : [{ userId: hostUserId, notice: "cancelled" }] };
}

// The cancellation of one participant: his message only.
export function participantCancelNotices(): NoticePlan {
  return { visitors: "cancelled", hosts: [] };
}

// X10: the messages go one by one, in order, and the first failure stops the rest, which count as not sent: a failure
// of the configuration, the authentication or the connection would hit them all, and each try can wait for the
// timeouts of the adapter. Returns the number of messages that did not go out.
export async function sendInOrder<T>(messages: T[], send: (message: T) => Promise<boolean>): Promise<number> {
  for (let i = 0; i < messages.length; i++) {
    if (!(await send(messages[i]))) return messages.length - i;
  }
  return 0;
}
