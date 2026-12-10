# STL Library Manager 1.0.20 — verified model update correction (private test candidate)

10 December 2026. Fix completed-bundle Update when the supplier changes the contents of an existing download without a catalogue ID change. The redacted Izatal/Bahamut incident fixture reproduces 66 matched printable files, three verified additions and 16 embedded non-print members; no supplier catalogue change was reported. Compare the complete printable scope, permit verified new members and unambiguous revisions of the same recorded supplier member, retain existing missing models and flag conflicts, ambiguous identity, unsafe/unverified entries and local modifications. Embedded non-print assets outside the update scope do not independently block verified model changes and remain unaccounted for cleanup purposes. Previously recorded references and guide files remain intact.

Revisions require matching recorded supplier source/member identity and classification, changed archive/member hashes, verified CRC and matching existing permanent hash. Preserve previous bytes under `Loot Studios/_Management/Desktop Manager/Model Update Backups/<approvalToken>/`, verify the backup before same-volume replacement, verify the published bytes, and bind the replacement and prior fingerprint into the publication journal and management transaction. Backups are retained; no automatic deletion policy. A caught publication error attempts rollback of still-identical replacement bytes; abrupt termination or failure between publication and management commit may require manual recovery using the journal and backup. No claim of atomicity for the entire multi-file transaction. Unsupported historical dependency receipts or ambiguous mappings remain review-required.

Validation: Linux Node 22.16.0, 815 tests discovered (814 passed, one new native Windows test skipped, zero failures); Python 36/36; production TypeScript check passed with local 5.8.3 compiler. All 806 existing application tests retained. Actual Windows installer, locked compiler and authenticated supplier update acceptance pending. Version remains 1.0.20 for the private candidate, but its binary hash will differ from the historical accepted installer. No dependency, installer, signing gate or workflow changes. Use Release preparation with sign=false for private testing. No public release approval.

---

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

# Loot Studios Library Manager 1.0.15

## Stage 3 — Portability and reliability

Accepted baseline: v1.0.14 Recovery Hotfix, 689 tests; maintainer confirmed Osohnit recovery completed and Stage 2 local acceptance passed. Preserve all historical fixtures and processing modules. Changes are limited to settings persistence, storage policy, Electron boundary checks and UI guidance. No dependencies, management schemas, application identity or session partition changed.

- `src/settings.mjs`: reject ambiguous Windows path components; distinguish missing, invalid and unreadable preferences while preserving strict processing reads. On explicit save, preserve invalid preferences byte-for-byte in a unique exclusive backup, validate replacement first and retain unsafe/oversized settings rather than overwriting them. Check existing settings did not change before replacement. No operational records are reset.
- `src/storage-policy.mjs`: case-insensitive Windows path containment checks, application installation/profile and canonical alias protection, read-only availability and non-redirection checks. `desktop/main.mjs` performs these checks at startup, save and catalogue IPC boundaries; `desktop/renderer.js` opens Settings when attention is required and does not initialise processing. Download directories can be created only by explicit settings save, not this preflight. Existing extraction and publication guards continue to run independently.
- Initial support policy: Windows 11 x64, local NTFS; other filesystems and native Windows compatibility remain unverified. Existing path-length limits, 1 GiB space reserves, transfer recovery, publication transaction and cleanup safeguards remain unchanged. Physical volume identity pinning and automatic drive-letter migration are not introduced. Abrupt exit continues to retain a cooperative lock marker for safe offline recovery.
- 17 new tests cover path policies, corrupted/unsupported/unreadable settings, backup preservation, storage availability, Unicode paths, protected canonical paths, long destination paths, linked settings and actual subprocess exit with retained lock. All existing tests retained; version assertion synchronised. Linux Node 22.16.0 with experimental type stripping; full final archive test and syntax results supplied separately. Supported Windows compiler, actual installer and native filesystem acceptance remain pending.
- Maintainer's previous npm audit findings in build-tool dependencies remain Stage 6 work; bundled 7-Zip remains Stage 5/6. No remote repository changes.

---

# Loot Studios Library Manager 1.0.14

## Targeted recovery hotfix — Osohnit reward

