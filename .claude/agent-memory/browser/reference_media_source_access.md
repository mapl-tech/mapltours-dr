---
name: media-source-access
description: Which partner-media sources load for this environment's headless browsers (checked 2026-12-10) and which block it, for partner photo/video collection tasks
metadata:
  type: reference
---

Checked 2026-12-10 while collecting Lasanc Transfers Tours media (Puerto Plata partner). Re-check before relying on it.

- Blocked at first load, treat as stop-points (do not retry another way): GetYourGuide (403 error page with Ray ID), Viator and TripAdvisor ("Access is temporarily restricted ... automated (bot) activity"), Expedia group ("Bot or Not?" 429), activities.marriott.com (CloudFront 403).
- facebook.com fails with net::ERR_BLOCKED_BY_CLIENT: our own analytics block list, not Facebook. Do not work around it.
- Instagram logged out: profile grid and every post page load behind a closable sign-up dialog; post pages serve 1440 px (sometimes 1536 or 1920). About 36 posts load before a "Continue watching / Log in" wall; story highlights are login-walled.
- YouTube channel and watch pages load; `ytInitialPlayerResponse` on the watch page gives length and the largest format size.
- Google Maps place pages show a logged-out "limited view" (owner photos only, no reviews).
- TikTok search returned "Something went wrong" logged out.
- Tooling: `browser_run_code_unsafe` has no `fs` and its `filename` may only point inside the repo, so to save many files, POST bytes from `page.request` to a tiny local receiver writing into the scratchpad.

Related: [[partner-media-licences]]
