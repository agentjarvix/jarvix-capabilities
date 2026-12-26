---
id: b4828ff8-fc68-44ef-89ad-191e15cf0f3a
title: Human Handover
status: in_progress
---
# Human Handover

## Purpose and authority

Runtime passes a conversation to someone of the team.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- It works only when the application enables it, and always by the application's rule: when a
  conversation is passed, to whom, who comes next and who may return it. Runtime makes up none
  of it. Without someone to answer, no conversation is passed.
- When the person asks for someone, or Runtime sees that it will not solve the matter, it passes
  the conversation to whom the application's rule says, with a summary, and stays quiet until it
  is returned. The rule may ask for less, such as only complaints, or for more.
- That person gets the summary in a message from Runtime. When the application only lists the
  people, Runtime follows the order of the list and goes to the next one only when the one before
  cannot be reached.
- The application's rule says whether the summary goes out at any hour, such as in a clinic with
  someone on duty. When it does not say, the summary waits for the hours in which Runtime may
  write first in that tenant, and Runtime tells who is waiting that the team answers when they
  open. If the conversation comes back before that, the summary is not sent.
- The application is told too, at once and at any hour, so that it may show on its screen that the
  conversation is with the team.
- A group is passed as a private conversation is. Which conversations are with the team is told
  only in private, and only to whom the application named, because the list has other people's
  names. So whoever returns one by a message does it in private.
- The conversation is returned as when the team writes by hand, as
  [Conversation](../../jarvix-runtime/docs/base/conversation.spec.md#when-the-team-writes-by-hand)
  says.

## From the current Jarvix

Jarvix has no team to pass a conversation to, and does not have this capability (CASE-115). Jarvix
Assistant turns it on, by the rule in
[Migration from Jarvix](../../jarvix-runtime/docs/base/migration-from-jarvix.spec.md#where-each-part-goes).
What happens when someone of the team types by hand is in
[Conversation](../../jarvix-runtime/docs/base/conversation.spec.md#when-the-team-writes-by-hand).
