# Jarvix capability: Media Reading

The agent listens to the audio, sees the photos and reads the PDFs that people send. An audio is transcribed in the
language of the conversation, and a photo has its visible text read first. What could not be read is marked as such, and
is never taken as empty. Videos are not watched.

It is one of the [Jarvix Capabilities](https://github.com/agentjarvix/jarvix-capabilities). It comes with Jarvix Runtime,
the AI agent runtime that gets things done with people on WhatsApp, Telegram, Teams, Slack and Discord. An application
[turns it on](https://agentjarvix.com/en/docs/capabilities-overview/); there is nothing to install.

## Models

The application says which model each of these names uses:

- `audio`: transcribes audio
- `photos`: describes photos

## More

- [Specification](https://github.com/agentjarvix/jarvix-capabilities/blob/main/docs/media-reading.spec.md): every rule of this capability.
- [Write a capability](https://agentjarvix.com/en/docs/write-a-capability/): how to make one of your own.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests and bugs.

## License

[Apache License 2.0](LICENSE)
