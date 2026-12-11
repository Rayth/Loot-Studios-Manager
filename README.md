# STL Library Manager — 1.0.20

![STL Library Manager](assets/logo.png)

Free, open-source Windows desktop application by Ryan Morrison for downloading, verifying and organising owned 3D printing libraries. Currently supports Loot Studios; independent, not an official supplier product. The visual Library browser is reserved for a future release; this release covers library management and downloads.

## v1.0.20 — Stage 7 manual application release check (private test build)

Settings includes an explicitly requested public GitHub release metadata check, stable by default with optional beta inclusion. No automated installer downloading, execution, background polling, or publication is enabled. See [Stage 7](STAGE7.md) and [beta readiness](BETA-READINESS.md). All existing security, licensing and installer acceptance gates remain mandatory.

## v1.0.19 — Stage 6A partial remediation (not release-approved)

See [Stage 6A findings and Windows diagnostic instructions](STAGE6A.md). Release requires zero strict production TypeScript errors (`npm run typecheck`), all runtime regression tests passing (`npm test`) and a clean dependency audit. `npm run typecheck:tests` reports strict test diagnostics separately as advisory technical debt. `npm run typecheck:all` checks production followed by tests if production succeeds. Run `npm run diagnose:release` to collect current locked-toolchain evidence without changing dependencies or installing the app.

## v1.0.18 — Licensing and release preparation

Copyright © 2026 Ryan Morrison. Licensed under [GNU GPLv3 only](LICENSE.txt) ([copyright and source notice](COPYRIGHT.md)). Official releases are free of charge. Commercial redistribution is permitted under GPLv3 but discouraged; this preference imposes no additional licence conditions. See [branding policy](BRANDING.md). Third-party software and supplier content have separate rights.

## Code signing policy

See [Code signing policy](CODE-SIGNING.md) for the current signing status, roles, privacy notice and approved artifact flow. SignPath Foundation declined the initial application on public visibility/trust grounds; reapplication is possible after wider adoption. No trusted signature is claimed. See [release procedure](RELEASING.md) and [SignPath setup](SIGNPATH.md).

## v1.0.17 first-run and bundled archive tool (Stage 5)

- See the [user guide](USER-GUIDE.md) for installation, first run, normal processing, recovery and safe support. See [security reporting](SECURITY.md).
- Fresh profiles do not automatically navigate to the supplier website; select Open login browser explicitly. Existing valid profiles retain automatic session checks.
- Build preparation pins the official 26.06 x64 MSI and corresponding source archive by published SHA-256, extracts the MSI administrative image without installing 7-Zip, and copies only `7z.exe` and `7z.dll` plus upstream licence files and matching source. The generated manifest is inside the application ASAR. Runtime verifies both binaries, version, architecture and supported archive formats before use. Missing or damaged bundled files block archive operations; no system/PATH fallback or automatic runtime download.
- Build cache `.build-cache/7zip` and generated `vendor/7zip` are ignored by Git. The preparation step verifies cached upstream bytes again and refuses changed generated files. Network failure or failed verification stops packaging. For an offline build, place the exact official MSI and source archive in `.build-cache/7zip`; the same pinned hashes are required. The developer may run `npm run prepare:7zip` explicitly for troubleshooting. The Windows build must verify actual extraction, licence layout and archive-format output; these binaries could not be fetched or run in the Linux audit environment.
- Stage 6 adds production artifact verification and release preparation; actual Windows installer inspection, signing and dependency remediation remain release gates.

## v1.0.16 branding and licensing (Stage 4)

