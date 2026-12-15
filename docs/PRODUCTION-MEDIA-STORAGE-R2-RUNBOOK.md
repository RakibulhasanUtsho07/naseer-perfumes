# Production media storage runbook (Cloudflare R2)

This runbook configures the Express API's existing S3-compatible product-image storage adapter. It does not provision a Cloudflare account, create credentials, change DNS, or deploy secrets. Complete the provider steps in the Cloudflare dashboard, then configure the backend environment through the deployment platform's secret manager.

## 1. Create a dedicated R2 bucket

1. In Cloudflare Dashboard, open **Storage & databases → R2 Object Storage**.
2. Create a dedicated production bucket, for example `naseer-perfumes-media`.
3. Record the bucket name and the account's S3 API endpoint.
4. For a standard account endpoint, the form is `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`. Cloudflare documents jurisdiction-specific endpoints for EU, FedRAMP and US jurisdiction buckets; use the endpoint matching the bucket's jurisdiction if applicable.
5. Keep the bucket separate from unrelated application assets where practical.

Official guide: https://developers.cloudflare.com/r2/get-started/s3/

## 2. Create a bucket-scoped S3 API token

1. In R2, open **Manage R2 API Tokens** and create an API token.
2. Choose **Object Read & Write** and scope it to this bucket only.
3. Copy the S3 **Access Key ID** and **Secret Access Key** at creation time. Store them directly in the backend deployment secret manager. Cloudflare does not show the secret key again.
4. Never put either key in Next.js public variables, frontend code, GitHub commits, screenshots, chat, or a browser request.

The app needs object PUT, GET/HEAD and DELETE: upload writes an image, integration/runtime checks read it, and the API compensates by deleting the object if the PostgreSQL transaction fails.

Official token guide: https://developers.cloudflare.com/r2/api/tokens/

## 3. Attach a production HTTPS custom domain

1. Add the domain/zone to the same Cloudflare account as the R2 bucket.
2. Open the bucket → **Settings → Custom Domains → Connect Domain**.
3. Use a dedicated host such as `images.your-domain.example`.
4. Wait until Cloudflare reports the custom domain as **Active** and HTTPS works.
5. Use that exact host as `MEDIA_PUBLIC_BASE_URL`.

R2 buckets are private by default. Connecting a custom domain intentionally exposes objects through that host; do not enable public exposure for a bucket containing private files. The application stores public product-image URLs, so this bucket must contain only assets approved for public storefront access.

Do not use the `r2.dev` development URL for production. Cloudflare documents it as rate-limited and intended for non-production; custom domains support the production cache/security features.

Official guide: https://developers.cloudflare.com/r2/buckets/public-buckets/

## 4. Configure backend environment variables

Set these values only in the backend service's environment/secret manager:

| Variable | Value |
|---|---|
| `MEDIA_STORAGE_ENDPOINT` | Account S3 endpoint (or the correct jurisdiction endpoint) |
| `MEDIA_STORAGE_REGION` | `auto` |
| `MEDIA_STORAGE_BUCKET` | Exact R2 bucket name |
| `MEDIA_STORAGE_ACCESS_KEY_ID` | Bucket-scoped Access Key ID |
| `MEDIA_STORAGE_SECRET_ACCESS_KEY` | Bucket-scoped Secret Access Key |
| `MEDIA_PUBLIC_BASE_URL` | `https://images.your-domain.example` |
| `MEDIA_UPLOAD_MAX_BYTES` | Optional; defaults to 8388608 (8 MiB), maximum 20 MiB |

All five storage fields must be set together. The API refuses image upload with `503 MEDIA_STORAGE_NOT_CONFIGURED` when they are absent. Production requires HTTPS for the storage endpoint and public URL.

After setting or rotating credentials, restart/redeploy the backend service. Do not place storage secrets in Vercel's frontend environment. They belong to the Express API only.

## 5. Run the explicit storage smoke test

Run this from `backend/` in an environment where the backend configuration and storage credentials are available. It performs one temporary PNG PUT, HEAD, GET, byte comparison and DELETE under a random `smoke-tests/` key. It refuses to write unless the confirmation variable exactly matches the value below.

Windows CMD:

```cmd
npm ci
npm run build
set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT
npm run media:smoke-test
set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=
```

Linux/macOS shell:

```bash
npm ci
npm run build
MEDIA_STORAGE_SMOKE_TEST_CONFIRM=I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT npm run media:smoke-test
```

To additionally make an HTTPS request to the public custom-domain URL and compare its bytes, enable the optional public check:

Windows CMD:
```cmd
set MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL=true
set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT
npm run media:smoke-test
set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=
set MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL=
```

Linux/macOS:
```bash
MEDIA_STORAGE_SMOKE_TEST_CONFIRM=I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL=true npm run media:smoke-test
```

The script checks object upload, metadata, read-back bytes and deletion. The public URL check additionally proves that the custom domain can serve the new object. A failed run reports error class/status without printing credentials. It attempts cleanup even when a later check fails; if the process is forcibly terminated, inspect and remove any leftover random object under `smoke-tests/`.

## 6. Verify the real admin upload path

The storage smoke test does not create product rows or prove the deployed API can reach the bucket. After the storage smoke test passes:

1. Confirm the backend deployment has the six environment settings above and has restarted successfully.
2. Sign in to the admin workspace as an authorized Owner or Manager.
3. Use a disposable draft product and upload a small approved JPEG/PNG/WebP/AVIF image with English alt text and optional Bangla alt text.
4. Confirm the API responds successfully, the product detail refresh shows the new image as primary, and the public image URL returns the correct image over HTTPS.
5. Check the backend logs for errors, without logging request headers, credentials, or image bytes.

The automated PostgreSQL integration test uses a fake storage adapter, not a live Cloudflare bucket. Do not mark live-provider acceptance complete until this deployed check has actually been performed.

## 7. Failure handling and rollback

- `403/AccessDenied`: check the API token's bucket scope and Object Read & Write permission; verify the endpoint and bucket name.
- `404/NoSuchBucket`: verify the exact bucket name and account/jurisdiction endpoint.
- Signature/region errors: use the correct R2 S3 endpoint and region `auto` for standard R2 buckets.
- Upload works but public URL fails: check that the custom domain is Active, the bucket's public custom-domain access is configured, DNS/TLS is ready, and `MEDIA_PUBLIC_BASE_URL` exactly matches the connected host.
- `503 MEDIA_STORAGE_NOT_CONFIGURED`: confirm all five storage fields are present on the backend service and restart it.
- If credentials may have leaked, revoke/rotate the R2 API token and update the backend secret store immediately.

Never solve an access issue by placing S3 credentials in the browser or making a private bucket public without reviewing its contents.

## Acceptance record

Keep these as separate checkpoints:

- [ ] Dedicated production bucket created.
- [ ] Bucket-scoped Object Read & Write token created and stored in backend secrets.
- [ ] Custom HTTPS domain Active.
- [ ] Backend environment configured and service restarted.
- [ ] S3 write/read/delete smoke test passed.
- [ ] Optional public custom-domain byte check passed.
- [ ] Deployed Owner/Manager product upload and PostgreSQL registration verified.
- [ ] Old credentials revoked if replaced; no secrets committed.

No item is pre-marked complete by this runbook. Production credentials, domain setup and live R2 acceptance remain operator-owned until executed.
