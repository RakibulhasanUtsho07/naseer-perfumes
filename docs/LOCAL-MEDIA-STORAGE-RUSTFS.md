# Local S3-compatible media storage with RustFS

This guide runs a local S3-compatible object store for Naseer Perfumes development. It does not require a Cloudflare account, billing subscription or payment card. The service is pinned to RustFS 1.0.7 and is separate from the PostgreSQL Compose file.

This is a development-only setup. The RustFS S3 and Console ports bind to `127.0.0.1`; the dedicated bucket is configured for anonymous object reads so the local storefront can render product images. Do not store private or production files in this bucket.

## Why RustFS instead of MinIO Community

The MinIO Community repository is archived and read-only. RustFS has an actively published release line and provides the S3-compatible operations required for this local development workflow. RustFS 1.0.7 is the stable release used here; 1.1.0-preview.1 is not pinned because it is a preview build.

References:
- MinIO repository status: https://github.com/minio/minio
- RustFS stable releases: https://github.com/rustfs/rustfs/releases
- RustFS Docker installation: https://docs.rustfs.com/en/installation/container/docker
- RustFS S3 API compatibility: https://docs.rustfs.com/en/administration/protocols/s3

## 1. Generate local-only credentials

From the repository root, run:

```cmd
node -e "const c=require('node:crypto'); console.log('RUSTFS_ACCESS_KEY=NASEER'+c.randomBytes(10).toString('hex').toUpperCase()); console.log('RUSTFS_SECRET_KEY='+c.randomBytes(32).toString('hex'))"
```

Add the two generated values to `backend/.env`. The access key is uppercase alphanumeric, and the secret is a separate random value. The same exact values will be copied into the application's S3 credentials below.

## 2. Configure backend/.env

Add these values to `backend/.env`. Replace each placeholder with the generated values; do not send credentials in chat or commit them.

```env
RUSTFS_ACCESS_KEY=<generated uppercase access key>
RUSTFS_SECRET_KEY=<generated secret>
MEDIA_STORAGE_ENDPOINT=http://127.0.0.1:9000
MEDIA_STORAGE_REGION=us-east-1
MEDIA_STORAGE_BUCKET=naseer-perfumes-media-dev
MEDIA_STORAGE_ACCESS_KEY_ID=<same value as RUSTFS_ACCESS_KEY>
MEDIA_STORAGE_SECRET_ACCESS_KEY=<same value as RUSTFS_SECRET_KEY>
MEDIA_PUBLIC_BASE_URL=http://127.0.0.1:9000/naseer-perfumes-media-dev
```

Only the two `RUSTFS_*` values are passed to the RustFS container. PostgreSQL, JWT and OTP secrets remain in the backend process and are not mounted into RustFS.

## 3. Start RustFS

Make sure Docker Desktop is running. From the repository root:

```cmd
docker compose --env-file backend/.env -f docker-compose.media.yml up -d
docker compose --env-file backend/.env -f docker-compose.media.yml ps
```

Wait until the RustFS service reports `healthy`.

- S3 API: http://127.0.0.1:9000
- RustFS Console: http://127.0.0.1:9001

Sign in to the Console with the generated `RUSTFS_ACCESS_KEY` and `RUSTFS_SECRET_KEY`. The data is stored in the named Docker volume `naseer-rustfs-data` and survives container restarts.

## 4. Build and prepare the dedicated dev bucket

From `backend/`:

```cmd
npm run build
npm run media:local:setup
```

The command is intentionally guarded. It refuses to run unless:
- `NODE_ENV=development`;
- the S3 endpoint is HTTP on loopback (`localhost`, `127.0.0.1` or `::1`);
- the bucket is exactly `naseer-perfumes-media-dev`;
- the public URL points to the same loopback endpoint and exact bucket path.

It creates the bucket when absent and applies a bucket policy granting anonymous `s3:GetObject` only. It does not grant anonymous list, write or delete permissions. The policy is only safe for this dedicated local dev bucket.

## 5. Run the storage smoke test

From `backend/`:

```cmd
set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=I_UNDERSTAND_THIS_WRITES_AND_DELETES_AN_OBJECT
set MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL=true
npm run media:smoke-test
set MEDIA_STORAGE_SMOKE_TEST_CONFIRM=
set MEDIA_STORAGE_SMOKE_TEST_CHECK_PUBLIC_URL=
```

Expected checkpoints:
- temporary PNG upload;
- object HEAD metadata verification;
- object GET and byte-for-byte comparison;
- public loopback URL response and byte comparison;
- object deletion and a final check that it is no longer readable.

The command attempts cleanup after a failed upload/read/public URL check. It reports the sanitized error name, provider HTTP status and short message without printing storage credentials.

## 6. Test the admin product upload

Start the Express API from `backend/` with `npm run dev`, start the Next.js storefront/admin on port 3000, sign in as an authorized Owner or Manager, and upload a small approved image to a disposable draft product. Confirm that the returned media URL displays in the local browser and that PostgreSQL records the media row as primary.

The PostgreSQL integration tests use a fake storage adapter; this local RustFS exercise is the first real S3-compatible server test. It still does not prove Cloudflare R2 behavior or production CDN/DNS/TLS.

## Stop RustFS

From the repository root:

```cmd
docker compose --env-file backend/.env -f docker-compose.media.yml stop
```

To remove containers without deleting the persistent local object data, use `down`. Do not use `down -v` unless you intentionally want to delete every object in the local RustFS volume.

## Troubleshooting

- Compose says `RUSTFS_ACCESS_KEY` or `RUSTFS_SECRET_KEY` is missing: check both lines are saved in `backend/.env` and rerun the command with `--env-file backend/.env`.
- Port 9000 or 9001 is already allocated: stop the conflicting process or change both host-side port mappings and all matching backend endpoint/public URL values together.
- Console login fails: verify the same access key/secret pair is used in both `RUSTFS_*` and `MEDIA_STORAGE_*` variables.
- `AccessDenied` during setup: restart RustFS after changing credentials and verify the endpoint, bucket and credentials.
- Public image fetch returns 403: rerun `npm run media:local:setup` and verify the local bucket policy.
- The API returns `503 MEDIA_STORAGE_NOT_CONFIGURED`: confirm all five `MEDIA_STORAGE_*`/public URL values exist in `backend/.env`.

For live Cloudflare R2 or AWS S3 use, follow [the production media storage runbook](./PRODUCTION-MEDIA-STORAGE-R2-RUNBOOK.md). Do not copy local RustFS credentials or public bucket policy to production.
