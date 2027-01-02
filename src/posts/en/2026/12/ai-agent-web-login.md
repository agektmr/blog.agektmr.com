---
layout: post
lang: en
title: "How AI Agents Sign In to Your Website"
description: "How do AI agents sign in to websites that have login screens built for humans? This post looks at how OpenAI, Anthropic, Meta, and Google handle credentials, and why, from the server's perspective, it is still the agent impersonating the user."
date: 2026-12-13
organic: 60
translationOf: /2026/12/ai-agent-web-login.html
translated: 2026-12-13
translatedManually: true
image:
  feature: /2026/ai-agent-web-login-featured.jpg
tags:
  - AI Agents
  - Authentication
  - Security
  - Browsers
---

In the [previous post](/2026/11/ai-agent-web-browsing.html), I looked at how AI agents read and interact with public web pages from four angles: direct URL fetching and Markdown conversion, headless browsers and identification at the edge, browser use, and WebMCP. But the moment an agent steps into a user's personal account to do things like "book a flight with my miles," "request a return from my order history," or "check my current plan," it hits a big wall it can't avoid: signing in.

<!-- excerpt -->

This post is not about API integrations, such as backend APIs or CLIs offered to developers, or connecting to remote MCP servers with OAuth tokens. It is about how AI agents use some kind of browser to access ordinary websites with login screens built for humans, and how they get signed in.

From a user's point of view, it is tempting to think, "Why not just give the AI my username and password?" But doing so risks leaking the raw password into prompt history, screenshots, the context window, and even the model's training pipeline. There is also the risk that an indirect prompt injection hidden in a malicious web page sends it somewhere else. That is why AI agent providers and security vendors now follow a design principle of keeping raw credentials such as passwords away from the LLM as much as possible, combining isolation mechanisms with human-in-the-loop flows to make sign-in work.

## Current approaches in AI agent browsers

So what architectures do AI agents actually use to get past website logins? Let's look at representative approaches from the perspective of where credentials are kept and where the boundary that isolates them from the model sits.

### OpenAI / ChatGPT

