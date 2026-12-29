# Jarvix capability: Follow-up

The agent writes again by itself when someone does not answer, and notices when something needs attention. It writes
from the context of the moment, not from a fixed text. When it reaches the limit of attempts, it stops writing to that
person.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Settings

| Setting | What it does |
|---|---|
| `intervalMinutes` | How long it waits before it insists. Without it, the model decides from the urgency |
| `maximumAttempts` | How many times it insists after the first message. It is 3 by default |
| `unrequestedDailyLimit` | How many messages that nobody asked for a person or a group may get in a day. It is 2 by default |

## More

- [Specification](https://github.com/agentjarvix/jarvix-capabilities/blob/main/docs/follow-up.spec.md): every rule of this capability.
- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
