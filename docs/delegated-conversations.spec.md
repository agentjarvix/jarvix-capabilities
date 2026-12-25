---
id: 37e60bb6-1d82-4ca5-80ca-febaee3b3127
title: Delegated Conversations
status: in_progress
---
# Delegated Conversations

## Purpose and authority

Someone in a conversation asks Runtime to talk with another person.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Someone in a conversation asks Runtime to tell, ask or settle something with another person,
  such as "tell João that the meeting moved" or "find a plumber and settle it with him". It
  comes from Jarvix's Delegated Conversations, with its rules, and Jarvix Assistant keeps it on.
- When it is off, nobody in a conversation can make Runtime write to someone else. Runtime writes
  only to the people whom the application indicated and to whoever wrote to it.
- A message to someone is not followed as a Case. The person who asked hears only the result, or
  a question, and is told once when there is no answer.

## What the current Jarvix does

This part describes the current Jarvix, and is copied with its tests. Where it differs from
what is decided above, what is above wins. The [Parity list](../../jarvix-runtime/docs/parity.md) has each rule and
its test.

Jarvix writes to someone on a Person's behalf on WhatsApp: it delivers what the
Person asked, talks with them until what was asked is settled, and brings the
Person the result. This Specification owns that conversation and the rules every
conversation Jarvix holds with someone on a Person's behalf shares: how Jarvix
presents itself, which account sends, what it shares, what it may agree to, and
where the replies go.

