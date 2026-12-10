# STL Library Manager 1.0.19 — Stage 6A partial remediation (not release-approved)

Accepted baseline: corrected v1.0.18; Stage 6 local tests accepted by the maintainer. This candidate removes 69 of 943 strict compiler diagnostics in the available toolchain; 874 remain. All 730 runtime tests passed (728 retained, two new). No dependency graph, compiler configuration, release signing gate, or historical fixture changes. Registry DNS remains unavailable; dependency remediation is not complete. See STAGE6A.md for exact findings and `npm run diagnose:release` evidence collection. No publication or remote changes.

---

# STL Library Manager 1.0.18 — Stage 6: Installer and distribution (partial implementation; release gates remain open)

Accepted baseline: v1.0.17, all 720 existing automated tests and local Stage 5 acceptance checks passed per maintainer. No remote changes.

- Replace the Stage 4 custom licence with unmodified GNU GPL version 3 only. Copyright and corresponding-source notice, nonbinding preference against monetisation, branding policy, current README, About text, installer licence and package/lockfile metadata updated. Historical release records remain historical; third-party rights are separate.
- Retain NSIS x64, ASAR, integrity fuses, app ID, profile, supplier session and existing processing engine. Disable ordinary custom installation-directory selection and automatic launch after install. Existing custom installs, command-line destination overrides, reparse points, existing directory contents and uninstallation require native safety tests and stronger pre-install enforcement before broad release. No claim of complete installer destination enforcement.
- `scripts/verify-release.mjs` runs after `dist:win`, checks required unpacked runtime/legal files, application archive entries and identity, pinned 7-Zip source and manifest-bound binary hashes, then generates SHA-256 installer checksum and production file inventory. Actual Windows build and installer verification are not performed here. The inventory is not a full signed-binary or installed-file audit.
- Manually dispatched GitHub-hosted Windows build workflow: npm ci, tests, strict compiler diagnostics, npm audit, build verification, lockfile-based CycloneDX SBOM, matching source ZIP and commit evidence. Optional SignPath submission is gated on a successful audit and strict typecheck, configured protected environment, and manual signing approval in SignPath; returned installer signature, approved certificate thumbprint, metadata and new hash are checked. No GitHub release or tag is published automatically. Version-tagged actions must be pinned and verified before production signing; actual SignPath onboarding and inner executable/uninstaller signing remain outstanding.
- Dependency remediation is NOT complete. The locked electron-builder 26.18.0 graph is unchanged. Upstream issue #10683 documents incompatible fixed major versions (tar/minimatch); v27 is prerelease. npm registry DNS failed, so no trustworthy new lockfile or current audit result is available. Do not use forced downgrade or untested overrides; run fresh audit and validate a compatible fix on Windows before public release. See https://github.com/electron-userland/electron-builder/issues/10683 .
- Strict TypeScript check using local TypeScript 5.8.3 and Node types 24.0.4 produced identical output for baseline and candidate: 943 diagnostic errors (1,107 output lines). The actual locked Windows compiler is still required; strict configuration remains unchanged. Fix existing diagnostics before production signing. No test exclusions or runtime policy changes.
- 726 automated tests pass under Linux Node 22.16.0 experimental TypeScript stripping (720 retained, six new). Historical regression fixtures and src runtime byte-identical. Local CycloneDX lockfile SBOM generation succeeds (285 components); this is a dependency graph inventory, not a complete runtime binary SBOM. Actual Electron/Chromium/Node/NSIS notices and upstream source obligations require review against the generated installer. SignPath requires an already released, maintained, documented project and reputation review; do not publish prematurely. Private reporting/privacy contact and native acceptance remain open.

See SIGNPATH.md, CODE-SIGNING.md and RELEASING.md for onboarding and distribution instructions. Stage 6 is not accepted for public release until the unresolved gates are addressed.

---

# STL Library Manager 1.0.17 — Stage 5: First-run experience and documentation

Accepted baseline: v1.0.16 (710 tests); maintainer confirmed all Stage 4 acceptance checks passed and renamed the remote repository to `Rayth/STL-Library-Manager`. All current source repository references now use https://github.com/Rayth/STL-Library-Manager. No remote changes performed.

- App-managed 7-Zip 26.06 x64: `scripts/prepare-7zip.mjs` fetches and SHA-256 verifies the official pinned MSI and corresponding source archive at build time, extracts the administrative image, selects `7z.exe` and `7z.dll`, records their hashes in a generated manifest, and performs native ZIP/7z creation, listing, integrity and streamed extraction smoke checks. Both executables and matching upstream licence/source materials are configured as external resources; manifest in integrity-protected ASAR. No system fallback or runtime binary download. Full RAR/RAR5 support is required in the format probe. Build refuses unknown or changed generated inputs. Native preparation and real binary format checks have NOT run in the Linux development environment (DNS blocked retrieval; Windows MSI execution unavailable). The source ZIP intentionally contains no unverified binary; the normal Windows build prepares the verified tool before packaging.
- `src/windows-prerequisites.mjs` verifies local NTFS via Windows DriveInfo using fixed PowerShell command and validated drive letters only; settings save checks before staging creation and catalogue IPC checks storage before work. Existing path, reparse, lock and deletion checks remain in force. Native Windows volume checks need acceptance.
- Clean profiles open Settings with setup guidance and archive-tool status and explicitly connect to the supplier. Valid existing profiles retain automatic session verification. Missing or damaged tool blocks archive-dependent actions in both the dashboard and privileged IPC; settings and non-archive actions remain available. No new settings schema or library migration.
- Add `USER-GUIDE.md` and `SECURITY.md`, include in installer legal resources; update README, privacy and third-party notices. Private security/privacy support contact, legal review, final artefact inspection, signing and build-tool advisory remediation remain before public release.
- Existing processing engine and historical fixtures unchanged. 710 existing tests retained; 10 new first-run, tool integrity, build configuration and NTFS tests. Existing packaging/third-party notice assertions updated only for the intentional new version, file allowlist and bundled dependency. Final source ZIP rerun under Linux Node 22.16.0 using experimental TypeScript stripping. No npm dependency changes. Actual Windows build, clean installation without separate 7-Zip, login and bundle processing acceptance outstanding.

---

# STL Library Manager 1.0.16 — Stage 4: Branding and licensing

Accepted baseline: v1.0.15, 706 tests; maintainer confirmed Stage 3 local acceptance. Public name STL Library Manager; publisher Ryan Morrison; free, source-available distribution, including business use, with no software monetisation. Approved full logo retained as branding, symbol-only PNG/ICO generated from the same artwork. Local images only in dashboard CSP; Settings About section and installer metadata updated. No supplier integration added.

- Keep package name `stl-library-manager`, app ID `org.stllibrarymanager.desktop`, `%APPDATA%\STL Library Manager`, `persist:loot-studios`, all library layouts and management schemas. Installer product name, executable default name, shortcut and uninstall display names change; native in-place upgrade and existing shortcut migration require acceptance.
- Add `LICENSE.txt` (custom source-available terms; legal review required), `THIRD-PARTY-NOTICES.md` (declared dependency inventory, not complete redistribution clearance), update `PRIVACY.md` with publisher and public non-sensitive issue route. No private support contact supplied; establish before public distribution. Include notices and logo in packaged file allowlist and licence in NSIS wizard. No signed publisher verification claimed.
- Preserve all dependency resolutions, runtime processing modules, regression fixtures, security fuses and local evidence. Repository remains unchanged; no rename, release or history changes authorised. MyMiniFactory is a future possibility, not supported in this release.
- Regression suite: 710 tests passed under Linux Node 22.16.0 with experimental TypeScript stripping, including four new branding/licensing tests. Historical test assertions changed only for intended packaging and identity values; fixtures unchanged. Actual Windows installer, signing and supported Node 24+ compiler verification remain outstanding. Readable licence, privacy and third-party inventory copies configured in `resources/legal`.
- Stage 5/6 bundled 7-Zip, build dependency remediation, final third-party licence texts and artifact inspection; Stage 8 native security/filesystem/network tests remain outstanding.

---

# v1.0.15 — Stage 3 portability and reliability audit

Baseline: accepted v1.0.14 hotfix (689 tests). Maintainer confirms Osohnit recovered and Stage 2 passed. Scope is narrow: no classification, download engine, extraction, publication, recovery, duplicate, inventory, cleanup or performance code changes. No library migration, dependency changes or repository changes.

| Stage 3 item | Source-level result and outstanding acceptance |
|---|---|
| 3.1 Storage overlap | `src/storage-policy.mjs`, `desktop/main.mjs`: case-insensitive boundary-aware path comparisons protect installation/profile paths and canonical aliases; preserve valid staging under library. Native installer destination enforcement remains Stage 6. |
| 3.2 Drive letters/usernames | Alternate drive letters and per-user profile paths supported by existing settings schema. Pure path tests passed; Windows account/drive acceptance outstanding. |
| 3.3 Unicode and spaces | Selected roots preserved, real temporary Unicode directories exercised under Linux. Windows 7-Zip and NTFS acceptance outstanding. Supplier naming unchanged. |
| 3.4 Long paths | Existing 247-character bundle limit retained and tested. No blanket long-path support claimed. |
| 3.5 Filesystems | Initial policy is local NTFS on Windows 11 x64; exclusive finalisation requires hard links. No automatic filesystem-type detection added; NTFS, removable drives and unsupported filesystem behaviour require Windows acceptance. |
| 3.6 Settings recovery | `src/settings.mjs` strict processing loader; `inspectSettings()` distinguishes missing/invalid/unreadable. Explicit save backs up invalid bytes before replacement, rejects unsafe/oversized files. UI opens Settings rather than exiting. Existing records not altered. |
| 3.7 Unavailable storage | Read-only `checkStorageAvailability()` rejects missing, inaccessible, wrong-type and redirected directories; catalogue IPC checks and startup transaction preflight. Reconnect and restart/save; no automatic library creation. Physical volume identity not pinned; do not substitute another volume at same letter. |
| 3.8 Insufficient space | Existing independent per-stage 1 GiB space reserves and simulated transfer failure tests retained. Native low-space test outstanding. |
| 3.9 Network interruption | Existing resume/range/ETag/expired delivery regressions retained; no supplier traffic tested in this release. |
| 3.10 Crash/restart | Historical publication, transaction and cleanup interruption tests retained; new subprocess exit test verifies cooperative lock marker and data retained. No automatic stale-lock deletion; native crash matrix outstanding. |
| 3.11 Concurrent operations | Existing cooperative library lock and IPC serialisation retained; new boundary storage checks do not replace operation guards. Different libraries sharing a staging drive are not an exclusive global lock; external programs and older versions remain outside the cooperative policy. |
| 3.12 Upgrade | Settings schema, application ID, session partition and management formats unchanged. Legacy settings and backup tests pass; packaged upgrade and real library recovery require Windows acceptance. |

