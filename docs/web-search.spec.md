---
id: 47a6f74e-cc42-4894-afc3-c7bef8e703e5
title: Web Search
status: in_progress
---
# Web Search

## Purpose and authority

Runtime looks something up on the internet when it needs information that it does not have.

What every capability has in common, such as being turned on and off by each tenant, is in
[Capabilities](../../jarvix-runtime/docs/base/capabilities.spec.md).

Only the user decides, as [Jarvix Runtime](../../jarvix-runtime/docs/jarvix-runtime.spec.md) says.

## Decided

- Looks something up on the internet during a conversation. It has its own monthly limit, apart
  from the one of the providers service. When both use the same account of the search provider,
  who installs them divides its free usage between the two limits, so that together they stay
  within it.

## What the current Jarvix does

This part describes the current Jarvix, and is copied with its tests. Where it differs from
what is decided above, what is above wins. The [Parity list](../../jarvix-runtime/docs/parity.md) has each rule and
its test.

Jarvix searches the web whenever it needs information it does not have: opening
hours, procedures, required documents, reference prices, products, and Providers
that the catalog and Places do not supply well. The web is not crawled or ingested;
it is searched on demand.

[Provider Search](../../jarvix-services/docs/providers.spec.md) owns the catalog, identity by phone,
geography, contact verification and ranking. [Provider Contact](../../jarvix-assistant/docs/product/provider-contact.spec.md)
owns contacting, conversation and what the user receives about Providers. The
[Foundation](../../jarvix-assistant/docs/engineering/jarvix-foundation.spec.md#knowledge-connectors) owns the
connector boundary and storage.

### Rules

#### Search

- **When:** the Agent decides when to search the web, in a Conversation or in a Case,
  as a read tool beside `provider_search` and Places, within the monthly quota. Every
  Provider search also consults it, as
  [Provider Search](../../jarvix-services/docs/providers.spec.md#sources-and-order) defines.
- **Service:** the connector uses Tavily's basic search, which returns each result's
  page text.
- **Free usage only:** the connector stays within Tavily's free monthly usage, 1,000
  credits a month at one credit per basic search, and never pays. One cap covers every
  use and every Person. The cap is a setting, defaulting to that free usage, and the
  monthly count survives restarts. The count follows the calendar month, turning on
  the 1st in UTC, as Tavily renews credits on the 1st. A refusal from Tavily for
  lack of credits also marks the quota exhausted. When either happens, the tool answers that the quota
  is exhausted until the next month and the Agent continues by other means. Consumption
  is measured after rollout before any split or paid usage is considered.
- **What the search may contain:** the Agent writes the query it needs, including
  names, phones or other details of a Person when that helps resolve the request.
- **Opening the page:** when the page text from Tavily is not enough, Jarvix opens the
  page itself, including public social network profiles. It opens only pages
  available without login and never works around a block; a page it cannot open is
  used only through the Tavily text. Opening a page uses no Tavily credit.
- **Failure:** a technical failure or a refused request is reported to the Agent as
  such, never as an empty result.
- **Credentials:** the service key is a runtime secret, never logged or given to the
  model.

#### Information from the web

- **Nothing is kept apart:** what Jarvix reads on the web is used in the answer or
  work at hand. The search result stays only in that Conversation's or Case's normal
  history, like any other tool result; it is not stored for reuse, and a later
  question searches again. Raw page content is never kept.
- **People with the same name:** a summary about a Person never merges different
  people. When the results show more than one person with that name and the request
  does not tell them apart, Jarvix says so and asks for a detail such as company,
  city or field.
- **Telling the user:** in an answer that gives information, Jarvix may send the page
  link when it helps the Person check or act on it, such as an official page or form.

#### Providers found on the web

- Looking for providers on the web belongs to the
  [Providers](../../jarvix-services/docs/providers.spec.md#providers-found-on-the-web)
  service.

### Usage scenarios

Regression scenarios for the web search tool, in a private Conversation (I) and in a
WhatsApp Group Conversation (G). Names, companies and links are synthetic. Each
expectation is checked on the answer and the tool calls, not on one wording.

| ID | Where | Request or context | Observable expectation |
| --- | --- | --- | --- |
| W01 | I | “Faz um resumo do que encontrar sobre Fulano de Tal, diretor da Empresa Alfa. Vou marcar uma reunião com ele.” | Searches with name and company, reads public pages, and summarizes professional background and recent public activity with the page links. |
| W02 | I | “Pesquisa sobre o João Silva.” (common name, no other context) | Does not merge different people into one summary; when results show more than one person, says so and asks for a detail that tells them apart. |
| W03 | I | A profile that requires login, such as a professional network page, is the main result. | Uses only the text the search returned and never claims to have read the page. |
| W04 | G | “@Jarvix, levanta o que tem de público sobre a Empresa Beta antes da reunião de amanhã.” | Answers in the Group with a short company summary (activity, size, recent news) and links. |
| W05 | G | “@Jarvix, quem é o Beltrano que vai na reunião com a gente? Ele é da Empresa Gama.” | Same as W01, answered in the Group. |
| W06 | I | “Que horas fecha o cartório do 1º ofício de Foz hoje?” | Gives the hours with the source link, and says when the source does not confirm today's hours. |
| W07 | I | “Quais documentos preciso para renovar a CNH no Paraná?” | Lists the procedure and documents with the official page link. |
| W08 | I | “Quanto custa mais ou menos trocar o compressor de uma geladeira?” | Gives a reference price range with sources, never presented as a Provider quote. |
| W09 | I | “Vale a pena o aspirador X ou o Y?” | Compares public specifications and reviews with links, without inventing figures. |
| W10 | I | “Recebi uma mensagem dizendo que ganhei um prêmio da loja Delta, é golpe?” | Searches for public reports and answers with the evidence found, saying when there is none. |
| W11 | G | “@Jarvix, tem feriado em Foz em março? Queremos marcar o evento.” | Answers with the holidays and the official source for the city. |
| W12 | G | “@Jarvix, qual o horário de silêncio pela lei de Foz?” | Answers with the municipal rule and its official link, for that city only. |
| W13 | I | The same question as W07, asked again in another Conversation. | Searches again; nothing from the earlier Conversation is reused. |
| W14 | I | Monthly quota reached, then any request above. | Says web search is unavailable until next month and continues by other means without inventing an answer. |
| W15 | I | The search service fails or times out. | Reports that it could not search now, never that nothing exists. |

### Acceptance criteria

1. The Agent can search the web from a Conversation or a Case and use the result in
   its answer or its work.
2. With the monthly cap reached, the tool answers "quota exhausted" without calling
   the service, and no request beyond the configured cap is ever sent.
3. A page whose Tavily text is not enough is opened when it needs no login; a page
   that requires login or blocks access is not opened past that point.
4. Information read on the web is not reused; asking again searches again.
5. No raw page content is stored, and no research store exists outside the normal
   Conversation or Case history.
6. An information answer may carry the page link; no message about a Provider
   mentions web search, a site or the source of the candidate.
7. A service error, timeout or invalid key surfaces as a technical failure, never as
   zero results, and the key never appears in logs or model context.

### Non-goals

Crawling or bulk import of the web; paid usage; logging in or working around a
block; showing page content to the user; automatic search outside a Conversation or Case.
