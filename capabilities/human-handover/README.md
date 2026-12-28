# Jarvix capability: Human Handover

The agent passes a conversation to someone of the team, with a summary, and stays quiet until it is returned. The
application says who may answer: without anyone, no conversation is passed.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Settings

| Setting | What it does |
|---|---|
| `answerers` | Who may answer, in the order to try them |
| `teamMayReturn` | Whether whoever may answer may also return a conversation, by writing to the agent in private. It is off by default |
| `validOutsideHours` | Whether the summary goes out at any hour. By default, it waits for the tenant's hours |

## More

- [Specification](https://github.com/agentjarvix/jarvix-capabilities/blob/main/docs/human-handover.spec.md): every rule of this capability.
- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
