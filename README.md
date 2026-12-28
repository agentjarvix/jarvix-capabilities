<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/agentjarvix/jarvix-capabilities/main/assets/jarvix-logo-dark.svg">
    <img src="https://raw.githubusercontent.com/agentjarvix/jarvix-capabilities/main/assets/jarvix-logo-light.svg" alt="jarvix" height="56">
  </picture>
</p>

<h1 align="center">Jarvix Capabilities</h1>

<p align="center">
  <strong>What an AI agent knows how to do with people</strong><br>
  Follow-up, negotiation, interview, human handover and more, for Jarvix on WhatsApp, Telegram, Teams, Slack and Discord.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-111110" alt="License: Apache-2.0"></a>
  <a href="https://agentjarvix.com/en/docs/capabilities-catalog/"><img src="https://img.shields.io/badge/docs-agentjarvix.com-111110" alt="Docs"></a>
  <a href="https://github.com/agentjarvix/community"><img src="https://img.shields.io/badge/community-GitHub-111110" alt="Community"></a>
</p>

<p align="center">
  <a href="https://agentjarvix.com/en/docs/capabilities-overview/">How capabilities work</a> ·
  <a href="https://agentjarvix.com/en/docs/write-a-capability/">Write a capability</a> ·
  <a href="https://agentjarvix.com/en/capabilities/">Jarvix Capabilities</a> ·
  <a href="https://github.com/agentjarvix/community">Community</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/agentjarvix/jarvix-capabilities/main/assets/diagram-dark.png">
  <img src="https://raw.githubusercontent.com/agentjarvix/jarvix-capabilities/main/assets/diagram-light.png" alt="Nine capabilities, one package each, each an Agent Plugin with its own Specification: Follow-up insists when someone doesn't answer; Delegated Conversations tells, asks or settles something with another person; Notice with Confirmation sends the same notice to a list and tracks who confirmed; Interview gathers the information that was asked for; Negotiation closes a deal within its limits; Human Handover passes the conversation to someone on the team; Media Reading understands audio, photos and PDFs; Images answers with a ready table or chart; Web Search looks something up on the internet." width="100%">
</picture>

---

This repository has the capabilities of Jarvix, the AI agent runtime that gets things done with people. A **capability**
is something that the agent knows how to do: insist when someone does not answer, negotiate within a limit, read the
photo of a bill, search the web. Each one is turned on or off for each customer of an application.

It is for developers who use Jarvix and want to see exactly what a capability tells the agent and what its code does,
and for whoever wants to write a new one. Each capability is a package in the open Agent Plugins format: a manifest,
the instructions that the agent follows and, when it needs them, tools in TypeScript. Why this repository exists is in
the [Vision](docs/VISION.md).

## The capabilities

These nine come with Jarvix Runtime. An application turns them on; it does not install them one by one.

| Capability | What it does | Settings |
|---|---|---|
| [Follow-up](capabilities/follow-up) · [spec](docs/follow-up.spec.md) | Insists when the person does not answer, and notices what needs attention | `intervalMinutes`, `maximumAttempts`, `unrequestedDailyLimit` |
| [Delegated Conversations](capabilities/delegated-conversations) · [spec](docs/delegated-conversations.spec.md) | Tells, asks or settles something with another person, at someone's request | |
| [Notice with Confirmation](capabilities/notice-with-confirmation) · [spec](docs/notice-with-confirmation.spec.md) | Sends the same notice to a list of people, and follows who confirmed | |
| [Interview](capabilities/interview) · [spec](docs/interview.spec.md) | Talks with someone to gather the information that was asked for | |
| [Negotiation](capabilities/negotiation) · [spec](docs/negotiation.spec.md) | Closes something with the other side without asking again, within the limits | `limits` |
| [Human Handover](capabilities/human-handover) · [spec](docs/human-handover.spec.md) | Passes the conversation to someone of the team | `answerers`, `teamMayReturn`, `validOutsideHours` |
| [Media Reading](capabilities/media-reading) · [spec](docs/media-reading.spec.md) | Reads the audio, photos and PDFs that people send | |
| [Images](capabilities/images) · [spec](docs/images.spec.md) | Answers with a ready image, such as a table or a chart | `font`, `colors` |
| [Web Search](capabilities/web-search) · [spec](docs/web-search.spec.md) | Looks something up on the internet | |

