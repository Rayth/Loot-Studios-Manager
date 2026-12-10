# Stage 7 — application release discovery and manual upgrade

10 December 2026. Private test candidate v1.0.20. Existing application identity, processing paths, dependencies, installer options and release publication/signing gates are preserved. Baseline `7f4b2cd05819fe2df9a5b5d506304ba843c20d6b`. No version bump or GitHub release/tag created.

## First implementation (shortest safe beta route)

- Settings → Application updates: explicit check; stable releases only by default; optional beta inclusion for that check, not persisted. A beta version will compare correctly with subsequent beta and final versions.
- Main-process Node Fetch makes a single GET to the fixed official public releases API, with credentials omitted, no redirect following, no local version or supplier data transmitted, no background work. Ten-second abort deadline, one MiB decoded body cap, maximum 30 records. An incomplete response/window or conflicting metadata does not claim that an update is available. Rate limit, network and parse failures return controlled status messages without raw upstream text.
- Strict canonical numeric version comparison for `vX.Y.Z` and `vX.Y.Z-beta.N`; draft, unpublished, inconsistent prerelease and non-newer records are excluded. Require unique uploaded nonempty matching Windows x64 installer and project source ZIP, checksum and release manifest assets; installer digest must be present in GitHub metadata. Ignore remote release text and download URLs; return only validated version, status, installer size and reported digest. This is discovery, not validation of release approval, cryptographic signature, asset contents or checksum agreement.
- All new IPC calls accept no arguments and use the existing dashboard frame checks and exclusive privileged-operation guard. The renderer opens only a fixed official releases URL in the default browser, on request; supplier navigation/session policy unchanged. No installer download, writing or execution, update settings migration, scheduled requests, notification on startup, privilege elevation or automatic release publishing.
- The standard-user upgrade remains the existing manually invoked NSIS installer. User verifies actual downloaded bytes against the published checksum and reviews signature status; no Windows warning bypass. Recipient rights to modify/rebuild the runtime are unaffected. Full automatic executable updating is intentionally deferred; it is not a prerequisite of this proposed beta route unless the maintainer chooses otherwise. A beta may not be published until Stage 6 gates are satisfied.

## Local and Windows acceptance

Synthetic tests cover version ordering, beta filtering, duplicate tags and asset ambiguity, missing assets/digest, malformed and oversized responses, HTTP errors, redirect refusal, unauthenticated fixed endpoint, no upstream URL use, and IPC shape. No public release is created for testing. GitHub had no releases at the time of this review.

Manual private test on Windows: build from the updated source (existing dependencies are unchanged); close the running app and install. Open Settings. Check stable and beta separately (both should report no newer eligible public release while the repo has no releases). Select Open official releases and verify the normal external browser opens the official URL. Disable network and repeat check; it should show an unavailable message without crashing. Confirm normal app/library settings and supplier session remain intact. No need to repeat full installer safety suite yet; it is mandatory for the eventual final candidate. Check UI at normal window size. If an eligible public release is later published, verify actual update discovery and upgrade in Stage 8 before treating that flow as accepted. Full privacy network capture and exact locked compiler still outstanding for final candidate.

## Deferred decisions

Automatic downloading/installing, signed manifests, persisted channel, periodic polling, rollback strategy, release revocation and additional platforms are not included. If subsequently required, review security/privacy, signing, cancellation/active library operations, and rollback before implementation. No download/update mechanism can override Stage 6 release approval. This update is not a beta release or a declaration that Stage 7 as a whole is accepted.

## Local verification result

Full Node runtime suite: 826 tests, 825 passed, zero failed, one existing Windows-only test skipped (Linux Node 22.16.0, experimental TypeScript stripping); nine new update tests. All 44 Python tests passed; production TypeScript 5.8.3 with available Node 25.1.0 types passed. Exact locked Windows toolchain, live GUI and network behaviour remain unverified. All original application processing modules except IPC request policy are unchanged. No public beta version assigned, no live release created, no deployment or dependency audit gate changed. Original 291-file GitHub baseline verified by blob-inventory fingerprint `2f27006926d3bbdf`; source package has 295 files (278 unchanged, 13 modified, four added), no removals. The ignored evidence folder is not in the archive.

## Maintainer acceptance — 10 December 2026

The maintainer reported all six private Windows smoke checks passed for v1.0.20 Stage 7. Accept manual-only update discovery scope. No actual public release existed to exercise discovery of an eligible published version or installation of that release; those checks remain part of final acceptance. Full native network privacy and final-candidate verification remain outstanding. Stage 7 accepted; six of ten main stages accepted.
