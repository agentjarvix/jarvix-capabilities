# Jarvix capability: Notice with Confirmation

The agent sends the same notice to a list of people, with each one's name in the greeting, and follows who confirmed, who
cannot and who is missing. When in doubt, an answer is not a confirmation, and the agent asks.

It needs [Follow-up](https://github.com/agentjarvix/jarvix-capabilities/tree/main/capabilities/follow-up), which insists
with who did not answer. Turning it on also turns on Follow-up.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Models

The application says which model each of these names uses:

- `decision`: reads whether each person confirmed, cannot or asked something

## More

- [Specification](https://github.com/agentjarvix/jarvix-capabilities/blob/main/docs/notice-with-confirmation.spec.md): every rule of this capability.
- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
