---
title: Messaging
purpose: Canonical one-liners, positioning, and audience-specific pitches for DyKnow.
audience: mixed
sources:
  - sources/dyknow_local_whitepaper.md (sections 18, 19, 22)
  - release-scope.md
last_reviewed: 2026-12-13
confidence: high
---

## Summary

DyKnow is positioned as **product knowledge infrastructure**, not as a CMS, blog platform, generic AI writer, or documentation generator. The core claim: it doesn't just help you *write* knowledge — it helps you *keep* knowledge true.

## One-liners

**Primary — DyKnow Local**
> DyKnow Local keeps repo documentation and AI agent context aligned with source changes, with a human reviewing every proposed publication.

**Product category**
> Source-backed knowledge maintenance for humans, teams, and AI agents.

**Brand line**
> DyKnow keeps product truth alive.

## Audience pitches

### DyKnow Local (current product)
> Your code changes. Your docs and agent context drift. DyKnow Local finds affected pages, drafts source-backed updates, and gives you the review and git controls to decide what becomes official.

### DyKnow Cloud (future direction; not shipped)
> The hosted product direction is to monitor approved external sources and route evidence-backed updates through human review. The repository's Cloud code is a local-only prototype, not a deployable service or a current customer offering.

### Developer-first wedge
> AI coding agents are only as useful as the context they read. DyKnow Local helps keep that repo context source-aligned and reviewed.

### Executive wedge
> DyKnow Local makes documentation drift visible and turns updates into reviewable, auditable changes instead of silent rewrites.

## Differentiation

The current DyKnow Local implementation is differentiated by:

- Repo-native source mapping and change detection for configured files.
- Evidence-linked update proposals rather than silent document rewrites.
- Explicit review states and audit records.
- Guarded git commit and PR flows for approved proposals.
- CLI plus stdio MCP surfaces that share the same application layer.
- Local stub drafting and optional connected BYO-provider drafting.

Broader website, Cloud, and external-source capabilities are future directions, not Local 0.1 features.

## Adjacent categories (and why DyKnow is not them)

CMS platforms, documentation tools, knowledge bases, AI writing tools, internal wikis, developer documentation tools, changelog tools, RAG knowledge management, AI coding agent context tools.

DyKnow overlaps with each but lives at the **maintenance** layer rather than the publishing or authoring layer.

## Strategic thesis

As AI agents become part of product development, customer support, sales, and onboarding, stale knowledge becomes more dangerous. A human might recognize outdated documentation; an AI agent will simply act on it.

That creates a new operational need:

- Keep product knowledge current.
- Keep AI context clean.
- Keep public and internal explanations aligned.
- Keep source material traceable.
- Keep humans in control of publishing.

DyKnow is designed to meet that need.

## Cross-references

- [Release Scope](release-scope.md) — initial Local product boundary and connector verification tiers.
- [Product Overview](product-overview.md) — what DyKnow is.
- [Feature Map](feature-map.md) — what it actually does.
- [Trust and Security](trust-and-security.md) — why it can be adopted by sensitive teams.

## Open questions

- Whether "Dynamic Knowledge Page" stays the public term or shortens to "DyKnow Page" in marketing.
- Tag-line A/B candidates beyond "DyKnow keeps product truth alive."
