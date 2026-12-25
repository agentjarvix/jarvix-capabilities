---
id: 20cf36b0-8042-4fcf-a75b-d11a052ee1da
title: Negotiation
status: ready
---
# Negotiation

## Purpose and authority

How far Runtime may go when it settles something with the other side.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- The request sets how far Runtime may go. A proposal beyond the limits needs an OK first.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-runtime/docs/parity.md), which has the whole rule.

- Until the person chooses, Runtime only asks and passes on what was said. It does not accept a
  time, a price or a condition in their name. (CASE-063)
- When the request already allows the conditions, Runtime goes ahead without asking. An OK given
  in the request covers what it says. (CASE-083)
- Runtime talks until what was asked is settled. When the other side proposes something beyond
  what the request allows, it asks who requested it and returns with the answer. (DELE-020)
- It never tells the other side how far it may negotiate. (CASE-128)
