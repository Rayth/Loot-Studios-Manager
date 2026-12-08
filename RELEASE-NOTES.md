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