17 targeted portability tests added; 689 historical tests retained except intentional version assertion update. Test execution and final archive inspection reported in release delivery. Existing fixtures unchanged. Native Windows tests, full supported compiler check, dependency remediation, forensic Git scan and network capture remain carried-forward release gates. No claim of Windows acceptance or physical volume identification. Settings recovery cannot repair an inaccessible profile directory itself; obtain access before restarting. An unsupported settings schema is backed up on explicit replacement, not migrated. No existing management evidence is removed.

---

# v1.0.14 — Recovery hotfix audit addendum

The recorded Osohnit reward run verified 16 transfers and 98 extracted files; 60 were published, 38 held, zero staging bytes removed. The unchanged v1.0.11–v1.0.13 manual-classification module returned zero editable rows for that evidence. Review-labelled supported deliveries lacked a concrete-variant path through manual choices, automatic comparison and coverage.

Remediation: `src/reviewed-support-variant.mjs`, `src/manual-classification.mjs`, `src/comparison-resolution.mjs`, `src/coverage-audit.mjs`, `src/coverage-completion.mjs`; exact selected individual Resin scope and corroborating member labels only. CRC and fingerprint checks retained. No original plan hash change, no deletion permission change, no automatic acceptance of conflicting support labels or cross-source assignments. New tests replay recorded evidence and reject mismatched variants, wrong sources, ambiguous context, invalid fingerprints, missing CRC and conflicting scale. No existing historical tests removed; release version assertion updated.

Offline replay: 98 planned, 0 unresolved, 16 direct delivery contexts, all 60 prior placements retained. This does not verify live Windows files, real recovery or the installed Electron UI. Retain all staging; upgrade and retry, then verify existing publication and cleanup. Stage 3 remains unstarted. All prior security and privacy gates remain in force.

---

# v1.0.13 — Stage 2 privacy and data protection audit

## Status and scope

Authoritative baseline: accepted v1.0.12 Stage 1 source ZIP (185 files). Maintainer reports all local v1.0.12 acceptance tests complete. No source changes to core engine, fixture data or dependency resolutions. Stage 2 source implementation is delivered for local acceptance, not a declaration of forensic or legal privacy clearance.

| Item | Result and evidence |
|---|---|
| 2.1 Historical Git | GitHub read-only connector returned 82 commits; all available file patches scanned for profile paths, private-key headers, common GitHub/AWS token patterns, email and signature/token URL query parameters. 17 missing fixture versions (including historical kragudur-live-coverage.json), one lockfile and two Markdown documents retrieved separately. Two icon assets retrieved as base64 but binary metadata not forensically inspected. Git clone/ls-remote blocked by DNS. Patch/API scan does not establish every Git object, alternate ref, deleted blob, binary content or author/committer email is clean; GitHub response did not expose author emails. No history changes. |
| 2.2 Current fixtures | 22 JSON files, 7,937,941 bytes. Recursive structured scan: no credential/account key matches, Windows profile paths or URL query/embedded credentials in identified HTTP(S) values. 8,478 references to E:\STL test root retained to protect path/hash relationships. Fixture bytes unchanged; source package contains historical supplier names, paths, file sizes and fingerprints but no detected actual personal credentials. Public installer file patterns exclude tests; final artifact contents still unverified. |
| 2.3 Observations | src/supplier-observations.json and src/owner-reference-exceptions.mjs inspected. One plan-scoped observation and narrowly scoped Torzadur reference exception; existing exact model/catalogue rules retained. Embedded archive independently decoded: one directory, zero model files. No identified account credential fields. Source IDs/fingerprints may derive from historical evidence; no claim they are universally identical across accounts. |
| 2.4–2.5 Export | src/support-report.mjs, desktop/main.mjs support:export, preload, IPC policy and Activity & Logs. Allowlisted output, not regex redaction. Only fixed output names, numeric counters, booleans and exact enum values; arbitrary strings and nested keys never copied. Main-process native open/save dialogs, exclusive output creation, 64 MiB bounded source read, 100 anonymous run summaries; original remains unchanged. Raw operational reports and logs remain private; no evidence altered. Tests cover leakage, file conflicts, malformed/oversized files and IPC contract. |
| 2.6 External communication | Static inspection of main, auth-status, browser-policy, download-engine, supplier-updates and runtime package: supplier website/session, approved delivery fetches, no dedicated application telemetry SDK, uploader, updater or remote support endpoint identified. Website traffic may include third-party services and cookies. No dynamic Windows network capture completed. |
| 2.7 Notice | PRIVACY.md draft, concise in-app Settings notice, raw-log warning and README instructions. Publisher/contact details and legal finalisation remain Stage 4. |
| 2.8 Tests | 10 targeted privacy tests added; all 676 original tests retained (version assertion updated). Full baseline expected 686 tests; actual final ZIP verification recorded with delivery. |
| 2.9 Dependency audit | Maintainer's Windows `npm audit --include=dev`: 12 vulnerabilities (11 moderate, 1 high), glob <=14.0.5 (GHSA-c6wh-w8c3-cv3g), minimatch 7.0.0–11.0.7 (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), tar <=8.0.1 (multiple archive parser advisories). Build dependency remediation deferred to Stage 6, not waived. `npm audit fix --force` proposes incompatible electron-builder 25.1.0 downgrade; no resolution changed. Electron remains distributed runtime despite devDependency declaration. Extended Windows junction and locking tests retained for Stage 8. |

## History review details and limitations

Repository: https://github.com/Rayth/STL-Library-Manager ; returned commit range from https://github.com/Rayth/STL-Library-Manager/commit/7a769f305972448b8cbb2c106248b709041d7adc to https://github.com/Rayth/STL-Library-Manager/commit/db4794c94e37a22bdc9affd602c9d8c9d3ba3d8f . Available patch matches occurred in test code (settings, supplier catalogue, catalogue metadata/runner, download engine/plan, reference-defer, supplier-updates, Arthurian and Tidal replays, application shell). Current examples are synthetic negative test inputs. No private-key or recognised token pattern detected in retrieved patch material. Omitted historical text/JSON scanned separately; only an email match in dependency metadata, no identified actual account credentials. Historical binary assets retrieved but not decoded/inspected. The scope is pattern-based content review, not a secret-scanner clearance, and a Git history rewrite is not justified by any confirmed discovery. Commit metadata can disclose a developer identity independent of file contents. If full Git history access becomes available, scan all refs/objects, binary metadata and Git author addresses before public release. A confirmed exposed credential should be revoked/rotated, not merely removed from HEAD.

## Source and operational privacy boundaries

Documentation examples were generalised and private diagnostic run filenames removed. Fixture/root relationships and evidence fingerprints remain unchanged. These are not fully synthetic datasets; retain their established testing purpose. Do not share raw operational receipts or profile backups. Exported summaries intentionally sacrifice detailed filenames, error messages and paths; they cannot serve as recovery evidence. Even numerical summaries can reveal activity patterns, so review before sharing. No automatic transmission is implemented. A local adversary with access to the profile or library can still see private operational records; OS permissions and backups remain important.

## Remaining acceptance

Build and upgrade v1.0.13 on Windows, confirm current settings/session/library retained, test Activity & Logs export with an existing report and a synthetic private report, test cancel, existing-target conflict and review output. Verify no source report bytes changed. Native dynamic network capture (including embedded site behaviour), full supported TypeScript toolchain, complete historical forensic scan and installer contents checks remain release gates. Stage 5/6 will bundle 7-Zip; Stage 6 addresses build dependency findings and installer distribution. Stage 3 portability/reliability is the next source milestone after local acceptance.

---

# v1.0.12 — Stage 1 security and file safety audit

## Scope and verification

Authoritative starting point: user-supplied v1.0.11 ZIP. Original baseline: 658/658 tests. Revised baseline: 676/676 (18 additional tests). Source and fixture comparison confirms all historical fixtures unchanged and no prior test removed; only two packaging assertions changed to reflect approved version and ASAR setting. No dependency resolution changes. All runtime source syntax checks pass under Node 22.16.0 Linux with experimental type stripping. A local compiler comparison (TypeScript 5.8.3 with installed Node declarations) yields exactly 898 errors in both versions, with identical diagnostic lines. The supported Node 24+/locked compiler clean build has not run. npm audit failed with EAI_AGAIN registry.npmjs.org. No remote repo or user library changed.

| Stage 1 item | Implementation and remaining verification |
|---|---|
| 1.1 Staged overwrite | download-engine.mjs: finalizeStagedDownload; exclusive hard-link and identity checks. Conflict and changed/multiply-linked partial tests pass. Windows NTFS and crash-between-link/unlink acceptance needed. |
| 1.2–1.4 Encryption, ASAR, fuses | package.json: build.asar and build.electronFuses. Configuration tested; actual fuse state, cookie migration, ASAR runtime imports and upgrade require Windows. One-way cookie migration. |
| 1.5 IPC | ipc-policy.mjs, desktop/main.mjs handle: all channel contracts and privileged serialisation, existing destructive authorisation retained. Static and unit tests; real renderer integration outstanding. |
| 1.6–1.7 Navigation/debugging | desktop/main.mjs navigate, ensureBrowser, evalPage, start: existing supplier domain family retained; programmatic target and evidence checks; dashboard navigation and production devtools restrictions. Live login and redirects need acceptance. |
| 1.8–1.10 Race/locking/junctions | library-operation-lock.mjs, main handle/start: cooperative root lock, refuses redirected roots and existing markers, non-recursive release, additional staged identity guards. Does not protect against older apps, scripts, malicious local processes, different overlapping roots or all check/use races. Windows reparse-point/junction tests and broader residual audit outstanding. Abandoned lock intentionally requires offline empty-marker removal; see README. |
| 1.11 Evidence limits | evidence-limits.mjs, download-plan.mjs, main evalPage: depth 32, 500,000 nodes, array/property count 20,000, per-string 65,536 characters and aggregate 32,000,000 characters. No truncation. Historical replay and cross-realm capture tests pass. Limits apply to inspected structures, not a guarantee of bounded remote page execution or pre-IPC allocation. |
| 1.12 Dependencies | registry audit blocked by DNS. Electron is distributed despite devDependency designation; development/build dependencies and installer components require full review. No vulnerability clearance or automatic upgrades. |
| 1.13 7-Zip | seven-zip-policy.mjs requireSevenZip: canonical Program Files executable, regular single-link file, numeric 26.06 floor, cached executable identity; tests with controlled mock banners. External program remains user-installed. Does not cryptographically verify its binary or DLLs. Native executable detection and integrity testing outstanding. |

