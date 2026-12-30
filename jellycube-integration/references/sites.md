# Templates, sites, lifecycle, previews, domains

## Templates

Jellycube gives hosts **no** templates. The host builds its own Astro template, makes it
Jellycube-compatible, binds its host collections and places its islands. Use the `jellycube-template`
skill (`npx skills add taftechnology/jc-skills/jellycube-template`) and check the template with its
checker in `--host` mode.

There are two ways to use a template. Let the user choose:

| | A. Upload once, create by ID | B. Send the zip on each create |
| --- | --- | --- |
| Call | `templates.upload({ tenantRef, name, description, archive })` → `{ templateId, status: 'checking', warnings? }`; then `sites.create({ …, templateId })` | `sites.create({ …, archive, templateName })` |
| Checked | Yes: Jellycube test-imports it. Poll `templates.get({ tenantRef, templateId })` until `ready` or `failed` (`failedRoutes`, `error`) | No trial run: a bad template shows up as a failed site |
| Kept by | Jellycube, in one library shared with Jellycube's **Templates** page (`templates.list` lists the **ready** ones; `include: 'all'` every one with its status; `templates.rename` and `templates.delete` change it) | The host. Jellycube keeps only each site's own copy |
| Limits | 64 MB, 20,000 files, 20 templates per host, name up to 80 characters, description up to 300, one upload `checking` at a time (`409`) | 64 MB per zip, `templateName` up to 120 characters |

- `archive` is the zip's **bytes**: `Uint8Array` in JavaScript, `bytes` in Python, a binary
  string in PHP. Zipping is the host's job. Zip the project folder, with `package.json` and the
  lockfile at the root or in one top folder. Leave out `node_modules`, `dist`, `.astro` and
  `.git`.
- A template that mentions a Jellycube domain (`jellycube.cc`, `.dev`, `.com`), for example
  images on `assets.jellycube.cc`, is accepted with `warnings: [{ code: 'jellycube_domain',
  files, detail }]`. The site works, but visitors load those files from Jellycube. Point them
  at the template's own `public/` files if the site should be fully under the host's name.
- Templates belong to the host, not to one community. Any of the host's `tenantRef`s can upload,
  list, get, rename or delete them. The workspace's Full-access members see and change the same
  library on Jellycube's Templates page (upload, rename, delete), so read the list from Jellycube
  rather than keeping a copy. To pick one for a new site, keep its `templateId` in the host's own
  settings, or take the newest `ready` one with the name you uploaded it under. A delete from either side is final; deleting answers `409` while a
  template is `checking`.
- **A template is a snapshot.** Changing the template's files changes nothing on Jellycube until
  the host uploads again (new `templateId`) or sends the new zip. **Existing sites never change**:
  each site keeps its own copy from the moment it was created. Hosts that ship a template with
  their code should upload again when its content hash changes.
- A zip Jellycube can't accept answers `422`; `error.extra.file` and `error.extra.check` say which file and why.
- The trial import usually takes under a minute, and longer when builds are queued.

## Create a site

```ts
const { siteId, status, address } = await jellycube.sites.create({
  tenantRef: community.id,
  siteRef: `${community.id}:${label}`,      // the host's own ID for this website, 1 to 128 of [A-Za-z0-9._:-]
  label,                                    // the address label: <label>.<domain>
  templateId,                               // or: archive + templateName
  idempotencyKey: `${community.id}:${label}`,
});
// store { siteId, siteRef, label, address, status } on the community right away
```

- `address` is a full origin, for example `https://st-anne.jellycube.cc`: link to it as it is, and
  don't add `https://` again.
- There's no field for a title or first text. To show a community's own name on its site, serve it
  as a one-item host collection (`host-data.md`) that the template's header binds to; plain pages
  keep the template's own titles until someone edits them.

- The community's Jellycube workspace is created automatically with its first site. Jellycube
  doesn't limit sites per community. "One website per community" is the host's own rule, if it
  wants one.
