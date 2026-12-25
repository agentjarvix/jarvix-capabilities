---
id: 079f5c6e-231f-40f5-a3b1-f3d1cd3c18b0
title: Media Reading
status: in_progress
---
# Media Reading

## Purpose and authority

Runtime listens to the audio, sees the photos and reads the PDFs that people send.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Listens to audio, sees photos and reads PDFs received in the conversation. Each tenant turns
  it on or not. When it is off, Runtime says it reads only text.
- PDFs are read by the Docling that already runs in the cluster, as in Jarvix.

## From the current Jarvix

These rules are copied, with their tests. The number is the one of the
[Parity list](../../jarvix-runtime/docs/parity.md), which has the whole rule.

- Everything is read when it arrives, before the reply, in private and in groups. Each image of
  a card is described separately. (CONV-138)
- A first short reply goes out before the reading when the message is for Runtime. (CONV-050)
- An audio is transcribed in the language of its conversation, with the person's recent texts as
  a hint. (CONV-139, MEDIA-014)
- A photo has all its visible text transcribed first, such as names, amounts and dates, and is
  then described. (MEDIA-015)
- A PDF is read when it arrives, and its text can be consulted later. Other files are kept and
  not read. A PDF without text counts as not read. (CONV-051, CONV-152)
- A video is kept and can be sent back, and is not watched. Runtime says so and never claims to
  have seen it. (CONV-141)
- A file within the size limit of the channel is read whole. (CONV-142)
- What could not be read is marked with the reason, and only a successful reading removes the
  mark. A failure of the service that reads is a failure to read, and not an empty text.
  (MEDIA-013, MEDIA-016)
- What the other side of a piece of work sends is read before the work goes on. When it could
  not be read, the work goes on knowing that, and who asked is never asked what the audio says.
  (CASE-073)
- Work reads only the files that are part of it. (CASE-078)
