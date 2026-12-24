---
id: 586cdb82-1354-4660-8851-7d1aca020ed3
title: Interview
status: ready
---
# Interview

## Purpose and authority

Envoy talks with someone to gather what the application needs to know.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-envoy/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Envoy](../../jarvix-envoy/docs/jarvix-envoy.spec.md) says.

## Decided

- Talks to gather the information the application asked for, and returns it filled in.

## From the current Jarvix

Jarvix does not have it as a capability. How a request says which data it wants back is in
[Work and Requests](../../jarvix-envoy/docs/base/work-and-requests.spec.md).
