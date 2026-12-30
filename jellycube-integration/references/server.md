# The server package

## Create it once

```ts
import { createJellycube } from '@jellycube/server';
export const jellycube = createJellycube(); // reads the JELLYCUBE_* env vars (setup.md)
```

```python
from jellycube_host import create_jellycube
jellycube = create_jellycube()
```

```php
use Jellycube\Host\Jellycube;
$jellycube = Jellycube::create();
```

Create one instance per process and reuse it. It holds the in-memory nonce and webhook
stores, which must persist across requests.

## The handler

`jellycube.handler(options)` returns one Web-standard handler, `(Request) => Promise<Response>`,
that serves everything under `basePath` (default `/jellycube`):

| Route | Called by | Option it needs | Answers |
| --- | --- | --- | --- |
| `POST /token`, body `{ siteId }` (and `OPTIONS /token`) | The admin page (`@jellycube/client`) | `getUser` or `getIdToken` | `200 { idToken }`, `Cache-Control: no-store`; `401 not_signed_in` when no user |
| `GET /.well-known/openid-configuration` | Jellycube | built-in sign-in | `{ issuer, jwks_uri, id_token_signing_alg_values_supported: ['ES256'] }` |
| `GET /.well-known/jwks.json` | Jellycube | built-in sign-in | The public key (`kid`, `alg`, `use: 'sig'`) |
| `POST /webhooks` | Jellycube, signed | `onEvent` | `204`; calls `onEvent` once per event ID (duplicates dropped) |
| `GET /theme` | Jellycube, signed | `theme` | The host theme, or `404` for `null` |
| `GET /collections`, `/collections/{key}/items`, `/collections/{key}/items/{slug}` | Jellycube, signed | `collections` | Collection list, item pages, one item |
| `GET /islands` | Jellycube, signed | `islands` | The island list |

- A route whose option isn't given answers `404 not_found`. Any other path answers `404`, so
  the handler can be mounted on a wildcard.
- Every signed route checks the signature, timestamp, nonce and key, then passes
  `{ tenantRef, siteRef, request, raw? }` from the **verified** headers to the callback. Always
  scope data by that `tenantRef`; never by anything in the query.
- A callback that throws answers `500 host_error` with no detail, and the error goes to
  `onError` (default `console.error`). A callback that returns data breaking the contract
  answers `500 host_error`, and `onError` gets a `JellycubeError` naming the field. **Read
  `onError` output** when Jellycube reports that it couldn't refresh.
- `onError` also hears about data Jellycube would drop without telling anyone, while the page is still
  sent: `item_skipped`, `body_ignored` and `collection_refused` (`host-data.md`, "When something is wrong").
  Log it from the first day.

Options:

| Option | Purpose |
| --- | --- |
| `getUser(request, { siteId, raw })` | Built-in sign-in: who is signed in, for which site (below). `raw` is the framework's own request behind `toNodeHandler` |
| `getIdToken(request, { siteId })` | Instead of `getUser`, with the host's own OIDC provider |
| `signIn: false` | Instead of `getUser` or `getIdToken`: nobody signs in through this handler. For a server that only serves data (below) |
| `onEvent(event)` | Webhooks (`sites.md`, "Webhooks") |
| `theme({ tenantRef, siteRef, request })` | `host-data.md`, "Theme" |
| `collections: { [key]: definition }` | `host-data.md`, "Host collections" |
| `islands({ tenantRef, siteRef, request })` | `host-data.md`, "Islands" |
| `browserOrigins: string[]` | Extra origins allowed to call `/token` (an admin on another origin than the server) |
| `nonceStore`, `eventStore` | Shared stores when there's more than one server process (below) |
| `onError(error)` | Where callback failures and skipped data go |

`extraKeys: [{ keyId, keySecret }]` (an old key still accepted during rotation) is an option of
`createJellycube()`, not of `handler()`.

### Data first, the editor later

A host that only shares its data yet, or serves it from another server than its sign-in, has nobody to
sign in:

```ts
const handler = jellycube.handler({ signIn: false, collections, onError });
```

Python `sign_in=False`, PHP `signIn: false`. `/token` and the discovery routes then answer `404`, and no
`JELLYCUBE_SIGNIN_KEY` is needed. The embedded editor needs `getUser` or `getIdToken` at the public URL, so
add one before step 7.