- Public name: **STL Library Manager**. The approved logo and symbol-only Windows icon are included. Settings includes an About section with publisher and licensing information.
- Historical Stage 4 licensing has been superseded in v1.0.18 by GPLv3-only. See the current licence above.
- The package name, app ID, existing profile path, supplier session partition and library layouts remain unchanged. Install the new release over the existing installation; do not move the profile or library. Confirm the installer recognises the old install and updates shortcuts without leaving a second installation.
- See [privacy notice](PRIVACY.md) and [third-party notice inventory](THIRD-PARTY-NOTICES.md). Contact via the [existing GitHub repository](https://github.com/Rayth/STL-Library-Manager/issues) for non-sensitive issues; a private support/privacy route must be established before broad distribution. The repository was renamed by the maintainer to match the public application name.

## v1.0.15 portability and reliability (Stage 3)

- Existing valid settings keep their schema, storage paths and diagnostic preference. Missing settings are a clean first run. Invalid JSON or an unsupported settings schema opens Settings instead of terminating startup. Re-select your **existing** library and staging folders; on explicit Save, the damaged preferences are retained byte-for-byte as `settings-recovery-<id>.json` in the per-user application data folder before replacing `settings.json`. No catalogue, inventory, manifest, publication journal or recovery record is reset. The backup is private; do not post it publicly. An unsafe, unreadable, linked or oversized settings file is not replaced automatically; correct the profile access problem and restart or seek support.
- The application checks that configured storage does not overlap its installation/source directory or per-user data directory, including canonical directory aliases. Windows reserved names, trailing dots/spaces, control characters, dot components and non-local drive path syntax are rejected. Existing storage roots must be ordinary non-redirected directories. The default `_Downloads` subfolder remains valid. Separate local download and library drives remain supported.
- If a configured root is missing, redirected or inaccessible, startup opens Settings with a reason. Library operations are blocked until safe storage is available. Reconnect the correct drive, then restart or save the existing settings. Saving explicitly may create a missing download directory, never a missing library root. Do not select a different drive simply to clear an error; verify that the original volume and management files are present. This release does not pin physical volume identities or automatically migrate a library to another drive letter.
- Local NTFS on Windows 11 x64 is the initial supported configuration; FAT32, exFAT, UNC/network shares and redirected storage are not supported for release acceptance. NTFS is a documented requirement, not a new automatic filesystem-type detector. The existing hard-link requirement for verified download finalisation and conservative 247-character bundle path limit remain; use a reasonably short library root. Unicode and spaces in selected roots are supported by path logic and tested offline; supplier name sanitisation remains unchanged. Native Windows long-path, Unicode, low-space, drive-disconnection, installer and crash-recovery tests remain Stage 8 gates.
- The existing transaction journals, checkpoints, exclusive publication, independent hashes and cooperative lock rules are unchanged. A crash can retain an empty lock marker; follow the documented offline procedure below. Do not remove unrelated files or transaction evidence. There is no automatic stale-lock deletion or performance optimisation in this release.

## v1.0.14 recovery hotfix

This targeted correction is separate from Stage 3. It allows exact, verified individual Resin archive members with corroborating Solid/Hollow delivery and support labels to satisfy review-labelled supplier variants. Existing plan hashes, valid unscaled placements, separate model identities, publication and cleanup policies remain unchanged. It also exposes these verified members in Resolve files. After upgrading, retry the Osohnit reward from Review; retain all staging and management records. The existing verification and recovery workflow still applies. If automatic comparison cannot establish the placement, use Resolve files and save the selected classifications before retrying. Offline regression replay is not live Windows acceptance.

## v1.0.13 privacy preparation

In Activity & Logs, select **Export sanitised support report**, choose a private JSON diagnostic report (for example from the Queue Runs directory), confirm, and save to a new `.json` file. The export contains selected status/stage codes, numeric counts and verification flags only; paths, filenames, arbitrary strings, ownership identities, hashes, credentials and URLs are not copied. Up to 100 anonymous batch results are included. Reports must be regular JSON files of at most 64 MiB. The original is unchanged; export cannot overwrite a file. Review the summary before sharing. Raw console logs and operational evidence are private, not suitable for public support. See [PRIVACY.md](PRIVACY.md) for the privacy notice.

Stage 1 local acceptance and npm audit were reported complete by the maintainer. The historical build-tool vulnerabilities (`glob`, `minimatch`, `tar`) were cleared in the isolated native v27 candidate; its production promotion requires a fresh audit and native verification. Do not force an incompatible downgrade. Stage 5 implements app-managed 7-Zip 26.06; native installer acceptance remains outstanding.

## v1.0.12 security preparation — read before upgrading

- Back up the existing application settings/session and library management records before testing the new installer. Do not reset your library or staging. Cookie encryption is configured in the production package; upgrading the browser cookie database is a one-way migration. A v1.0.11 downgrade or running an unfused development Electron against that same profile may require signing in again. Do not test against your only copy of the profile.
- The new cooperative lock uses an empty `.stl-library-manager-operation.lock` directory directly inside the configured library root. Normal completed/failed operations release it. A crash, forced shutdown, or closing the application mid-operation may leave the marker. If the next operation reports a lock, close every manager instance (including other Windows sessions), confirm no external library processing is active, and verify the marker is an ordinary empty directory at the configured library root, not a junction or link. Only then remove that empty marker using Explorer. If it is not empty or its identity is uncertain, leave it for review. Never delete staging, inventories or transaction records to unlock. The lock protects cooperating v1.0.12 and later desktop processes, not older versions, external scripts or arbitrary concurrent filesystem changes.
- Download finalisation no longer replaces an existing staged file. A conflict or interruption between exclusive link creation and removal of the partial name retains evidence for recovery. If two names share a hard link, do not remove one manually without verifying the evidence; the existing single-link checks remain in force. Non-hard-link-capable filesystems fail safely.
- Production ASAR/fuse configuration and minimum 7-Zip version checks must be verified in the actual Windows build. The deferred build-dependency remediation, extended Windows acceptance and signing remain release gates. This is an internal security preparation package, not a public beta.

## Requirements

- Windows x64 (initial public support target Windows 11 x64; this installer requires Windows acceptance).
- No separate 7-Zip installation is required. The installer is configured to include the official 7-Zip 26.06 x64 command-line executable and DLL. Local NTFS storage is required; it is checked at setup and before catalogue operations, and exclusive staging finalisation needs hard-link support.
- A Loot Studios account with owned bundles, internet connection and enough free disk space for archives, extracted staging and permanent files.
- A compatible Node.js 24 LTS version (24.15.0 or later within 24.x; hosted validation used 24.22.3) is needed to **build from source and run tests**, not to use the packaged application.

## Build the Windows release

Extract this source ZIP into a dedicated application source directory, **outside the model library**. Close any running development or installed application. In PowerShell in the extracted directory:

```powershell
npm ci --ignore-scripts --engine-strict --include=dev --no-audit --no-fund --registry=https://registry.npmjs.org/
npm test
npm run dist:win
```

The expected installer is `release\STL-Library-Manager-1.0.20-Windows-x64-Setup.exe`. The first build requires network access to npm, Electron/electron-builder binary hosts and the official 7-Zip release hosts. `npm run dist:win`, `npm run pack:win` and `npm run desktop` automatically run `npm run prepare:7zip` before proceeding. The source ZIP contains the preparation script, not the upstream Windows binaries; see the build notes below. The build uses a per-user NSIS installer and does not publish/upload a release. `npm run pack:win` builds an unpacked executable for smoke testing. `npm run desktop` starts the source version for development. Do not install into the STL library or staging directory.

This package is source, not a prebuilt installer. The current reviewed build explicitly disables signing. The initial beta will be unsigned only after all remaining release gates pass. Do not bypass Windows security warnings; establish a trusted publisher/signing process before general distribution. Retain the generated package-lock.json for subsequent reproducible dependency installation. The installer configuration excludes regression fixtures, development history and the CLI entry point; it includes desktop runtime, processing modules, local branding, the project licence, privacy notice and third-party notice inventory. Readable copies of legal documents, the user guide and security policy are configured under `resources/legal` in the installation directory. The 7-Zip licence, LGPL text and matching source archive are configured under `resources/legal/7zip`. Actual generated contents still require inspection. ASAR and the production security fuses have been enabled since v1.0.12. Preserve the existing application identity and verify the packaged runtime after every build. ASAR is not encryption. The app's existing per-user data path and supplier session partition are intentionally unchanged.

## Using the application

1. Open the application. A clean first run opens Settings with a getting-started guide and bundled archive-tool readiness. Select an existing library folder under Settings, leave the staging location at Default or select a separate suitable folder, and save. Use an empty folder for a new library. Existing application users should retain their existing library and settings.
2. Connect to Loot Studios and sign in directly in the supplier browser. Close the supplier browser to hide it, not sign out.
3. In Library Management, select **Scan for new bundles**. The app validates ownership and creates/updates the local catalogue and queue. Check the displayed counts. Exclude any unwanted bundle explicitly; exclusions are local to the installation/library.
4. In Downloads, download an individual pending bundle or start Process Queue. A limit of 0 means all eligible pending bundles at the start. Use pause/stop controls rather than terminating a running transaction.
5. Verified safe files are published independently. Review/Recovery retains unresolved model files or variants; resolve classifications using the official model, material, scale, variant and filename alias, then retry. Missing images, covers and supplementary items remain optional recovery records. Completed bundles can have optional recovery entries. Update on a completed bundle downloads bulk model archives first, checks their contents and targets gaps; existing verified reference images are retained. Alternative archives are only unnecessary when their coverage is established.
6. Verified redundant staging can be cleaned automatically. Unique, ambiguous or unverified content is retained. Standalone freebies/rewards may be superseded only when a completed regular bundle has verified replacement coverage. Use Advanced Diagnostics only when investigating issues; reports remain available on disk regardless of visibility.

## Recovery and verification

- Legacy aggregate-only single-model deliveries can be classified when the verified catalogue title, URL slug, archive stem and member filename independently agree. Every selected aggregate must be accounted for; ambiguous or unrelated files stay in recovery. Missing unadvertised model references are optional.

- Verified legacy Resin `.chitubox` projects, Lychee `.lys` scenes and FDM `.3mf` projects use documented format-level self-contained policies; the original project bytes are preserved. This is not a slicer import or functional test. Unsupported or contradictory project types remain in review.
- The exact supplier empty-folder placeholder is accounted for and excluded. Other integrity-verified zero-byte archive members are withheld (never counted as printable coverage or deleted), without stopping safe publication of unrelated files. Invalid fingerprints still fail closed.
- Exact embedded copies of verified official images and PDFs are deduplicated using verified size, SHA-256 and placement. Corroborated distinct FDM renders are retained alongside the primary reference image. Unidentified assets are retained for optional recovery.
- Review shows withheld files and their actual reasons, independently of editable classification decisions.
- To recover a partially published bundle, keep its staging and permanent data, install the current release and choose Recover/Retry. Compatible staged archives are revalidated and prior permanent files are reused.

## Data and uninstall

The library contains organised models, covers, supplementary files, management records and staging (unless a separate staging folder was configured). Application settings, supplier session and logs are in `%APPDATA%\STL Library Manager`. The default installer is configured to preserve per-user app data on uninstall. The separate model library is never an uninstall target; do not choose it as the application installation directory. Back up important data before installer tests. Uninstalling the executable is not a library reset. For sign-out use Disconnect; do not share login cookies, signed URLs or private logs.

## Final installer smoke test

- Install to a separate application directory; confirm the installer and executable use the custom icon, Start Menu and desktop shortcuts open the app, and the header reads `v1.0.17`.
- Confirm previous settings, saved catalogue and session persist. Test a new library only after backing up or selecting a separate root. Confirm a complete bundle download and safe partial publication/recovery on Windows.
- Confirm advanced diagnostics hidden by default for new installs, normal scan and download statuses, Update, Review, and safe cleanup.
- Close and reopen. Uninstall via Windows Settings, verify the selected library and its management records remain intact, then reinstall and verify retained preferences and library state.
- RC2 passed the user’s acceptance checklist. Repeat the installer build and smoke test for the stable package before distributing it. Full visual Library browsing is outside this release.

## Release build security and reproducibility

The supplied `package-lock.json` is synchronized to the source version. The audit-clean v27 builder dependency graph has been promoted after isolated native testing; retain the exact lockfile. Retain the lockfile and use `npm ci --ignore-scripts --engine-strict --include=dev --no-audit --no-fund --registry=https://registry.npmjs.org/` if installing dependencies afresh. The source package does not include preinstalled dependencies.

The accepted RC1 build reported zero production npm audit findings, and the reported `tar`, `glob` and `minimatch` advisories affected the packaging toolchain. No forced dependency downgrade or major-version override is included. These build-time vulnerabilities remain open; use trusted build inputs in a controlled build environment. Run `npm audit` and `npm audit --omit=dev` for the actual stable build. A clean npm production audit does not assess the bundled Electron runtime. Verify the unpacked application contains no development dependencies or private test fixtures before distribution.

The package author is Ryan Morrison. This attribution is not a verified Windows publisher or a claim of affiliation with Loot Studios. Signing remains unconfigured. The maintainer has approved an unsigned initial beta in principle (see CODE-SIGNING.md); publication remains blocked until every other applicable release gate is satisfied and the exact candidate is approved. Do not bypass Windows security warnings.

See `RELEASE-NOTES.md` for the stable release scope and outstanding limitations.

Historical development notes are kept in `DEVELOPMENT-HISTORY.md` for maintainers. They are not current setup instructions.

### Unscaled models and props
If the supplier and archive evidence do not specify a scale, the application stores a null scale in the manifest and publishes files under `Model\Material\Variant` (no scale directory). The inventory labels this as `Unscaled`; contradictory explicit scales still require resolution. Existing scaled paths and verification requirements are unchanged.

### v1.0.9 recovery review

Keep the existing library, staging and app data. Use **Review → Resolve files** before retrying Arthurian Collapse. Verified bulk-only FDM variants can now appear in model choices when independently corroborated. Inspect the STL comparison and confirm the model, material, scale, variant and filename alias; save the selected decisions. Different STL exports are preserved separately, even if exact triangle comparison matches. Geometry diagnostics are limited to supported verified binary STL files; they never authorize deletion. Recover/Retry reuses compatible verified extraction members and same-run planning work where safe, but final SHA-256 checks and cleanup evidence remain mandatory. See RELEASE-AUDIT.md for limitations and regression evidence.


### v1.0.10 publication and cleanup performance

Upgrade over the existing source without resetting the library or staging. Fresh SHA-256 verification, member coverage, durable intent/transaction and resume checks remain mandatory; historical plan-mismatched content stays retained. Recovery no longer repeats certain redundant verification scans, archive listings and full queue checks during diagnostic cleanup. See RELEASE-NOTES.md and RELEASE-AUDIT.md for measured verification-call reductions and limitations. Do not reprocess a completed bundle solely to benchmark recovery.

### v1.0.11 general review and shared delivery correction

- Official model selection for verified FDM unsupported members in aggregate archives no longer depends on exact component spelling or a material suffix in the STL leaf. A uniquely matching model folder, filename model prefix, consistent catalogue scope and independent CRC-verified model/variant placement are required. An explicitly unscaled context remains distinct from a scaled one. Distinct STL exports still require a user decision; existing placement and no-overwrite rules are unchanged.
- Geometry comparisons are read-only. Normalized component token order and side abbreviations, and a unique match with an absent versus explicit quantity annotation, identify comparison candidates only. The candidate path is displayed; different bytes are retained, and unsupported/ambiguous meshes are not declared duplicates.
- Existing saved per-bundle classifications can be reused for exact verified individual deliveries in the same library. The archive/source/member identity, bytes and SHA-256, official model and delivery context must agree; conflicting saved decisions or modified source evidence do not qualify. Local decisions take precedence.
- Independent regular bundles may retain identical official direct reference images despite different delivery IDs, only when their respective verified catalogue snapshots, direct delivered image bytes and exact official model identity agree. The existing prior-permanent verification and management checks still run. No shared regular bundle files are superseded or deleted.
- Keep the staging files and previous classification records. For the existing Red Box Dungeon recovery, open Review and resolve the 11 Jawbreaker Helmet STL parts (FDM / 32 mm / Unsupported); the previously saved exact Fantasy Bust Base decisions should be reused when retrying. The optional Extra Content control remains recorded for separate recovery.
- All v1.0.10 download, extraction, publication, management and diagnostic cleanup performance paths are retained. Windows live recovery and real performance remain to be measured.


## v1.0.20 — Stage 6B installer safety candidate

Added the build-generated exact payload allowlist, standard-user NSIS validation hooks, named-file removal, rejection of explicit app-data deletion, and fail-closed previous-uninstaller result checks. The verifier compares shipped Electron notices and the four upstream 7-Zip licence/source files byte-for-byte to build inputs, records six verified hashes, and checks the final payload allowlist. See STAGE6B.md for native acceptance and actual NSIS component licence review. No processing source, fixture, dependency resolution, strict typecheck configuration, signing gate or application identity changed. Only root package version and intentional packaging/test metadata changed. Native Windows compilation/acceptance and exact installer plug-in legal review remain outstanding, as does dependency remediation. Not a public release.

### Stage 6B extended review (development only)

Routine v1.0.20 acceptance is complete. Run `npm run test:installer:prepare` to prepare a disposable Windows Sandbox test and `npm run review:nsis` to collect actual NSIS toolset evidence. These commands reuse the already verified Windows release, do not publish or install on the host, and do not signify release approval. Follow `STAGE6B.md` and `NSIS-REVIEW.md`; extended native checks and legal review remain open.

### Stage 6B: Windows installer safety (Windows Home supported)

Use the manual **Stage 6B - Installer safety** GitHub Actions workflow for isolated native installer tests. It builds and verifies the candidate, then runs the tests on a separate disposable Windows-hosted runner. It never publishes or signs a release. See [STAGE6B.md](STAGE6B.md) for artifact collection and outstanding acceptance requirements. Never execute the disposable guest test script directly on a normal development computer.

Stage 6B follow-up: prior hosted safety run and maintainer-reported standard-user/historical upgrade acceptance are recorded in `STAGE6B.md`. The next hosted run must demonstrate interrupted upgrade recovery, and the enhanced NSIS collector is diagnostic only. The exact NSIS core notice is included, but complete component licence/source review and remediation of the legacy NSIS toolset security issue remain mandatory before public release. See `NSIS-REVIEW.md`.
