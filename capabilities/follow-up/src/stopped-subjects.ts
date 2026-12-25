import type { CapabilityDataStore } from "@agentjarvix/sdk/capability";
import type { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";

const stoppedSubjectsKey = "stopped-check-in-subjects";
const StoppedSubjectsSchema = z.array(z.string()).readonly();

/** The subjects a Person does not want to be asked about, in their own words. */
export async function readStoppedSubjects(
  data: CapabilityDataStore,
  personId: string,
  requestContext: RequestContext,
): Promise<readonly string[]>
{
  return StoppedSubjectsSchema.parse(await data.read(stoppedSubjectsKey, { personId }, requestContext) ?? []);
}

async function writeStoppedSubjects(
  data: CapabilityDataStore,
  personId: string,
  subjects: readonly string[],
  requestContext: RequestContext,
): Promise<void>
{
  await data.write(stoppedSubjectsKey, { personId }, subjects, requestContext);
}

/** A subject already stopped, in any letter case, is not added again. */
export async function stopSubject(
  data: CapabilityDataStore,
  personId: string,
  subject: string,
  requestContext: RequestContext,
): Promise<readonly string[]>
{
  const stopped = await readStoppedSubjects(data, personId, requestContext);
  if (stopped.some((existing) => existing.toLowerCase() === subject.toLowerCase())) return stopped;
  const subjects = [...stopped, subject];
  await writeStoppedSubjects(data, personId, subjects, requestContext);
  return subjects;
}

export async function resumeSubject(
  data: CapabilityDataStore,
  personId: string,
  subject: string,
  requestContext: RequestContext,
): Promise<readonly string[]>
{
  const stopped = await readStoppedSubjects(data, personId, requestContext);
  const subjects = stopped.filter((existing) => existing.toLowerCase() !== subject.toLowerCase());
  await writeStoppedSubjects(data, personId, subjects, requestContext);
  return subjects;
}
