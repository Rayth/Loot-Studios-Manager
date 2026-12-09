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

## 2026-12-09 — Hosted evidence reconciliation and outstanding obligations

Evidence reviewed: GitHub Actions run 48378202582, source `48d23035fbff166a1c65022b5f3f8dd262094e95`, candidate SHA-256 `a74f22b73e69b284eacb80d650082cb3f45370be966d49b79a51fcb16066f695`. The uploaded `stage6b-build-evidence-1(1).zip` and `stage6b-installer-safety-1(1).zip` agree on the installer hash. Compiler output: `v3.04`. Outer listing: `NSIS-3 Unicode`, Deflate; zlib is the identified NSIS archive compression method, not evidence of the separate 7-Zip plug-in's compression library version. Six Electron/Chromium/7-Zip legal checks passed; 18 native safety cases passed, three were not run. The maintainer subsequently reported historical upgrades from v1.0.18/v1.0.19 and installation on another Windows PC using a non-administrator account. These are manual acceptance results, not additional hosted-test results.

The exact `COPYING` file from `nsis-3.0.4.1-1mx3n/COPYING`, 15,488 bytes, SHA-256 `3c8de989f6504d52f5f8dfafedb6668cd47201f5d01f1319570727c091425dd6`, is retained at `legal/nsis/NSIS-3.04-COPYING.txt` without changes or newline normalization. It includes copyright and licence notices for the NSIS core and its separately licensed compression modules. The installer now copies it to `resources/legal/nsis/NSIS-3.04-COPYING.txt`. The verifier requires the pinned hash and an exact shipped copy and appends the seventh third-party notice record. The collector checks the notice against the cached compiler notice. This is only one component's compliance material, not approval of the entire installer.

| Outer installer component | Candidate cache SHA-256 (x86 Unicode) | Licence/provenance conclusion |
|---|---|---|
| System.dll | `3eb38ae99653a7dbc724132ee240f6e5c4af4bfe7c01d31d23faf373f9f2eaca` | Standard NSIS licence generally applies; core notice retained; binary match pending. |
| nsDialogs.dll | `1e40211af65923c2f4fd02ce021458a7745d28e2f383835e3015e96575632172` | Standard NSIS licence generally applies; binary match pending. |
| nsExec.dll | `5d9ceb1ce5f35aea5f9e5a0c0edeeec04dfefe0c77890c80c70e98209b58b962` | Standard NSIS licence generally applies; binary match pending. |
| UAC.dll | `2f7f8fc05dc4fd0d5cda501b47e4433357e887bbfed7292c028d99c73b52dc08` | Upstream 0.2.4c distribution declares zlib; exact binary version and notice still need confirmation. |
| StdUtils.dll | `b72e9013a6204e9f01076dc38dabbf30870d44dfc66962adbf73619d4331601e` | LGPL-2.1-or-later and author's unmodified plug-in clarification. Exact release, corresponding source, additional bundled code licences and applicable replacement/relinking obligations unresolved. |
| nsis7z.dll | `b393f05e8ff919ef071181050e1873c9a776e1a0ae8329aefff7007d0cadf592` | Upstream plug-in historically uses LGPL 7-Zip code. Exact source and licence, any modifications and applicable source/relinking obligations unresolved. The separately bundled 7-Zip 26.06 source does not establish compliance for this DLL. |
| WinShell.dll | `9be85b986ea66a6997dde658abe82b3147ed2a1a3dcb784bb5176f41d22815a6` | NSIS wiki labels it freeware; no explicit implementation redistribution/source terms in legacy cache. The plug-in API licence alone does not prove all implementation code is covered. Obtain documented permission/source or replace the component. |
| resources/elevate.exe | `9b1fbf0c11c520ae714af8aa9af12cfd48503eedecd7398d8992ee94d1b4dc37` | Exact size/hash match between installed payload and cached helper. Modern toolset changelog identifies BSD-2-Clause elevate licence; must match actual legacy binary to the applicable notice/source or remove/replace if unused. |

The first three DLLs are in the compiler bundle; the four external DLLs are in the resources bundle, which contained no captured copyright or licence files. The table records cache candidates, not a demonstrated match to extracted embedded DLLs. The new collector performs selective non-executing extraction of the listed DLLs and the nested uninstaller with the already verified 7-Zip binary, hashes them, checks exact Unicode cache matches, lists the nested uninstaller and attempts the same inspection. It rejects ambiguous or unexpected paths, cleans up its own temporary extraction directory, retains only hashes/listings, and records any unsupported extraction as an error. It cannot establish licence terms or source equivalence solely from binary hashes. The Windows extraction path is not verified in Linux. No binaries/source archives were invented or substituted. The installer safety workflow's evidence collection remains advisory to allow diagnostic artifacts; licence acceptance remains mandatory for release.

Sources reviewed 2026-12-09:
- NSIS core licence: https://nsis.sourceforge.io/License ; historical source distribution: https://sourceforge.net/projects/nsis/files/NSIS%203/3.04/nsis-3.04-src.tar.bz2/download .
- UAC: https://nsis.sourceforge.io/UAC_plug-in ; StdUtils: https://github.com/lordmulder/stdutils and https://nsis.sourceforge.io/StdUtils_plug-in ; nsis7z: https://nsis.sourceforge.io/Nsis7z_plug-in ; WinShell: https://nsis.sourceforge.io/WinShell_plug-in .
- Electron-builder-binaries changelog: https://github.com/electron-userland/electron-builder-binaries/blob/master/packages/nsis/CHANGELOG.md . Bundle 2.0.4 ships NSIS 3.13 and expanded plug-in/helper licence material. Earlier toolsets omitted many plug-in licences. Its newer provenance is promising but cannot retroactively establish legacy component permissions. Locked builder 26.18.0 supports unified 1.2.1 (NSIS 3.12), not the 2.0.4 option; newer builder/toolset compatibility and exact source obligations must be evaluated before migration. A known Windows batch-wrapper quoting issue was fixed in newer builder releases: https://github.com/electron-userland/electron-builder/releases . Do not silently change the locked packaging toolchain.

### Additional installer security release blocker

The evidence proves NSIS 3.04, not a current compiler. NVD CVE-2025-43715 (https://nvd.nist.gov/vuln/detail/CVE-2025-43715) affects NSIS before 3.11 under particular elevated installation conditions. Per-user/no-elevation policy reduces exposure to the described SYSTEM installation scenario, but does not constitute proof that the distributed installer is safe or that its legacy NSIS stub was patched. No exploit test is requested or performed. Before public distribution, select a supported patched toolset and resolve the component provenance/legal requirements (prefer one with exact notices and source), inspect the new candidate, re-run the full hosted and relevant desktop acceptance, and keep the dependency audit gate. Do not publish the legacy candidate simply because native tests passed. This remains an explicit Stage 6B release blocker independent of the npm dependency audit and signing. Stage 6C remains on hold.
