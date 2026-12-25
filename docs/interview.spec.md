---
id: 586cdb82-1354-4660-8851-7d1aca020ed3
title: Interview
status: in_progress
---
# Interview

## Purpose and authority

Runtime talks with someone to gather what the application needs to know.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Talks to gather the information the application asked for, and returns it filled in.
- It asks only what is missing, a little at a time, and uses what the person already said. It
  never fills in what nobody said.
- When an answer is not clear, it asks about it right away. At the end, it sends the person a
  short summary of what it noted, never a long text.
  - It returns the information without waiting for an OK of the summary. A correction that comes
    later goes to the application, as
    [Work and Requests](../../jarvix-runtime/docs/base/work-and-requests.spec.md#the-end) says.
- The application says which items are required. When the person does not know one of them or
  does not want to say it, Runtime explains what it is for, when the application said so, and asks
  once more. An item that is not required is left behind at the first refusal.
- It returns what it gathered, with what is missing and why. Without a required item, the
  application is told that the interview is incomplete.
- It is a package made only of instructions. When it is off, a request may still ask for data
  back, without this way of asking.

## From the current Jarvix

Jarvix does not have it as a capability. How a request says which data it wants back is in
[Work and Requests](../../jarvix-runtime/docs/base/work-and-requests.spec.md).