References reviewed: https://www.electron.build/v26/docs/tutorials/adding-electron-fuses/ ; https://www.electronjs.org/docs/latest/tutorial/fuses ; https://www.7-zip.org/download.html (26.06 shown as 2026-11-06 release).

## Windows release gates

1. Back up profile and management records; build with locked dependencies (`npm ci --include=dev` only when needed; `npm test`, `npm run dist:win`). Run full npm audit including dev dependencies; separately assess distributed Electron/Chromium/Node and external 7-Zip.
2. Inspect packaged app.asar and actual executable fuses. Launch installed application with standard account; confirm preload, runtime TypeScript imports, application icon, supplier authentication, disconnect/restart and upgrade cookie persistence. Do not downgrade an encrypted profile in place.
3. Verify current 7-Zip works and an unsupported version is refused safely. Verify fresh modern/legacy downloads and existing checkpoint recovery. Test existing destination conflicts and interrupted finalisation in a disposable NTFS library; test junction/reparse-point handling, abrupt termination and competing instances.
4. Process representative fresh and recovery bundles only after smoke checks; confirm classifications, all prior permanent paths, sizes and hashes, independent verification, management reconciliation and safe cleanup. Do not weaken completion criteria.

Status: Stage 1 source remediation delivered for local acceptance, not fully security-cleared. Stages 2 onward remain separate.

---

# v1.0.8 — historical regression and reliability audit

## Provenance and scope

The owner supplied a Git bundle and a separate initial audit. The bundle was cloned locally and checked using Git object verification. The requested history contains 28 commits inclusive of v0.9.9 `531680d3` and v1.0.7 `8dab9799`. The files in the previous source ZIP matched Git HEAD byte-for-byte. The checkout additionally contains `package-lock.json`, `.gitignore` and `.gitattributes`. No remote changes were made. The unmodified v1.0.7 baseline passed 627 tests before implementation.

This release addresses the identified integration gaps, with targeted inspection of historical source and callers. It is not an exhaustive semantic proof of every intermediate change, nor a supplier-wide acceptance test. The historical PowerShell pipeline and its original full acceptance records are not included in the supplied history.

## Findings and disposition

| Finding | Historical evidence | v1.0.8 disposition |
|---|---|---|
| 001 — CHITUBOX integration | At v0.9.9 classification recognised projects but final review did not permit CHITUBOX or FDM 3MF. RC2 added FDM 3MF, v1.0.6 added CHITUBOX. | Keep existing approved format policy. Review and publication use a common verification predicate, independent of optional publicationChecks. Additive updates and historical coverage recovery use the same detector. Missing, mismatched and wrong-format publication evidence stays blocked. |
| 002 — Missing scale | v0.9.9 treated absence and conflict as review; v1.0.2 added legitimate null scales. | Retain scale-less paths; shared catalogue alternative scope uses exact null, explicit corroborated scale or narrowly named legacy category identity. Not a wildcard. |
| 003 — Empty fingerprints | v0.9.9 duplicate comparison rejected zero-byte candidates. v1.0.5/6 addressed verified empty placeholders and retained unknown empty members. | Historical completion now accounts for verified excluded placeholders without requiring positive bytes. Placeholder does not establish printable coverage. Unknown/invalid empty members remain unresolved. |
| 004 — Coupled recovery | v0.9.9 and subsequent routine processing required all extracted members to be accounted; v0.9.23 introduced partial publication without fully decoupling recovery. v1.0.7 relaxed the guard only for certain unresolved members. | Partial routine recovery permits independently audited fallbacks when other extracted identities are verified but need classification. Source and plan binding, unique identity and fingerprint validity are retained. Strict manual review guard remains unchanged. A comparison overlap defers only the overlapping candidate, not the entire recovery. |
| 005 — Separate completion paths | v0.9.23 `8c55cd5` introduced routine-v2. It skipped a source if any optional recovery entry shared its ID and allowed any planned file to count as verified source. | Required archive evidence is checked separately from optional assets, including selected individual direct coverage. The historical completion path also rejects optional-only printable archive evidence. Both paths share alternative scope. Partial publication is retained. |
| 006 — Null-scale alternatives | v0.9.23 routine alternative matching used `!c.scale` and still did so at v1.0.7. | Tested: unscaled Prop alternatives cannot be waived by scaled models. Explicit labelled and exact unscaled scope retain catalogue coverage. Narrow legacy named aggregate rules preserve existing Torzadur and Kragudur behaviour; ambiguous scope requires inspection. |
| 007 — Stable release history | RC2 `3e18921` to stable `9237875` changed documentation, package version and packaging tests, not runtime modules. | Confirmed. Previously reported failures cannot all be attributed to the stable commit. No revert to the old pipeline. |
| 008 — Lockfile | HEAD package.json 1.0.7, package-lock.json and root entry 1.0.0. | Both now 1.0.8; dependency declarations and locked resolutions unchanged. Lockfile included in source release. |

### Changed runtime modules

- `catalogue-coverage-scope.mjs` (new), `coverage-completion.mjs`, `routine-partial.mjs`: common alternative scope and required/optional accounting.
- `routine-processing.mjs`, `variant-recovery.mjs`, `recovered-integration.mjs`, `desktop/main.mjs`: targeted independent recovery; revalidation of deferred scope at integration.
- `final-content-review.mjs`, `publication.mjs`, `additive-supplier-update.mjs`, `legacy-coverage-recovery.mjs`: shared slicer-verification detection and publication check.

No existing inventory, library, staging directory or remote repository was changed. Retain exact identity, SHA-256, archive provenance, collision and transaction safeguards. The two completion policies still have deliberately different optional-content semantics; they are not rewritten into one policy. Existing completion receipts remain compatible; prior completed bundles have not been re-audited against their actual bytes.

## Executable regression evidence

Unmodified checkout: 627/627 passed. Final release: 634/634 passed, no failures or skipped tests. Seven additional tests:

1. Both completion policies reject scaled coverage for null-scale Prop alternative and accept exact unscaled coverage.
2. Both policies reject selected print archive containing only optional image; routine recovery remains required when that image itself needs review.
3. Historical completion accepts only the verified supplier placeholder exclusion.
4. Overlapping comparison candidate does not block independent audited fallback selection; unaudited deferred scope rejected.
5. Real Arthurian report replay with controlled mutation: one unrelated verified print marked unresolved; routine review still reaches missing-variant recovery. Wrong hash/source ID/filename blocked. Recovery callback is a controlled fixture, not a live supplier transfer.
6. Integration of independent recovered scope preserves unresolved comparison candidate; mismatched deferred scope rejected (synthetic controlled classification fixture).
7. Package-lock root metadata matches package version and dependency declarations.

Strengthened the existing CHITUBOX filesystem publication test: no flag still requires proof, and wrong material with an otherwise plausible receipt is rejected. Uses synthetic project bytes, not a functional slicer scene.

All prior historical tests rerun, including the Arthurian recorded 721-member extraction (666 planned, 55 exclusions, 614 prior placements preserved, three missing individual archives and one uninspected aggregate still outstanding). Vampires in Panshaw and earlier reported failure fixtures remain covered. Filesystem publication, recovery, update and cleanup tests are controlled local tests; report replays use recorded fingerprints, not the original archive bytes. Existing populated library comparisons and actual supplier responses are not proven by these fixtures.

## Remaining limitations / release acceptance

Node 22.16.0 Linux with `NODE_OPTIONS=--experimental-strip-types` was used for executable tests; supported deployment is Node >=24 and Windows. The Windows installer was not built or launched. No live supplier archive acquisition, populated library scan, or functional slicer project import occurred. Comparison candidates attempted in a separate trial remain deferred until their evidence can be integrated or independently recovered; this release prevents that overlap blocking unrelated candidates, not a general cross-trial import. A historical completed record is not silently invalidated, and no automatic retrospective cleanup is added. Actual Arthurian missing archive contents must be recovered and verified. Do not claim unrestricted batch readiness from the automated test count.

---

# v1.0.7 regression audit — Arthurian Collapse

The original successful development processing was reported as 646 permanent files. This was a different processing pipeline; the original archives and complete legacy acceptance records are not accessible in this audit. No exact regression commit or equality with the old final manifest is asserted.

The actual v1.0.6 report contains 39 verified downloads, 721 extracted members, 614 published placements, 36 excluded members, and 71 withheld entries. The source code requires confirmed model aliases, separates material/scale by delivery context, and previously lacked safe general recognition of embedded render/guide files and unmatched unscaled aggregates. Official upload-origin magazine/statblock URLs were outside the delivery allowlist. Changes use corroborated component sets, original fingerprints, explicit scales and verified official delivery context; no bundle-specific names are hardcoded. The existing 614 path/size/SHA-256 combinations are all preserved in the report replay.

| Actual extraction replay (metadata and recorded fingerprints) | Result |
|---|---:|
| Members | 721 |
| Planned placements | 666 |
| Accounted exclusions | 55 |
| Classification review | 0 |
| Previously published placements preserved | 614 |
| Additional placements from existing extracted members | 52 |
| Required missing individual archives | 3 |
| Uninspected aggregate | 1 |

The two Bahamut base scales have 16 components each, with only five identical component fingerprints between scales. Keep both. The three King's Chest Lychee files are matched by verified one-to-one component sets, not a hardcoded model alias. Embedded renders use stable content-specific names. The original report replay uses an empty inventory and complete mock local scan; real cross-bundle source identity and collisions must still be verified. Missing bust archives, uninspected Prop archive and supplementary assets are not falsely declared complete. Fresh plans select unrepresented unscaled aggregates and official supplementary URLs. If actual Prop contents cannot be classified or verified they remain recovery; empty printable archives are not treated as fulfilled coverage. The statblock extraction test uses controlled fixture transfer/listing evidence, not supplier ZIP bytes. Actual archive, filesystem and Windows installer acceptance remain necessary. Do not reset the library or delete staging.

Regression suite: 627 tests, including seven new tests (actual extraction replay, negative component evidence, official supplementary planning, name-only overlap, shared supplier provenance, partial recovery, and empty archive/whole statblocks extraction). The earlier 620 tests are preserved. Do not certify every owned bundle without representative real archive and full pipeline acceptance.

---

# v1.0.6 release regression audit

## Root cause and historical comparison

