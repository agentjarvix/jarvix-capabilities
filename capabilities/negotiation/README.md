# Jarvix capability: Negotiation

The agent closes something with the other side without asking again, as long as the offer is within the limits that it was
given. When an offer goes beyond them, or there is a doubt, it asks whoever decides. It never tells the other side how
far it may go.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Settings

| Setting | What it does |
|---|---|
| `limits` | How far the agent may go, in plain words, such as "up to $3,000 in total, materials included". Without it, only what the person wrote in the chat lets it close |

## More

- [Specification](https://github.com/agentjarvix/jarvix-capabilities/blob/main/docs/negotiation.spec.md): every rule of this capability.
- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
