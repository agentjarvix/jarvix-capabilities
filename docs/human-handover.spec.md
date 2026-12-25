---
id: b4828ff8-fc68-44ef-89ad-191e15cf0f3a
title: Human Handover
status: ready
---
# Human Handover

## Purpose and authority

Runtime passes a conversation to someone of the team.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- When the person asks for someone, or Runtime sees that it will not solve the matter, it passes
  the conversation to someone of the team with a summary and stays quiet until it is returned.
  Each tenant turns it on or not and says who answers.
- The summary goes to the first person of the team that the tenant named, in a message from
  Runtime. It goes to the next one only when the first cannot be reached, as when Runtime
  [asks the team](../../jarvix-runtime/docs/base/conversation.spec.md#when-it-does-not-know).
- The application is told too, so that it may show on its screen that the conversation is with
  the team.
- The conversation is returned as when the team writes by hand, as
  [Conversation](../../jarvix-runtime/docs/base/conversation.spec.md#when-the-team-writes-by-hand)
  says.

## From the current Jarvix

Jarvix has no team to pass a conversation to, and there this capability stays off
(CASE-115). What happens when someone of the team types by hand is in
[Conversation](../../jarvix-runtime/docs/base/conversation.spec.md#when-the-team-writes-by-hand).
