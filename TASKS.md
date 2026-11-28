# TODO List

## Captcha Page

- [x] The buttons don't have padding after the captcha text box
- [x] We need a time-based blocking too (like a timer with 120s or so, to stop urges, timer resets when window loses focus)
    - [x] The timer can say "deep breath" or stuff that should divert away the user
    - Implemented as the urge-timer gate: a dropdown in Extension options chooses between No gate / Captcha code / Urge timer. The timer counts down (30s/1m/2m/5m), resets whenever the window loses focus, and rotates diversion messages. Legacy captchaEnabled users map to the captcha gate.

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
- [ ] **DISABLED for now** (user decision): tracking only runs when `storage.local.timeTrackingEnabled` is true (default false), and the Time tracking section is hidden in the options page. Code stays for a later re-enable.

## Follow-ups from testing

- [x] Thumbnails were not exactly square (4px rounding left); now 0px, verified all 0px on the home feed.
- [x] Thumbnails too attractive: three exclusive appearance modes in a dropdown on the "Home and search" card (Normal / Desaturated / Grayscale / Hidden). One storage enum, so modes can never combine. Hidden is the cheapest on CPU; the two filters cost the same.