The current desktop application's final publication gate accepted `.lys` and (since RC2) FDM `.3mf` but classified every `.chitubox` project as having unverified dependencies. Classification and archive extraction had already identified these projects. The available source packages 0.9.8 through 0.9.23, RC1, RC2 and 1.0.0 were inspected for this policy: none approved CHITUBOX by format. The older development history describes a plan-only replay of Vampires in Panshaw, not a complete acceptance test of this desktop publication gate. The prior legacy/manual processing path is not equivalent to the current desktop pipeline. Original local PowerShell scripts and their full prior acceptance records were not accessible, so an exact historical change that caused loss of the previous behaviour cannot be established. The current code defect is established.

CHITUBOX official format documentation states that its legacy `.chitubox` project contains model and support data: https://docs.chitubox.com/en-US/chitubox/latest/introduction . The new format-level policy applies to correctly classified Resin project members with that extension, retains their original bytes and leaves `functionalTested: false`. It does not validate that a particular scene will open in the slicer. No unknown extension or material conflict is approved. Staging and permanent SHA-256 checks remain mandatory.

## Actual Vampires in Panshaw evidence replay

Based on the v1.0.4 blocked extraction and v1.0.5 actual routine report. The v1.0.5 report had 34 verified reused base downloads, 27 independently compared archives, and four recovered missing variants. Its full destination set had 326 members (325 planned, one verified empty placeholder). The partial publication had 277 permanent placements, 48 withheld CHITUBOX projects, and 48 misleading individual fallback entries plus ten alternative archive entries due to incomplete coverage.

The new test starts from the original 322 extracted members, runs the actual classifier, destination planner, independent comparison resolution using the saved supplier member fingerprints, targeted recovery planner, classification of the four recovered members, recovery integration, final review, safe subset and completion validation. A separate test uses the latest full destination report, verifies preservation of all 277 prior path/hash/size combinations, and exercises the incremental successor plan. Disk publication of a synthetic project payload tests byte preservation, dependency evidence and changed-source refusal.

| Measure | Expected/asserted |
|---|---:|
| Original extracted members | 322 |
| Genuinely missing variants recovered | 4 |
| Total accounted members | 326 |
| Printable STL placements | 245 |
| CHITUBOX placements | 48 |
| Images (31 references and one cover) | 32 |
| Permanent placements | 325 |
| Prior permanent placements preserved | 277 |
| Additional permanent placements | 48 |
| Verified empty placeholder exclusion | 1 |
| Unresolved destination classifications | 0 |
| Unverified project dependencies | 0 |
| Required recovery tasks | 0 |
| Accounted catalogue sources | 221 |
| Alternatives not required | 22 |
| Optional supplementary messages | 2 |

The optional Extra Content control still requires supplier-page inspection. No claim is made that it has no content.

## Cross-bundle regression review

- Slicer classification, destination, final publication, additive update and duplicate-placement policies reviewed for consistency. Legacy `.chitubox` now uses the documented format policy; arbitrary unverified extensions and mismatched materials remain blocked. Same-placement project duplicates require identical size, SHA-256, model, material, variant, filename and provenance.
- Unexpected integrity-verified empty members are held separately (unless already an authorised exclusion). Empty printable members are never published or counted as coverage. Invalid fingerprints still fail closed. A selected source with entirely redundant verified printable members is no longer treated as missing solely because the duplicate is excluded from permanent placement.
- Existing archived regression tests include Izat'al/Bahamut (73 placements), Uten Ironhearth (26), Hero's Canholder (39), Epic Fantasy Chess (208), Tidal Aberrations (371 after approved naming decisions), plus Kragudur, Torzadur, Fafnir, Galjin, Headsplitter, Pip, and other cases. The full suite ran without dropping any existing test. These tests vary in scope; not all are end-to-end live bundles.
- Publication, management transactions, integrity checks, recovery, duplicate verification and cleanup safety tests ran. No broad bypass of SHA-256, collision, unsupported format, source identity or transaction checks was introduced.

## Verification and release gate

620/620 tests passed (613 existing + seven new), Node 22.16 using experimental TypeScript stripping in the Linux environment. All runtime `.mjs` files passed `node --check`. No actual Windows installer was built in this environment. Actual supplier archives, full original Windows library and authenticated catalogue were unavailable; the replays use recorded metadata and fingerprints, not original model bytes. No guarantee of zero future supplier-specific or external failures is made.

Before normal large-batch use, build on Windows, run `npm test`, install over the existing version and recover Vampires in Panshaw without deleting staging. Confirm 325 permanent files and 48 newly published projects, zero required recovery, and preservation of previous placements. Optionally open representative CHITUBOX files to verify functional import. Then use a small varied batch (old Resin, modern Resin, mixed FDM, unscaled props and a legacy aggregate-only bundle). Keep reports and any previously verified staging. A full 134-bundle guarantee requires authenticated access and actual evidence from those deliveries, which is outside this offline test scope. Future release acceptance must include full-flow report replay for each newly discovered pattern, plus the Windows packaged smoke test, not only a test count.

## 1.0.9 recovery performance and review safety audit

Starting point: exact v1.0.8 source package, no dependency resolution changes. The user's Arthurian Collapse recovery evidence (private diagnostic report) records 734 extracted members, 669 permanent placements, 56 accounted exclusions and nine withheld files. Three Bust Base archives were successfully delivered. Four differently hashed Crown STL members and one identical PNG came from the Prop aggregate, while the individually advertised FDM Crown variant was 3MF. These facts explain the missing Unsupported model choice and why byte-level deduplication alone cannot establish geometric equivalence. The prior run recorded approximately 58 minutes of transfer-to-publication timestamps against about two hours observed; no full historical timing trace exists. Performance cannot be quantified from the test fixtures.

### Safety boundary

Geometry is diagnostic, not an authorization to discard files. Both differing STL exports remain stored separately after manual classification, even if exact oriented triangles match. No tolerance-based surface matching, topology repair, mesh alignment or approximate duplicate deletion is implemented. Binary STL is bounded to 64 MiB; larger, ASCII, malformed or unverifiable files require review. Existing byte-identical scoped duplicate policy remains in place. Never infer equivalence from area, dimensions or signed volume alone.

Retained extraction reuse binds a current inspected archive ID and SHA-256 to the same member path, size and expected CRC, and independently verifies the retained SHA-256 and CRC before copying. The new output is verified again, and the original remains untouched. Same-run inspection results are reused only after fresh archive fingerprint checks; planning-only fingerprint cache requires a regular unlinked canonical path, inode, size and unchanged modification/change timestamps. The caches are explicitly removed from commit options. Prior permanent source checks redundant with the identical destination path are consolidated, but all approved rows still receive fresh destination and final publication verification. Cleanup execution and its evidence requirements are unchanged. The optimization is conservative: it does not skip full reconciliation, and may copy retained bytes to an isolated new extraction directory. Unknown or conflicting data stays retained.

### Regression evidence

- `arthurian-collapse-v108.json` contains the actual catalogue, verified extraction and recovered-member records, optional observation, and 669 prior path/size/hash triples. Replay reconstructs the recovery and classification decisions, not physical meshes or supplier downloads. With all eight review choices explicitly validated and applied, 677 planned files, 57 excluded, zero required/optional outstanding; all prior placements match. The four differing Crown STLs get distinct alternate names, and the identical PNG is accounted for by exact reference evidence.
- Synthetic binary meshes verify reordered facets, changed winding, changed coordinates, malformed inputs and no automatic deletion. Filesystem diagnostics recheck fingerprints and preserve both files when changed. Bulk review choice rejects absent independent CRC evidence and contradictory scale.
- Filesystem tests exercise changed-plan extraction reuse and tampered retained members, archive inspection cache and altered same-length bytes, planning reuse and restored mtime, and a changed permanent file rejected before coverage-only publication. Existing publication/management/cleanup tests remain enabled.
- 643 tests passed (634 retained, nine new); runtime JS syntax checks and ZIP integrity verified. Linux Node 22.16.0 experimental TypeScript support, not a native Windows installer test. No physical supplier STL bytes or Windows benchmark available. Full end-to-end live acceptance is still required. No remote Git mutation or actual user-library deletion occurred.


# v1.0.10 — completed-recovery performance audit

The v1.0.9 live report confirms a completed bundle, 677 permanent files (669 reused, eight copied), no review reasons, and successful reuse of download and extraction content. Queue wall time 4,054,218 ms; routine commit 1,950,778 ms; diagnostic cleanup 1,405,274 ms. The main cleanup receipt reported zero bytes but the diagnostic receipt reported 773 deleted files and 25,612,062,066 bytes. Older plan-mismatched staging directories were retained. These results motivate the targeted runtime changes in the v1.0.10 release notes.

## Verification workload and preservation

| Operation | v1.0.9 | v1.0.10 |
|---|---|---|
| Identical permanent destination within per-row publication | Two fresh hashes | One fresh hash after synced file-start event; preflight and final passes unchanged |
| Apply management transaction | Three full permanent verification passes | Two, before reservation and before writes |
| Cleanup preparation | Two full permanent verification passes | One private fresh journal-bound pass, shared between read-only proofs |
| Locate cleanup execution receipt within apply | Full permanent baseline plus receipt lookup | Read-only receipt lookup; actual apply still verifies independent baseline |
| Diagnostic archive audit | Two inspections | One inspected classification result; fresh independent member hashes and final archive SHA-256 retained |
| Diagnostic per-deletion queue guard | Full queue and review history rebuild | Full guard at trial boundaries, scoped session/catalogue guard and exact management hashes before each removal |
| Diagnostic permanent replacement changes during deletion | Final independent permanent check | Same final check plus fresh pre-deletion replacement proof and per-candidate change detector |

No persistent metadata-only verification is introduced. Read-only handoffs never escape into durable approval authority. All old review and publication fixtures are retained; source classification, aliases, coverage policy, manual review, geometry comparison, destination planning, duplicate semantics and recovery integration have not changed. `download-recovery.mjs` exposes the existing inspected classification result to the diagnostic audit, retaining its original classification wrapper and logic. The receipt schemas and existing recovery and cleanup journal formats are unchanged. Historical plan-mismatched staging remains out of scope.

New tests: permanent verification count in cleanup preparation and management apply; diagnostic single archive inspection and actual member verification; step guard interruption and resume; management-document mutation; changed remaining archive; changed permanent replacement during deletion; combined cleanup-byte summary. All 651 tests passed. Node 22.16.0 on Linux with `NODE_OPTIONS=--experimental-strip-types node --test --test-concurrency=4 tests/*.test.ts`. No live Windows packaging or timing verification; actual speed depends on storage, antivirus and archive structure. Operation-count tests demonstrate removal of specific redundant work, not a universal timing guarantee.