- Reproduced the same manual-resolver failure with the recorded plan and destination evidence in v1.0.11, v1.0.12 and v1.0.13. The supplier's Presupported Solid/Hollow (review) labels were not understood as concrete variants by the manual choices, comparison resolution or coverage logic. No recent security or privacy changes caused this failure.
- Added a shared, narrowly scoped evidence rule for selected individual Resin archives with a matching exact archive folder, explicit solid/hollow field and matching supported printable member labels. Manual and automatic comparison require verified member CRC evidence; source and identity checks, original plan hash, scale, duplicate and file-safety policies remain intact. No blanket removal of review labels, aggregate inference or new entitlement rules.
- Manual Resolve files exposes all 38 recorded unresolved members, with the official statue identity, concrete variants and no invented scale. Fresh replay automatically plans all 98 files and proves complete required coverage in the test environment; all 60 previous paths, sizes and SHA-256 values remain unchanged. The new fixture is limited to plan, extraction, destination and coverage evidence, with generic staging path labels and no private profile paths or credentials. Existing historical fixtures unchanged.
- No dependency changes, application identity changes, schema migrations, or Stage 3 implementation. The Stage 2 local acceptance, deferred build dependency vulnerabilities, bundled 7-Zip and native Windows checks remain tracked.

Verification: 689 tests (686 retained, 3 added); Linux Node 22.16.0 with experimental type stripping. Actual Windows installer, real staged files and supplier recovery require local acceptance. The offline fixture uses simulated filesystem and library scan outcomes; it does not establish live publication or deletion.

---

# Loot Studios Library Manager 1.0.13

## Stage 2 — Privacy and data protection

Accepted baseline: v1.0.12 Stage 1 source, 676 existing tests; maintainer confirmed local testing complete. No change to dependency resolutions, application identity, session partition, supplier processing, or management schema.

- Activity & Logs includes **Export sanitised support report**: choose a private JSON report, confirm, and save a new JSON summary. The main process selects both paths through native dialogs, with no renderer-provided path or payload. Only fixed numeric counters, enumerated stages/statuses and booleans are copied; free text, names, paths, URLs, fingerprints, credentials and timestamps are omitted. Original reports remain untouched; export uses exclusive creation and is not uploaded. Input is bounded to 64 MiB and batch results to 100 anonymous entries.
- Added privacy guidance in Settings and Activity & Logs, draft PRIVACY.md, and safe support instructions. Removed private report-run names and personal-path phrasing from historical documentation, without changing the original recorded outcomes.
- Current 22 historical fixtures and supplier observation registry reviewed; no changes to the fixture bytes, classifier, scope rules or verified fingerprints. Existing E:\STL test root is a generic drive/path convention, not an account identifier. Added privacy invariant tests.
- Read-only historical GitHub review: available patches for 82 returned commits scanned; 17 omitted historical fixture versions, one lockfile and two documents fetched separately and scanned; two omitted binary assets retrieved but not forensically examined. Recognisable credential patterns were confined to test examples and a dependency metadata email. No confirmed private credential discovered. Full Git object/ref scan and commit metadata verification remain outstanding; no repository modification.
- Record maintainer's npm audit: 12 findings (11 moderate, one high) in build-tool dependencies glob, minimatch and tar. Stage 6 retains remediation and installer inspection; do not force a downgrade. Agreed Stage 5/6 work: bundle a maintained command-line 7-Zip distribution with notices; external prerequisite unchanged in this release.

Verification: 686 tests (676 retained, 10 added), Linux Node 22.16.0 with experimental type stripping. Version assertion changed only to 1.0.13. Windows packaged UI acceptance, supported compiler/toolchain verification, dynamic network capture and complete Git forensic scan remain outstanding. See RELEASE-AUDIT.md.

---

# Loot Studios Library Manager 1.0.12

## Stage 1 — Security and file safety

Based on the supplied v1.0.11 source. The user confirmed supplier permission and free distribution. No pricing, branding, licence, supplier integration, classification, geometry, publication, management, or cleanup policy changes.