Since OpenAI [shut down its standalone ChatGPT Atlas browser](https://help.openai.com/en/articles/20001371-evolving-atlas-into-chatgpt-for-browser-based-agentic-work) in August 2026, it has offered two kinds of browsers: ones that run locally on your own machine and one that runs in the cloud. On the local side, it offers [ChatGPT Built-in Browser](https://help.openai.com/en/articles/20001277-using-the-built-in-browser-in-the-chatgpt-desktop-app), built into the [ChatGPT desktop app](https://openai.com/chatgpt/download/), and an official [browser extension](https://chromewebstore.google.com/detail/chatgpt/hehggadaopoacecdllhhajmbjkdcmajg) that lets ChatGPT operate the Chrome (or other) browser you already use. The built-in browser has its own local profile, separate from your other browsers, and supports password management, Autofill, and extensions such as 1Password. When ChatGPT Work on the web (`chatgpt.com`) or mobile needs to browse, it instead launches [ChatGPT Cloud Browser](https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt), a remote browser that runs tasks asynchronously in the cloud. The local and cloud sides have separate sessions, and profiles and cookies are not synced between them.

When the cloud browser (ChatGPT Cloud Browser) reaches a login screen, the agent pauses. It first checks the destination URL and form for signs of phishing, and if everything looks fine, it shows a dedicated sign-in form on the client side. When the user enters their credentials there, they go straight to the remote browser without passing through the model. [OpenAI does not store the password itself on its side](https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt); only the session cookie the site issues after a successful sign-in is kept. It also supports [integration with ChatGPT Work](https://support.1password.com/1password-chatgpt-work/) through 1Password for Agents, which I cover later.

{% Tweet "https://x.com/ChatGPT/status/2092366556584153249" %}

### Anthropic / Claude

Claude's official browser features consist of [Claude in Chrome](https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn), an extension that operates your own Chrome directly, and a [built-in browser](https://claude.com/blog/cowork-built-in-browser/) for Claude Cowork that is part of [Claude Desktop](https://claude.com/download). Cowork tasks themselves run in the cloud, but [the built-in browser runs inside Claude Desktop](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=The%20built%2Din%20browser%20lives%20in%20the%20desktop%20app), so Claude Desktop needs to stay open while you use it.

The Cowork built-in browser is completely separate from the browser you normally use, and Claude can't see your tabs, bookmarks, or saved passwords. Instead, users can [selectively import cookies only for the domains they need](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=Import%20works%20site%20by%20site) from Chrome, Firefox, or Edge. High-risk domains such as banks, major email services, and major identity providers (IdPs) [are treated as exceptions on the import screen](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=Banking%2C%20email%2C%20and%20sign-in%20provider%20sites%20are%20labeled%20and%20listed%20first), a design that makes users conscious of where the boundary is so that the damage stays contained if the agent goes off the rails. You can also sign in directly within the built-in browser, and it detects password fields, one-time codes, and similar inputs to keep them hidden from Claude. Anthropic itself notes, however, that [this detection isn't perfect](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=catch%20everything).

{% YouTube "63GVebZvqok" %}

### Meta / Muse

In contrast to Claude's built-in browser, which leaves task execution to the cloud but keeps only the browser in the local desktop app, Meta's personal AI agent [Muse](https://ai.meta.com/muse/) [runs everything, including the browser, on a dedicated VM in the cloud](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=is%20an%20isolated%20linux%20box%20with%20a%20browser). There is no browser extension or desktop app that runs locally. Each user is assigned an environment called [Muse Secure VM](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/), where the runtime that hosts the AI model and outbound network traffic are [separated at the OS level](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=the%20harness%20runs%20in%20its%20own%20isolated%20cell).

Although it is not a general-purpose password manager for humans, Muse has a built-in, agent-only [Secure Credentials Store](https://www.meta.com/help/superintelligence/1047255454427887/). It is isolated outside the LLM's runtime and stores site usernames and passwords, API keys, and OAuth tokens. Among the services covered in this post, only Muse swaps credentials at the proxy layer. The AI model works with nothing but surrogate tokens, and after an [independent monitoring process](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=Sentinel%20is%20a%20separate%20host-side%20agent) verifies the destination domain, permissions, and user approval, it [replaces them with the real credentials](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=replace%20any%20surrogate%20tokens%20with%20the%20real%20credential) in a layer the agent can't touch. On website login screens, [a human can take over the browser in the VM directly from the chat](https://www.meta.com/help/superintelligence/2124746764949121/). Muse also integrates with [1Password for Agents](https://1password.com/partners/meta-muse) (covered later) and [Stripe Link](https://stripe.com/newsroom/news/stripe-helps-meta-muse-shop-with-link) for payments (instant checkout at stores that accept Link, and single-use virtual cards scoped to the merchant, amount, and time window elsewhere), so raw passwords and card numbers are never shown to the model.

{% YouTube "We8BTITLvb4" %}

### Google / Gemini app

When you [run a task that involves interacting with websites in the Gemini app (web and mobile)](https://support.google.com/gemini/answer/17094507?hl=en), it supports two paths: connecting to your local Chrome on the desktop (Auto Browse, described next) and using a remote browser (VM) in the cloud. The mobile app always uses the remote browser, and on the desktop, Gemini may switch to the remote browser if you close your device or it becomes unavailable.

When the cloud remote browser needs to sign in to a website, the task pauses and asks the user to take over the remote browser and enter the details directly on the web page, instead of typing passwords or payment details into the chat thread. Data storage is also separated between your local Chrome and the remote browser: [cookies containing your website authentication info and other browsing data from remote browser sessions are stored on the remote browser side](https://support.google.com/gemini/answer/13594961?hl=en#pn_what_data). Deleting your regular Gemini history doesn't delete data in the remote browser, so if you want to sign out or delete that data, you clear it separately from the remote browser's own deletion settings.

### Google / Auto Browse in Gemini in Chrome

What the Gemini app connects to when it runs locally is [Auto Browse in Gemini in Chrome](https://blog.google/products-and-platforms/products/chrome/gemini-3-auto-browse/). What sets it apart is that it integrates agent capabilities into the general-purpose browser people already use, rather than a dedicated browser built into an AI app. Auto Browse runs tasks on your usual Chrome profile and, without handing plaintext passwords to the Gemini model, [mediates sign-in through Google Password Manager and Sign in with Google](https://support.google.com/chrome/answer/16821166?hl=en#:~:text=Google%20Password%20Manager%20and%20Sign%20in%20with%20Google).

Automatic sign-in is limited to sites the user has approved in advance, and it is designed to pause and ask for confirmation before irreversible actions such as completing a purchase or posting publicly on social media. You can also click the ["Take over task" button](https://support.google.com/chrome/answer/16821166) in the side panel at any time to pause and switch to manual control, and the design keeps the agent from touching these credentials directly. Because it runs on your usual Chrome profile, regular browser extensions such as 1Password work as they normally do.

{% YouTube "56b9uHAcHYc" %}

## Mediation by third-party credential providers

Beyond each browser or agent environment isolating credentials and sessions on its own, approaches in which a third-party credential provider (password manager) acts as an intermediary are also spreading.

### Credential mediation by 1Password

A leading example of productizing "Zero-Exposure," keeping credentials away from the model as a credential provider that doesn't depend on any particular browser or agent platform, is 1Password.

First, for Claude in Chrome, which runs as a Chrome extension, 1Password offers [1Password for Claude](https://1password.com/blog/1password-for-claude). At the login screen, it asks for approval with OS biometrics (such as Touch ID or Windows Hello), and only at the moment of approval does it bypass the model and fill the page directly. While the agent is operating the browser, ["Agentic Mode"](https://1password.com/blog/1password-for-claude) hides and locks down the 1Password extension's UI itself so that nothing in the vault other than the approved item can be touched, and filled values are cleared immediately if submission fails.

{% YouTube "PqEfRAKYrSE" %}

In October 2026, 1Password also announced [1Password for Agents](https://1password.com/blog/1password-for-ai-agents), a platform for personal AI agents in general. It is described as working [across browsers, cloud computers, and work applications](https://1password.com/blog/1password-for-ai-agents#:~:text=across%20browsers%2C%20cloud%20computers%2C%20and%20work%20applications), and integrates with [Meta Muse](https://1password.com/partners/meta-muse), [Grok Bot](https://marketplace.1password.com/integration/1password-for-grok-bot), [ChatGPT Work](https://x.com/1Password/status/2130001406513852893), and others. When the agent reaches a login screen, the user approves the request in the 1Password app on their own device, and 1Password fills credentials such as passwords and OTPs directly into the login form without exposing them to the LLM. Being able to pass credentials this way [even to browsers running in the cloud](https://support.1password.com/1password-chatgpt-work/#:~:text=1Password%20fills%20the%20approved%20login), like ChatGPT Work's Cloud Browser, is something the extension-based integration can't do.

{% YouTube "2KU9vxHJYy4" %}

## To the server, it's still just impersonating a human

As we've seen, efforts to keep raw credentials such as passwords and one-time codes away from the model are steadily advancing on the browser and agent side. From the perspective of the server of the website accepting the login, however, no matter how well passwords are hidden from the model, today's browser authentication still comes down to the AI agent borrowing the user's session cookie or primary credentials and impersonating the user. As the [NIST article](https://www.nist.gov/blogs/cybersecurity-insights/back-future-why-agentic-ai-needs-strong-identity-foundation) also points out, this structure of an AI agent impersonating the user confronts websites with three structural limitations.

### No least privilege or delegation

A typical web application treats a session cookie as meaning "the user is signed in." So even if the user only meant to ask the agent to "return this jacket," the agent operating on that borrowed session is given every permission the user has, including changing payment cards and closing the account. Because there is no way to separate or narrow the agent's permissions without affecting the main session, the server has no way to stop the agent if it misunderstands the user's instructions and does something it shouldn't.

### No agent identification or verification

In server access logs and WAFs, a personal agent legitimately delegated by a customer and a malicious bot after scraping or unauthorized access [look like the same automated traffic](https://blog.cloudflare.com/personal-agents-visibility-control/). This is especially true for cloud-based agents, which send many requests from shared infrastructure, so trying to stop abuse by a few means blocking legitimate users' agents along with them. Friction with site operators has already surfaced. In August 2026, [the U.S. Court of Appeals for the Ninth Circuit vacated Amazon's preliminary injunction](https://cdn.ca9.uscourts.gov/datastore/opinions/2026/08/04/26-1444.pdf) against [Perplexity Comet](https://www.perplexity.ai/comet), an AI browser that runs on the user's own machine. Meanwhile, [Amazon blocked access](https://www.infosecurity-magazine.com/opinions/amazon-metas-ai-shopping-agent/) from the cloud-VM-based Meta Muse, objecting that it was accessing the site with customers' credentials without any prior arrangement and without identifying itself as an agent.

### No audit trail or proof of user consent

Because the actor can't be distinguished from the human through the session cookie, the server's audit logs can't prove whether it was really the user who agreed to a cancellation fee or to the terms of service, or whether the agent went ahead on its own. Given the risk of a user later disputing a transaction with "I never agreed to that," it wouldn't be surprising for sites in industries like airlines, insurance, and finance to lean toward blocking agent access altogether.

## What websites can do today

As we've seen, authentication and authorization for the agent era are still evolving. If your website decides to accept logins and automation by AI agents, though, it's important to keep your form implementation in line with web standards. Custom, complex DOM structures and nonstandard input UIs can break not only the agent's interactions but also the autofill flow of the password managers acting as intermediaries.

For example, properly marking up `autocomplete` attributes such as `autocomplete="username"`, `autocomplete="current-password"`, and `autocomplete="one-time-code"`, and improving form accessibility by associating `<label>` elements and using semantic HTML, helps not only assistive technologies but also browsers and agents correctly recognize the role of each input field. Google's best practices for these implementations are covered in [Sign-in form best practices](https://web.dev/articles/sign-in-form-best-practices). Setting up a [Well-Known Change Password URL (`/.well-known/change-password`)](https://web.dev/articles/change-password-url) is also recommended to keep password manager and agent flows working smoothly.

## Wrap-up

As of late 2026, the ways AI agents sign in to websites have moved toward keeping raw credentials away from the model: avoiding typing raw passwords into the chat, and combining isolated browsers and VMs with direct injection by credential providers.

At the same time, no matter how well sign-in works without handing credentials to the model, from the server's point of view it is still "a human being impersonated with a borrowed session cookie." The inability to delegate minimal permissions, to tell legitimate agents from malicious bots, and to prove through audit logs that the user consented to an action can't be solved by client-side measures alone.

So how can we delegate authority to agents with narrowly scoped permissions from the start, instead of having them impersonate humans? In the [next post](/2027/01/ai-agent-web-delegation.html), I'll look at the discussions in standards bodies and the industry around next-generation authentication and authorization that aim to move beyond this impersonation model.