- The site also shows on Jellycube's **Sites** page for the workspace's Full-access members,
  badged **Host app**, and they can edit it there with the same embedded editor (Publish goes
  to the site's host address). Creating and deleting sites stays with the host.
- **Idempotency:** pass a key that stays stable across retries and restarts (for example
  community + label). The same key with the same input replays the first answer, so a lost
  answer never creates two sites. The same key with **different** input (another label,
  `siteRef`, template or zip) is `409 idempotency_conflict`. A key is remembered for **24 hours**, also when
  the site was deleted in the meantime: use a **new key** to create again after a delete. `429` means
  the same create is still running: wait `error.retryAfter` seconds. Only successful creates are
  remembered, so a refused create can be retried with the same key. Without a key, the package
  uses a random one, but only for its own single retry.
- **One `siteRef` is one site.** Using it again while its site exists (also a failed one) answers
  `400 bad_request`. It's free again once the deleted site is erased (`site.deleted.v1`).
- `403 site_limit_reached`: the host app's site limit (25 to start). Deleted sites don't count.

### Address labels

- 3 to 63 characters: lowercase letters, digits and single hyphens. Starts and ends with a
  letter or digit. No `--`, so no `xn--`. Not only digits.
- Reserved: `www`, `media`, `assets`, `static`, `cdn`, `builder`, `api`, `admin`, `app`, `auth`,
  `login`, `account`, `dashboard`, `ops`, `status`, `help`, `support`, `docs`, `mail`, `preview`,
  `staging`, `dev`, `test`, `internal`, `sites`, `jellycube`, plus any the host has.
- On the shared `jellycube.cc` domain, labels are shared with every other host and Jellycube's
  own sites, so common names are often taken. A host's own domain avoids that.
- Check first: `sites.checkAddress({ tenantRef, label })` → `{ available, code?, suggestions? }`.
  Suggest free labels from `suggestions`, and let the user edit the label before creating.
- Derive a default label from the community name (lowercase, hyphens), and keep it unique per
  attempt.

## Progress

Poll from the host's **server**, every 3 seconds at first, then every 10 seconds after about a
minute:

```ts
const p = await jellycube.sites.progress({ tenantRef, siteId });
// { status, phase, percent, stage, stages: [{ id, label, state, percent }], live }
```

| `phase` | Meaning | Show |
| --- | --- | --- |
| `queued` | Waiting for the builder (builds run one after another) | "Waiting to build…". `percent` is 0 |
| `starting` | The builder is waking up. This can take minutes | "Starting…". `percent` is 0 |
| `building` | Building. `stages` are `prepare`, `convert`, `check`, `finish` and so on | A bar and the stage labels |
| `done` | Built: `status: 'active'` | Mount the editor |
| `failed` | `status: 'failed'` | "This website couldn't be built": offer delete and create again. The label is free at once. Use a new `Idempotency-Key`, and the same `siteRef` only after `site.deleted.v1` |

`percent` stays at 99 or below until the build finishes. A typical build takes 1 to 3 minutes,
longer when builds are queued. The build runs on Jellycube's servers, so closing the page
doesn't stop it. On the next visit, read `sites.get` or `sites.progress` again.

## Live only after the first Publish

`status: 'active'` means built and editable, **not** published. A new site's address answers
`404` until someone with `full` access presses **Publish** in the editor. Nothing publishes
automatically. `sites.get` answers `live` and `publishedAt`. Show "Not published yet" until
`live` is true, and refresh it in `onPublished` or on the `site.published.v1` webhook.

## Lifecycle

| Call | Effect |
| --- | --- |
| `sites.get({ tenantRef, siteId })` | `{ siteId, siteRef, status, address, createdAt, live, publishedAt }`. `status`: `creating`, `active`, `suspended`, `deleted`, `failed` |
| `sites.suspend({ tenantRef, siteId })` | The live site shows a host-branded "unavailable" page (503). Previews, share links, the editor canvas, images and the content API are refused. Only lifecycle calls work |
| `sites.resume({ tenantRef, siteId })` | Back to `active`, served as before |
| `sites.changeAddress({ tenantRef, siteId, label })` | The new address works at once. The old one redirects permanently (path kept) and is never given to another site. Previews move with it |
| `sites.delete({ tenantRef, siteId })` | `deleted` at once: the address answers 404, and data and images are erased in the background. If the site was ever published, **its label stays reserved for 12 months** (nobody can take over an address people know). If it never went live, the label is free again at once. `checkAddress` tells. Works on failed sites too |

- If the host itself is suspended by Jellycube, signed calls and new editor sessions answer
  `403 host_suspended`, but live sites keep serving.
- **Keep the host's record in step.** If `sites.get` or `sites.progress` answers
  `404 site_not_found`, or a `site.deleted.v1` webhook arrives, clear the stored `siteId` so the
  admin offers "create website" again instead of an error.

## Webhooks

Mount the handler with `onEvent`. Jellycube sends signed `POST <public URL>/jellycube/webhooks`
and retries after 1, 5, 30, 120 and 360 minutes, then every 6 hours, for 24 hours. The package checks the signature, drops duplicate event
IDs and calls `onEvent(event)` once per event:

```ts
{ id: 'evt_…', type: 'site.published.v1', occurredAt: '2026-11-18T09:30:00Z', tenantRef, siteRef, siteId, data: {} }
```

| `type` | `data` |
| --- | --- |
| `site.created.v1` | — (the build finished) |
| `site.creation_failed.v1` | — |
| `site.published.v1` | — |
| `site.suspended.v1`, `site.resumed.v1` | — |
| `site.address_changed.v1` | `old`, `new`: full origins such as `https://stmarys.jellycube.cc` |
| `site.domain_changed.v1` | `domain`, `status` (`active`, `failing` or `none`): the site's own domain changed |
| `site.deleted.v1` | — (sent once everything is erased) |
| `site.content_removed.v1` | `action` (`remove_image`, `hide_page` or `suspend_site`), `target`, `reasonCode` (`legal_request`, `abuse`, `privacy` or `other`): Jellycube's support team did this |

- Ignore unknown types and unknown fields. New ones may be added.
- Events can arrive a minute or two late and **in another order** than they happened. Compare `occurredAt`
  with what's stored, or read `sites.get` and save that.
- Answer within 10 seconds.
- Keep `onEvent` fast and idempotent: update a status or queue a job. If it throws, the package
  answers an error and Jellycube retries later.
- The webhook URL must be public `https:`.

## Preview links and password

| Call | Effect |
| --- | --- |
| `sites.createPreviewLink({ tenantRef, siteId })` | `{ url, createdAt, passwordProtected }`. One link per site, at `https://<address>/_preview/~s/<code>/`. Making a new link stops the old one |
| `sites.previewLink({ tenantRef, siteId })` | The current link; `url: null` when not shared |
| `sites.stopPreviewLink({ tenantRef, siteId })` | The link stops working at once |
| `sites.setPreviewPassword({ tenantRef, siteId, password })` | 8 or more characters, or `null` to remove. Changing it signs everyone out |

- The link shows the latest **saved** edits, view only, in a bar with Desktop, Tablet and Mobile
  sizes, with no Jellycube name. It's never indexed and never expires on its own.
- With a password set, the link (and `<address>/_preview/`) asks for it first, then sets
  a 24-hour cookie for that site's address only. Wrong guesses are rate-limited (5 per minute
  per IP, 30 failures per 10 minutes per site, then `429`).