## `getUser`

The browser package POSTs `{ siteId }` to `/jellycube/token` with the admin page's own
credentials: same-origin cookies, or the headers from its `getHeaders` option. `getUser`
decides whether that person may open that site's editor:

```ts
getUser: async (request, { siteId }) => {
  const user = await myAuth(request);                       // the host's existing session check
  if (!user) return null;
  const community = await findCommunityBySiteId(siteId);    // the community storing this siteId
  if (!community) return null;
  const role = roleOf(user, community);                     // null when they have no access
  if (!role) return null;
  return { id: user.id, tenantRef: community.id, siteRef: community.website.siteRef, role };
}
```

- Return `null` for anyone who may not open **that** site. Never return a `tenantRef` the user
  doesn't belong to: that's the line between communities.
- `id` is a stable, opaque user ID. Never send an email or name. Jellycube stores none and
  shows the current user as "You".
- `role` is the host's own role name, exactly as written in the role table in the
  Integration settings. Organisation-level roles (an owner of many communities) must be in the
  table too, or those users get `403 role_not_allowed`.
- `siteRef` must be the same value used in `sites.create`.
- The package turns this into a 5-minute ES256 ID token
  (`iss`, `aud: 'jellycube'`, `sub`, `tenant_ref`, `site_ref`, `role`, `iat`, `exp`). The editor
  asks again before its session runs out, so a role change or removal takes effect at the next
  refresh. Revoking is immediate (below).
