# Forms on host sites

A host site can carry ordinary HTML forms (contact, sign-up, prayer request, volunteering). Jellycube
checks, saves and delivers each message; **the host manages the entries and reads the messages with
signed calls**. Jellycube has no forms screen for host sites, so build the inbox in the host's admin,
in its own design. Use an island instead (`host-data.md`) when the form needs the host's live data,
a signed-in visitor or a payment.

## In the template

```html
<form data-jc-form="default">
  <label for="email">Email</label>
  <input id="email" type="email" name="email" required>
  <label for="message">Message</label>
  <textarea id="message" name="message" required></textarea>
  <button type="submit">Send</button>
</form>
```

- `data-jc-form` is the ID of a **form entry**: the inbox and its settings. Every site starts with one,
  `default`. An unknown or missing ID also uses `default`.
- A template is shared by many sites, and other entry IDs (`frm_…`) are made per site, so a template
  uses `default`. All forms on it share one inbox and one set of settings. Tell them apart with a hidden
  field such as `<input type="hidden" name="topic" value="Volunteering">`.
- Leave out `action` and `method`; Jellycube sets them. Every field needs a `name` and a label.
  Password fields are refused.
- Forms don't send in the editor, the preview or a share link. Test on the published site.
- Limits: 32 KB of text, 50 fields, 5 files of 10 MB each and 25 MB together.

## Entries: who gets the messages

```ts
await jellycube.forms.update({
  tenantRef, siteId, entryId: 'default',
  changes: { name: 'Contact', recipients: ['office@stmarys.org'], replyToField: 'email' },
});
```

| Call | Answers |
| --- | --- |
| `forms.list({ tenantRef, siteId })` | `{ entries: [{ id, name, status, emailCount, webhook, lastSubmissionAt, problems, … }] }` |
| `forms.get({ tenantRef, siteId, entryId })` | One entry with all its settings |
| `forms.create({ tenantRef, siteId, entry })` | The new entry, with its `frm_…` ID. `entry.name` is required. At most 50 per site |
| `forms.update({ tenantRef, siteId, entryId, changes })` | The entry |
| `forms.delete({ tenantRef, siteId, entryId })` | `{ deleted: true }`. `default` can't be deleted (`409`) |
| `forms.rotateSecret({ tenantRef, siteId, entryId })` | `{ webhookSecret }`, once |
| `forms.fields({ tenantRef, siteId, entryId })` | `{ fields, warnings, pages }`, read from the **published** site. `fields: null` with `reason: 'not_published'` or `'not_on_site'` |

- **On a new host site nobody gets an email.** Messages are only kept until `recipients` is set (at
  most 5 addresses). Each new address first gets a confirmation email and receives messages only after
  its owner agrees: `recipients[].state` is `pending`, then `confirmed`.
- Email always comes from Jellycube's own sending address; `senderName` changes the name shown. A
  host site can't use its own sending domain.
- Settings: `name`, `status` (`active` or `paused`), `recipients`, `senderName`, `subject`, `replyToField`,
  `webhookUrl`, `webhookToken`, `after` (`{ kind: 'message', message }` or `{ kind: 'page', page: '/thanks/' }`),
  `autoReply`, `emailOn`, `webhookOn`.
- Times are milliseconds since 1970 (`createdAt`, `lastSubmissionAt`, `expiresAt`).
- Wrong settings answer `bad_request`, and `error.extra.errors` lists `{ field, message }`.
- Python takes the same setting names inside `entry` and `changes` (`{"replyToField": "email"}`).

## Reading messages

| Call | Answers |
| --- | --- |
| `submissions.list({ tenantRef, siteId, entryId?, unread?, cursor? })` | `{ submissions, nextCursor }`, newest first, 50 at a time. Pass `nextCursor` back as `cursor` until it's `null` |
| `submissions.get({ tenantRef, siteId, submissionId })` | One message: `fields`, `pageUrl`, `status` (`received`, `held` or `spam`) and its `deliveries` |
| `submissions.markRead({ tenantRef, siteId, submissionId, read })` | `{ read }` |
| `submissions.delete({ tenantRef, siteId, submissionId })` | `{ deleted: true }`, with its files. Can't be undone |
| `submissions.fileLink({ tenantRef, siteId, fileId })` | `{ url, expiresAt }`. The link works for one hour, so make it when someone clicks |

Messages hold visitors' personal data: show them only to people who may manage that community's
website, escape the values, and keep them out of logs. Messages stay until deleted, and are erased
with the site.

## The form webhook

Set `webhookUrl` to be told at once instead of polling. **It isn't one of the `/jellycube` webhooks:**
don't put it under `/jellycube` (the handler answers `404` there). Give it its own route.

The answer that first sets a webhook holds `webhookSecret`, **once**. Store it encrypted with the entry.
Later reads only say `webhookSecretSet`. Lost it? `forms.rotateSecret`.

```ts
import express from 'express';
import { verifyFormWebhook } from '@jellycube/server';

// Keep this above app.use(express.json()): the check needs the raw body.
app.post('/webhooks/forms/:siteId', express.raw({ type: 'application/json' }), async (req, res) => {
  const secret = await formSecretFor(req.params.siteId);
  const message = await verifyFormWebhook({ body: req.body, signature: req.get('jellycube-signature'), secret });
  if (message === null) return res.sendStatus(401);
  await saveOnce(message.id, message);   // a retry sends the same id
  res.sendStatus(204);
});
```

Python `verify_form_webhook(body=…, signature=…, secret=…)` from `jellycube_host`; PHP
`Jellycube::verifyFormWebhook(body: …, signature: …, secret: …)`. Each answers the message, or nothing
when it isn't from Jellycube, was changed, or is over 5 minutes old.

```json
{ "type": "form.submission", "id": "sub_…", "form": { "id": "default", "name": "Contact" },
  "site": { "name": "St Mary's", "url": "https://stmarys.jellycube.cc" },
  "submittedAt": "2026-10-01T09:00:00.000Z", "page": "https://stmarys.jellycube.cc/contact/",
  "fields": [{ "name": "email", "label": "Email", "type": "email", "value": "ann@example.com" }] }
```

- In another language: `Jellycube-Signature: t=<unix seconds>,v1=<hex>`, where the hex is
  HMAC-SHA256 of `<t>.<raw body>` with the secret as text.
- A file's value holds a `url` that works for 24 hours. A test from Jellycube has `"test": true`.
- Answer `2xx` within 10 seconds. `408`, `429`, `5xx` and timeouts are tried again after 1, 5, 30, 120 and
  360 minutes; any other answer is final.
