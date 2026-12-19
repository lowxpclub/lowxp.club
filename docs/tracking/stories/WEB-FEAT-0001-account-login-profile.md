# WEB-FEAT-0001: lowxp.club account login and profile

**Status:** Proposed. Not approved to build.

## Request

> "let's track the feature for those as well, i will also add a login feature
> in the website. they users should be able to see their profile in the
> website, their connected apps and acievements etc."

(User, 2026-12-19, about shared lowxp.club accounts.)

## Intent

Visitors can sign in on lowxp.club with the same shared lowxp.club account the
apps would use, then see their profile: username, the studio apps connected to
the account, and achievements from those apps.

## Current state

The site is static HTML/CSS/JavaScript with no accounts, backend or user data.
No shared account system exists yet; its design and open decisions are in the
workspace proposal `docs/SHARED-ACCOUNTS.md`
([link](../../../../docs/SHARED-ACCOUNTS.md) when the workspace is present).
Nothing here is implemented, and no cross-app data, sync or public profile
exists.

## Open decisions

- Sign-in approach for a static site: a hosted identity provider's client
  library, a separate hosted account app or subdomain, or something else.
  Covers redirect allowlisting, session storage, logout and the CSP.
- Whether the website can create accounts and choose usernames, or only sign
  in to existing ones.
- What "connected app" means: an app the account has signed in to, an app
  with synced data, or a manual link. How it is recorded, and how to
  disconnect.
- Achievements: which apps report them, a shared definition format, who
  writes them (app or backend), how they are trusted against cheating, and
  how apps without accounts or with guest/local-only progress participate.
  Today each app keeps progress on the device only.
- Visibility: private profile only, or optional public profiles by username,
  and the per-app and per-item privacy controls.
- boop. data: whether boop. appears here at all, given its possible separate
  NGO ownership (see BOOP-SPIKE-0001 in the boop. tracker).
- Account settings on the site: linked sign-in methods, username change,
  data export and account deletion across apps.
- Privacy policy and terms updates before collecting any account data.

## Related

- Orikiri: ORI-FEAT-0003 (account sign-in), ORI-FEAT-0007 (badges and
  achievements).
- Pastel Chalk: PCH-FEAT-0001 (social profile).
- caustic.: account tracking is pending in its own tracker.
