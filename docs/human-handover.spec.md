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

## From the current Jarvix

Jarvix has no team to pass a conversation to, and there this capability stays off
(CASE-115). What happens when someone of the team types by hand is in
[Conversation](../../jarvix-runtime/docs/base/conversation.spec.md#when-the-team-writes-by-hand).