- `full` users can also manage both from the editor's **Share** button. Restrict the host's own
  buttons to the same people.

## Own domain

By default, sites go on `<label>.jellycube.cc`. The host's own domain is added **in Jellycube**,
not from the host's code: in **Workspace Settings > Integration** > **Domain** (or the **Custom domain**
field when creating the integration). The host can only read it:

```ts
const now = await jellycube.domain.get({ tenantRef });
// { domain, status: 'none' | 'pending' | 'active', setBy, records, problem, checkedAt, verifiedAt }
// records:
//   CNAME  *.sites.example.org                    → sites.jellycube.cc   (DNS only, not proxied)
//   TXT    _jellycube-challenge.sites.example.org → jellycube-verify=…
```

- Publish **both** records in the host's DNS. The TXT record proves ownership. The **wildcard**
  CNAME sends every `<label>.<domain>` to Jellycube. In Cloudflare DNS, set it to "DNS only"
  (grey cloud). A proxied record doesn't verify.
- The Domain tab checks at most every 30 seconds (or **Check now**). `problem` says what's
  missing: `ownership_record_missing`, `routing_record_missing`, `address_taken` (another host
  has it) or `saas_unavailable` (retry later).
- Once `active`, **new** sites go on `<label>.<domain>` and images on `assets.<domain>`, with
  certificates handled automatically. Existing sites keep their address, and moving them isn't
  supported. So **add the domain before creating real sites.**