How an application turns them on and fills their settings is in
[How capabilities work](https://agentjarvix.com/en/docs/capabilities-overview/).

These Specifications describe capabilities that have no package in this repository:
[Business Knowledge](docs/business-knowledge.spec.md), [Learning](docs/learning.spec.md),
[Computer](docs/computer.spec.md) and [Acting in the World](docs/acting-in-the-world.spec.md).

A document cited by name, without a link, belongs to Jarvix Runtime or to Jarvix Assistant, whose code is closed.

## What is in a package

```text
capabilities/negotiation/
├── plugin.json          the manifest: settings, what wakes it, which runs get its instructions
├── skills/
│   └── work/SKILL.md    what the agent reads while it works on a request
├── src/                 the code, when it has any
└── test/
```

- **`plugin.json`** follows Agent Plugins. What only Jarvix needs is under `extensions["com.agentjarvix"]`.
- **`skills/<name>/SKILL.md`** has the instructions, in plain text. `runs` in the manifest says when the agent gets each
  one: in a conversation, in a work, or when it writes a message of its own.
- **`src/`** exports the tools, workflows and timers, through
  [`@agentjarvix/sdk/capability`](https://github.com/agentjarvix/jarvix-sdk#a-capability). Without code, there is no
  `src/`: [Interview](capabilities/interview) is made only of instructions.

## Write a capability

Two files are enough. This one asks for a score when a service is done.

`capabilities/satisfaction-survey/plugin.json`:

```json
{
  "name": "satisfaction-survey",
  "version": "0.1.0",
  "description": "After the service is done, asks the customer whether they were satisfied.",
  "extensions": {
    "com.agentjarvix": {
      "kind": "COMMUNITY",
      "runs": { "work": ["WORK"] }
    }
  }
}
```

`capabilities/satisfaction-survey/skills/work/SKILL.md`:

```markdown
Before closing the work, ask the person in one short message whether their problem was solved and what score from 1 to 5
they would give. If the score is 3 or lower, ask what could have gone better. Never ask more than once. Put the score and
the comment in the work's summary, in the person's own words.
```

The SDK checks the manifest:

```ts
import { CapabilityManifestSchema } from "@agentjarvix/sdk/capability";
import { readFileSync } from "node:fs";

CapabilityManifestSchema.parse(JSON.parse(readFileSync("plugin.json", "utf8")));
```

[Write a capability](https://agentjarvix.com/en/docs/write-a-capability/) goes through every field, and shows how an
application registers one of its own through the API, without a pull request.

## Development

```sh
pnpm install
pnpm check
```

It needs Node 26.15.1 or later. `pnpm check` runs the format, type and lint checks and the tests. No test calls a model
or a paid service, and none needs Docker or a key.

## Get help and contribute

Questions, requests, ideas and bugs, for these packages or anywhere in Jarvix, all go to
[agentjarvix/community](https://github.com/agentjarvix/community), so nothing gets split:

- [Ask a question](https://github.com/agentjarvix/community/discussions/categories/q-a)
- [Report a bug](https://github.com/agentjarvix/community/issues/new?template=bug-report.yml)
- [Request something your app needs](https://github.com/agentjarvix/community/issues/new?template=app-request.yml)

Pull requests are welcome here: read [CONTRIBUTING.md](https://github.com/agentjarvix/.github/blob/main/CONTRIBUTING.md)
first. A suspected vulnerability never goes in public: use **Report a vulnerability** in this repository's **Security**
tab, as [SECURITY.md](https://github.com/agentjarvix/.github/blob/main/SECURITY.md) says.

## Jarvix

- [agentjarvix.com](https://agentjarvix.com/en/): what Jarvix is and what it does.
- [Docs](https://agentjarvix.com/en/docs/), in English, Portuguese and Spanish, with a
  [Markdown version for AI agents](https://agentjarvix.com/llms.txt).
- [agentjarvix/jarvix-sdk](https://github.com/agentjarvix/jarvix-sdk): the TypeScript SDK that these packages use.
- [agentjarvix/community](https://github.com/agentjarvix/community): questions, requests, ideas and bugs.

## License

[Apache License 2.0](LICENSE). The DM Sans fonts in `capabilities/images/fonts` have their own license, the
[SIL Open Font License](capabilities/images/fonts/OFL.txt).
