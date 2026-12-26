# Jarvix Capabilities — Vision

> Why this repository exists, for whom, what it promises and how success is judged. The
> rules of each capability are in its own Specification, beside this document. What all of
> them have in common is in `docs/base/capabilities.spec.md`, in the `jarvix-runtime`
> repository.

## Purpose

Jarvix Capabilities is where Jarvix Runtime gets what it knows how to do: the capabilities
that come with it, and the ones that the community teaches it.

The ones that come with Runtime cover what every product needs, such as insisting when someone
does not answer. No team alone can foresee the rest. Whoever needs something else writes it
once, as a plugin, and everyone can use it.

## What a capability is

A capability is something that the agent knows how to do. There are three kinds:

- **dealing with people**, such as following up, negotiating or carrying out a survey;
- **understanding the owner and their business**, such as its prices, its rules and what
  people send;
- **acting in the real world**, such as searching the web.

It is a plugin in the open Agent Plugins format, complete in one package:

- the instructions that the agent follows;
- the tools that it uses, through MCP;
- a manifest that says what can be configured, what wakes it and what it needs to access.

Turning it on brings all of it, and turning it off removes all of it. Nothing of a
capability is left in Runtime's code, because nothing was ever put there.

Not every capability needs code. Many ways of working with people can be written as
instructions, so someone who knows the work and does not program can also contribute.

## For whom

- **Who runs Runtime** chooses in the catalog what to install, and approves what each
  capability may access.
- **A product that uses Runtime** turns on what helps its customers, without asking us for a
  new feature.
- **Who writes a capability** solves their own need, and sees it used and improved by
  others.

## What it is, and what it is not

- **It is about knowing how to do something, not about a subject.** Negotiating a price is a
  capability. The catalog of who sells is a subject, and belongs to a service, in the
  `jarvix-services` repository.
- **It is the home of every capability.** The ones that come with Runtime and the catalog of
  the community's are here, in the same format. The first ones are also the example for
  whoever writes a new one.
- **It is not a second class.** A capability of the community can do what one of Runtime's own
  can.
- **It is not a place for what belongs to a single product.** That one stays with the
  product, which plugs it into Runtime by itself.

## A community that takes care of it

- Everything is open: the capabilities, the catalog and the conversation about them.
- Anyone proposes a capability or an improvement with a pull request.
- The catalog says exactly which version of each capability it offers, so nobody receives a
  change that they did not choose.
- Being in the catalog is not a guarantee. Whoever runs Runtime decides whom to trust, with a
  clear view of what each capability asks to access.

## Principles

- **The standard first:** we follow the open format as it is. What only Runtime needs stays in
  a part of its own, so a capability is not tied to us more than necessary.
- **One capability, one thing:** small and complete, instead of large and configurable for
  everything.
- **Nothing hidden:** a capability says what it does, what it needs and what it accesses.
- **People come first:** no capability gives Runtime the right to disturb someone who asked not
  to be contacted, or to mix what belongs to different customers.
- **Easy to begin:** writing the first capability takes an example and a text editor.

## How success is judged

- Someone outside our team publishes a capability, with no change in Runtime.
- A capability written for one product is used by another.
- Turning a capability off leaves nothing behind.
- The community improves capabilities that it did not write.
