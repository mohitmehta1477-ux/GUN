# Interior Home Expert CRM · Meta publishing and enquiries

## Deploy

1. Back up the running release. Extract the ZIP, then update your existing GitHub project using the contents of its project folder. Keep existing Hostinger environment values and private media. Do not upload secrets.
2. Use the existing Hostinger build command `npm run build:hostinger`. This release uses the existing schema. For an upgraded installation check that `ihe_post_settings`, `ihe_growth_log`, `ihe_templates`, `ihe_channels`, `ihe_threads`, `ihe_messages`, publish jobs, options, formats and log tables already exist. The reference SQL lives in deploy/hostinger/mysql. Do not reimport a production database.
3. Check Social Media → Settings → API for connection health and a recent scheduler signal. Confirm the configured META_GRAPH_VERSION is supported by the app and the features being used. This release preserves your existing default. Check each account in a test environment before a production rollout.

## Optional switches

Leave switches off until approved. Add them only to private Hostinger environment settings and restart the server. Values below describe settings, not credentials.

| Setting | Value and effect |
| --- | --- |
| META_COMMENT_AUTOMATION | Set to `on` to allow per-post rules. Also enable a rule as Head or Super Admin. |
| META_DM_LEAD_ACCOUNTS | Comma-separated numeric Facebook Page and Instagram professional account IDs allowed to capture explicit callback requests. Do not use ad account IDs. Leave empty to disable. |
| META_PRODUCT_TAGGING | Set to `on` only after shopping access approval. Reconnect Instagram to request catalog_management and instagram_shopping_tag_products. |
| SOCIAL_WEBHOOK_SECRET | Existing Meta app secret used for signed event verification. Never put this in browser code. |
| SOCIAL_WEBHOOK_VERIFY_TOKEN | Existing verification value shared with the Meta webhook configuration. |

Keep the same app and callback URL `https://crm.interiorhomeexpert.com/api/public/social-webhook`. Check Page feed and messages subscriptions and Instagram comments and messages subscriptions, including account-level subscriptions. Reconnect if the app needs approved messaging, comment, Page metadata, insights or posting permissions. Check that the Page and professional account belong to the authorised business. Access, app mode and supported API version affect delivery.

## Using the new options

- On approved posts, choose the correct account, then expand the relevant fields. Use a numeric Page location ID. Instagram image positions use `@user:30:60` for 30% from the left and 60% from the top. Story mentions also accept usernames. Reels use usernames only. Product tagging accepts up to five eligible catalogue IDs on a single Instagram photo or Reel. Trial Reels require the default Feed option and no collaborators. Manual graduation is done in Instagram.
- The duplicate warning checks matching caption text across up to 50 other visible pending, sending or published jobs from the last 30 days and future schedules. It does not compare file contents.
- Content & Publishing → Publishing → Comments. Pick a CRM post to respond privately. Head or Super Admin can configure one per-post keyword rule for new signed top-level comment events. Rules match full words or phrases. A matching event queues one message attempt per comment. Check uncertain sends in Meta before contacting anyone again. Disabling a rule stops outstanding unclaimed events for that rule.
- For automatic lead capture the customer must send a private message in the format `CALL ME | Name | Mobile | City`, with a valid Indian mobile number. Only use this with permission for a callback. A contact number posted publicly is never imported automatically. One lead per destination, sender and phone is created. Repeat messages remain in the team inbox. Existing customer assignment and sales rotation are reused. Sales receives a notification and a follow-up due immediately. Review unassigned cases in the inbox.
- Team inbox → open a conversation → My saved replies. Save a draft or insert one, then review before sending.
- Content & Publishing → Publishing → Facebook schedules. Head or Super Admin can transfer a pending Facebook text or link post 11 minutes to 30 days ahead. Facebook can publish while CRM is offline. Cancellation is available here until two minutes before publication. After that, check Facebook directly. At the due time CRM checks the remote ID. If uncertain, verify the status in Meta before resolving. For a published CRM text or link post use Comments → select post → Edit on Facebook or Delete from Facebook. Editing replaces the entire message including hashtags. Live deletion is permanent. Deleting a CRM entry alone leaves the remote post untouched.
- Reports → Marketing & Ads → Insights. Compare the latest 12 visible CRM Reels ranked by views with employee, average watch time and estimated skip rate when available. Blank metrics mean unavailable. Head or Super Admin can load DM lead stages and confirmed payment totals. Settings → API shows publishing limits and existing account health. Daily scheduler alerts cover reconnection flags and expiry within seven days.
- Validate with a private test Page and authorised test accounts. Check duplicate delivery, wrong-account rejection, lead ownership and report attribution. No real accounts were used in the bundled automated tests.

## Advanced release checks

- Open the inbox as a team member and as a manager. Check platform, assignment, waiting and reply deadline filters. Counts and pages follow existing access rules.
- On an enabled DM account, a repeated structured callback from the same sender for the same number at least 30 minutes after creation alerts the current active owner at most once per IST day. It leaves the existing lead and assignment intact.
- Stage two posts for the same account and minute. Review the warning and change the time before confirming. Checks compare the current batch only. Already pending jobs are protected against batch overwrite.
- Search or sort a report and check the CSV against the filtered results including subsequent pages. Social caption and planning suggestions use local rules.

## Monthly reviews, carousel order and scheduling

- Link employees to their reporting manager in HRMS. Use My Team → My team or HRMS → Performance and choose a month. Rate all four areas from 1 to 5. The overall rating is the equally weighted average rounded to one decimal. Preview and publish to notify the employee. Editing replaces that employee's review for the selected month. Unpublished edits are temporary. My HR → Monthly review shows the employee's own results.
- For a Meta Traffic image carousel choose the ad image, add up to nine others, then use the arrows or Make first. Save the draft and check its preview before approval. Existing live ads are unchanged. Post composer supports the same ordering for multi-file posts.
- The publishing worker checks every 15 seconds while Node is awake. Keep the existing authenticated external scheduler enabled. Delivery depends on host uptime, queue length, file transfer, provider processing and rate limits. Facebook native text/link handoff still needs at least 11 minutes of lead time.
 
## Publishing update and vidIQ

- Deploy the complete source with the existing Hostinger build settings. Keep SOCIAL_CREDENTIALS_KEY unchanged. This update uses the existing app_settings and audit_logs tables. No new migration is needed on a current installation.
- As Super Admin open Social Media & Marketing → Settings → API → vidIQ. Create an API key at https://app.vidiq.com/account/settings/mcp and enter it in Test & save. Never put it in a screenshot or chat. The server checks the provider's advertised tools and saves a working key encrypted. Test connection repeats this check. Failed validation leaves the previous setting intact.
- Disconnect disables CRM requests and removes the saved key. Revoke it separately at vidIQ if needed. An existing VIDIQ_API_KEY server setting is used only until overridden. Use Hostinger key restores that fallback after testing.
- In an approved YouTube task, authorized publishers can request research with a topic, title or channel ID. Access depends on the connected tools and their input requirements. Each research request can consume credits. Only enter information you want sent to vidIQ. Research does not post videos.
- Drafts autosave in memory after a short pause. Use Restore draft when reopening the same task before reload or sign-out. A draft is not a scheduled job. Review each platform separately. Calendar dates are in the device timezone. Changed times take effect when rescheduled.
- Video exports run locally. Use licensed media and check the resulting MP4 before submitting for approval. The SRT track may not survive social uploads. Times in SRT refer to the edited clip.
- After deploy use Test connection, check compatible tools, then test one keyword with a publisher before rolling out. Check a non-admin cannot open the key control. Review account, media and scheduled time before sending any real post.