- One domain per integration. It can't be a Jellycube domain, a local name, or one another host
  holds. It can be removed only when no live site uses it.
- Use a name dedicated to the websites (for example `sites.example.org`), not the admin's own
  hostname.
- `domain.claim` and `domain.remove` no longer exist (the signed `PUT` and `DELETE /domain`
  answer `405`). Use `domain.get` to show the address and its status in the host's admin.

## A site's own domain

One community's own domain for its website (`www.stmarys.org.au`), beside the default address. Not
the integration's domain above: **the host adds this one from code** and shows the DNS steps in its
own admin.

```ts
const own = await jellycube.sites.setDomain({ tenantRef, siteId, domain: 'www.stmarys.org.au' });
// { domain, status: 'pending', records: [{ type, name, value }, …], problem, checkedAt, verifiedAt }
await jellycube.sites.getDomain({ tenantRef, siteId });    // checks again, at most every 30 s
await jellycube.sites.removeDomain({ tenantRef, siteId });
```

- Build a screen that shows both `records` as given, the `status` (`pending`, `active`, `failing`) and
  the `problem` in plain words: `ownership_record_missing` (TXT), `routing_record_missing` (CNAME),
  `certificate_pending` (wait), `address_taken`, `saas_unavailable` (wait).
- Jellycube checks in the background and sends `site.domain_changed.v1`. **On `active`, add
  `https://<domain>` to the origins the host's APIs accept for that site, then answer 2xx**: the default
  address starts sending visitors to the own domain only after that answer. On `none`, remove it.
- Any name works, with or without `www`, and is kept exactly. A name without `www` needs a DNS company
  that allows a CNAME, ALIAS or flattened record there; otherwise use `www` and forward the short name.
- One per site. A different name while one is active answers `409 domain_limit_reached`: remove it first.
- `sites.get` answers `ownDomain` (or `null`); `address` stays the default address. Previews and share
  links stay on the default address.
- Only let the people who may manage the community's website change it: Jellycube trusts the signed call.

## Cookie notice

On by default for host sites. A notice appears only on pages that embed a third-party frame
(`www.youtube.com`, `youtube.com`, `player.vimeo.com`, `www.google.com`, `www.facebook.com`,
`twitter.com`, `platform.twitter.com`) or an island with `needsConsent: true`. Those stay blocked
until the visitor agrees. The choice is kept in the visitor's browser. `www.youtube-nocookie.com`
isn't on the list. Pages without such content never show a notice. Only Jellycube can turn the
notice off for a host.

## Security headers on host sites

Host sites get a content security policy built per site: the site's own origin, its image host,
any `https:` image, and exactly the `script`, `connect` and `forms` origins of the islands the
page uses. Third-party scripts that aren't islands won't run where the policy is enforced, so
put interactive features in islands (`host-data.md`).