# v1.0.11 — Review identity, shared content and regression audit

## Baseline and evidence

All 178 files from the v1.0.10 source ZIP matched the baseline working tree byte-for-byte. Baseline: 651/651 tests passed. Red Box Dungeon fixture contains the actual 512 initial extracted-member records, four recovered-member records from the verified report, official plan, supplemental observation, 477 published placement fingerprints, and prior Arthurian shared source and user-confirmed alias evidence. The replay reconstructs classifications from these member records; recovery and cross-bundle final review exercise actual production functions with injected metadata scan and baseline results. This is not a new live file verification or Windows supplier acceptance.

## Root cause and correction

| Finding | Root cause | Correction / guard |
|---|---|---|
| Missing Jawbreaker model | v1.0.9 `bulkPeerCandidates` required `_FDM.stl` and exact component names to select the official model. | Separate `bulkModelPeers` from component matching. Require verified CRC, matching official model-folder identity and filename prefix, independent verified FDM unsupported peer, unique model and consistent material/scale/variant. No fuzzy model aliases. |
| Geometry comparison | Different component token order, left/right abbreviations and quantity labels prevented a candidate. | Normalize component tokens only for read-only diagnostics. Require unique candidate for quantity-annotation fallback, never authorize deletion. |
| Shared Bust Base classification | Decisions stored per bundle and not discovered across bundles. | Load reusable exact member decisions from other records in the same configured library; reject changed archive/member fingerprints, non-individual scopes, mismatched official/current model or variant, excluded rows and conflicts. Local decisions remain authoritative. |
| Shared reference | `resolveSupersessionReview` required the exact same source ID for regular-bundle shared references. | Preserve exact source rule for printable content; allow distinct delivery IDs only for byte-identical complete direct image deliveries with same exact official model/group and both verified catalogue snapshots bound to their plan hashes. Existing verified prior permanent record, scan and identity checks stay required. No new deletion authority. |

## Test results and performance scope

- 658 tests: all 651 baseline tests (release version assertion updated only), plus seven new report replay and negative tests. No removed tests. Existing historical fixtures unchanged.
- Red Box Dungeon: 516 extracted members, 493 planned, 23 accounted exclusions, all 477 previously published placements preserved exactly, 16 new placements, zero required missing content after 11 explicit Helmet choices and reuse of four prior exact decisions. Shared image allowed by the new scoped rule; optional extra content remains.
- Geometry candidate pairing covers all 11 actual Helmet component paths, including differing plug quantity annotation. Exact geometry remains unmeasured without STL bytes.
- Tests reject changed hashes, missing CRC verification, ambiguous model identity, conflicting explicit scale/support/material, wrong catalogue snapshot, different library roots, conflicting saved decisions, and policy exclusions.
- Runtime changes confined to `manual-classification.mjs`, `bundle-supersession.mjs`, `staging-cleanup.mjs` (optional return of already-validated snapshot), `stl-geometry-review.mjs`, and desktop main/renderer wiring. The download/extraction/verification caches, core classifier, naming, publication, management transaction and cleanup execution modules remain byte-identical to v1.0.10. No dependencies changed, no deletion permissions expanded.
- New logic reads small saved decision records once per operation. Geometry comparisons are on-demand in the Review panel. The full existing prior baseline verification still applies for cross-bundle matches. No live Windows elapsed-time measurement is available; actual speed and every supplier-specific case cannot be guaranteed.

## Acceptance

Run `npm test` and `npm run dist:win` on supported Node 24+ Windows. Preserve existing settings, library and staging. Resolve Helmet files in Review, retry Red Box Dungeon, check the 493 expected placements and optional recovery status, verify no previous files are replaced or lost, and review phase timings. Do not manually delete staged content.


### v1.0.18 — Stage 6 release-verifier correction

Local Windows verification reported `Missing application archive entry: LICENSE.txt`. Legal notices are distributed under `resources/legal` through `extraResources`; requiring duplicate copies in `app.asar` was incorrect. The verifier now requires all eight external application legal documents and checks their hashes against the source; any duplicate inside ASAR must also match. Runtime archive requirements, bundled 7-Zip checks, installer hashing, source version, dependency resolutions and packaging configuration remain unchanged. The existing v1.0.18 Windows build can be reverified without rebuilding, provided its unpacked output and installer remain available. Native acceptance and the previously identified release blockers remain outstanding.


### v1.0.18 — Stage 6 verifier native ASAR path correction

Windows verification passed the manifest presence check but reported `"vendor/7zip/manifest.json" was not found in this archive` during extraction. The verifier now maps canonical policy names to the exact host-native relative names returned by ASAR and rejects ambiguous duplicate names. The integrity-protected manifest is still mandatory and both tool hashes remain checked; no fallback or bypass is introduced. Regression coverage exercises strict Windows and POSIX lookup adapters, missing/ambiguous manifests, malformed manifest data and mismatched tool hashes. Native Windows confirmation is required. No installer, dependency, runtime or version changes; reverify the existing build without rebuilding.


## Stage 6A — continued compiler remediation (9 December 2026)

The probe-reviewed v1.0.19 baseline reproduced 828 strict TypeScript diagnostics. This candidate reduces that count to 586 (242 fewer in this pass, 357 fewer than the original 943). JSON fixture types now resolve from the existing recorded JSON through `resolveJsonModule`; fixture bytes are unchanged. Shared plan, coverage, queue and option contracts use JSDoc in seven JavaScript modules; a TypeScript AST comparison with comments removed confirmed no executable code changes. Typed download test fixtures, explicit non-null evidence assertions, and standards-based Fetch header inspection preserve the regression expectations. The `requireValue` helper rejects null/undefined without rejecting valid falsy values; two tests cover it. No diagnostic suppressions, test exclusions, new `any` annotations, or relaxed strict compiler options were introduced.

All 733 tests passed across three non-overlapping batches (278 + 274 + 181; 79 test files), using Linux Node 22.16.0 with experimental type stripping and test concurrency 4. The single-command final rerun hit an execution time limit after 449 passes; batch execution subsequently covered the entire final suite. Compiler check used TypeScript 5.8.3 and @types/node 25.1.0 available locally; exact locked Windows compiler output is not verified. All 23 recorded JSON fixtures, package metadata, dependency lock and release workflow are unchanged. No installer build, fresh security audit, upstream dependency change or publication was performed. Stage 6A is still blocked by 586 compiler diagnostics and the unresolved build-dependency audit. Do not publish. The accepted installed baseline remains corrected v1.0.18.


## Stage 6A — production/test compiler policy split (9 December 2026)

The maintainer confirmed 586 compiler diagnostics in 49 test files on the locked Windows toolchain and explicitly approved separate checks. This supersedes the prior combined-check release policy. Original compiler options remain unchanged: `tsconfig.json` selects `src/**/*.ts`; `tsconfig.tests.json` extends it and selects `tests/**/*.ts` with imported dependencies. `npm run typecheck` is the mandatory strict production TypeScript check; `npm run typecheck:tests` reports strict test typing separately; `npm run typecheck:all` runs production then tests (fail-fast on production errors). No diagnostic suppression is used. JavaScript is not comprehensively statically checked.

All prior runtime tests and JSON fixtures are retained. The workflow retains mandatory runtime tests and the audit and production compiler signing gates, archiving `typecheck-tests.txt` as advisory evidence. The diagnostic collector distinguishes required and advisory results, preserves exit statuses and reports `allChecksPassed` separately. Failed required checks block public release even if an unsigned diagnostic artifact is available.

The 586 test-only diagnostics remain technical debt, not corrected errors. Dependency vulnerabilities, installer safety, third-party compliance, private reporting/contact, native acceptance, live workflow validation and signing remain outstanding. No runtime or dependency changes, remote changes or publication. The accepted installed baseline remains corrected v1.0.18.

Verification: all 735 runtime tests passed (733 retained, two added) under Linux Node 22.16.0 with experimental type stripping and concurrency 4. TypeScript 5.8.3 with local Node types 25.1.0 reports zero production errors and the same 586 test diagnostics. Windows locked-toolchain verification and live GitHub Actions validation remain required. Source comparison confirms all production source, desktop files, recorded fixtures and lockfile unchanged.


## v1.0.20 — Stage 6B installer safety candidate

Added the build-generated exact payload allowlist, standard-user NSIS validation hooks, named-file removal, rejection of explicit app-data deletion, and fail-closed previous-uninstaller result checks. The verifier compares shipped Electron notices and the four upstream 7-Zip licence/source files byte-for-byte to build inputs, records six verified hashes, and checks the final payload allowlist. See STAGE6B.md for native acceptance and actual NSIS component licence review. No processing source, fixture, dependency resolution, strict typecheck configuration, signing gate or application identity changed. Only root package version and intentional packaging/test metadata changed. Native Windows compilation/acceptance and exact installer plug-in legal review remain outstanding, as does dependency remediation. Not a public release.

Verification: 739/739 runtime tests passed (735 retained + four added), Linux Node 22.16.0 experimental type stripping, concurrency 4. Production tsc 5.8.3 with available Node types passed. Native Windows NSIS compile and execution, exact installer component licensing, and live GitHub Actions are not verified.

## v1.0.20 — Stage 6B extended review tooling

Maintainer confirmed all routine Windows acceptance tests. Add isolated Windows Sandbox preparation and native safety harness (only synthetic profile/library), plus exact Windows NSIS toolset evidence collection and preliminary upstream licence review. Retain application and installer version because these are development-only tools; existing verified installer can be tested without rebuild. Four additional tests passed; complete regression suite 743/743 and production TypeScript check zero errors (Linux Node 22.16.0 with experimental type stripping; local TypeScript 5.8.3). No production source, packaged legal input, installer configuration, dependency lockfile, previous tests, fixture or workflow changes. Actual native safety results, not-run scenarios and exact NSIS binary/licence obligations remain outstanding; no publication or remote changes. See STAGE6B.md and NSIS-REVIEW.md. Stage 6C has not started.

### v1.0.20 — Stage 6B GitHub-hosted safety harness

Added a separate manually dispatched default-branch installer safety workflow, with verified build inputs passed to a fresh Windows-hosted test runner. Retained the Sandbox guard and added explicit hosted-runner/source-commit checks and native pass/fail/not-run reporting. Corrected NSIS compiler lookup against the maintainer's nested-cache evidence. No application runtime, installer policy, packaged legal inputs, dependency resolutions or signing/release publication changes. Four new development tests (747 expected total). Native hosted execution, remaining untested Windows scenarios, final NSIS licence review and dependency remediation remain outstanding.

