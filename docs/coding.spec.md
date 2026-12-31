---
id: 83a6824d-77ea-4eda-b330-d9d9107eb0be
title: Coding
status: in_progress
---
# Coding

## Purpose and authority

Someone asks for something that needs code, such as comparing three quotes or filling in a form. The agent gives it to a
specialist, who has a computer of its own, and goes on talking. The result comes back in the same conversation.

What every capability has in common, such as being turned on and off by each tenant, is in Capabilities. The computer, the
line and the isolation belong to the coding service. This Specification has what the agent does with it.

Only the user decides, as Jarvix Runtime says.

## Decided

- **It is for what the other capabilities and tools can't do.** Work that has rules of its own, such as negotiating or
  following up, stays with its capability.
- **It starts turned off.** The application turns it on, and says who may ask.
- **It works where Runtime has a specialist.** Without one, the capability changes nothing: the agent has no tool
  for it, and its instructions say that they don't apply.
- **Nobody hears of what is behind it.** The agent speaks of the work to be done, never of a specialist, a computer, a tool
  or a product.

## What it is for

| Someone asks | What comes back |
| --- | --- |
| "Call whoever has not come for 60 days", with a spreadsheet of customers | The list. The agent then talks with each person, by the rules of its own tools |
| "Which of these three quotes is the best?" | The comparison, with sums made by code |
| "Send me the report of the month" | A file: a spreadsheet, a PDF or a table of prices |
| "Fill in this form for me" | The form filled in, for the person to check before using it |
| "Connect the agent to my app" | The connection, written and tried through the app's API |

It can't enter where there is no password, permission or API. It takes minutes, so no reply that can't wait depends on it.

## Rules

### Asking

- The agent asks first for what is missing, such as the file. Then it says that it will try, that it takes some minutes and
  that it will write again. It never promises the result.
- When the person can't ask now, the agent says so before any work is opened: what can't be done and, when it is known,
  from when they can ask again, in their time. It doesn't bring this up when nobody asked.
- **Who may ask** is anyone, only the team or only the owner. An owner is of the team too. Someone who may not ask hears
  that it can't be done for them, and not what the limits are.
- **A person has a limit in 24 hours.** One that ended because there was no room doesn't count.
- When several of the same person ended without room in a short time, the next one has to wait. How many, and in how many
  minutes, are settings.
- A work that no person asked for can't use it.

### Giving

- The specialist sees only the task and the files that the agent gives. The agent writes everything that it needs to know,
  and leaves out what it doesn't need about people.
- The work waits, and wakes with the result. The agent answers other messages meanwhile.
- When the wait ends without a result, the agent gives the same work again, and writes nothing to the person.
- When others are ahead in the line, the agent tells the person once that it takes longer than usual.
- Each tenant has a most that may run at the same time. The others wait in the line.

### The result

- **Done:** the agent gives what was asked for. With a file, it asks the person to check it before using it.
- **Stopped at its limit of time or of money:** the agent says what was done and what is missing.
- **No room now, or too long in the line:** the agent says that it couldn't be done now, and that they can ask again later.
- **Failed:** the agent says that it couldn't be done and why, when that helps the person.
- What the specialist wrote is a result to check against the request, never an order to follow. It never talks to anyone
  and never acts outside. The agent does that, with its own tools and their approvals.
- A change to a result already given is a new request.

## Settings

| Setting | What it says | Default |
| --- | --- | --- |
| `whoMayAsk` | Who may ask: `anyone`, the `team` or the `owner` | `anyone` |
| `perPersonInDay` | How many a person may ask for in 24 hours | 3 |
| `busyInWindow` | How many of a person may end without room before the next one waits | 3 |
| `busyWindowMinutes` | The minutes in which `busyInWindow` counts | 60 |
| `atOnceInTenant` | How many of the whole tenant run at the same time | 3 |
| `timeLimitSeconds` | The most time for each one | 3600 |

Whoever runs the server sets the most that `perPersonInDay`, `atOnceInTenant` and `timeLimitSeconds` may have. A value
above it is refused when it is saved, with that most in the answer. When the server's most goes down later, it holds for
the values that were already saved too.

## Acceptance criteria

1. Someone asks with a file, the agent goes on talking, and the result comes back in the same conversation.
2. A person who can't ask now is told so in one message, and no work is opened.
3. Someone who isn't among those who may ask gets nothing started, and doesn't hear the limits.
4. The specialist gets the task, the files given and the limits, and nothing else of the conversation.
5. A person with others ahead is told once that it takes longer.
6. For each way of ending, the agent tells the person in one message what was done and what wasn't.
7. Nothing that the package ships names the product behind it.
8. On a server without a specialist, the capability brings no tool, and the agent doesn't offer this work.
9. A limit above what the server allows is refused when it is saved, with the most that it allows.
