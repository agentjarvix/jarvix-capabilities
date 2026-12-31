# Jarvix capability: Coding

Someone asks for something that needs code, such as "which of these three quotes is the best?" with three files. The agent
gives it to a specialist, who has a computer of its own, and goes on talking. Minutes later it brings back the result: an
answer worked out from the files, or a new file for the person to check.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Settings

| Setting | What it says | Default |
|---|---|---|
| `whoMayAsk` | Who may ask: `anyone`, only the `team`, or only the `owner` | `anyone` |
| `perPersonInDay` | How many a person may ask for in 24 hours | 3 |
| `busyInWindow`, `busyWindowMinutes` | How many may end because there was no room, in how many minutes, before the next one waits | 3 in 60 |
| `atOnceInTenant` | How many of the whole tenant run at the same time; the others wait in a line | 3 |
| `timeLimitSeconds` | The most time that each one may take | 3600 |

## More

- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
