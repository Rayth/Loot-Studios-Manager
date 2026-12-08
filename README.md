# Loot Studios Library Manager — 1.0.10

Independent Windows desktop application for downloading, verifying and organising bundles owned on Loot Studios. Not affiliated with or endorsed by Loot Studios. The visual Library browser is reserved for a future release; this release covers library management and downloads.

## Requirements

- Windows x64 (Windows 10/11; RC2 accepted on Windows, final installer requires a smoke test).
- 7-Zip installed in its normal location, `%ProgramFiles%\7-Zip\7z.exe`.
- A Loot Studios account with owned bundles, internet connection and enough free disk space for archives, extracted staging and permanent files.
- Node.js 24 or later is needed to **build from source and run tests**, not to use the packaged application.

## Build the Windows release

Extract this source ZIP into a dedicated application source directory, **outside the model library**. Close any running development or installed application. In PowerShell in the extracted directory:

```powershell
npm install --include=dev
npm test
npm run dist:win
```

The expected installer is `release\Loot-Studios-Library-Manager-1.0.10-Windows-x64-Setup.exe`. The first build requires network access to npm and Electron/electron-builder binary hosts. The build uses a per-user NSIS installer and does not publish/upload a release. `npm run pack:win` builds an unpacked executable for smoke testing. `npm run desktop` starts the source version for development. Do not install into the STL library or staging directory.

This package is source, not a prebuilt installer. The build is unsigned unless a legitimate Windows code-signing certificate is configured separately. Do not bypass Windows security warnings; establish a trusted publisher/signing process before general distribution. Retain the generated package-lock.json for subsequent reproducible dependency installation. The installer excludes the regression fixtures, development history and CLI entry point; it includes the actual desktop runtime and processing modules. ASAR remains disabled for 1.0.10 after packaging review: the accepted RC2 uses direct TypeScript imports, local file-URL IPC sender validation and a disk-based preload/UI layout. ASAR may support these, but switching to it requires a separate packaged Windows compatibility test. Retaining the accepted layout avoids an untested runtime change; ASAR is not a security boundary. The app's existing per-user data path and supplier session partition are intentionally unchanged.

## Using the application

1. Open the application, select an existing library folder under Settings, leave the staging location at Default or select a separate suitable folder, and save. Use an empty folder for a new library. Existing application users should retain their existing library and settings.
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
- To recover a partially published bundle, keep its staging and permanent data, install 1.0.10 and choose Recover/Retry. Compatible staged archives are revalidated and prior permanent files are reused.

## Data and uninstall

The library contains organised models, covers, supplementary files, management records and staging (unless a separate staging folder was configured). Application settings, supplier session and logs are in `%APPDATA%\STL Library Manager`. The default installer is configured to preserve per-user app data on uninstall. The separate model library is never an uninstall target; do not choose it as the application installation directory. Back up important data before installer tests. Uninstalling the executable is not a library reset. For sign-out use Disconnect; do not share login cookies, signed URLs or private logs.

## Final installer smoke test

- Install to a separate application directory; confirm the installer and executable use the custom icon, Start Menu and desktop shortcuts open the app, and the header reads `v1.0.10`.
- Confirm previous settings, saved catalogue and session persist. Test a new library only after backing up or selecting a separate root. Confirm a complete bundle download and safe partial publication/recovery on Windows.
- Confirm advanced diagnostics hidden by default for new installs, normal scan and download statuses, Update, Review, and safe cleanup.
- Close and reopen. Uninstall via Windows Settings, verify the selected library and its management records remain intact, then reinstall and verify retained preferences and library state.
- RC2 passed the user’s acceptance checklist. Repeat the installer build and smoke test for the stable package before distributing it. Full visual Library browsing is outside this release.

## Release build security and reproducibility

The supplied `package-lock.json` is synchronized to the source version. No dependency upgrades are included in v1.0.10. Retain the lockfile and use `npm ci --include=dev` if installing dependencies afresh. The source package does not include preinstalled dependencies.

The accepted RC1 build reported zero production npm audit findings, and the reported `tar`, `glob` and `minimatch` advisories affected the packaging toolchain. No forced dependency downgrade or major-version override is included. These build-time vulnerabilities remain open; use trusted build inputs in a controlled build environment. Run `npm audit` and `npm audit --omit=dev` for the actual stable build. A clean npm production audit does not assess the bundled Electron runtime. Verify the unpacked application contains no development dependencies or private test fixtures before distribution.

The package author is the independent project attribution “STL Library Manager maintainers”; it is not a verified Windows publisher or a claim of affiliation with Loot Studios. Signing remains unconfigured. Keep the installer unsigned only for trusted local testing; establish publisher identity and signing before broad distribution.

See `RELEASE-NOTES.md` for the stable release scope and outstanding limitations.

Historical development notes are kept in `DEVELOPMENT-HISTORY.md` for maintainers. They are not current setup instructions.

### Unscaled models and props
If the supplier and archive evidence do not specify a scale, the application stores a null scale in the manifest and publishes files under `Model\Material\Variant` (no scale directory). The inventory labels this as `Unscaled`; contradictory explicit scales still require resolution. Existing scaled paths and verification requirements are unchanged.

### v1.0.9 recovery review

Keep the existing library, staging and app data. Use **Review → Resolve files** before retrying Arthurian Collapse. Verified bulk-only FDM variants can now appear in model choices when independently corroborated. Inspect the STL comparison and confirm the model, material, scale, variant and filename alias; save the selected decisions. Different STL exports are preserved separately, even if exact triangle comparison matches. Geometry diagnostics are limited to supported verified binary STL files; they never authorize deletion. Recover/Retry reuses compatible verified extraction members and same-run planning work where safe, but final SHA-256 checks and cleanup evidence remain mandatory. See RELEASE-AUDIT.md for limitations and regression evidence.


### v1.0.10 publication and cleanup performance

Upgrade over the existing source without resetting the library or staging. Fresh SHA-256 verification, member coverage, durable intent/transaction and resume checks remain mandatory; historical plan-mismatched content stays retained. Recovery no longer repeats certain redundant verification scans, archive listings and full queue checks during diagnostic cleanup. See RELEASE-NOTES.md and RELEASE-AUDIT.md for measured verification-call reductions and limitations. Do not reprocess a completed bundle solely to benchmark recovery.
