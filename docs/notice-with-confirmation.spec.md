---
id: 05327a41-710b-43ab-af3a-a86455a77158
title: Notice with Confirmation
status: in_progress
---
# Notice with Confirmation

## Purpose and authority

Runtime sends the same notice to a list of people and follows who confirmed.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Sends the same notice to a list of people and knows who confirmed and who is missing. The text
  is the same for everyone, with each person's name in the greeting.
- A person may also ask for it in the chat, such as "tell the family that lunch changed and see who is
  coming". They name who receives it, among the same people that
  [Delegated Conversations](delegated-conversations.spec.md) reaches.
- Everyone on the list receives it, at the pace of the number. The limit of people contacted at
  the same time, in
  [Work and Requests](../../jarvix-runtime/docs/base/work-and-requests.spec.md#talking-with-several-people),
  is for choosing among people and does not apply here.
  - What goes beyond the number's limit for the day goes out on the next one, and the
    application is told who has not received it yet.
  - A notice may use the whole limit of the day, and no part of it is kept for answers. On such a
    day, a question may be answered only on the next one.
  - The application decides the size of the list. WhatsApp forbids sending in bulk, so a large
    list may cost the tenant its number.
- The decision model reads whether the person confirmed, cannot or asked something. When in
  doubt, it is not a confirmation, and Runtime asks.
- A question is answered from what the request says. What Runtime does not know, it checks, as
  [Conversation](../../jarvix-runtime/docs/base/conversation.spec.md#when-it-does-not-know) says.
  Until the person confirms or says that they cannot, they count as missing.
- The application is told each answer when it happens and, at the end, who confirmed, who cannot,
  who is missing and who was not reached. The work ends when everyone has answered or by its
  deadline, as
  [Work and Requests](../../jarvix-runtime/docs/base/work-and-requests.spec.md#the-end) says.
  - Someone who cannot be reached does not hold the end: the number is not on the channel, or
    whoever answers says that it is the wrong one. They are told apart from who got the notice
    and did not answer, who still holds the end until the deadline.
  - To reach that person at the right number, the application makes a new request.
- It needs [Follow-up](follow-up.spec.md), which insists with who did not answer. Turning it on
  also turns on Follow-up, which cannot be turned off while it is on.

## From the current Jarvix

Jarvix does not have it: writing to many people at once was outside its scope. Jarvix Assistant turns
it on. Its people are reached with the same rules of any
[Conversation](../../jarvix-runtime/docs/base/conversation.spec.md), and insisting belongs to
[Follow-up](follow-up.spec.md).
