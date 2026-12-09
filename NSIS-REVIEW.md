# Stage 6B — NSIS redistribution evidence review

Status: **open**, not legal approval. The maintainer confirmed routine v1.0.20 Windows acceptance. The extended tests and actual binary review still require evidence from Windows. The installer and application were not changed in this tooling update.

## Upstream toolset identification

Locked `electron-builder` and `app-builder-lib` are 26.18.0. The corresponding tagged source `packages/app-builder-lib/src/toolsets/windows.ts` chooses these legacy bundles when the NSIS toolset is unspecified (as in this package) and there is no custom binary/resources override:

- `nsis-3.0.4.1` — `nsis-3.0.4.1.7z`, upstream pinned checksum `9877df902530f96357d13a7a31ae2b9df67f48b11ffc9a1700a7c961574ec5fa`.
- `nsis-resources-3.4.1` — `nsis-resources-3.4.1.7z`, upstream pinned checksum `593a9a92ef958321293ac6a2ee61e64bf1bd543142a5bd6b3d310709cc924103`.

These are bundle identifiers, not proof of the exact compiler executable version. `ELECTRON_BUILDER_NSIS_DIR` and `ELECTRON_BUILDER_NSIS_RESOURCES_DIR` may override these inputs. The actual archive bytes and installer are not available in this Linux environment, and the upstream binary download attempt failed. The compiler version and hashes must come from the real Windows build. Do not use a newly fetched current NSIS version as a substitute.

Source: https://github.com/electron-userland/electron-builder/blob/electron-builder%4026.18.0/packages/app-builder-lib/src/toolsets/windows.ts

## Initial licence findings

| Component | Preliminary licence finding | Required follow-up |
|---|---|---|
| NSIS core and standard components | zlib/libpng except separately licensed components | Match exact toolset notice and retain correct attribution/terms where required. |
| bzip2 compression | bzip2 licence | Determine whether embedded; retain applicable notices. |
| LZMA compression | CPL 1.0 with specific linking exception | Match exact stub and source, satisfy obligations for the compression component itself; the exception does not remove its own terms. |
| StdUtils plug-in | LGPL-2.1-or-later with author clarification regarding unmodified copies used via the NSIS plug-in interface | Identify actual binary version and source; supply appropriate licence, notices and corresponding source/relinking material as applicable. |
| Other embedded plug-ins (e.g. UAC, WinShell, NsProcess, Nsisunz) | Not established for the precise distributed versions | Identify actual embedded set, obtain each exact licence and source, and determine redistribution requirements. |
| elevate helper, if present | Not yet established | Compare packaged helper hash and upstream sources; review separate licence. |

Sources:
- https://nsis.sourceforge.io/License
- https://github.com/lordmulder/stdutils
- https://nsis.sourceforge.io/StdUtils_plug-in
- https://github.com/electron-userland/electron-builder-binaries

The upstream NSIS licence includes an exception allowing the LZMA module to be linked without applying CPL to the linked code. StdUtils' upstream author clarifies the status of an installer using the unmodified plug-in via its interface. Neither means the installer can omit the third-party component's own obligations. The application remains GPL-3.0-only; independent redistributed components retain their own licences. The table does not determine complete GPL compatibility of the exact build or certify compliance. Do not claim all plug-ins use the NSIS core licence.

## Collect the actual evidence

On the original Windows build machine, with the accepted v1.0.20 `release` folder retained, run:

```powershell
npm run review:nsis
```

The command verifies the installer against the existing `production-files.json` and both bundled 7-Zip binaries against the same report. It uses the verified 7-Zip to list the installer, not execute it. It searches the default electron-builder cache (or `ELECTRON_BUILDER_CACHE`) for the two locked toolsets, records the cached compiler version using `/VERSION`, hashes relevant files, and copies available notice text into a new `release/evidence/nsis-review-*` directory. It does not install, extract the installer into the host, modify the cache, change the registry or publish anything. A nonzero exit code means evidence collection was incomplete; retain the output folder regardless. The collector never automatically approves compliance.

Upload the generated directory, preferably as a ZIP. Include the full original build log if available (check for personal paths/credentials before sharing); the archive listing may contain the development directory path. If the cache is missing, a native rebuild or an explicitly reviewed toolset path may be needed. Do not substitute unrelated cached versions. The listing is not proof of every nested uninstaller DLL; follow-up inspection of nested executables and exact upstream sources may be required.

## Closure criteria

1. Reconcile the actual compiled installer and uninstaller with the exact toolset source, hashes and embedded plug-ins. Identify all third-party code included in distribution, not all build-only utilities.
2. Match every component to its licence text and corresponding source where required, including any modifications in the bundled toolset. Record copyright, version, provenance and any exceptions.
3. Add complete applicable legal notices and any required source material to release artifacts; verify actual distributed bytes. If changes to packaged legal files are needed, rebuild and retest, rather than altering the accepted installer retroactively.
4. Review GPLv3 corresponding source, Electron/Chromium/Node, bundled 7-Zip and other independent component obligations before approving publication. An evidence report with no collection errors is not legal sign-off.

Stage 6B remains open until the extended Windows tests and this review pass. Stage 6C remains on hold. Upstream dependency remediation and other existing release gates remain unchanged.

### Collector correction from maintainer evidence

The supplied NSIS evidence archive identified both `nsis-3.0.4.1-1mx3n/Bin/makensis.exe` and `nsis-3.0.4.1-1mx3n/makensis.exe` beneath the cached toolset directory. The previous collector attempted to execute `Bin/makensis.exe` directly beneath the outer cache folder and failed with ENOENT. The updated collector selects exactly one inventoried `Bin/makensis.exe` (not the root duplicate), records its relative path and queries `/VERSION` using its actual NSIS root. Ambiguous or missing candidates fail closed. The dedicated Stage 6B workflow collects fresh evidence from the exact tested build; native execution and final licence review are still required.