## v1.0.20 — Stage 6B hosted build compatibility correction (2026-12-09)

The first hosted installer-safety build stopped at the regression step (707 passed, 40 failed; no installer build or safety job). Logs indicate abbreviated Windows temporary paths (`RUNNER~1`) affecting canonical-path checks and a separate CRLF-sensitive installer-hook assertion. Both hosted build workflows now create a unique temporary directory beneath the resolved canonical temp root and export TEMP, TMP and TMPDIR for subsequent steps. The helper is restricted to GitHub-hosted Windows build contexts. The hook assertion normalises CRLF before testing the same required hooks. Production path protection is unchanged.

First-party actions are updated to Node.js 24-native checkout v6, setup-node v6, upload-artifact v6 and download-artifact v7. Automatic package-manager caching is explicitly disabled; the locked npm installation remains unchanged. SignPath configuration and all existing release gates remain unchanged. Three regression tests were added (750 expected total). All 750 runtime tests passed under Linux/Node.js 22.16.0 using experimental TypeScript stripping; production TypeScript 5.8.3 check passed using available Node type definitions. Both workflow YAML files parsed. Hosted Windows execution remains required: the correction is not evidence of a successful native safety run, completed NSIS review or resolved dependency vulnerabilities. No remote repository changes were made.

## v1.0.20 — Stage 6B clean-runner Electron distribution preparation (2026-12-09)

The second hosted safety build passed the regression and production compiler steps, prepared 7-Zip, and successfully compiled the NSIS installer. It stopped in `verify:release` with ENOENT for `node_modules/electron/dist/LICENSE`. Electron 42 and later install the npm distribution lazily; electron-builder's separate download does not materialise that directory. See https://www.electronjs.org/docs/latest/tutorial/installation and https://www.electronjs.org/docs/latest/breaking-changes/.

Both Windows packaging commands now explicitly run `npm run prepare:electron` after 7-Zip preparation and before electron-builder. The helper invokes the locally installed Electron package's supported `install-electron` entrypoint (`install.js`), verifies its version against the lockfile, selects Windows x64, and checks the extracted distribution version, executable and two nonempty upstream licence files. It does not substitute packaged notices as reference inputs or waive any licence hash checks. A missing, incomplete or mismatched distribution fails before compilation. The ordinary build may need a further Electron distribution download on a clean machine; cached data can be reused by the upstream installer. No new npm dependencies or lockfile changes. Both hosted workflows inherit the fix through `npm run dist:win`; no workflow or runtime code changes are required.

Verification: 752/752 runtime tests passed (750 retained and two new), Node 22.16.0 under Linux using experimental TypeScript stripping. Production typecheck passed with available TypeScript 5.8.3 and Node type definitions. The preparation's actual Windows download/extraction and the subsequent hosted verification and native safety tests have not run here. A new default-branch workflow run is required. Stage 6B remains open; final NSIS licence review, untested native scenarios and existing release blockers are unchanged.


## v1.0.20 — Stage 6B native uninstaller test correction (9 December 2026)

The hosted build and production verification succeeded. Eight native cases passed; the combined unexpected-file case failed on exit code 0 and historical upgrade was skipped. Split negative cases, capture actual NSIS worker exit status using a hash-verified external copy and documented `_?=` argument, wait for the ordinary launcher process tree, verify installation and registry removal, retain dummy data preservation checks, and report each completed invocation separately. Three new development regression tests. No application runtime, installer policy, dependency resolution, workflow or verifier change. Actual native results and final NSIS licence review remain outstanding; no release approval.

SignPath Foundation declined the application due to insufficient external trust/visibility. Reapplication remains possible; no paid subscription or signature is claimed. See SIGNPATH.md and CODE-SIGNING.md. Existing release and signing gates remain in force.

Validation: 755/755 runtime tests passed (752 retained, three added), with zero production TypeScript errors using Linux Node 22.16.0 / TypeScript 5.8.3 and the available Node type definitions. Native PowerShell/NSIS execution was not available here; the next hosted run must establish the actual result.

### v1.0.20 — Stage 6B interrupted upgrade and NSIS evidence update (2026-12-09)

Prior hosted run 48378202582 passed all 18 executed native checks; maintainer subsequently reported successful historical upgrade and standard-user installation. Extended the hosted harness to require three observed interruption/refusal/quarantine-reinstall checks, preserving profile/library and comparing the entire recovered payload. Added exact cached NSIS 3.04 COPYING notice to installed legal resources and verified its pinned hash; enhanced evidence collection to inspect embedded outer/nested installer plug-ins without executing them. 759/759 regression tests passed on Linux Node 22.16.0 with experimental type stripping; production tsc 5.8.3 passed with available Node types; workflow YAML parsed. New native interruption and extraction checks have not been executed here. Remaining source/permission gaps for exact third-party components and CVE-2025-43715 in the legacy NSIS toolset are explicit Stage 6B release blockers. No application runtime source, installer guard, dependency resolution, publication gate or signing policy changed. Re-run the dedicated hosted workflow and verify new installer bytes; no release or Stage 6C approval.

### v1.0.20 — Stage 6B modern NSIS migration candidate (2026-12-09)

Run 48383270717 (d93de0f) passed 21 hosted cases, including all interrupted-upgrade recovery scenarios, with two manual-only scenarios not run. All 13 embedded plug-in instances and elevate matched the legacy cache; seven legal records matched. The legacy v3.04 compiler remains a public release blocker. Pin the locked builder's supported NSIS 1.2.1 toolset (3.12), check the exact archive and compiler, package the upstream v312 COPYING notice with pinned hash/size, preserve the exact historical notice path for safe upgrades, and collect modern toolset evidence. No application runtime, installer safety hooks, lockfile, guest harness, signing or publication gate changes. 763/763 runtime tests and production typecheck passed locally under Linux Node 22.16.0/TypeScript 5.8.3. Windows build and safety retesting, exact component legal review, dependency remediation and other release gates remain open. See STAGE6B.md and NSIS-REVIEW.md. No Stage 6C approval or public release.


## v1.0.20 — Native NSIS compiler invocation correction (9 December 2026)

The hosted build of commit `6585d45c91fa15558ef8f53a1e65c460b8158f9d` passed 763/763 tests, typecheck, Electron and 7-Zip preparation, verified NSIS 3.12 archive download and payload allowlist generation, then failed at intermediate uninstaller compilation with `makensis.cmd` exit 1: `Error: unterminated string parsing line at <command line>:42`. No completed installer, production evidence or native safety results were produced by that run.

