---
id: fe027aa8-6e76-4e61-abb0-39717a97e1d5
title: Answering Whoever Writes First
status: in_progress
---
# Answering Whoever Writes First

## Purpose and authority

What Envoy does with someone who writes without being part of any work in progress.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-envoy/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Envoy](../../jarvix-envoy/docs/jarvix-envoy.spec.md) says.

## Decided

- Each tenant turns it on or not. When it is off, Envoy talks only with people who are part of
  work in progress.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-envoy/docs/parity.md), which has the whole rule.

- The assistant is open to anyone. A stranger who writes to its number becomes a known person
  with that first message, with no question and no approval, gets the welcome only in that
  reply, in private, and is answered normally. Jarvix Assistant keeps this capability on.
  (CONV-173)
- Someone whom Envoy contacted, such as a provider, and who asks for something of their own is
  attended as anyone else, when that message is not an answer about the work in progress.
  (CASE-097)
