---
title: Product Overview
purpose: Explain what DyKnow is, the problem it solves, and how the two product surfaces fit together.
audience: mixed
sources:
  - sources/dyknow_local_whitepaper.md (sections 1–4, 19, 22)
  - release-scope.md
last_reviewed: 2026-12-13
confidence: high
---

## Summary

DyKnow is a **local-first system** for maintaining Dynamic Knowledge Pages — fixed-topic, source-backed pages that stay aligned with approved source material. The current release target is **DyKnow Local**, a repo-native CLI and MCP server that drafts changes for human review. **DyKnow Cloud** remains a separate future direction with only a local prototype in this repository; it is not a deployable or released service.

## The problem

Products change faster than the content that explains them. Code ships, features evolve, pricing shifts, customer questions reveal gaps — and meanwhile help docs go stale, website copy stops reflecting reality, sales teams improvise positioning, support repeats clarifications, and AI agents read outdated context.

Traditional content systems are built around publishing: a blog post is written once and archived chronologically; a doc page is edited inconsistently; a changelog records events without explaining their meaning. That model does not survive an AI-assisted environment where more code ships faster and AI agents act on whatever context they find.

## The concept: Dynamic Knowledge Pages

A Dynamic Knowledge Page is **not** a blog post, **not** a static doc page, and **not** a generic AI-written article. It is a canonical, source-backed page organized by topic and purpose rather than publication date. It becomes stale only when the underlying source material changes, and it is updated in place.

> A blog says: "Here is what we published on this date."
> A DyKnow Page says: "Here is the current truth about this topic."

Examples of pages: Product Overview, Feature Map, Pricing Logic, API Behavior, Setup Guide, Customer FAQ, Internal Sales Enablement, Known Limitations, AI Agent Context, Competitive Positioning, Onboarding Guide, Technical Architecture Summary.

## The two surfaces

### DyKnow Local
Repo-native product in the current implementation: a CLI and stdio MCP server that scan explicitly configured files, surface affected knowledge pages, draft source-backed proposals, and route changes through human review. Source content stays in the customer's repository unless a separately configured provider or remote connector is used. The VS Code extension is deprecated; editors integrate through files, CLI, MCP, and HTML.

### DyKnow Cloud
A separate future hosted product direction for monitoring approved external/internal sources. This repository contains only a local-only prototype with seeded data and demo credentials. It is not deployable, is not part of DyKnow Local 0.1, and its planned source connectors must not be described as shipped.

These surfaces share conceptual logic — source maps, page definitions, update reasoning, review workflow, output templates, and audit trails — but differ in deployment, permissions, and data flow; they are not interchangeable connectors.

## Who DyKnow is for

- **DyKnow Local (current release target)**: OSS maintainers, developer-tool teams, and AI-native teams that want repository-local, reviewable knowledge updates.
- **DyKnow Cloud (future direction)**: teams that need approved external-source monitoring; it is not a current deployable offering.
- **Early dogfood**: maintainer-owned repositories and disposable public fixtures before wider release.

## Why now

As AI agents become part of product development, customer support, sales, and onboarding, stale knowledge becomes more dangerous. A human might recognize an outdated doc; an AI agent will simply act on it. DyKnow exists to keep product truth alive across code, docs, websites, teams, and AI agents.

## Cross-references

- [Release Scope](release-scope.md) — the initial Local release boundary and connector verification status.
- [Feature Map](feature-map.md) — full feature inventory.
- [Architecture](architecture.md) — how Cloud and Local are built.
- [Trust and Security](trust-and-security.md) — the trust model that makes adoption possible.
- [Messaging](messaging.md) — positioning and audience pitches.
- [Glossary](glossary.md) — canonical terms.

## Open questions

- Final naming convention for shared engine components across Cloud and Local.
- Whether "Dynamic Knowledge Page" stays the public term or becomes shortened (e.g., "DyKnow Page").
