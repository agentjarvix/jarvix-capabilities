import type {
  CapabilityDataStore,
  CapabilityRun,
  CapabilityTimer,
  CapabilityTimers,
} from "@agentjarvix/sdk/capability";
import { z } from "zod";
import { FollowUpTimerSchema } from "./follow-up-policy.ts";
import { localDate } from "./local-date.ts";

const groupCheckInsKey = "group-check-ins";
const GroupCheckInsSchema = z.array(z.strictObject({ timerId: z.uuidv7(), ownerGroupId: z.uuidv7() }))
  .readonly();
type GroupCheckIn = z.infer<typeof GroupCheckInsSchema>[number];

/** The scheduled check-ins of one audience are looked for among at most this many Follow-ups. */
const maximumPending = 100;

/** The subject of a check-in as it is compared, whatever its letter case. */
export function comparable(subject: string): string
{
  return subject.trim().toLowerCase();
}

function subjectOf(timer: CapabilityTimer): string | null
{
  const { source, subject } = FollowUpTimerSchema.parse(timer.settings);
  return source === "CHECK_IN" && subject !== null ? comparable(subject) : null;
}

/**
 * The scheduled check-ins about one Person, in private and in the Groups. A Group's timer does not say whom it is
 * about, so the Person's own data keeps which ones are theirs.
 */
export async function pendingCheckIns(
  timers: CapabilityTimers,
  data: CapabilityDataStore,
  { requestContext }: CapabilityRun,
  personId: string,
): Promise<readonly CapabilityTimer[]>
{
  const kept = GroupCheckInsSchema.parse(
    await data.read(groupCheckInsKey, { personId }, requestContext) ?? [],
  );
  const theirs = new Set(kept.map(({ timerId }) => timerId));
  const groups = [...new Set(kept.map(({ ownerGroupId }) => ownerGroupId))];
  const [inPrivate, ...inGroups] = await Promise.all([
    timers.listPending({ personId, ownerGroupId: null }, maximumPending, requestContext),
    ...groups.map((ownerGroupId) =>
      timers.listPending({ personId: null, ownerGroupId }, maximumPending, requestContext)
    ),
  ]);
  return [...inPrivate, ...inGroups.flat().filter(({ timerId }) => theirs.has(timerId))]
    .filter((timer) => subjectOf(timer) !== null);
}

export function isAbout(timer: CapabilityTimer, subject: string): boolean
{
  return subjectOf(timer) === comparable(subject);
}

export function isOnDay(timer: CapabilityTimer, day: string, timeZone: string): boolean
{
  return localDate(new Date(timer.dueAt), timeZone) === day;
}

/** Keeps that a Group's check-in is about this Person, and forgets the ones no longer scheduled. */
export async function rememberGroupCheckIn(
  data: CapabilityDataStore,
  { requestContext }: CapabilityRun,
  personId: string,
  pending: readonly CapabilityTimer[],
  added: GroupCheckIn,
): Promise<void>
{
  const scheduled = pending.flatMap(({ timerId, ownerGroupId }) =>
    ownerGroupId === null || timerId === added.timerId ? [] : [{ timerId, ownerGroupId }]
  );
  await data.write(groupCheckInsKey, { personId }, [...scheduled, added], requestContext);
}
