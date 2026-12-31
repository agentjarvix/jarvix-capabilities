# Jarvix capability: Web Search

The agent looks something up on the internet during a conversation, when it needs information that it does not have. It
searches with Tavily, within a monthly limit, and opens only pages that need no login. When a page comes almost empty
because a script draws it, and the server has a browser, the page is read with it.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Models

The application says which model each of these names uses:

- `web-analysis`: reads the pages that were found

## More

- [Specification](https://github.com/agentjarvix/jarvix-capabilities/blob/main/docs/web-search.spec.md): every rule of this capability.
- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
