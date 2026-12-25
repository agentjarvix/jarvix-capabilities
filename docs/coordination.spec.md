---
id: 3edc0584-f173-4970-b6ed-dc4c24de560a
title: Coordination
status: ready
---
# Coordination

## Purpose and authority

Runtime talks with several people for one objective and brings their answers together.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Talks with several people for one objective and brings their answers together, such as asking
  three drummers, stopping when one accepts, getting the leader's OK and telling the team.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-runtime/docs/parity.md), which has the whole rule.

- Only a few people are contacted at the same time for one piece of work. The number is
  configured, and it is 3 in the current Jarvix. Within it, the model chooses how many, how long
  to wait and when to move on, from the urgency and the answers so far. (CASE-053) A
  [Notice with Confirmation](notice-with-confirmation.spec.md) goes to its whole list.
- A number that is not on WhatsApp is skipped without telling who asked. Runtime tries another
  number of the same person or business, and then the next one of the list. When the check
  cannot be finished, it also goes on to another. (CASE-050)
- What each one offered, such as the price, the availability and the conditions, is kept apart,
  with their answer as evidence, and is never estimated. A later offer replaces the earlier one.
  (CASE-079)
- When one is chosen, the others who were contacted are told politely that it is no longer
  needed, before the work ends. (CASE-093)
