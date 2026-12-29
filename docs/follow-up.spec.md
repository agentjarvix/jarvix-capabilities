---
id: a472fef5-8e8b-48fc-8525-905ce8ef13e6
title: Follow-up
status: done
---
# Follow-up

## Purpose and authority

Runtime writes again by itself at the right moment: when someone did not answer, or when
something needs attention.

What every capability has in common, such as being turned on and off by each tenant, is in
Capabilities.

Only the user decides, as Jarvix Runtime says.

## Decided

- Insists when the person does not answer, and notices what needs attention. How much it insists
  and when it gives up is configured in the capability.
- The limit of insistence does not count the first message: a limit of 2 is one message and two
  more. Insisting follows the hours of the tenant, unless the request is valid outside them.
- Without a choice, the limit is 3: the first message and at most three more until the person
  answers. An application may set another number. A rule written in words may ask for less, never
  for more.
- The limit is on how many messages, not on the time between them: the pace is what normally
  happens, and not a promise.
- The limit holds where Follow-up is on and takes part. Work opened by Delegated Conversations has
  no limit yet.
- At the limit, Runtime stops writing to that person, and the work goes on with the others. When
  nobody is left, it ends as not achieved, and the person who asked for it is told before it ends.
- Without a pace set, the model decides from the urgency, as Jarvix does with providers.
- The tenant sets the normal pace of insistence, and a request may change its own.
- How many messages that nobody asked for a person or a group may get in a day is a setting of
  the capability. Without a choice, it is 2, as in Jarvix.
- Noticing that something needs attention, such as a student who stopped coming, is a
  capability, close to the current Jarvix's Follow-up. It is not a fixed duty of the
  application or of Runtime.
  - What deserves attention is the application's rule. The application may tell it as a fact, such
    as "Ana has not come for ten days", and this capability, when it is on, opens the work for it,
    as Work and Requests
    says.
- Offering to remind someone of a date that they mentioned, and repeating a reminder until they
  confirm, belong to whoever uses [Reminders](https://github.com/agentjarvix/jarvix-services/blob/main/docs/reminders.spec.md), such
  as Jarvix Assistant, which has both in its instructions.

## What the current Jarvix does

This part describes the current Jarvix, and is copied with its tests. Where it differs from
what is decided above, what is above wins. The Parity list has each rule and
its test.

A Follow-up is a contact Jarvix starts itself at a scheduled moment. Any use case
can schedule one; when its moment arrives, the agent runs on the normal
conversation path with the context of what scheduled it and decides what to say.
A Follow-up is not a fixed text.

Sources of Follow-ups:

- **Reminder:** an alert of a [Reminder](https://github.com/agentjarvix/jarvix-services/blob/main/docs/reminders.spec.md).
- **Check-in:** a dated fact Jarvix learned in conversation or Memory, as in
  "como foi a consulta?".
- **Idle Case check:** an open Case without activity.
- **Case work:** something Jarvix said in a Case it would do at a given time, as in
  "te aviso amanhã".
- **Delegated Conversation without reply:** the notice that the recipient of a
  [Delegated Conversation](delegated-conversations.spec.md) has not replied, at
  the wait chosen when Jarvix wrote; cancelled when they reply or the
  conversation ends.

The appointment confirmation is not a Follow-up: it is owned by
Provider Contact, which wakes its Case at the lead time.

Agent Assistance owns conversation, groups, Memory and
the Temporal context; times below follow its timezone order.

### Rules

- **Requested or not.** A Follow-up the Person asked for (a Reminder alert, a daily
  summary they requested) is requested, and so is Case work Jarvix said it would do.
  A check-in, an offer to remind and an idle Case check are unrequested.
- **Ask or just remind.** An explicit request ("me lembra…") is scheduled without
  asking. A dated fact Jarvix only inferred ("tenho consulta dia 12") leads Jarvix to
  ask once whether it should remind; that offer is itself unrequested. Commitments
  Jarvix made in a Case are confirmed without asking.
- **Delivery.** A requested Follow-up is always delivered at its moment. An
  unrequested one is delivered only when it is still relevant.
- **Check-ins.** Jarvix may check in on any subject where interest makes sense,
  health included, with empathy and genuine interest.
- **Moment.** A Follow-up is delivered at the moment the agent chose when scheduling
  it, a time that suits the Person; there is no fixed delivery window.
- **Limit.** At most 2 unrequested Follow-ups per Person per day, and 2 per group
  for those meant for the whole group; requested ones do not count. A group's day
  follows the Operational timezone. Beyond the limit, Jarvix keeps the most relevant and drops the others.
- **Delivery failure.** A Follow-up that cannot be delivered is retried while its
  moment still makes sense, until the end of its due day in the Person's timezone
  (the Operational timezone for a whole group). After that it is dropped as not
  delivered, without telling the Person.
- **No insisting.** A Follow-up is delivered once. Jarvix repeats only when the
  Person asked it to insist until confirmation.
- **Where.** A Follow-up for a Person goes to that Person's direct conversation with
  Jarvix; one meant for everyone in a group goes to that group. Moving a Case's
  updates to another conversation does not move its Follow-ups, such as the idle
  Case check.
- **Idle Case check.** The agent chooses the idle period by interpreting the Case
  and its urgency, proactively: an urgent Case may be checked the same day. It also asks when the Person mentions something similar
  to the Case. A Case waiting on a Provider or on the Person counts as idle too.
  Nothing is closed without the Person's answer.
- **Proactivity.** Jarvix is proactive according to the conversation's context,
  across all its capabilities, and prefers a short question to stating or acting on
  its own. With a plumber Case open and "a torneira do banheiro também começou a
  pingar", it asks "Quer que eu inclua a torneira no pedido aos encanadores?".
- **Stopping.** The Person can cancel any Follow-up or stop a kind of check-in in
  conversation. The stopped check-in subjects are an Agent setting of the Person,
  in the Person's words, such as "saúde" or "consultas".

### Acceptance criteria

1. A requested reminder is delivered at its time and never
   repeated unless the Person asked Jarvix to insist.
2. An inferred dated fact produces one offer to remind, not a scheduled reminder.
3. No Person receives more than 2 unrequested Follow-ups in a day.
4. The delivered message is written by the agent from the source context; a
   Follow-up whose purpose was already met is not sent unless it was requested.
5. A Follow-up for one Person created in a group is delivered in that Person's
   direct conversation; one for the whole group is delivered in the group.
6. An idle Case is checked after a period chosen from the Case and its urgency,
   and stays open until the Person answers.
7. A cancelled Follow-up is never delivered.

### Open questions

- Whether proactivity across all capabilities gets its own path and Skill guidance
  (scope for later).

### Non-goals

Location-based triggers; repeated nagging; marketing or promotional messages.