Upstream [electron-builder PR #10676](https://github.com/electron-userland/electron-builder/pull/10676), merged 5 December 2026, documents the exact interaction with security-patched cross-spawn >=7.1.0. The locked version here is 7.1.2. Batch-file argument quoting corrupts the quoted NSIS `-X` arguments. The upstream solution is to launch the native compiler directly with NSISDIR set to the Windows data root. NSIS toolset 1.2.1 uses the real compiler in `windows/Bin/makensis.exe`; `windows/makensis.exe` is a launcher stub, not a duplicate compiler. The newer alpha branch includes the fix; no alpha migration or dependency downgrade is authorised here.

The build-only wrapper `scripts/build-win.mjs` uses the existing locked electron-builder API and temporarily replaces only its CommonJS `getMakeNsisPath` resolver with a version- and toolset-checked direct executable path. It restores the original on exit (including failure) and refuses an installer build that does not call the reviewed resolver. It does not modify installed dependency files, bypass compiler checks, change plug-in/elevation helper resolution, or enable publication. Both `dist:win` and `pack:win` use it. The pinned archive and core licence checks remain in force. A disposable Windows preflight compiles a tiny executable with a quoted `-XOutFile` path containing spaces before the full installer build; it never executes or distributes that executable. The collector now records the real Bin compiler. Remove this temporary compatibility wrapper when migrating to a reviewed stable builder containing the upstream fix; do not blindly broaden its version pin.

Local Linux validation: 768/768 regression tests passed (five added); focused Stage 6 tests 38/38; production TypeScript check passed using available TypeScript 5.8.3 and Node types. The actual Windows compiler, smoke compilation, complete production package and native acceptance remain untested in this environment. No change to application runtime, dependency lockfile, installer safety hooks, guest harness, signing or release workflow. Re-run the existing dedicated hosted workflow; require the native quoted-argument preflight, production verification, modern NSIS inspection and safety scenarios to succeed. The modern component licence review remains outstanding, Stage 6B open, Stage 6C on hold.

### v1.0.20 — Stage 6B modern NSIS hosted acceptance and upstream legal evidence (2026-12-09)

Run 48392609723: both jobs succeeded, candidate ee953bc176198878047acb295fd1fadeb4131261199174db1889c5f574bff89f. 21 passed, zero failed, two not run. Patched NSIS v3.12 native compiler migration and hosted safety accepted for that exact binary. The seven verified legal files and exact plug-in cache matches do not resolve separate licensing and corresponding-source obligations. A read-only, manually dispatched evidence workflow compares the accepted embedded DLL hashes to six original upstream pinned release archives and captures available notices/source listings. No application runtime, package configuration, dependency lockfile, original installer safety workflow, or release/signing policy change. Unresolved exact third-party legal obligations, historical/standard-user final acceptance and Stage 6A dependency gate remain blockers; Stage 6C on hold. See STAGE6B.md and NSIS-REVIEW.md. No public release approval.

Local validation of the evidence-only update: 774/774 regression tests passed (six new); production TypeScript 5.8.3 check passed using available Node type definitions; workflow YAML parsed. Linux Node 22.16.0 with experimental type stripping was used. Upstream downloads and the Windows archive inspection commands have not been executed in this environment (outbound DNS unavailable). No remote changes made.

## v1.0.20 — Stage 6B upstream legal review and first remediation (9 December 2026)

Upstream evidence source commit `1d60490ece80e769eb4e3aa94cc878d9dccdf4ec`, accepted installer run `48392609723`, SHA-256 `ee953bc176198878047acb295fd1fadeb4131261199174db1889c5f574bff89f`. Six pinned archives verified; all seven DLLs match exactly; no collection errors. All captured notice sizes and hashes were independently checked against the uploaded report. Elevate 1.3.0 was rebuilt by the toolset supplier and does not match the original executable. The supplied sources and readme and the author's web page do not establish a BSD redistribution grant. The earlier tentative BSD description is not substantiated.

This intermediate test-only candidate packages exact UAC zlib/libpng notice and StdUtils 1.14 LGPL, clarification and readme bytes, pinned by SHA-256 and preserved against line-ending conversion. The author explicitly permits verbatim StdUtils DLL inclusion via the NSIS plug-in interface; the library itself remains LGPL 2.1 or later. Extract the exact 972,800-byte `Contrib/StdUtils/StdUtils.2018-10-27.Sources.tar` from its checksum-pinned official distribution ZIP via the verified bundled 7-Zip; no upstream executable is run. Verify the source bytes independently against a fresh extraction from the pinned archive when verifying the final payload, and retain a source TAR member listing in hosted inspection evidence. Review completeness/build materials before final approval. The original DLL identities for UAC and StdUtils are checked before legal packaging. Disable `packElevateHelper` for the existing per-user/no-elevation installer; reject any unexpected packaged elevation helper. Retain the historical helper path only in the existing narrow upgrade allowlist. Stage 7 must preserve the per-user update model and explicitly review any future elevation requirement.

WinShell has no licence in its archive and the wiki only says freeware; replace with reviewed standard System/COM operations or obtain explicit permission. Do not remove shortcut functionality silently. The nsis7z archive contains partial implementation sources, not the complete 7-Zip 19.00 tree; the author describes LGPL obligations and compiling against the matching upstream sources (https://nsis.sourceforge.io/Nsis7z_plug-in). The included public-domain LZMA SDK notice is not the complete licence evidence. Resolve complete corresponding source, licence notices and any needed build/relinking materials, or replace this plug-in with a reviewed alternative. NSIS core/source obligations and final manual acceptance still require review. This intermediate candidate does not establish public redistribution permission. No Stage 6C advancement or release approval.

Validation: clean source extraction, 778/778 regression tests passed (four added), 40/40 focused Stage 6B tests, production TypeScript 5.8.3 passed using available Node types; Linux Node 22.16.0 with experimental type stripping. The actual Windows archive extraction/build and new native safety tests are pending. The original dependency lockfile, application runtime, safety hooks, native test harness and workflows remain unchanged. Next run the existing Stage 6B installer safety workflow and return build and installer safety evidence; expect twelve verified legal records and no packaged elevate helper. Verify source TAR listing and exact embedded plug-ins before subsequent remediation.

### 9 December 2026 — Stage 6B component packaging acceptance and WinShell remediation

Run `48400701134`, source `a573f08ec833898db0681fb1853a83df9db3681f`, installer SHA-256 `1d5534c7bbd8fc14c94122c7c3088e9b8acdca88a0b63521b864613a7ec803f4`: 21 native cases passed, two not run; 12 required legal files verified, including StdUtils source TAR, 13 exact cache-matched embedded DLL instances, zero inspection errors, no distributed elevation helper. Previous component packaging accepted for the test candidate. The new candidate removes WinShell calls through a narrow verified temporary template overlay using built-in System/Integration and Windows COM; native shortcut identity tests added and embedded component inspection is now a required safety-workflow gate. Local 783/783 tests and production typecheck pass; Windows validation pending. See STAGE6B.md and NSIS-REVIEW.md. nsis7z legal/corresponding-source obligations and final legal/manual acceptance remain open. No Stage 6C or public release authorization.

## 9 December 2026 — WinShell shortcut identity runtime correction

Hosted run `48419505389`, source `2e9d04affbeb9750733d2cbe6787a1b48022d737`, installer SHA-256 `5e6360d5447bca49c403b9054340d8518d6692a30f25c6e88d30a57cf278997c`: build completed, 12 legal resources verified, eleven embedded DLL instances, no WinShell in either scope, no packaged elevate helper, zero inspection errors. Six native cases passed, historical upgrade not run, and fresh-shortcut-app-identity failed after fresh installation. Remaining scenarios were not reached. Do not accept the replacement on this run.

The previous macro incorrectly invoked `propsys::InitPropVariantFromString`; Microsoft documents it as an inline helper, not an exported DLL function (https://learn.microsoft.com/en-us/windows/win32/api/propvarutil/nf-propvarutil-initpropvariantfromstring). Replace it with exported `shlwapi::SHStrDupW`, explicit initialized 16-byte x86 PROPVARIANT storage, ownership transfer, `PropVariantClear` and fallback `CoTaskMemFree`. Check exact HRESULT strings to avoid accepting a nonnumeric System error as zero. Preserve all used registers and report the failed COM step in installer details. The native harness still requires the exact AppUserModelID and target; failure text now identifies Desktop or Start Menu and the actual ID. No change to shortcut creation/removal, WinShell exclusion, installation safety hooks, runtime, dependency lockfile, workflow or release gates.

Local Linux Node 22.16.0: 784/784 regression tests passed (one new), production typecheck using TypeScript 5.8.3 and available Node definitions passed. Static tests do not prove native System plug-in marshalling or COM behaviour. Repeat Stage 6B installer safety on a fresh hosted runner; require 23 passed, two explicitly not run, no WinShell/elevate and clean component inspection. Stage 6B remains open; nsis7z remediation and final acceptance remain outstanding.

Stage 6B checkpoint (9 December 2026, run 48421927939): build and component inspection passed, fresh shortcut identity still failed (desktop property empty). Do not publish or advance to Stage 6C. Next candidate adds an isolated mandatory native shortcut preflight and diagnostic evidence before full packaging, retaining both existing native identity tests. See STAGE6B.md for the exact installer hash and validation scope.

### 10 December 2026 — Stage 6B native shortcut acceptance and native payload remediation

Run 48435026971 (aa18678bad2e0d9f4d5e18daa9f6f48215f4101e) passed: exact installer SHA-256 1fcc4351cdc2ff3d75eccb9eea272f3a204a56bf48521fd31425132d5c5ea914, 12 legal materials, 23/23 executed safety cases, two explicit not-run scenarios, no WinShell or packaged elevate. Native shortcut identity correction accepted. Implement native NSIS file embedding in the next candidate to remove nsis7z instead of adding a different decompression plug-in. Full installers only; no differential block map. Require clean component inspection and exact installed-file SHA-256 matches after positive installations, retain all safety gates. See STAGE6B.md and NSIS-REVIEW.md. Local regression 791/791, focused 66/66, production typecheck zero errors. Windows build and acceptance pending, as are complete legal review and historical/standard-user/manual Windows tests. Stage 6C remains on hold, dependency audit and signing requirements unchanged. No publication approval.

### 10 December 2026 — Native payload inspection gate correction

Run `48445131755` (`dcd3f17fbf20734740856fbb5888c554623477ec`) successfully compiled the native Deflate installer, SHA-256 `d06b8fcad4a8a69cba23e3605ca9ed62bed569ed87463d7f3037b1984194cb56`, and verified production payload (92 files, 12 legal records); mandatory inspection failed on the changed root-level nested uninstaller path. Correct the exact member-location parser, not the installer, and retain all native safety and legal gates. Actual uploaded listing parsed locally after correction. Regression 792/792, focused Stage 6B/release tests 62/62, production typecheck passed. Hosted extraction/hash inspection and safety tests remain outstanding. No public distribution or Stage 6C approval.


## 10 December 2026 — Native payload hosted acceptance (current checkpoint)

Run `48446612150` at `b6bd6674729d8c487aa2f784a02ffd6a5a24547f`: both jobs passed. Installer `STL-Library-Manager-1.0.20-Windows-x64-Setup.exe` is 162,604,143 bytes, SHA-256 `4f72574fd10251d008a49c32df76bc0d7f995c25127708c30f480d95200e5637`. Production manifest, checksum, NSIS review and safety report agree. Both input ZIPs passed integrity testing. Native shortcut probe passed direct and Shell property reads; 23/23 executed safety cases passed, two explicitly not run (legacy installer absent and elevated hosted token). All 92 production files matched size and SHA-256 in each of four successful install/reinstall/upgrade/recovery scenarios. Twelve legal resource checks passed. No inspection errors. Both NSIS executables use Deflate; five distinct plug-ins (ten instances), seven application DLLs exact production manifest matches, no distributed WinShell, nsis7z, nsisunz or elevate. Toolset 1.2.1 / NSIS 3.12 retained.

The earlier exact upstream archive review and current embedded hashes agree for the five retained DLLs. NSIS core COPYING (including the compression notices), UAC zlib/libpng notice and StdUtils LGPL 2.1-or-later notice, author clarification, readme and unmodified source TAR are verified in the payload; separate Electron/Chromium and 7-Zip legal resources are verified. No additional uncertain plug-in is distributed. Native component remediation is accepted; evidence does not certify all licence obligations, reproduce the upstream binaries or independently prove each extracted cache file matches its archive. At publication, provide matching project source and exact corresponding StdUtils and 7-Zip source/notice downloads alongside the installer, with version-specific runtime/core source provenance. Review applicable LGPL replacement/relinking terms and remaining runtime obligations, including Electron/Chromium/Node. The shipped THIRD-PARTY-NOTICES.md still describes the removal as pending; update its current-status wording before the final distribution build, then reverify that build. This checkpoint intentionally does not alter any shipped file. No public release approval, signing or security gate waiver; Stage 6B remains open pending final manual acceptance and legal/distribution review, Stage 6C on hold.

Manual acceptance must use the exact previously built `candidate.exe` in `stage6b-test-inputs-1` of this run (artifact ID 16353912962; scheduled expiry 17 December 2026 01:17 UTC), not a fresh build. Verify SHA-256 before use. On isolated Windows PC/VMs with synthetic data and snapshots, confirm fresh installation and uninstall under a non-administrator account without elevation, ordinary launch and shortcut/taskbar behavior; independently test upgrades from 1.0.18 and 1.0.19 (and immediately preceding legacy-toolset 1.0.20 if available) using standard per-user locations; confirm settings, dummy library and profile preserved and correct app version/shortcuts. Record prior versions, OS, account type, candidate hash and pass/fail, without secrets. Prior manual passes applied to older binaries only. Never run interruption, registry tampering or negative tests against the real library.

## 10 December 2026 — Manual acceptance and distribution-materials finalisation

The maintainer explicitly reported all eight manual acceptance checks passed for hosted run `48446612150` (source `b6bd6674729d8c487aa2f784a02ffd6a5a24547f`, candidate SHA-256 `4f72574fd10251d008a49c32df76bc0d7f995c25127708c30f480d95200e5637`): fresh standard-user installation, no administrator elevation, ordinary launch, desktop/Start Menu shortcuts and taskbar grouping, upgrade from 1.0.18, upgrade from 1.0.19, settings and separate library preservation, and ordinary uninstall preserving app data and library. Record as maintainer-reported manual acceptance, not additional automated passes. The user identified the run; no independent manual hash log, OS build or immediate prior v1.0.20 upgrade was supplied. Hosted functional acceptance remains 23 passed / two not-run and 368 exact installed-file hash checks. Functional acceptance is complete for that candidate.

Finalisation candidate: replace stale historical status in packaged THIRD-PARTY-NOTICES.md with current component inventory, exact versioned source references, original electron-builder MIT notice and instructions for equivalent access to matching project and LGPL component source without installing. NSIS uses Deflate, and the original full core COPYING is retained; StdUtils is an unmodified separately loaded DLL under the author's clarification, with exact upstream source and notices. The project source/build instructions permit rebuilding with a compatible modified DLL. Separate 7-Zip executable and DLL retain upstream licence and corresponding-source obligations. No new installer plug-in or runtime dependency. The new distribution-materials collector copies the 12 verified third-party files and project licence/current notice from the verified unpacked tree, checks size and SHA-256 against the production manifest, binds the output manifest to exact source commit and installer hash, and refuses missing/ambiguous/mismatched files or existing output. The safety workflow retains a separate 14-file source/notice collection plus its manifest, not a public release. Stage 6C must incorporate these materials and the exact project source archive in the actual release-preparation artifacts; offer both alongside the final installer. Review actual runtime notices for any additional source obligations; version-specific Electron/Chromium/Node source references are not independent proof of full corresponding source or compliance. No certification or publication approval.

Because the notice is shipped, the finalisation candidate has new bytes: run the Stage 6B workflow once more and return build, safety and distribution-materials artifacts. Confirm all 14 materials and 23 hosted cases with zero errors, including full payload identity. No installer logic, dependency lockfile, safety hooks or application runtime changed; retain prior manual evidence as functional baseline, and confirm final candidate launch/standard-user installation if required for exact binary acceptance. Stage 6A dependency audit gate remains blocked upstream; 6C on hold pending final review; signing deferred.

### 10 December 2026 — Distribution artifact acceptance and runtime source evidence

Accepted run 48452161169 (commit `3ba8dec60c1244721c2df76d25a59861c14e6faf`, installer SHA-256 `f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d`). All 14 distribution material hashes independently matched the production manifest; 23/23 hosted safety scenarios, 368 payload checks, 12 legal resource checks, ten matched embedded plug-in instances, seven application DLLs and zero inspection errors. Installer-specific evidence and prior manual functional acceptance are complete; runtime licence/source obligations are not waived. The actual Chromium credits contain 500 entries including LGPL and MPL notices; exact Windows inclusion and corresponding source/replacement obligations require review. See RUNTIME-LICENCE-REVIEW.md. New evidence-only workflow collects pinned patched FFmpeg source, Electron source/build integration and validates official DLL identity. No installer build, release publication, dependency changes or signing. Stage 6C remains on hold while runtime review is completed. Existing dependency audit and signing gates remain unchanged.

### 10 December 2026 — Runtime source provenance accepted (current checkpoint)

The uploaded runtime evidence ZIP passed CRC and all 11 recorded SHA-256 checks. Independent source archive Git tree reconstruction matches upstream Electron tree `22ef92c9453fe9b1964c19c27aae7a2d79f68394` (3,609 files) and the recorded patched FFmpeg tree `3e26900e9b80e2bd58d37dc8cd36d5e83c4c8416` (11,114 matching files). The hosted collector recorded application of all five Electron patches and confirmed the official release FFmpeg DLL hash matches the accepted installer manifest. Candidate commit `3ba8dec60c1244721c2df76d25a59861c14e6faf`; SHA-256 `f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d`. Exact materials and remaining licensing questions are in RUNTIME-LICENCE-REVIEW.md. Runtime source collection complete, not legal approval. Retain the evidence archives; no more installer or source collection runs required for this documentation-only checkpoint. The outstanding runtime source scope, replacement/relinking adequacy and patent considerations require a focused determination, not another identical CI run. Stage 6B remains open on this gate; Stage 6C remains on hold, Stage 6A dependency gate and Stage 6D signing deferral unchanged. No release approval. Overall 5/10 stages complete.

### 10 December 2026 — Focused runtime risk reduction

Add an isolated native startup probe of the official alternate FFmpeg library from Electron 45.6.1 (Chromium branding, proprietary codecs disabled) against the accepted exact candidate. No shipped build change; no need to rebuild or repeat the entire safety suite for this probe. The actual supplier pages and media behavior, modified-source replacement, corresponding source closure and patent/licence determination remain separate. See RUNTIME-LICENCE-REVIEW.md. Existing audit, signing, stage and publication gates are unchanged.

## 10 December 2026 — Alternate probe diagnostic correction

Uploaded alternate probe evidence (ZIP SHA-256 `a1916ca48b3d463aa786feccd35289ef375016df4e0e034fffe1d7ef98fb46c2`) passed CRC. The report binds to run 48452161169 and the previously accepted candidate; all 92 payload files were verified. The pinned alternate ZIP checksum matched, and extracted DLL SHA-256 is `7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630` (1,675,776 bytes). State failed with `Cannot find a process with the process identifier 1632.` No case records survived; neither baseline nor alternative startup is accepted, and the report does not establish the actual failing operation or alternative incompatibility. The prior finally block could throw during process cleanup before recording the case.

Correction: register and persist the case before launch; record launch PID/exit code, failure phase and exception stack, retain standard output/error and Electron logging, and persist the primary result before cleanup. Poll live processes from the exact disposable executable path and require the same dashboard PID/title continuously for five seconds; do not require transient Electron children to remain alive. Cleanup uses verified process objects and tolerates normal disappearance, retains cleanup errors separately, and fails if surviving processes cannot be cleared. Pin the observed alternate DLL hash and size in addition to its official archive checksum. Both independent startup cases must pass. The original installed payload and production configuration remain unchanged. Local Node regression suite 801/801, five focused runtime tests, production typecheck passed. The added test checks script structure, not live Windows process behavior. Hosted PowerShell execution still required. Rerun only the alternate probe; no installer build, publication approval, licensing or security gate waiver.

## 10 December 2026 — Alternate FFmpeg startup comparison accepted; renderer-health gate

Uploaded corrected probe evidence `stage6b-alternate-ffmpeg-probe-1(1).zip` (SHA-256 `000d55320e57596f00d114d735d3863b419b257f999b53089bdcca320b4b4bad`) passed CRC. Report state `startup-passed-not-release-approval`; exact accepted installer from run 48452161169, commit `3ba8dec60c1244721c2df76d25a59861c14e6faf`, SHA-256 `f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d`. All 92 installed payload checks passed. Both original and alternate application windows passed the five-second startup criterion, both expected DLLs were observed loaded from the respective disposable copy, and both cases reported no process/module inspection or cleanup errors. Original DLL SHA-256 `cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385`; alternative archive SHA-256 `efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8`; alternate DLL SHA-256 `7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630` (1,675,776 bytes). The production configuration remains unchanged.

Important qualification: both final Electron logs report GPU/network service exits around the five-second shutdown boundary (original 09:16:29, alternate 09:16:35); alternate stdout additionally says `Renderer process crashed`. The probe forcibly terminated child processes and collected final logs after cleanup, so the evidence does not establish whether the renderer crash occurred during active use or cleanup. A native window title and an observed loaded DLL cannot establish an operational renderer. Do not mark complete runtime compatibility or change the shipped DLL yet.

Strengthen the existing disposable probe, without rebuilding the installer. Windows PowerShell 5.1 uses the framework UI Automation assemblies; temporarily set and immediately restore process environment variables around launch to keep fresh independent APPDATA and logging profiles. Enable renderer accessibility only on the test copies, without disabling sandboxing or changing fuses, source or app.asar. Require the actual first-run `Get started` screen, IPC-populated `v1.0.20` and bundled 7-Zip 26.06 ready text, invoke the Library Management navigation button and verify `Collection overview`, return to Settings and recheck readiness, observe ten further seconds and recheck the renderer. Require the expected FFmpeg DLL to be observed loaded, record active logs before shutdown and reject renderer crash messages there. Require normal dashboard window closure, exit code zero and no remaining copy processes before passing; forced cleanup is only a recovery path after failure. Preserve last accessibility names and active/cleanup logs and case phase. Windows-hosted UI Automation is unverified locally; a failed accessibility query may reflect the test environment rather than a DLL incompatibility. No supplier sign-in, real library or media tests; no source rebuild, modified-source binary test, full corresponding-source determination or patent clearance. All existing release gates stay in force. Reuse the same accepted input artifact while available; rerun only the alternate probe.


## 10 December 2026 — Renderer baseline passed; shutdown observation correction

The uploaded `stage6b-alternate-ffmpeg-probe-1(2).zip` (SHA-256 `b2418ce31376060b9913da99aaceca066214034f6f93170872687b58d6dda796`) passed CRC. Report schema 2 binds to accepted candidate run 48452161169, commit `3ba8dec60c1244721c2df76d25a59861c14e6faf`, installer SHA-256 `f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d`. All 92 payload checks passed; original and alternate DLL pins match. Original dashboard PID equals launch PID 4284. Four renderer checks passed (first-run/version/archive IPC, Library Management navigation, Settings navigation, sustained responsiveness); expected original DLL loaded, `activeRendererCrash=false`, no process/module/cleanup errors. The active Electron log contains a GPU overlay device retrieval diagnostic, not a renderer crash. The original case failed in graceful-shutdown with `Dashboard exited with code .`, `launchExitCode=null`, and `gracefulShutdown=false`; alternate case not reached. This is not proof of an application crash or alternate incompatibility. The previous shutdown path reacquired a process by PID without opening and retaining its handle before exit; Windows retains exit status while a handle remains open (https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.hasexited?view=netframework-4.7.2).

Correction: acquire a .NET Process for the exact dashboard PID, explicitly retain its nonzero valid Handle before window close, revalidate executable and window identity, await bounded exit on the same object, read its underlying .NET ExitCode, persist a separate dashboardExitCode (and launchExitCode only when the PIDs agree), and dispose the retained Process in finally. Schema 3 records dashboardHandleRetained and dashboardExitCode. Missing/non-integer or nonzero exit status fails; remaining child processes also fail. The existing UI Automation and active-crash assertions are unchanged; forced cleanup cannot qualify as graceful shutdown. Local Node regression tests 803/803, seven focused runtime tests, production typecheck passed. The new regression test is structural, not a native Windows process test. Rerun only the existing alternate FFmpeg probe. No production DLL change, installer rebuild, publication approval or relaxation of legal and audit gates.