- Exclusive same-volume hard-link finalisation preserves a conflicting staged destination and the original partial; fresh size, SHA-256 and identity checks, no unsafe fallback.
- Production ASAR and six Electron fuse settings: cookie encryption, ASAR integrity, only-load-ASAR enabled; RunAsNode, Node options environment and Node CLI inspection disabled. Existing profile/partition and application identity unchanged.
- Explicit dashboard IPC contracts for all registered channels; existing sender, queue, evidence and confirmation checks retained. Serialise privileged IPC operations.
- Programmatic supplier navigation validation, main-frame navigation checks, dashboard frame navigation blocking and explicit production developer-tools restriction. Existing supplier domain families retained for compatibility.
- Bound metadata structures before planning and bound captured evidence. Optional undefined fields and cross-realm plain records remain valid. No truncation or coverage waiver.
- Centralised external 7-Zip executable discovery and 26.06 minimum version policy; no bundled archive utility.
- Cooperative per-library operation lock; crash-abandoned markers require explicit offline recovery as described in README. Existing journal and checkpoint recovery unchanged. No claim of complete adversarial TOCTOU elimination or native Windows junction safety.

Verification: 676 automated tests (658 retained, 18 added), Linux Node 22.16.0 with experimental TypeScript stripping. Original fixtures unchanged. Two existing packaging assertions updated for deliberate version/ASAR changes. Available runtime syntax checks pass. Local TypeScript 5.8.3 with available Node type declarations reports the same 898 diagnostic lines as the v1.0.11 baseline, not a passing typecheck. Locked dependency resolutions unchanged. npm audit failed due to registry DNS; actual Windows installer and runtime security acceptance remain outstanding. See RELEASE-AUDIT.md.

---

# Loot Studios Library Manager 1.0.11

## General model review and shared official content reliability

Based on the byte-identical verified v1.0.10 source package and the owner's Red Box Dungeon v1.0.10 recovery report (private diagnostic report). The prior Arthurian Collapse completed report (private diagnostic report) supplies the exact shared model delivery fingerprints and recorded user-confirmed alias decisions. No per-bundle or model-ID exceptions are introduced in runtime code.

- Separate verified official model/scale choice from component-name comparison. FDM folder evidence, a complete official model prefix, independently CRC-verified matching model/variant scope and consistent scale/variant evidence permit the correct choice even when filenames omit `_FDM` or component tokens differ. Conflicting identity, scale, support or material evidence still blocks the new choice. Confirmed unscaled contexts are permitted, never used as a wildcard.
- Unique read-only STL comparison candidates can be matched by normalized token order, side abbreviations, and an absent versus explicit quantity annotation. Candidate names are shown; no approximate geometry equivalence, automatic deletion or overwrite.
- Load existing library-scoped saved decisions once per processing operation. Reuse only exact individual source/member fingerprints with matching current official context and verified CRC. Current classified identity must still agree; policy exclusions and changed bytes/context are not overridden. Local decisions take precedence; ambiguous cross-bundle choices are ignored. No settings migration or global fuzzy alias rules.
- Allow different source IDs for independently advertised identical direct reference images of the same official model, where both catalogue snapshots are bound to their respective plan hashes and permanent baseline verification succeeds. The exact source rule for print members and the freebie/reward supersession policy are unchanged.
- The actual 516-member report replay preserves all 477 published paths, sizes and fingerprints, plans 493 placements with 23 accounted exclusions, and reaches routine completion after 11 manual Helmet decisions and reuse of four prior verified Bust Base decisions. The fifth shared asset (direct PNG) is independently accounted for. The unresolved Extra Content supplier control is optional. Both STL export sets remain protected.
- No changes to download planning, extraction, fingerprint caching, core classification, destination naming, publication transactions, coverage, management, cleanup deletion or supersession deletion paths. The baseline verification API exposes its already-read approved catalogue snapshot only when requested; no extra disk hashing is introduced by this change.

Verification: 658 automated tests (651 retained + 7 new) under Linux Node 22.16.0 with experimental TypeScript stripping. Actual historical extraction metadata and simulated prior-baseline/scan results are used for replay; no live Windows files, supplier delivery or Crown/Helmet geometry bytes were accessed. See RELEASE-AUDIT.md.

---

# Loot Studios Library Manager 1.0.10

## Publication and cleanup performance / safety release

Based on the unchanged v1.0.9 source package and the owner's successful Arthurian Collapse report (private diagnostic report). The recorded recovery took 67m 34s; publication through routine cleanup took 32m 31s and the diagnostic cleanup took 23m 25s. 669 permanent placements were reused, eight added, and 773 diagnostic payloads (25,612,062,066 bytes) removed. No new download was needed.

