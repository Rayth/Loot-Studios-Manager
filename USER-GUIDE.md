# STL Library Manager — User guide

Version 1.0.20 · Ryan Morrison · Windows 11 x64 · Free, open-source software

## Install and get started

1. Obtain the installer from the project's approved release location at https://github.com/Rayth/STL-Library-Manager (public releases are not yet available). Verify the published checksum/signature when provided; do not bypass Windows security warnings. Current source builds are for controlled acceptance testing.
2. Close any older running copy. The normal installer no longer offers arbitrary directory selection. Install per-user in the application directory, not your model library or downloads. If upgrading a custom installation, verify its existing destination before continuing; do not use /D= overrides. A packaged installation includes the archive tool and Electron runtime; no separate 7-Zip or Node.js installation is required. No administrator access should normally be needed for the per-user installation.
3. Start STL Library Manager. On a clean profile, Settings displays Get started and System readiness. Confirm the bundled archive tool is ready. If it is missing or damaged, reinstall from a trusted installer, not an arbitrary download.
4. Create/select an empty folder on a local NTFS drive for a new library, or select the exact existing library root for an upgrade. Do not select the Loot Studios subfolder itself. Use Default to place downloads in `_Downloads` under the library, or select another local NTFS folder. Allow ample disk space for original archives, extracted files and published models. Save settings. Neither folder may overlap the application or its profile directory.
5. Select Open login browser in Settings. Sign in to your own Loot Studios account directly on the supplier website. Closing the browser hides it, not signs you out. Disconnect clears the saved supplier session without touching your library. A returning valid profile checks its session at startup.
6. Open Library Management and select Scan for new bundles. Only owned content is eligible. Check the summary and queue before processing.

## Downloads and recovery

- Open Downloads; select Download beside a pending bundle or Process queue. A queue limit of 0 means all eligible pending bundles at launch. Pause or stop at the safe boundary instead of force-closing the program.
- The application downloads, verifies, extracts, classifies and publishes safe content. It reuses compatible verified evidence when retrying. Optional unavailable supplier images or supplementary content can be deferred; required unresolved printable files keep a bundle in Recovery.
- In Review, use Resolve files to identify an official model, material, scale (leave genuinely unscaled items unscaled), print variant and filename alias when the available evidence is sufficient. Save the selected decisions, then Retry. Do not guess or force a classification if uncertain. Each editable file shows its original archive filename and physical staging path. Use **Open file location** to select the extracted file in Explorer, **Open file** to launch its Windows-associated application, or **Copy file path** to import it into your slicer. These actions verify the recorded file fingerprint; if missing or changed, retry the bundle to refresh its evidence. Inspect without saving changes over the staged file, and do not move or rename it.
- Update on a completed bundle compares fresh supplier content, adds verified new printable files and replaces a verified revision of the same recorded supplier file when the previous local bytes still match the manifest. Previous versions are retained in `Loot Studios/_Management/Desktop Manager/Model Update Backups`. Missing models are preserved; ambiguous identity, conflicting revisions and local modifications require review. Do not manually remove staged evidence or backups during recovery. Exclude is local; it does not remove ownership or erase a library. A superseded reward/freebie is only removed under verified replacement policies.
- Keep permanent files, original staged files, manifests, inventories and processing records intact. Do not manually remove them to clear Recovery. The application only removes staging when required evidence supports deletion.

## Troubleshooting

| Symptom | What to do |
|---|---|
| Bundled archive tool unavailable | Reinstall the trusted application; source developers run `npm run prepare:7zip`. Do not install a random replacement or edit the manifest. |
| Storage unavailable | Reconnect the correct local drive; open Settings and confirm saved locations. Do not replace the drive with a different volume using the same letter. |
| Unsupported filesystem | Select local NTFS folders. Network shares, exFAT and FAT32 are not supported. |
| Disk full | Free space outside active staging and permanent library records or select appropriate storage through supported settings. Keep verified files for recovery. |
| Supplier sign-in or page error | Open the login browser, complete supplier sign-in/security prompts, and use Check connection. Do not share cookies or temporary URLs. |
| Download interrupted / URL expired | Keep staging and use Retry after the connection is restored. |
| Recovery / classification | Review actual reasons and resolve only corroborated identities. Retry; do not manually mark complete. |
| Damaged settings | Settings opens for recovery; reselect existing folders and save. The original settings are backed up where safe. |
| Operation locked after crash | Close all managers and scripts; consult the README's conservative abandoned-lock instructions. Do not delete library records. |

## Support and privacy

Use Activity & Logs → Export sanitised support report, select the existing JSON diagnostic report, save the new summary and review it before sharing. Raw reports, logs and settings can contain personal paths and account-related data. Do not upload them to public issues. Public non-sensitive issue reporting: https://github.com/Rayth/STL-Library-Manager/issues . A private support/privacy channel must be established before public distribution. See PRIVACY.md and SECURITY.md.

## Application updates

In Settings → Application updates, select Check for application updates. Stable releases are checked by default; tick Include beta releases for this check to include beta versions. This selection is not saved. The check uses public GitHub metadata only and can report that no newer eligible release was found, incomplete metadata, or an unavailable check. Open official releases opens the official release page in your default browser. No installer is downloaded or executed by the application. A listed release is not a signature or checksum verification result. Before installing manually, check the published installer SHA-256 (for example, `Get-FileHash -Algorithm SHA256 -LiteralPath "<downloaded installer path>"` in PowerShell), review release notes and signature status, and do not bypass Windows security warnings.

## Upgrade and uninstall

Back up important settings and management records. Close the application before installing the newer version. Keep the same application profile and library folders. Uninstall via Windows Settings; the installer is configured to preserve application data, and the model library is not an uninstall target. Do not install into the library. Final native uninstall behaviour is a release-acceptance requirement.

This guide covers Loot Studios only. No additional supplier is supported yet. Models and supplier materials remain subject to their own licences; do not redistribute them using this software.


## Installation safety (v1.0.20)

The installer supports the normal per-user location `%LOCALAPPDATA%\Programs\STL Library Manager` only. It refuses unexpected files, redirected directories, unsupported legacy custom or machine-wide installations, and requests to delete application data. Keep models and downloads outside the installation directory. Do not force an upgrade or run an older uninstaller against an unsafe directory. If installation or removal is refused, retain the error and seek support; do not delete or move your library to make the installer proceed. Normal uninstallation is intended to retain settings and library data. Native verification of the new guard is required before public distribution.
