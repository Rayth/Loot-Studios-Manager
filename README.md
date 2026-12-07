# Loot Studios Library Manager — 1.0.0 Release Candidate 2

Independent Windows desktop application for downloading, verifying and organising bundles owned on Loot Studios. Not affiliated with or endorsed by Loot Studios. The visual Library browser is reserved for a future release; this release candidate covers library management and downloads.

## Requirements

- Windows x64 (Windows 10/11 supported by the Electron runtime; actual installer acceptance pending).
- 7-Zip installed in its normal location, `%ProgramFiles%\7-Zip\7z.exe`.
- A Loot Studios account with owned bundles, internet connection and enough free disk space for archives, extracted staging and permanent files.
- Node.js 24 or later is needed to **build from source and run tests**, not to use the packaged application.

## Build the Windows release candidate

Extract this source ZIP into a dedicated application source directory, **outside the model library**. Close any running development or installed application. In PowerShell in the extracted directory:

```powershell
npm install --include=dev
npm test
npm run dist:win
```

The expected installer is `release\Loot-Studios-Library-Manager-1.0.0-rc.2-Windows-x64-Setup.exe`. The first build requires network access to npm and Electron/electron-builder binary hosts. The build uses a per-user NSIS installer and does not publish/upload a release. `npm run pack:win` builds an unpacked executable for smoke testing. `npm run desktop` starts the source version for development. Do not install into the STL library or staging directory.

This package is source, not a prebuilt installer. The build is unsigned unless a legitimate Windows code-signing certificate is configured separately. Do not bypass Windows security warnings; establish a trusted publisher/signing process before general distribution. Retain the generated package-lock.json for subsequent reproducible dependency installation. The installer excludes the regression fixtures, development history and CLI entry point; it includes the actual desktop runtime and processing modules. ASAR is disabled in RC2 to retain the existing runtime layout and direct TypeScript module loading. The app's existing per-user data path and supplier session partition are intentionally unchanged.

## Using the application

1. Open the application, select an existing library folder under Settings, leave the staging location at Default or select a separate suitable folder, and save. Use an empty folder for a new library. Existing application users should retain their existing library and settings.
2. Connect to Loot Studios and sign in directly in the supplier browser. Close the supplier browser to hide it, not sign out.
3. In Library Management, select **Scan for new bundles**. The app validates ownership and creates/updates the local catalogue and queue. Check the displayed counts. Exclude any unwanted bundle explicitly; exclusions are local to the installation/library.
4. In Downloads, download an individual pending bundle or start Process Queue. A limit of 0 means all eligible pending bundles at the start. Use pause/stop controls rather than terminating a running transaction.
5. Verified safe files are published independently. Review/Recovery retains unresolved model files or variants; resolve classifications using the official model, material, scale, variant and filename alias, then retry. Missing images, covers and supplementary items remain optional recovery records. Completed bundles can have optional recovery entries. Update on a completed bundle downloads bulk model archives first, checks their contents and targets gaps; existing verified reference images are retained. Alternative archives are only unnecessary when their coverage is established.
6. Verified redundant staging can be cleaned automatically. Unique, ambiguous or unverified content is retained. Standalone freebies/rewards may be superseded only when a completed regular bundle has verified replacement coverage. Use Advanced Diagnostics only when investigating issues; reports remain available on disk regardless of visibility.

## RC2 recovery fixes

- Verified FDM 3MF projects use the same format-level self-contained policy as LYS; the original package bytes are preserved. This is not a slicer import or functional test.
- Exact embedded copies of verified official images and PDFs are deduplicated using verified size, SHA-256 and placement. Corroborated distinct FDM renders are retained alongside the primary reference image. Unidentified assets are retained for optional recovery.
- Review shows withheld files and their actual reasons, independently of editable classification decisions.
- To recover a partially published RC1 bundle, keep its staging and permanent data, install RC2 and choose Recover/Retry. Compatible staged archives are revalidated and prior permanent files are reused.

## Data and uninstall

The library contains organised models, covers, supplementary files, management records and staging (unless a separate staging folder was configured). Application settings, supplier session and logs are in `%APPDATA%\STL Library Manager`. The default installer is configured to preserve per-user app data on uninstall. The separate model library is never an uninstall target; do not choose it as the application installation directory. Back up important data before installer tests. Uninstalling the executable is not a library reset. For sign-out use Disconnect; do not share login cookies, signed URLs or private logs.

## Release-candidate acceptance

- Install to a separate application directory; confirm the installer and executable use the custom icon, Start Menu and desktop shortcuts open the app, and the header reads `v1.0.0-rc.2`.
- Confirm previous settings, saved catalogue and session persist. Test a new library only after backing up or selecting a separate root. Confirm a complete bundle download and safe partial publication/recovery on Windows.
- Confirm advanced diagnostics hidden by default for new installs, normal scan and download statuses, Update, Review, and safe cleanup.
- Close and reopen. Uninstall via Windows Settings, verify the selected library and its management records remain intact, then reinstall and verify retained preferences and library state.
- Do not distribute as final 1.0.0 until Windows packaging, install/uninstall and runtime acceptance have passed. Full visual Library browsing is outside this release.

Historical development notes are kept in `DEVELOPMENT-HISTORY.md` for maintainers. They are not current setup instructions.