- Reused permanent destinations are freshly checked in preflight, per-file verification and the final whole-plan verification, but no longer receive two identical hashes inside the per-file verification step. New-file copy, sync, no-overwrite and fresh source/destination verification remain unchanged.
- Management application verifies the approved proposal before reservation and independently verifies the journal and permanent files again before writing; removes a third full scan immediately after reservation. Exact record and management-input byte hashes, manifest checks, durable transaction and resume checks remain mandatory.
- The journal-bound cleanup preview and permanent baseline share one freshly verified permanent-file pass within a private read-only call. Actual cleanup and resumed cleanup still independently verify the permanent baseline. An initial ready-receipt lookup no longer triggers an otherwise redundant full scan.
- Diagnostic audit uses the archive inspection already performed in its classification call, instead of listing/testing each archive twice. Every archive member is still independently streamed and checked against the replacement SHA-256, and the original archive fingerprint is checked again before deletion.
- Full routine queue/processing-review guards run at diagnostic trial boundaries. Every deletion continues to check session/settings/catalogue, active transaction status, exact current management-document hashes, and candidate SHA-256. Management hash-only checks no longer parse unchanged JSON documents unnecessarily. Other diagnostic callers retain the existing full guard unless they explicitly supply an internal step guard.
- Diagnostic permanent replacements are freshly hashed before deletion, with an additional file-identity/size/change-time guard before each corresponding removal. If identity metadata is unavailable, hash the replacement again. Changed replacement files withhold the remaining supplier archive. A full independent permanent baseline check remains at the end. File metadata is never accepted as the initial content proof or a substitute for archive-member verification.
- Routine/diagnostic cleanup now omit CRC calculations where only SHA-256 is consumed. Extraction and archive-member CRC evidence are unchanged. Queue bytes-removed summaries include the diagnostic cleanup receipt rather than displaying zero for a successful diagnostic sweep.
- Historical staging plans that cannot be bound to the verified current catalogue remain retained. No additional deletion authority, recursive removal, geometry-based deletion, or supplier plan/classification/destination policy changes.

Verification: 651/651 tests on Linux Node 22.16.0 with experimental TypeScript stripping (643 existing + 8 new). Targeted tests count fresh verification passes, check single diagnostic archive inspection, verify unchanged approval/placement outcomes, interruption/resume, changed management/source/permanent content retention, and byte reporting. All existing historical report replays remain unchanged and passed. No Windows installer or live hardware performance test was run; the speedup and absence of a performance regression on real hardware are not yet established. See RELEASE-AUDIT.md.

---

# Loot Studios Library Manager 1.0.9

## Recovery performance, review choices and conservative mesh diagnostics

- Restore a missing model/variant choice only when an official catalogue model has an independently verified, same-component FDM Unsupported placement and the bulk member has matching archive/scale evidence. Supply source-derived filename aliases for manual review. In Arthurian Collapse this permits Mordred’s Crown (FDM, 32 mm, Unsupported) and Fantasy Bust Base review decisions.
- After manual classification, recheck embedded assets with the verified model evidence; identical reference copies can be accounted for by the existing exact fingerprint rules.
- Keep distinct manually confirmed STL exports in separately named ` - Alternate <12 hex characters>` placements, only where a single independently classified canonical placement and consistent scope support the pairing. No overwrite, no geometry-based exclusion or deletion, no weakening of same-material/scale/variant requirements.
- Review panel displays read-only binary STL comparison (up to 12 corroborated pairs, 64 MiB per file): exact oriented triangle multiset, triangle count, bounding dimensions, area and signed volume. A match disregards facet order, cyclic vertex order, headers, stored normals and attributes. Different tessellations or unsupported/invalid files do not establish equivalence. Units are intrinsic STL coordinate units; volume is signed, not a watertightness guarantee.
- For changed recovery plans, reuse intact extracted archive members only when the current inspected archive fingerprint, member path, size, CRC and prior member SHA-256 agree. Create independently verified copies in the new isolated extraction. Missing, modified, ambiguous or unsafe retained bytes fall back to normal extraction; old files are left intact.
- Cache archive test/listing results within a single run only, with fresh source byte checks. Reuse read-only planning fingerprints when the regular file's identity, size and timestamps remain unchanged. Do not pass planning caches into publication, management or cleanup. Avoid computing CRC where only SHA-256 is required, and remove redundant hashes of the exact same prior-permanent path within publication while retaining independent destination preflight, verification and final checks.
- Record per-stage timestamps and planning reuse statistics in routine reports. Cleanup authority, persistent verification policies and archive retention safeguards are unchanged. No manual staging deletion is required.