- **Sessions kept by the framework** (`express-session`, Passport, NestJS guards): read them from `raw`,
  `getUser: async (_request, { siteId, raw }) => { const user = raw.session?.user; … }`, and mount the
  session middleware **above** `/jellycube` (it doesn't read the body).
- Python receives a neutral request (`method`, `url`, `headers` with lowercase names, `body`,
  and `raw`, the framework's own request). PHP gets the same, with `$request->raw` when there is
  one.

## Mounting

**Mount `/jellycube` before any body-parsing middleware.** The handler reads the raw body
itself, both for the token route and to check webhook signatures. If `express.json()`, a
framework's request parser or CSRF middleware runs first, those calls fail. The order in Express:

```ts
app.use(session({ … }));                                            // 1. fine above: it leaves the body alone
app.use('/jellycube', jellycube.toNodeHandler(jellycubeHandler));   // 2.
app.use(express.json());                                            // 3.
```

If a parser must run first, let it keep the raw bytes, and the package uses them:
`express.json({ verify: (req, _res, buffer) => { req.rawBody = buffer; } })`.

| Stack | Mount |
| --- | --- |
| Express | `app.use('/jellycube', jellycube.toNodeHandler(jellycubeHandler));` placed **above** `app.use(express.json())` |
| NestJS (Express) | `NestFactory.create(AppModule, { bodyParser: false })`, then `app.use('/jellycube', jellycube.toNodeHandler(jellycubeHandler))`, then add the JSON parser back with `app.use(express.json())` |
| Node `http` | In the request listener: `if (url.pathname === '/jellycube' \|\| url.pathname.startsWith('/jellycube/')) return toNode(req, res);` before reading the body |
| Fastify | An `onRequest` hook that, for `/jellycube/*` paths, calls `reply.hijack()` and then `toNode(request.raw, reply.raw)`, so Fastify never parses the body |
| Hono, Cloudflare Workers, Deno, Bun | `app.all('/jellycube/*', (c) => jellycubeHandler(c.req.raw))`, or in `fetch`: `if (path.startsWith('/jellycube')) return jellycubeHandler(request)`. Pass the **untouched** `Request` |
| Next.js App Router | `app/jellycube/[...path]/route.ts`: `export const GET = (r: Request) => jellycubeHandler(r); export const POST = GET; export const OPTIONS = GET;` |
| FastAPI, Starlette | `app.mount("/jellycube", jellycube.asgi_app(handler))` |
| Flask | `app.wsgi_app = DispatcherMiddleware(app.wsgi_app, {"/jellycube": jellycube.wsgi_app(handler)})` |
| Django | `re_path(r"^jellycube/", jellycube.django_view(handler))` in `urls.py` (the view is CSRF-exempt) |
| Plain PHP, WordPress | Route `/jellycube/*` to a file that runs `$jellycube->serveGlobals($handler);`. In WordPress, do it in an early hook (`parse_request`) and `exit` after |
| Laravel | `Route::any('/jellycube/{any?}', fn (Request $r) => \Jellycube\Host\Adapters\Laravel::handle($handler, $r))->where('any', '.*');`. Put it where the CSRF middleware doesn't run (`routes/api.php`, or add `jellycube/*` to the CSRF exceptions) |

The handler must be reachable at exactly `JELLYCUBE_PUBLIC_URL + basePath`. If a reverse proxy
or framework strips or adds a prefix, check with `scripts/check-host.mjs`: the discovery
document's `issuer` must equal the URL you registered plus `/jellycube`.

Body size: the Python adapters refuse bodies over 1 MiB with `413` (Django applies its own
limit first). Jellycube's calls to the host are small. Template zips go **from** the host to
Jellycube through methods, never through the handler.

## Signed calls the host makes

Every method signs the request, sends it to `JELLYCUBE_API_URL`, and returns the parsed JSON.
Every call names the `tenantRef` it acts for. Host-wide calls (templates, domain) accept any
of the host's tenants.

| Method | Use |
| --- | --- |
| `ping({ tenantRef })` | Connection check: keys, URL, clock |
| `sessions.revoke({ tenantRef, sub })` / `({ tenantRef })` | End one user's editor sessions, or a whole community's, within 30 seconds. Call it when a member is removed or loses access |
| `templates.list / upload / get / rename / delete` | `sites.md` |
| `sites.create / get / progress / checkAddress / suspend / resume / changeAddress / delete` | `sites.md` |
| `sites.setDomain / getDomain / removeDomain` | One site's own domain (`sites.md`) |
| `forms.*`, `submissions.*` | `forms.md` |
| `sites.setPreviewPassword / previewLink / createPreviewLink / stopPreviewLink` | `sites.md` |
| `domain.get` (read only; the domain is set in Jellycube) | `sites.md` |
| `notifySourceChanged({ tenantRef, source, ids, contentVersion })` | `host-data.md` |

Python: `jellycube.sites.create(tenant_ref=..., site_ref=..., ...)`. PHP:
`$jellycube->sites->create(tenantRef: ..., siteRef: ..., ...)`.

## Errors

- A refused call throws `JellycubeError { status, code, title, detail, retryAfter, extra }`, built from
  Jellycube's problem answer (`protocol.md`, "Problems"). `retryAfter` is in seconds, when Jellycube sent one.
  `extra` holds everything else in the answer, such as `suggestions` or `errors`. In PHP the code is
  `$error->problemCode`; in Python `retry_after`.
- A network failure throws `JellycubeError` with **`status: 0`**, `code: 'network_error'`.
- Calls time out after 10 seconds, template and zip uploads after 120.
- Configuration problems throw `JellycubeConfigError { variable }`.

Map them for the host's own API. Don't pass them straight through:

| Jellycube answer | Host answer |
| --- | --- |
| `status 0` (network) | `502`/`503` "Website service unreachable, try again". **Never** create an HTTP response with status 0: most frameworks throw, and a Node server can crash |
| `401` (`signature_*`, `timestamp_out_of_range`, `replayed_request`) | `500`/`502` and an alert: keys, URL or server clock are wrong. **Don't** answer `401` to the browser, because the host's front end may sign the user out |
| `403 host_suspended`, `site_limit_reached`, `tenant_mismatch`, `role_not_allowed` | `403` with a clear message. These are real situations, not sign-in failures |
| `404 site_not_found` | The site is gone (deleted elsewhere, or a lost delete answer). Clear the stored `siteId` and show "create website" again |
| `409 address_taken`, `422 address_invalid` / `address_reserved` | Show the message, and the suggestions from `sites.checkAddress` |
| `409 idempotency_conflict` | The same idempotency key was reused with different input (`sites.md`) |
| `429 rate_limited` | Wait `error.retryAfter` seconds, then retry |

## Own sign-in provider

A host that already runs OIDC (Auth0, Clerk, Cognito, Keycloak and so on) passes `getIdToken`
instead of `getUser` and leaves `JELLYCUBE_SIGNIN_KEY` unset:

```ts
jellycube.handler({
  getIdToken: async (request, { siteId }) => {
    const user = await myAuth(request);
    const community = await findCommunityBySiteId(siteId);
    return user && community && roleOf(user, community) ? await mintTokenFor(user, community) : null;
  },
});
```

- The token must be ES256 or RS256, and carry `iss`, `aud`, `sub`, `tenant_ref`, `site_ref`,
  `role`, `iat` and `exp`. Most providers need a custom claim or token template for `tenant_ref`,
  `site_ref` and `role`.
- In **Workspace Settings > Integration**, open "I use my own sign-in provider" and set the provider's issuer,
  JWKS URL and audience.
- The discovery and JWKS routes answer `404` in this mode.

Built-in sign-in is simpler and usually the right choice. It doesn't replace the host's own
login; it only signs a short-lived token for the editor.

## More than one server process

Nonces (replay protection) and webhook event IDs are kept **in memory** in JavaScript and
Python, and **in files** under the system temp folder in PHP (PHP forgets memory between
requests). With several processes or machines behind a load balancer, a replayed request
could reach another process. Pass shared stores:

```ts
jellycube.handler({
  getUser,
  nonceStore: { claim: async (keyId, nonce, ttlSeconds) => (await redis.set(`jc:nonce:${keyId}:${nonce}`, '1', { NX: true, EX: ttlSeconds })) === 'OK' },
  eventStore: {
    claim: async (id, ttlSeconds) => (await redis.set(`jc:event:${id}`, '1', { NX: true, EX: ttlSeconds })) === 'OK',
    release: async (id) => { await redis.del(`jc:event:${id}`); },
  },
});
```

`claim` returns `true` when the value is new, and must set the value and its expiry **in one step** (as
above): a separate "set" and "expire" can leave a value that never goes away. On serverless platforms (Workers, Lambda), use a
shared store such as KV, Redis or a database table with a unique key. PHP on long-running
servers (Swoole, RoadRunner) can use memory or a shared store instead of files.

## Key rotation

1. In **Workspace Settings > Integration** > **Keys**, choose **Rotate** to create a second key, and copy
   its secret.
2. Deploy it as `JELLYCUBE_KEY_ID` / `JELLYCUBE_KEY_SECRET`, with the old key in
   `createJellycube({ extraKeys: [{ keyId, keySecret }] })`.
3. Retire the old key in the same Keys section. Retiring takes effect at once and can't be
   undone. Then remove it from `extraKeys`.

**Regenerate now** instead makes a new key and retires every other key in one step. The host
stops working until it has the new secret, so use it only when a secret has leaked.

## Testing without Jellycube

`jellycube.testRequest(…)` makes a request signed exactly as Jellycube signs its own, so the host's
own tests can prove its data and its limits without a tunnel, an account or a website:

```ts
const problems: unknown[] = [];
const handler = jellycube.handler({ signIn: false, collections, onError: (error) => problems.push(error) });

const answer = await handler(await jellycube.testRequest({ path: '/collections/engagement.events/items', tenantRef: 'comm_1' }));
expect(answer.status).toBe(200);
expect(problems).toEqual([]);                          // nothing would be skipped
expect(await answer.text()).not.toContain('comm_2');   // nothing from another community

const unsigned = await handler(new Request('https://admin.example.com/jellycube/collections'));
expect(unsigned.status).toBe(401);
```

- `path` is the part after `/jellycube`, with its query. `siteRef`, `method` and `body` (sent as JSON, for
  `/webhooks`) are optional.
- Make the package with made-up values: `createJellycube({ apiUrl: 'https://api.example.test', hostId:
  'hst_' + '0'.repeat(16), keyId: 'hk_' + '0'.repeat(16), keySecret: 'hks_' + '0'.repeat(64), publicUrl:
  'https://admin.example.com' })`.
- Behind Express or another framework, send the same method, URL path, headers and body to the test server.
- Python: `handler(jellycube.test_request(path=…, tenant_ref=…))`. PHP:
  `$handler($jellycube->testRequest(path: …, tenantRef: …))`.

## Security checklist

- The key secret and sign-in key live only on the server, never in the admin bundle.
- The token route answers only the public URL's origin and `browserOrigins`, and never
  reflects any other origin. Don't add a CORS middleware in front of `/jellycube` that
  reflects origins.
- Use shared stores with more than one process.
- Call `sessions.revoke` when someone loses access.
- Log `JellycubeError.code` and `status`. The package never puts secrets in errors, and the
  host's code shouldn't either.
