---
layout: post
lang: en
title: "AI Agent Authentication and the Web at a Crossroads"
description: "How core principles for treating AI agents as delegates, emerging standards for API integrations, and Poppy's bridge to existing websites point to where the web diverges next."
date: 2027-01-01
organic: 60
translationOf: /2027/01/ai-agent-web-delegation.html
translated: 2027-01-01
translatedManually: true
image:
  feature: /2027/ai-agent-web-delegation-featured.jpg
tags:
  - AI Agents
  - Authentication
  - Security
  - OAuth
---

So far in this series, I have looked at how AI agents read and interact with public web pages in [Part 1](/2026/11/ai-agent-web-browsing.html), and how they sign in to websites that require login in [Part 2](/2026/12/ai-agent-web-login.html). Both posts deliberately set aside API integrations—including protocols like [MCP](https://modelcontextprotocol.io/) and [A2A](https://a2a-protocol.org/)—to focus on browser automation against existing HTML screens built for humans. In this final post, I explore how the gap between those two approaches can be closed, and what that means for how the web evolves from here.

<!-- excerpt -->

> [!TL;DR]
>
> When an AI agent signs in through browser automation, it looks indistinguishable from a human impersonation to the server. Across the industry, core principles are emerging to treat agents as independent delegates, backed by layered OAuth-based standardization for API integrations. Even for existing websites without APIs, protocols like Poppy are beginning to bridge OAuth scopes into cookies inside agent-dedicated browsers. Ultimately, monetization determines which channel a service picks: transaction- and workflow-driven domains move toward API integrations and cookie bridging, UI-centric experiences stay on the visual web, and publishers and long-tail sites look toward edge monetization and other new models.

As we saw in Part 2, browser-based sign-in flows go to great lengths to keep raw credentials away from the model—either by handing control to the human to type them in, or by having a password manager broker the input on the agent's behalf. Yet from the server's perspective, once the agent is signed in, its requests are still indistinguishable from a human user impersonating themselves. As I noted last time, that leaves the server unable to answer basic questions: how much access should this caller be granted, is it a human, a legitimate agent, or a malicious bot, and did the user actually consent to this action?

Breaking out of that deadlock requires a shift in mindset: giving AI agents their own identifiers and explicitly modeling them as verifiable delegates acting on a user's behalf. In this post, I trace the principles taking shape across the industry, look at where authentication and authorization stand for API integrations and how efforts are bridging them to browser automation, and examine where the web goes next.

## Core principles for agent authentication and authorization

Security agencies and standards bodies around the world are already actively debating the design principles needed to identify AI agents and delegate authority to them safely. Synthesizing the authentication and authorization essentials from initiatives such as the [10 design tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems) published by the [NIST NCCoE AI agent identity and authorization project](https://pages.nist.gov/nccoe-ai-identity/), along with work at the IETF, OpenID Foundation, and FIDO Alliance, yields the following core principles.

### Independent agent identity and attestation

If an agent piggybacks on a human account, the server cannot tell a legitimate agent apart from a malicious bot, let alone enforce agent-specific access controls. Agents therefore need an independent software identifier alongside cryptographic attestation proving they are a genuine, untampered instance.

### Short-lived, agent-specific credentials

Reusing a static password that stays valid until someone rotates it—or a session cookie that lasts until the user signs in again—extends the blast radius if it leaks and makes it hard to cut off only the agent. Short-lived, agent-specific tokens keep the damage from a leak minimal and let services revoke the agent on its own. And when a single task spans multiple internal components behind the service receiving a request, the architecture also needs safeguards so that a leaked token or misbehaving step cannot spread beyond that single operation.

### Clear delegation chains

Unless the server can tell a user's direct action from an agent acting on the user's behalf, it cannot apply agent-specific limits or monitoring. Separating the original user from the acting party inside the token makes that distinction possible. When one agent hands work off to another, there is an additional risk of losing track of who the ultimate principal is or passing unnecessary privileges downstream. Systems need to preserve the delegation chain while progressively narrowing permissions (attenuation) at each hop.

### Task-scoped least privilege

Handing an agent full account privileges invites unintended purchases or data deletion whenever it misunderstands an instruction or falls prey to prompt injection. Restricting permissions to only the actions and resources required for the current task prevents that fallout. Because traditional static OAuth scopes cannot easily express fine-grained rules like spending caps or which specific records may be viewed, services also need runtime checks that can evaluate contextual constraints on the fly.

### Explicit verification of human intent and consent

When an agent takes a wrong turn due to a mistake or an attack, irreversible actions such as finalizing a payment or canceling a contract cannot be undone. A server cannot simply take an agent's word that "the user approved this." Instead, it needs a way to cryptographically verify that the human reviewed and approved the concrete terms of the action.

### Immediate revocation in emergencies

Autonomous agents that go off the rails—or get hijacked by indirect prompt injection—can execute a burst of actions in seconds. Waiting for a token to expire naturally may be too late, so services need a way to immediately kill an agent's session or revoke its privileges the moment an anomaly is detected.

### End-to-end audit trails

If trouble or unauthorized activity occurs, teams cannot pinpoint the root cause or assign responsibility unless they can tell human actions apart from rogue agent behavior after the fact. High-stakes sectors such as finance, travel, and healthcare can only safely open their doors to agents once audit logs clearly tie every action back to the delegating user, the agent, the granted permissions, the user's consent, and what was actually executed.

## Standardization taking shape for API integrations

The building blocks for realizing these principles are coming together around [OAuth](https://oauth.net/2/), combining finalized RFCs and OpenID Final specifications with active IETF drafts and early-stage proposals. Here is how a representative set of those specifications fits together across a typical interaction.

First, when an agent connects to a service for the first time and needs to prove who it is, [SPIFFE](https://spiffe.io/) can be adapted to issue each workload a unique identifier (a SPIFFE ID) and a cryptographic certificate ([SVID](https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/#spiffe-verifiable-identity-document-svid)) that establishes both identity and attestation. Alongside it, [Client ID Metadata Documents (CIMD)](https://datatracker.ietf.org/doc/draft-ietf-oauth-client-id-metadata-document/)—currently an IETF draft—aims to eliminate per-service pre-registration by letting an agent use an HTTPS URL it controls as its `client_id` so the server can fetch its metadata dynamically. On top of that foundation, the agent obtains short-lived access tokens through [OAuth 2.1](https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/) (an IETF draft), using [MCP Authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization) when connecting to external tools, or the IETF draft [Cross-App Access (XAA / ID-JAG)](https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/) when bridging enterprise IdPs across external SaaS applications.

[Token Exchange](https://www.rfc-editor.org/rfc/rfc8693.html) lets the resulting token record both the original user (`sub`) and the acting party (`act`), keeping the delegation chain intact across multiple agents. When processing crosses components inside the same trust boundary, the IETF draft [Transaction Tokens](https://datatracker.ietf.org/doc/draft-ietf-oauth-transaction-tokens/) binds the context of a single transaction (`txn`) into an immutable token, while [Rich Authorization Requests (RAR)](https://www.rfc-editor.org/rfc/rfc9396.html) carries fine-grained constraints that static scopes cannot capture. At runtime, servers can query an external policy engine via [OpenID AuthZEN Authorization API 1.0](https://openid.net/specs/authorization-api-1_0.html)—approved as a Final Specification in January 2026—before allowing each action. For irreversible steps such as payments, discussions are underway to [merge AP2 and Verifiable Intent under the FIDO Alliance](https://fidoalliance.org/building-the-trust-layer-for-agentic-payments-with-ap2-and-verifiable-intent/), bringing together [AP2](https://blog.google/products-and-platforms/platforms/google-pay/agent-payments-protocol-fido-alliance/) and [Verifiable Intent](https://verifiableintent.dev/) to cryptographically prove that a human approved the specific terms.

If an agent is compromised or runs amok, [SSF 1.0](https://openid.net/specs/openid-sharedsignals-framework-1_0-final.html) and [CAEP 1.0](https://openid.net/specs/openid-caep-1_0-final.html) broadcast revocation signals to participating services in real time so sessions and permissions can be shut down immediately. Throughout the flow, telemetry and logging standards—the W3C Recommendation [W3C Trace Context](https://www.w3.org/TR/trace-context/), [OpenTelemetry GenAI Semantic Conventions](https://github.com/open-telemetry/semantic-conventions-genai), and [OCSF](https://schema.ocsf.io/)—attach `sub`, `act`, and `txn` to every record, giving teams a consistent trail of which agent acted on whose behalf and what it executed.

Separately from stacking these existing standards, [AAuth](https://www.aauth.dev/) aims to build a cohesive, agent-native authorization model from the ground up, incorporating sender proof via [HTTP Message Signatures](https://www.rfc-editor.org/rfc/rfc9421.html) and mid-task human approval. Standardization kicked off in November 2026 with the OpenID Foundation's [Agent Auth Working Group](https://openid.net/announcing-the-agent-auth-aauth-working-group/), alongside a separate individual IETF draft of the same name, [draft-rosenberg-oauth-aauth](https://datatracker.ietf.org/doc/draft-rosenberg-oauth-aauth/), that proposes OAuth 2.1 extensions.

## Where browser automation hits a wall

Taken together, these specifications offer a clear path to satisfying the principles above for API integrations. The user experience improves sharply too: instead of taking over a browser to type passwords into a login form, users review permissions on an OAuth consent screen and can revoke an agent's access independently whenever they want.

The catch is that all of this assumes a service exposes APIs or MCP endpoints and can validate tokens or signatures on every request. As long as an agent accesses the majority of existing websites—which have no API—through browser automation, those mechanisms cannot apply directly, pulling us straight back into the same impersonation model built on human session cookies.

## Poppy: Bridging OAuth to existing websites

Can the authorization model emerging for API integrations be bridged to browser automation? One active attempt is the [Personal Agent Protocol (Poppy)](https://personalagentprotocol.org/), led by Meta, Sierra, and others, with Version 1.0 already published. Poppy envisions a personal agent acting on an individual user's behalf across a service's APIs, conversational agents, and existing websites under a single authorization foundation. Here is how the [Poppy Version 1.0 specification](https://personalagentprotocol.org/docs/1.0/spec) works in three steps.

### Discovery and agent identification

First, the service publishes `/.well-known/poppy.json` and `/.well-known/oauth-protected-resource` (based on [OAuth 2.0 Protected Resource Metadata, RFC 9728](https://www.rfc-editor.org/rfc/rfc9728.html)) to declare which channels it supports—API, conversational agent, or web browser—and which OAuth authorization server it uses. The personal agent identifies itself with CIMD and sends a `Poppy-Session` header signed with a short-lived delegation key. When coordinating with bot defenses at a CDN or edge layer, it can also attach HTTP Message Signatures under [Web Bot Auth](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/). Because Poppy separates session continuity from account authentication, the agent is not signed in yet at this stage. Even so, including a pseudonymous, per-site user ID inside `Poppy-Session` lets it read public pages directly over HTTP or talk to unauthenticated APIs and conversational agents.

### Consent and delegation via OAuth 2.0

If calling an API advertised in `/.well-known/poppy.json` fails due to missing authentication or insufficient permissions, the service returns HTTP `401` or `403` with a `WWW-Authenticate` header specifying the required scopes. Even during browser automation, when the agent hits an action that requires login or triggers a permission error, it kicks off an OAuth authorization flow instead of signing in directly inside the browser it controls.

In either case, the agent pauses here and asks the user to step in. Using the service's existing [OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749.html) authorization server discovered via `/.well-known/oauth-protected-resource`, it starts an Authorization Code flow with [PKCE](https://www.rfc-editor.org/rfc/rfc7636.html)—or [Device Authorization Grant](https://www.rfc-editor.org/rfc/rfc8628.html) for cross-device flows—and opens the authorization screen in the user's regular browser or presents a verification link.

In principle, the user rather than the agent signs in directly to the service, reviews the requested scopes, and grants consent. Because the `access_token` and `refresh_token` issued to the agent are independent of the human's browser session, the service or user can revoke the agent's access on its own whenever needed.

### Channel-based execution and bridging to cookies

For API integrations, Poppy supports [OpenAPI](https://www.openapis.org/), [MCP](https://modelcontextprotocol.io/), and the service's own conversational agents. Services can optionally pair these with [Agent Skills](https://personalagentprotocol.org/docs/1.0/spec#agent-context) instructions to explain how to combine multiple API calls to complete a task. When those endpoints exist, the personal agent executes the task directly with its OAuth token. What sets Poppy apart is how it handles services that do not yet have APIs and can only be operated through existing HTML screens in a browser.

Poppy defines a mechanism to issue a session cookie—scoped identically to the OAuth access token—specifically to the agent's dedicated browser. First, the agent-controlled browser opens the `browser_session_endpoint` declared in `poppy.json` to obtain a one-time code. Next, the agent itself authorizes that code by presenting its `Poppy-Session` header and an agent-issued access token carrying the `poppy:browser-sign-in` scope. Finally, the browser submits the code and receives its session cookie. The access token issued to the agent never passes through the browser, and the specification forbids enrolling the user's own regular browser in this flow. As a result, even when the agent operates HTML pages through a browser, the server can clearly distinguish it from a human visit and enforce only the scopes approved through OAuth.

Viewed this way, Poppy shows that the technical foundation for accepting agents safely through browser automation—anchored in OAuth—is starting to take shape. Its documentation also champions [Progressive adoption](https://personalagentprotocol.org/docs/introduction): services do not need to stand up an OAuth infrastructure or custom APIs on day one, and can begin with unauthenticated public pages or existing web UIs. Once account actions are needed, they can layer on OAuth and cookie-based permission controls, and later add APIs, MCP, or conversational agents at their own pace—letting each service choose whether to stay on cookies or expand into API integrations.

## Where the web diverges from here

So which channel should your service plan for: API integrations or browser automation? Rebuilding and maintaining every screen and workflow of an existing web service as external APIs overnight is rarely realistic. Keeping existing web UIs intact and gradually accepting agents through mechanisms like Poppy is a practical path. On the other hand, for high-volume core workflows like modifying reservations or processing orders, letting agents call structured APIs or MCP endpoints directly beats driving HTML screens—it is far more resilient to UI changes, cheaper to run, and clearer from a security standpoint.

According to [Imperva's 2026 Bad Bot Report](https://www.imperva.com/resources/resource-library/reports/2026-bad-bot-report/), automated traffic climbed from 51% in the 2025 report to 53% of all global web traffic, surpassing human visits. Because the ad-supported web model relies on humans opening pages in a browser and looking at screens, it becomes harder to sustain when bots and AI agents make up more than half of all traffic. Ultimately, what determines which path each service takes is less about architectural elegance and more about its business model—how it monetizes.

In fact, ways to monetize agent traffic directly are already spreading. In commerce, Google and partners are advancing the [Universal Commerce Protocol (UCP)](https://ucp.dev/), while OpenAI, Stripe, and others co-developed the [Agentic Commerce Protocol (ACP)](https://agenticcommerce.dev/) to standardize agent-led purchasing. Meanwhile, [x402](https://x402.org/)—a Coinbase-originated micropayment specification built on HTTP `402 Payment Required`—is gaining traction as well. Once API-based monetization settles in, e-commerce and travel booking services whose value lies directly in completing transactions will have a strong case for investing in dedicated APIs, MCP endpoints, and proper agent authentication. The same logic applies to telecom and subscription services with heavy routine workflows such as plan changes and billing checks, regulated sectors like finance, insurance, and healthcare that demand strict access control and audit trails, and developer platforms that already expose CLIs and APIs—combining cookie bridging for legacy portals with authenticated API integrations.

By contrast, collaborative workspaces like document editors and design tools, as well as social networks and communities centered on human interaction, derive their value from people actively spending time on screen, so the visual web UI will likely remain their primary arena. Meanwhile, news outlets, blogs, and smaller long-tail sites have historically depended on human-viewed ads and often lack both the budget and the incentive to build OAuth authorization servers or custom APIs; they will likely be pushed to explore new monetization models. Edge-layer payment tools are already emerging under CDNs, such as Cloudflare's private beta [Pay Per Crawl](https://blog.cloudflare.com/introducing-pay-per-crawl/) and [Monetization Gateway](https://blog.cloudflare.com/monetization-gateway-beta/)—which uses stablecoin payments over x402 to charge for pages, datasets, APIs, and MCP tools behind Cloudflare, moving from a July 2026 waitlist to a US closed beta in September 2026. For publishers and long-tail sites, edge monetization could become a realistic way to survive the agent era rather than simply having their traffic consumed for free.

{% ImageFigure "/images/2027/ai-agent-web-delegation-web-map-en.png", "How web services diverge based on transaction automation value and reliance on visual UI" %}

## Wrap-up

Across these three posts, we have traced how AI agents interact with the web. Part 1 looked at how they read and operate public pages, while Part 2 showed that even as providers work to keep raw passwords away from models, server-side requests still look like user impersonations riding on human session cookies.

As this post has shown, the principles for treating agents as safe delegates and the OAuth-centered standards for API integrations are already advancing at every layer, and efforts like Poppy are starting to bridge OAuth to existing websites. Going forward, a clear divergence is taking shape: services where automating transactions and workflows pays off will shift toward dedicated APIs and MCP, services that want to preserve existing web UIs can adopt cookie bridging, UI-centric products will stay focused on human visual experiences, and publishers and long-tail sites will adapt through edge monetization and other new models.

Which channels you open to AI agents—and how you exchange value for access—is no longer just a technical detail. Authentication design is becoming directly tied to how web services shape their business models for what comes next.
