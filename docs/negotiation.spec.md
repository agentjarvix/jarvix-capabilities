---
id: 20cf36b0-8042-4fcf-a75b-d11a052ee1da
title: Negotiation
status: in_progress
---
# Negotiation

## Purpose and authority

Runtime may close something with the other side without asking again, within the limits that it
was given.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md). Who gives an OK, and what it
covers, are in
[Work and Requests](../../jarvix-runtime/docs/base/work-and-requests.spec.md#oks).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- The application enables it and gives the rule: the limits of each request, in plain words, such
  as "up to R$ 3,000 in total, materials included, January 5 to 10". In a chat, the limits are what
  the person wrote, such as "up to 400, you can close it". Without limits, Runtime always asks.
- An offer that is closed by words from before it existed is checked against them first:
  - Code compares the amount, the currency, the date and the time, and adds what the same work
    already closed.
  - When all of it fits, a small model reads the conversation with the other side and looks for
    anything that was left out, such as "but you pay for the taxi".
- When the price is still open, such as "from 300" or "2,900 plus materials", Runtime asks the
  other side for the final one.
- When the offer goes beyond the limits, when there is a doubt, or when the small model fails,
  Runtime asks whoever decides and returns with the answer.
  - The limits that the application wrote are its OK. So, when the request also names who gives
    the OK, that person is asked only in these cases, and not about an offer that fits.
  - An application that wants every offer approved gives no limits, or leaves this off.
- When the person chooses an offer that they saw, that is the OK, and nothing else is checked.
- When it is off, Runtime still talks and asks for prices. It shows the exact offer and closes
  only after the OK, even when the person or the request had already allowed it.
- Jarvix Assistant turns it on, so it goes on closing alone when the person already allowed it.
- How well the small model judges is measured in the paid tests at the end. If it accepts what
  does not fit, Runtime always asks until that is solved.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-runtime/docs/parity.md), which has the whole rule.

- When the request already allows the conditions, Runtime goes ahead without asking. An OK given
  in the request covers what it says. (CASE-083) The check above is new: in Jarvix, only the main
  model looks at the limits.
- Runtime talks until what was asked is settled. When the other side proposes something beyond
  what the request allows, it asks who requested it and returns with the answer. (DELE-020)
- It never tells the other side how far it may negotiate. (CASE-128)