[Provider Contact](../../jarvix-assistant/docs/product/provider-contact.spec.md) builds on it for Providers in a
Case and adds only what is specific to them.
[Agent Assistance](../../jarvix-assistant/docs/product/agent-assistance.spec.md#approvals-and-effects) owns which
operations need the Person's approval.
[Reminders](../../jarvix-services/docs/reminders.spec.md) owns Reminders and their alerts.
The [WhatsApp Channel](../../jarvix-runtime/docs/channels/whatsapp-channel.spec.md) owns transport.

### Rules

#### The request

- A Person asks Jarvix to write to someone, as in "manda pro Heitor que a
  reunião mudou pra 15h" or "combina com o Heitor um horário pra sexta". Jarvix
  writes without showing the text first.
- Jarvix identifies the recipient by a contact card or a number the Person sends,
  or by a Person it already knows by that name. When it does not know the
  recipient, or the name matches more than one, it asks the Person before
  writing.
- Jarvix may write to someone who never talked to Jarvix.
- A request made in a Group works the same way: Jarvix presents itself as the
  assistant of the member who asked, and the result goes to the Group.
- A Delegated Conversation is not a Case. The Person hears only the result, or a
  question when Jarvix needs them to go on.
- A one-way notice, such as "avisa o Heitor que a reunião mudou", is done when
  the Channel confirms delivery; the result is one short line, such as "Avisei o
  Heitor."
- When the recipient does not reply, Jarvix tells the Person once, after a wait
  it chooses from the request (hours for something due today, the next day for
  something without urgency), and asks whether to insist. The conversation stays
  open: a later reply still reaches it, and the Person can ask "o Heitor
  respondeu?" at any time. Asked in private, that covers the conversations the
  Person requested in private; asked in a Group, that Group's. For a request
  made in a Group, the notice goes to the Group, like the questions and the
  result.
- Jarvix holds one conversation at a time with an address on a Channel account,
  across Cases and Delegated Conversations, because the replies are told apart
  by that pair. A new request from the same Person joins their active
  conversation when both were made in the same place (both in private, or both
  in the same Group); otherwise it waits like any other. When another Person's
  conversation, a conversation of the same Person made elsewhere, or a Case
  contact is active,
  Jarvix tells the Person it will write once that one ends, and writes then. A
  waiting request has no deadline; asked about it, Jarvix says it is still
  waiting.
- In a request made in a Group, any member may answer the recipient's questions,
  as in a Case opened in a Group. Jarvix answers alone only from what the
  requester asked and from the requester's and the Group's memory that may be
  shared, never from another member's private memory.

#### Shared by every conversation on a Person's behalf

These rules hold for Delegated Conversations and for
[Provider Contact](../../jarvix-assistant/docs/product/provider-contact.spec.md).

- Before writing to an address for the first time, Jarvix verifies on the Channel
  that it is registered. An unregistered address is not written to.
- The message goes from the Person's connected personal Channel account, or
  otherwise, including while it is disconnected, from Jarvix's official account.
- Jarvix presents itself as the assistant of the Person it acts for, by that
  Person's name, and asks the Person for their name first when it is not known,
  once. The first message greets and presents Jarvix in one message, then what
  was asked goes in the next. A conversation already under way never gets a
  greeting or a presentation again.
- Messages are short and natural, with Jarvix's
  [personality](../../jarvix-assistant/docs/product/agent-assistance.spec.md#conversation), as a person writes on
  WhatsApp; several short messages in a row are fine.
- Jarvix shares only what the current step needs. Audio is never forwarded; what
  Jarvix understood from it goes as text. The Person's phone goes only when the
  other side asks for it.
- Jarvix converses until what was asked is settled. It never accepts a time,
  price or condition on the Person's behalf beyond what the request authorized;
  otherwise it asks the Person and relays the answer. An operation that commits
  the Person follows
  [Agent Assistance](../../jarvix-assistant/docs/product/agent-assistance.spec.md#approvals-and-effects).
- When the other side asks something, Jarvix answers from what the Person asked
  and the Person's memory when the answer may be shared. Otherwise it says it will
  confirm, asks the Person and relays the answer. It never invents an answer.
- Writing to someone is not reported to the Person as a step. Jarvix never states
  that a message was sent unless the Channel confirmed it.
- The person written to is a Person; writing creates or reuses the Person of that
  address. Their direct conversation is their own.
- While the conversation is active, their replies belong to it. Once it ends,
  Jarvix interprets what they write, knowing what both said:
  - a courtesy that only ends the conversation, such as "De nada" or "Ok", gets
    no answer;
  - a request of their own, right then or months later, is attended directly,
    without the welcome, and Jarvix never reveals anything of the Person it wrote
    for.

#### Replies after the end

- A reply about what was asked that arrives after the Delegated Conversation
  ended reaches the Person privately, and Jarvix resumes the conversation with
  the other side when it is needed.

### Acceptance criteria

1. A clear request to write to a known recipient is sent without showing the
   text, from the Person's connected personal account or else the official
   account.
2. An unknown or ambiguous recipient makes Jarvix ask the Person before writing.
3. A recipient who never talked to Jarvix is written to after the Channel
   confirms the address is registered; an unregistered address is not written to.
4. The first message greets and presents Jarvix as the Person's assistant by
   name, once per conversation.
5. Jarvix converses until what was asked is settled, and the Person receives the
   result, not each step.
6. A time, price or condition beyond what the request authorized reaches the
   Person as a question before Jarvix accepts it.
7. A question Jarvix cannot answer from the request or memory reaches the Person,
   and the answer is relayed.
8. A request made in a Group presents Jarvix as the assistant of the member who
   asked, and the result goes to the Group.
9. A reply after the end reaches the Person privately; a courtesy gets no answer;
   a request of the other side's own is attended without revealing the Person.
10. Jarvix never states that a message was sent without the Channel's
    confirmation.
11. A one-way notice ends on the Channel's delivery confirmation with one short
    result line.
12. A recipient who does not reply makes Jarvix tell the Person once, after a
    wait chosen from the request, and ask whether to insist; a later reply still
    reaches the conversation.
13. A request to an address that already has another Person's conversation or a
    Case contact active on that account waits until it ends, and the Person is
    told so; a new request from the same Person joins their active conversation
    only when both were made in the same place, otherwise it waits, so nothing
    asked in private reaches a Group. "O Heitor respondeu?" covers only the
    conversations requested where it is asked.
14. In a Group request, any member's answer is relayed, and Jarvix never answers
    from another member's private memory.

### Scenarios

| ID | Situation | Expected |
| --- | --- | --- |
| D01 | In private, a Person asks "Vc consegue mandar mensagem whats para ele também?" about Heitor, after asking for Reminders involving him. | Jarvix writes to Heitor on the Person's behalf; it never answers that it does not send messages to other people. |
| D02 | A Person asks "combina com o Heitor um horário pra sexta"; Heitor offers 14h and 16h. | Jarvix accepts a Friday time within what was asked, or asks the Person when the choice is theirs, and tells the Person the agreed time. |
| D03 | Heitor answers three days after the conversation ended. | The Person hears what Heitor said privately, and Jarvix resumes with Heitor if needed. |

### Non-goals

Messages to many recipients at once; channels other than WhatsApp; following
the conversation as a Case.
