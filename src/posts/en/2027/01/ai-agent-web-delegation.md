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

So far in this series, I have looked at how AI agents read and interact with public web pages in [Part 1](/2026/11/ai-agent-web-browsing.html), and how they sign in to websites that require login in [Part 2](/2026/12/ai-agent-web-login.html). Both posts deliberately set aside API integrations—including protocols like [MCP](https://modelcontextprotocol.io/) and [A2A](https://a2a-protocol.org/)—to focus on browser automation against existing HTML screens built for humans. In this final post, I look through the lens of AI agent authentication and authorization—covering standardization for API integrations and how it can bridge to browser automation—to see how the web might evolve from here.

<!-- excerpt -->

> [!TLDR]
>
> When an AI agent signs in through browser automation, it looks indistinguishable from a human impersonation to the server. OAuth-based standardization and bridges to existing websites like Poppy are starting to let services welcome agents as delegates instead. Ultimately, monetization shapes which approach each service takes—from API integrations and cookie bridging to visual web UIs and edge monetization.

As we saw in Part 2, browser-based sign-in flows go to great lengths to keep raw credentials away from the model—either by handing control to the human to type them in, or by having a password manager broker the input on the agent's behalf. Yet from the server's perspective, once the agent is signed in, its requests are still indistinguishable from a human user accessing the site—still effectively impersonation. As things stand, the server cannot answer basic questions: how much access should this caller be granted, is it a human, a legitimate agent, or a malicious bot, and did the user actually consent to this action?

Breaking out of that deadlock requires mechanisms that give AI agents their own identifiers and treat them as verifiable delegates acting on a user's behalf. From here, I start from the principles taking shape across the industry and walk through both the emerging standards and efforts to bridge them to the existing web.

## Core principles for agent authentication and authorization

Security agencies and standards bodies around the world are already actively debating the design principles needed to identify AI agents and delegate authority to them safely. Examples include the [10 design tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems) published by the [NIST NCCoE AI agent identity and authorization project](https://pages.nist.gov/nccoe-ai-identity/), alongside ongoing work at the IETF, OpenID Foundation, and FIDO Alliance. Distilling the essentials that tie directly to authentication and authorization gives us the following core principles.

### Independent agent identity and attestation

If an agent piggybacks on a human account, the server cannot tell a legitimate agent apart from a malicious bot, let alone enforce agent-specific access controls. Agents therefore need an independent software identifier alongside cryptographic attestation proving they are a genuine, untampered instance.

### Short-lived, agent-specific credentials

Reusing a static password that stays valid until someone rotates it—or a session cookie that lasts until the user signs in again—extends the blast radius if it leaks and makes it hard to cut off only the agent. Short-lived, agent-specific tokens keep the damage from a leak minimal and let services revoke the agent on its own. And when a single task spans multiple internal components behind the service receiving a request, the architecture also needs safeguards so that a leaked token or misbehaving step cannot spread beyond that single operation.

### Clear delegation chains

Unless the server can tell a user's direct action from an agent acting on the user's behalf, it cannot apply agent-specific limits or monitoring. Recording the original user and the acting party separately inside the token makes that distinction possible. When one agent hands work off to another, there is an additional risk of losing track of who the ultimate principal is or passing unnecessary privileges downstream. Systems need to preserve the delegation chain while progressively narrowing permissions (attenuation) at each hop.

### Task-scoped least privilege

Handing an agent full account privileges invites unintended purchases or data deletion whenever it misunderstands an instruction or falls prey to prompt injection. Restricting permissions to only the actions and resources required for the current task prevents that fallout. Because traditional static OAuth scopes cannot easily express fine-grained rules like spending caps or which specific records may be viewed, services also need runtime checks that can evaluate contextual constraints on the fly.

### Explicit verification of human intent and consent

When an agent takes a wrong turn due to a mistake or an attack, irreversible actions such as finalizing a payment or canceling a contract cannot be undone. A server cannot simply take an agent's word that "the user approved this." Instead, it needs a way to cryptographically verify that the human reviewed and approved the concrete terms of the action.

### Immediate revocation in emergencies

Autonomous agents that go off the rails—or get hijacked by indirect prompt injection—can execute a burst of actions in seconds. Waiting for a token to expire naturally may be too late, so services need a way to immediately kill an agent's session or revoke its privileges the moment an anomaly is detected.

### End-to-end audit trails

If trouble or unauthorized activity occurs, teams cannot pinpoint the root cause or assign responsibility unless they can tell human actions apart from rogue agent behavior after the fact. High-stakes sectors such as finance, travel, and healthcare can only safely open their doors to agents once audit logs clearly tie every action back to the delegating user, the agent, the granted permissions, the user's consent, and what was actually executed.

## Standardizing AI agent authentication and authorization for API integrations

The building blocks for realizing these principles are coming together around [OAuth](https://oauth.net/2/), combining specifications with distinct roles across the stack. Here is how a representative set of those specifications fits together in an envisioned flow combining finalized standards with drafts still in progress.

First, when an agent connects to a service for the first time and needs to prove who it is, proposals are exploring adapting [SPIFFE](https://spiffe.io/) to issue each workload a unique identifier (a SPIFFE ID) and a cryptographic certificate ([SVID](https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/#spiffe-verifiable-identity-document-svid)) that establishes both identity and attestation. Alongside it, [Client ID Metadata Documents (CIMD)](https://datatracker.ietf.org/doc/draft-ietf-oauth-client-id-metadata-document/) aims to eliminate per-service pre-registration by letting an agent use an HTTPS URL it controls as its `client_id` so the server fetches its metadata directly from that URL. On top of that foundation, the agent obtains short-lived access tokens through [OAuth 2.1](https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/)—using [MCP Authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization) when connecting to external tools, or [Cross-App Access (XAA / ID-JAG)](https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/) when bridging enterprise IdPs across external SaaS applications. When static scopes are too coarse, [Rich Authorization Requests (RAR)](https://www.rfc-editor.org/rfc/rfc9396.html) carries fine-grained constraints directly in the authorization request.

When an agent hands work off to another service or a downstream agent, [Token Exchange](https://www.rfc-editor.org/rfc/rfc8693.html) swaps the token for a new one that records both the original user (`sub`) and the acting party (`act`), keeping the delegation chain intact across multiple agents. When processing crosses components inside the same trust boundary, [Transaction Tokens](https://datatracker.ietf.org/doc/draft-ietf-oauth-transaction-tokens/) binds the context of a single operation and its transaction ID (`txn`) into an immutable token.

At runtime, servers can query an external policy engine via [OpenID AuthZEN Authorization API 1.0](https://openid.net/specs/authorization-api-1_0.html) before allowing each action. For irreversible steps such as payments, discussions are underway to [merge AP2 and Verifiable Intent under the FIDO Alliance](https://fidoalliance.org/building-the-trust-layer-for-agentic-payments-with-ap2-and-verifiable-intent/), bringing together [AP2](https://blog.google/products-and-platforms/platforms/google-pay/agent-payments-protocol-fido-alliance/) and [Verifiable Intent](https://verifiableintent.dev/) to cryptographically prove that a human approved the specific terms.

If an agent is compromised or runs amok, [SSF 1.0](https://openid.net/specs/openid-sharedsignals-framework-1_0-final.html) and [CAEP 1.0](https://openid.net/specs/openid-caep-1_0-final.html) broadcast revocation signals to participating services in real time so sessions and permissions can be shut down immediately. Throughout the flow, approaches are also being explored to correlate `sub`, `act`, and `txn` with telemetry and logging standards—such as [W3C Trace Context](https://www.w3.org/TR/trace-context/), [OpenTelemetry GenAI Semantic Conventions](https://github.com/open-telemetry/semantic-conventions-genai), and [OCSF](https://schema.ocsf.io/)—so teams can trace which agent acted on whose behalf and what it executed.

Separately from stacking these existing standards, [AAuth](https://www.aauth.dev/) aims to build a cohesive, agent-native authorization model from the ground up, incorporating sender proof via [HTTP Message Signatures](https://www.rfc-editor.org/rfc/rfc9421.html) and mid-task human approval. Standardization kicked off in November 2026 with the OpenID Foundation's [Agent Auth Working Group](https://openid.net/announcing-the-agent-auth-aauth-working-group/).

## Where agent browser automation hits a wall

Taken together, these API integration specifications offer a clear path to satisfying the principles above even for agent access. The user experience improves sharply too: instead of taking over a browser to type passwords into a login form, users review permissions on an OAuth consent screen and can revoke an agent's access independently whenever they want.

The catch is that all of this assumes a service exposes APIs or MCP endpoints and can validate tokens or signatures on every request. None of these mechanisms can be applied directly to the vast majority of existing websites that lack an API, leaving browser-based sign-in stuck in the same human-impersonation model built on session cookies.

## Poppy: Bridging OAuth to existing websites

Can the authorization model emerging for API integrations be bridged to browser automation? One notable effort is the [Personal Agent Protocol (Poppy)](https://personalagentprotocol.org/), led by Meta, Sierra, and others, with Version 1.0 already published. Poppy is a protocol that lets a personal agent act on an individual user's behalf across a service's APIs, conversational agents, and existing websites. It supports unauthenticated session management out of the box, and connects to OAuth-based authorization whenever account actions are needed.

To see Poppy in action, you can try the live demo site [Print with Poppy](https://printwithpoppy.com/) from a Poppy-compatible agent like [Muse](https://ai.meta.com/muse/). As of January 2027, the demo runs on version 0.4 of the specification for API-based ordering only and does not yet implement the browser cookie-bridging flow described below, but it operates as a live store where you can actually purchase photo prints for US delivery.

{% ImageFigure "/images/2027/ai-agent-web-delegation-printwithpoppy.png", "Print with Poppy (printwithpoppy.com), a live demo site supporting Poppy" %}

From here, let's walk through the [Poppy Version 1.0 specification](https://personalagentprotocol.org/docs/1.0/spec) in three steps.

### Discovery and agent identification

First, the service publishes `/.well-known/poppy.json` and `/.well-known/oauth-protected-resource` (based on [OAuth 2.0 Protected Resource Metadata, RFC 9728](https://www.rfc-editor.org/rfc/rfc9728.html)) to declare which channels it supports—API, conversational agent, or web browser—and which OAuth authorization server it uses. The personal agent identifies itself with CIMD and sends a signed `Poppy-Session` header. When coordinating with bot defenses at a CDN or edge layer, it can also attach HTTP Message Signatures under [Web Bot Auth](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/). Because Poppy separates session continuity from account authentication, the agent is not signed in yet at this stage. Even so, carrying a pseudonymous, per-site user ID (consistent on the same site, yet unlinkable across sites) in the session lets it read public pages directly over HTTP or talk to unauthenticated APIs and conversational agents.

### Consent and delegation via OAuth 2.0

If calling an API advertised in `/.well-known/poppy.json` fails due to missing authentication or insufficient permissions, the service returns HTTP `401` or `403` with a `WWW-Authenticate` header specifying the required scopes. Even during browser automation, when the agent hits an action that requires login or triggers a permission error, it kicks off an OAuth authorization flow instead of signing in directly inside the browser it controls.

In either case, the agent pauses here and asks the user to step in. Using the service's existing [OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749.html) authorization server, it starts an Authorization Code flow with [PKCE](https://www.rfc-editor.org/rfc/rfc7636.html)—or [Device Authorization Grant](https://www.rfc-editor.org/rfc/rfc8628.html) for cross-device flows—and opens the authorization screen in a browser or presents a verification link. The user signs in to the service, reviews the requested scopes, and grants consent. Because the access and refresh tokens issued to the agent are independent of the human's session, the service or user can revoke the agent's access on its own whenever needed.

### Channel-based execution and bridging to cookies

Outside the browser, Poppy supports API integrations via [OpenAPI](https://www.openapis.org/) and [MCP](https://modelcontextprotocol.io/), as well as the service's own conversational agents. Services can optionally pair these with [Agent Skills](https://personalagentprotocol.org/docs/1.0/spec#agent-context) instructions to explain how to combine multiple API calls to complete a task. When those endpoints exist, the personal agent executes the task directly with its OAuth token. What sets Poppy apart is how it handles services that do not yet have APIs and can only be operated through existing HTML screens in a browser.

Poppy defines a mechanism to issue a session cookie—scoped identically to the OAuth access token—specifically to the agent's dedicated browser. First, that browser opens the `browser_session_endpoint` declared in `poppy.json` to obtain a one-time code. Next, the agent itself authorizes that code by presenting its `Poppy-Session` header and an agent-issued access token carrying the `poppy:browser-sign-in` scope. Finally, the browser submits the code and receives its session cookie. The access token issued to the agent never passes through the browser, and the specification forbids enrolling the user's own regular browser in this flow. As a result, even when the agent operates HTML pages through a browser, the server can clearly distinguish it from a human visit and enforce permissions according to the scopes approved through OAuth. However, on sites that cannot enforce scopes per cookie on the server, the specification also allows issuing a session cookie with full account access, provided the consent screen makes this clear and obtains the user's approval. Even then, the server can still identify the session as agent access.

Viewed this way, Poppy shows that the technical foundation for accepting agents safely through browser automation—anchored in OAuth—is starting to take shape. Its documentation also champions [progressive adoption](https://personalagentprotocol.org/docs/introduction): services do not need to stand up an OAuth infrastructure or custom APIs on day one, and can begin with unauthenticated public pages or existing web UIs. Once account actions are needed, they can layer on OAuth and cookie-based permission controls, and later add APIs, MCP, or conversational agents at their own pace—letting each service choose whether to stay on cookies or expand into API integrations.

## Where the web goes from here

So should your service accept agent access through API integrations or browser automation? Rebuilding and maintaining every screen and workflow of an existing web service as external APIs overnight is rarely realistic. Keeping existing web UIs intact and gradually accepting agents through mechanisms like Poppy is a practical path. On the other hand, for high-volume core workflows like modifying reservations or processing orders, letting agents call structured APIs or MCP endpoints directly beats driving HTML screens—it is far more resilient to UI changes, cheaper to run, and clearer from a security standpoint.

According to [Imperva's 2026 Bad Bot Report](https://www.imperva.com/resources/resource-library/reports/2026-bad-bot-report/), automated traffic climbed from 51% in the 2025 report to 53% in the 2026 report, surpassing human visits. Moreover, while traditional search crawlers drove human visitors back to websites, [Cloudflare's research](https://blog.cloudflare.com/ai-search-crawl-refer-ratio-on-radar/) shows that AI crawlers and agents read vast numbers of pages while sending far fewer human referrals in return. Because the ad-supported web model relies on humans opening pages in a browser and looking at screens, it becomes harder to sustain when automated traffic that generates no ad revenue accounts for more than half of all visits. Ultimately, what determines which path each service takes is less about architectural elegance and more about its business model—how it monetizes. Mapping each category along two axes—the value of automation and reliance on web UI—yields the following picture.

{% ImageFigure "/images/2027/ai-agent-web-delegation-web-map-en.png", "How web services diverge based on automation value and reliance on web UI" %}

Starting in the top-left quadrant, ways to monetize agent traffic directly are already spreading. In commerce, Google and partners are advancing the [Universal Commerce Protocol (UCP)](https://ucp.dev/), while OpenAI, Stripe, and others co-developed the [Agentic Commerce Protocol (ACP)](https://agenticcommerce.dev/) to standardize agent-led purchasing. Once API-based monetization settles in, e-commerce and travel booking services whose value lies directly in completing transactions, telecom and subscription services with heavy routine workflows such as plan changes and billing checks, and developer platforms that already expose CLIs and APIs will all have a strong case for investing in dedicated APIs, MCP endpoints, and authentication and authorization for them.

In the top-right quadrant, even where automation is valuable, sectors that demand strict access control and audit trails—such as finance, insurance, and healthcare—along with enterprise SaaS portals built around complex admin UIs rely heavily on existing web screens and cannot easily convert everything into APIs overnight. For these services, a practical path is to preserve legacy portals through cookie bridging while gradually expanding into authenticated API integrations.

In the bottom-right quadrant, collaborative workspaces like document editors and design tools, as well as social networks and communities centered on human interaction, derive their value from people actively spending time on screen, so the visual web UI will likely remain their primary arena.

Finally, in the bottom-left quadrant, news outlets, blogs, and smaller long-tail sites have historically depended on human-viewed ads and often lack both the budget and the incentive to build OAuth authorization servers or custom APIs; they will likely be pushed to explore new monetization models. Already, [x402](https://x402.org/)—a Coinbase-originated micropayment specification built on HTTP `402 Payment Required`—is gaining traction. Edge-layer payment tools are emerging alongside it under CDNs, such as Cloudflare's private beta [Pay Per Crawl](https://blog.cloudflare.com/introducing-pay-per-crawl/) and [Monetization Gateway](https://blog.cloudflare.com/monetization-gateway-beta/)—which uses x402 to charge for pages, datasets, APIs, and MCP tools and entered a US closed beta in September 2026. For publishers and long-tail sites, edge monetization could become a realistic way to survive the agent era rather than simply having their traffic consumed for free.

## Wrap-up

Across these three posts, we have traced how AI agents interact with the web. Part 1 looked at how they read and operate public pages, while Part 2 showed that even as providers work to keep raw passwords away from models, server-side requests still look like impersonations riding on human session cookies.

As this post has shown, the mechanisms to treat agents as delegates rather than impersonators are already taking shape—both through standards for API integrations and through bridges like Poppy for existing websites. That does not necessarily mean every site will turn into an API. Services whose value centers on transactions and routine workflows are poised to shift toward dedicated APIs and MCP, while sectors that rely heavily on existing screens—such as finance and enterprise SaaS—are likely to start with cookie bridging and expand into APIs gradually. Products built around human screen time will likely remain focused on visual web UIs, and ad-supported publishers and informational sites may explore new ways to get paid, such as edge monetization.

Authentication design is no longer just a technical choice—it is becoming directly tied to how web services shape their direction and business models. How the web evolves from here depends on the choices and business ideas you bring to it. Let's keep a close eye on how this space unfolds.