Verification: 643 tests (634 prior tests plus nine new tests) using Node 22.16.0 with experimental TypeScript stripping. Actual v1.0.8 report metadata replay reproduces 669 planned, 56 excluded and nine unresolved members; with eight explicitly saved review decisions, 677 placements, 57 accounted exclusions and no unresolved members. All 669 prior paths/sizes/SHA-256 values are preserved. The replay is not live filesystem acceptance: the actual Crown STL bytes, Windows installer and measured recovery speed remain unverified. See RELEASE-AUDIT.md.

---

# Loot Studios Library Manager 1.0.8

## Regression and reliability release

Based on the exact v1.0.7 Git commit (`8dab979`) and the user-provided historical Git bundle. No feature, library layout, dependency-version, application-data path or installer-layout changes.

- Separate required printable archive coverage from optional image/document recovery, including selected archives containing only optional assets.
- Share evidence-based alternative archive scope matching between both completion policies; missing scale is not a general wildcard.
- Account for verified empty supplier placeholders in historical completion without allowing them to satisfy printable coverage.
- Permit independent audited fallback recovery when another verified extracted member still needs classification. Preserve the unresolved member and all existing publication safeguards.
- Defer overlapping comparison candidates individually, allowing other recovery targets to proceed. Deferred candidates remain outstanding; this does not import unrelated comparison archives into permanent publication.
- Require slicer dependency evidence based on actual format and classification, not solely an optional metadata flag. Apply the same detection to review, publication, additive update and historical coverage recovery.
- Synchronise package and lockfile version metadata; retain dependency resolutions.

Verification: all 634 tests passed (627 baseline tests plus seven new tests), using Node 22.16.0 with experimental TypeScript stripping. See RELEASE-AUDIT.md for evidence and limitations. Node 24+, Windows packaging and live acceptance remain required. Keep the existing library, staging and per-user data; do not reset or delete them. No repository push was performed.

---

# Loot Studios Library Manager 1.0.7

Maintenance source release — 8 December 2026

Independent Windows x64 desktop manager for model bundles owned on Loot Studios. Not affiliated with or endorsed by Loot Studios.

## Included

- Owned bundle discovery, persistent catalogue, exclusions, queue and automatic plan refresh.
- Bulk-first downloads with integrity checks, targeted recovery, SHA-256 verification and organised permanent storage.
- Independent publication of safe files; unresolved required content remains in Recovery. Missing optional images, covers and supplementary assets are separately tracked.
- In-app classification decisions for verified files, reuse of compatible staging and prior permanent placements, guarded transactions and cleanup.
- Content-aware bundle updates and verified redundant freebie/reward supersession; no automatic deletion of unique or unverified content.
- FDM 3MF and Resin workflows, hash-based redundant asset handling, preservation of distinct FDM references, actual withholding reasons in Review.
- Custom Windows icon and per-user NSIS installer preserving application data and the separately configured model library.

## Changes in 1.0.7

- Restore verified aggregate component aliases using same-folder and complete matching component-set evidence; retain separate explicit FDM scales even if some meshes share hashes.
- Retain model-named embedded renders and printing/assembly guides with verified same-folder context, without overwriting official reference images.
- Allow audited individual recovery despite unrelated optional assets or missing selected deliveries; preserve unresolved coverage and empty archives rather than silently waive it.
- Inspect unmatched unscaled bundle aggregates rather than treating unrelated scaled coverage as proof. Accept public official magazine PDFs and whole statblock ZIPs from the supplier upload origin only in supplementary context.
- Retain shared official supplier deliveries independently in regular bundles only with exact provenance, model, placement and freshly verified permanent fingerprints; no new deletion authority.
- Arthurian Collapse metadata replay accounts for 721 extracted members, 666 placements and 55 exclusions, preserving all 614 prior placements. Three missing bust-base archives and the uninspected Prop archive remain outstanding; supplementary downloads and real Windows recovery remain untested. See `RELEASE-AUDIT.md`.

