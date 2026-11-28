# TODO List

## Captcha Page

- [x] The buttons don't have padding after the captcha text box
- [ ] We need a time-based blocking too (like a timer with 120s or so, to stop urges, timer resets when window loses focus)
    - [ ] The timer can say "deep breath" or stuff that should divert away the user
    - Deferred for now per user decision.

## Channel Blocking

- [x] "Block" button doesn't appear in `/watch` page.
- [x] "Block" button doesn't appear on channel pages either (pill now sits in the channel header's handle row; channel-page video cards carry no byline so card pills are impossible there).

## Channel Page

- [x] Shorts tab is visible even when "Block shorts" is on. (Tabs render as `yt-tab-shape[tab-title="Shorts"]` with no anchor, so the rule keys off `tab-title`.)

## Sidebar

- [x] Sidebar shows subscribed channels even with "Hide subscriptions" on. (Rule added; live verification needs a signed-in profile.)

## Time Tracking

- [x] Track watch time by channel, by video (`src/shared/watchtime.js`, 30-day retention, counts only while a video plays and the tab is visible)
- [x] Block profiles when the time is hit (per-profile "Daily time limit (minutes)"; once today's watched time reaches it, the profile's channels block on every surface)
