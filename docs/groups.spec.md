---
id: dadc91db-0cc0-4850-a711-1055d81284c3
title: Groups
status: in_progress
---
# Groups

## Purpose and authority

Envoy takes part in WhatsApp groups. How it talks in general is in
[Conversation](../../jarvix-envoy/docs/base/conversation.spec.md), and whose the memory of a group is, in
[People and Memory](../../jarvix-envoy/docs/base/people-and-memory.spec.md).

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-envoy/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Envoy](../../jarvix-envoy/docs/jarvix-envoy.spec.md) says.

## Decided

- Takes part in WhatsApp groups, understanding who said what and answering when it is its turn.
  It works only through the whatsapp-gateway. When it speaks is configured in the capability,
  with any or all of these:
  - **When it is called:** someone names it, answers it, or writes a message that is certainly
    for it. With only this one, it never speaks by itself, not even to ask for a confirmation
    that is missing. The news of the work go in private to who opened it, and a request that
    writes in the group is refused with a clear error.
  - **When it has work in progress there:** it also speaks by itself about that work, such as
    with news or to ask who has not confirmed the schedule.
  - **When it can help:** it joins the conversation by itself when it is certain that it helps.
    It considers every message, so it costs more and may bother people.
- Without a choice, the first two are on, as in Jarvix. The third is on only when chosen.
- When the capability is off, Envoy treats every group of that tenant as `BLOCKED`, and a
  request that uses a group is refused with a clear error. The state of each group is kept for
  when it is on again. A group with work that whoever turned it off chose to finish is still
  followed, only for that work, until it ends.
- Any participant of a group may ask it to be silent there. It returns when someone
  calls it.
- In a group, a capability may take note of something in silence, such as "the coffee is
  over" going to the shopping list, without a reply. Its instructions say what to note.
  As in Jarvix, that run has only the tools for noting, and nothing it writes is sent.
- Envoy shows the application the groups that the tenant's number is in, and the
  application chooses. A request that uses a group brings what can be said there.
  Everything else in the request stays in private.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-envoy/docs/parity.md), which has the whole rule.

### When it speaks

- Every message of a group that Envoy follows enters the context, with who wrote it. A message
  that names Envoy or answers it always gets a reply. For the others, the decision model says
  whether the message is for Envoy, considering the recent talk. When in doubt or when it fails,
  Envoy stays quiet. (CONV-087, CONV-118)
- A message for another member is not for Envoy, even when it says that Envoy should do
  something. Envoy acts when that member asks. (CONV-119)
- No technical notice goes to a group about a message that was not for Envoy, nor to a group
  where Envoy only follows or is silent. (CONV-086)
- What is said in a group is treated as in a private conversation, with the same permissions.
  (CONV-132)

### How it takes part

- Each group is in one of three states. In `BLOCKED`, Envoy does not follow it. In `OBSERVE`, it
  follows and never talks there. In `PARTICIPATE`, it answers there. The state is checked again
  right before a message goes out. (CONV-090, CONV-120)
- On the tenant's number, a group starts in `PARTICIPATE`: adding Envoy and calling it is
  enough. On a person's own number, it starts in `BLOCKED`. (CONV-124)
- On the tenant's number, an administrator of the group changes the state. On a person's own
  number, only its owner does. (CONV-127)
- In a group in `OBSERVE` on the tenant's number, whoever calls Envoy is answered in private,
  and the news of the work go to who opened it. On a person's own number, Envoy talks only with
  the owner, in the owner's chat. (CONV-121, CONV-122)
- A reply that moves from a group to a private conversation carries only text. It may mention
  the media of the group, and never sends it again. (CONV-123)
- Until the group is known, its messages are neither kept nor answered, and what was said before
  is not part of the conversation. (CONV-117)
- When Envoy is removed from a group, it stops at once. When it is added again, it goes on with
  the same conversation and state, without what was said in between. (CONV-136)
- A message of a group says whether the number was mentioned or answered. Entering or leaving a
  group is kept in the order in which it happened. (CHAN-019)

### Work asked for in a group

- It works as in private. Envoy presents itself on behalf of the member who opened it, any
  member may choose and give the OK, and the group sees the milestones, the offers and what was
  agreed. (CASE-102)
- Any member may answer what the other side asks. By itself, Envoy answers only from the request
  and from the shareable memory of who asked and of the group, never from another member's
  private memory. (DELE-007, DELE-008)
- News go to the conversation where the work was opened, unless someone asks for another. Any
  member may ask for the news of the group's work in private, and only the owner moves the news
  of a personal one. (CONV-135, CASE-105, CASE-106)
- What appears in a group is only what concerns that work, and never a private message.
  (CASE-107, CASE-108)
- Personal work that its owner shared with a group runs once, in the conversation of the owner.
  (CASE-104)
- When everyone who wrote about the work has left the group, an answer from outside is kept, and
  is read when a member writes again. (CASE-109)
- A follow-up for the whole group goes to it only while Envoy takes part there and is not
  silent. (FUP-014)