## Changes in 1.0.6

- Correct the missing legacy CHITUBOX publication policy using official format documentation. Preserve exact verified project bytes; no functional slicer test is implied.
- Apply the same format-level policy to independently verified additive updates. Account for identical CHITUBOX source members only when their approved placements and fingerprints agree.
- Isolate verified zero-byte unknown archive members for recovery rather than blocking valid files, while retaining the invalid-fingerprint safety stop.
- Recognise a selected archive whose printable members are all proven redundant; do not mark it missing.
- Replay Vampires in Panshaw from original extraction through independent comparison, targeted recovery, final review and completion. Replay verifies 325 placements (277 previously published, 48 additional CHITUBOX projects), one placeholder exclusion and all 221 catalogue sources accounted for. Optional Extra Content inspection remains outstanding.
- See `RELEASE-AUDIT.md` for evidence and the release acceptance gate.

## Changes in 1.0.5

- Account for verified zero-byte supplier folder placeholders without publishing them. Preserve all printable file verification and cleanup safeguards.
- Add regression coverage from the Vampires in Panshaw blocked run.

## Changes in 1.0.4

- Match explicit parenthesised material suffixes to the same verified supplier model without changing model folders.
- Accept CRC-verified 3MF projects in official individual FDM unsupported deliveries, preserving the complete 3MF project.
- Resolve repeated board components using identical bytes, source context and exact relative delivery paths.
- Epic Fantasy Chess report replay accounts for 256 members, 208 placements and 48 redundant members; all 195 previous placements preserved.

## Changes in 1.0.3

- Resolve mixed-material bulk archives advertised under both an explicit Resin bundle context and an unspecified-material category context. Require matching group, scale, official FDM folder, filename, bytes and SHA-256 of the independently classified FDM member.
- Replay the actual Canholder run metadata and hashes: 39 previous placements unchanged, nine redundant members accounted for, no outstanding required recovery. Changed fingerprints and unrelated category scopes remain unresolved. Actual Windows retry is required.

## Changes in 1.0.2

- Accept intentionally unspecified scale, including prop deliveries, without creating a scale folder. Preserve conflicting-scale review.
- Support unscaled bulk coverage, exact duplicate verification, FDM delivery matching, manual resolution, single-model layout validation and inventory records.
- Regression scenario based on the 36 user-reported prop filenames; archive bytes and catalogue metadata are synthetic, not a live supplier replay.

## Changes in 1.0.1

- Correctly classify verified legacy aggregate-only single-model archives whose title, slug, archive and member names agree. No synthetic supplier ID is claimed; the model uses a scoped local identity.
- Complete aggregate-only delivery coverage without requiring nonexistent individual catalogue entries; unmatched and unverified files remain withheld.
- Preserve a previously published cover and recover model files without changing its destination.
- Suppress the generic supplementary inspection warning when the inspection is complete and confirms zero controls.
- Retain the existing ASAR, dependency and installer configuration.

## Changes from RC2 to 1.0.0

The accepted RC2 processing engine, desktop runtime, icons, application ID, data paths, dependency ranges and installer behaviour are unchanged. The version is now 1.0.0, with neutral independent-project author metadata and stable-release documentation. The release packaging tests assert the stable version and metadata.

## Acceptance and limitations

RC2 passed the user's reported live Windows acceptance. The stable source is separately regression-tested; its Windows installer must be built and smoke-tested locally. Node.js 24+ is required for building from source, not for running the installed application. 7-Zip is required separately.

The app is unsigned; the project attribution is not a verified publisher. ASAR remains disabled to preserve the accepted runtime layout. The known development-tool advisories are not resolved by this release. No forced dependency downgrade or untested override is included. Verify the installed package contents, audit the actual build dependencies and establish a trusted signing process before broad distribution. Format-level 3MF verification does not prove a functional slicer import. Supplier-specific content can remain in recovery; a full catalogue download is not claimed. The visual Library browser is planned for a later version.

## Upgrade

Keep all existing library, application data and staging. Close the running application, extract this source over the source directory (not the model library), retain the accepted lockfile, install development dependencies, run tests and build the Windows installer. Install into the existing application installation directory. See README.md for commands and acceptance checks.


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
