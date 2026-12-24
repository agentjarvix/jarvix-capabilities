---
id: 05327a41-710b-43ab-af3a-a86455a77158
title: Notice with Confirmation
status: ready
---
# Notice with Confirmation

## Purpose and authority

Envoy sends the same notice to a list of people and follows who confirmed.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-envoy/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Envoy](../../jarvix-envoy/docs/jarvix-envoy.spec.md) says.

## Decided

- Sends the same notice to a list of people and knows who confirmed and who is missing.
- The decision model reads whether the person confirmed, cannot or asked something.

## From the current Jarvix

Jarvix does not have it: writing to many people at once was outside its scope. Its people
are reached with the same rules of any [Conversation](../../jarvix-envoy/docs/base/conversation.spec.md), and
insisting belongs to [Follow-up](follow-up.spec.md).
