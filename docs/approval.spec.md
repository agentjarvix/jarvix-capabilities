---
id: 5e42aa7b-35bc-44a6-a913-c6ff3aa2ddb6
title: Approval
status: in_progress
---
# Approval

## Purpose and authority

Before a step that needs an OK, Envoy asks whoever decides, in the chat. Which actions need
an OK, who gives it and what it covers are in
[Work and Requests](../../jarvix-envoy/docs/base/work-and-requests.spec.md#oks).

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-envoy/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Envoy](../../jarvix-envoy/docs/jarvix-envoy.spec.md) says.

## Decided

- Asks whoever decides before going on, in the chat, and records who approved, what and when.
  The person's number is the proof of identity. While the approval waits, the other people keep
  talking with Envoy and get answers. When it is decided, Envoy returns to the subject. The
  request for approval belongs to the work, not to a conversation.
- When the capability is off, Envoy asks nobody for an OK. An action that needs one is never
  done without it: the application is told that the OK is waiting for nobody, and that action
  waits while the rest of the work goes on. The application may turn the capability on, say in
  the request that the action is free, or cancel the work.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-envoy/docs/parity.md), which has the whole rule.

- A step that commits the person, such as booking, accepting a quote, asking for a visit,
  cancelling or rescheduling, needs an OK. When the person chooses one of the options, that
  choice is the OK, and the text is not shown for a second one. (CASE-084)
- Such a step is always recorded as an agreement. It never goes out as an ordinary message to
  the other side. (CASE-085)
- The OK has to be a message of the person who decides, about that work. Another message is
  refused, and so is someone who has no access to the work. (CASE-086)
- In work opened in a group, who may give the OK is a choice of the application, as
  [Work and Requests](../../jarvix-envoy/docs/base/work-and-requests.spec.md#mandate) says. In
  Jarvix Assistant, it is any member. Personal work that was mentioned in a group is decided by
  its owner, there or in private. (CONV-134)
