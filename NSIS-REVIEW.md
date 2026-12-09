# Stage 6B — NSIS redistribution evidence review

Status: **Open — modern NSIS 3.12 hosted acceptance passed; exact plug-in redistribution obligations outstanding.** See the latest section below for current instructions; earlier sections are historical.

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

## 2026-12-09 — Interrupted upgrade accepted; modern toolset migration candidate

This section supersedes the earlier legacy-toolset operating instructions above; the preceding sections are historical evidence, not the current toolset configuration.

Reviewed run 48383270717, source `d93de0fa1335abb4ab2dfe7c6779b2554445b3d4`: both hosted jobs succeeded. The uploaded production manifest, installer safety report, NSIS report and SHA256SUMS identify the same 125,191,115-byte installer (`c0c8ec881d704b7272e02632275b37819d0ec91c88cc94249d9bfb5c320f169b`). 21 hosted cases passed, none failed, two were not run (historical upgrade and standard-user token). All three required interrupted-upgrade cases passed, plus fresh interruption. Seven legal records were verified. The legacy compiler reported v3.04; the exact core COPYING matched. All seven outer and six inner embedded DLL instances matched a single cached x86 Unicode candidate; the elevate helper also matched. No collector errors. These results establish the tested candidate's provenance and safety scenarios, not licence approval or patched-toolset acceptance.

The new candidate pins `build.toolsets.nsis` to `1.2.1`, the modern unified NSIS 3.12 bundle explicitly supported by locked electron-builder/app-builder-lib 26.18.0. No npm dependency changes or custom toolset URLs. NSIS 3.12 is outside the affected range of CVE-2025-43715 (before 3.11); it also addresses CVE-2026-42171 (before 3.12). The modern installer must still be built and inspected before marking the security migration accepted.

- Upstream archive `nsis-bundle-3.12.tar.gz`, SHA-256 `56997fdefe25e7928a1a68b4583d08b240b66cf660234053b20131a74cc082f4`, as pinned by the exact locked builder. Cache path `<electron-builder cache>/nsis@1.2.1/`; the archive and exactly one extracted `nsis-bundle-3.12-<suffix>` directory must be present. The build resolves the pinned archive with the locked builder's downloader, checks the actual `windows/Bin/makensis.exe` compiler version, rejects overrides, and verifies the archive hash. The native compiler invocation replaces the original batch wrapper for the reasons recorded below. Cached content is not independently re-extracted; a trusted build environment/fresh hosted cache is required. Ambiguous cache paths are refused, not deleted.
- NSIS source tag `v312` COPYING, Git blob `2eb41cc7dae4348be02a1b26b5b308b46f1f94d2`, 15,488 bytes, SHA-256 `6cc665347be5c84b76bf0fd6f85fbb0c33261e89b3408aa3e3e55dbe95e12d89`, obtained from the exact upstream file bytes. The unified bundle's build script copies this to its root `LICENSE`. `afterPack` checks that pinned hash/size and copies the unchanged file to `resources/legal/nsis/NSIS-3.12-COPYING.txt` before generating the payload allowlist. The release verifier checks the same hash and size. The old notice is retained in the source archive as historical evidence, not shipped as the current notice. Its exact former installed path remains allowed for safe upgrades; no wildcard or new deletion permissions outside the known payload are introduced.
- The collector now inspects the modern Windows bundle (not the obsolete legacy cache), queries the actual `windows/Bin/makensis.exe` rather than the root launcher stub, records archive hash, compiler, root metadata, Windows file hashes, core notice and embedded outer/nested plug-ins, and matches any shipped elevate helper to the new cache. Its report stays `requires-manual-licence-review`; collection is advisory in the hosted workflow, so inspect `errors` separately even if the workflow is green.

Modern component source inputs identified in the tagged upstream build scripts: StdUtils 1.14 (2018-10-27 archive); UAC.zip; WinShell.zip; nsis7z 19.00; elevate 1.3.0 built from source with upstream build adjustments. The modern tag has checksum pins for these archives. It does **not** establish that all their implementation licence and source obligations are met. In particular, the WinShell redistribution terms remain unresolved, and the 7-Zip 26.06 source shipped with the application does not cover the nsis7z 19.00 plug-in. Obtain the exact component sources, copyright and licence texts and any required corresponding source/build/relinking material or replace components with reviewed alternatives. Recheck actual embedded plug-in set and hashes from new evidence before deciding which exact components are distributed; do not assume the old set is identical. Do not publish or approve Stage 6C yet.

Tagged upstream references:
- https://github.com/electron-userland/electron-builder/blob/electron-builder%4026.18.0/packages/app-builder-lib/src/toolsets/windows.ts
- https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/CHANGELOG.md
- https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/assets/nsis-windows.sh
- https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/assets/nsis-combine.sh
- https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/assets/nsis-elevate.sh
- https://github.com/NSIS-Dev/nsis/blob/v312/COPYING
- https://security-tracker.debian.org/tracker/CVE-2025-43715
- https://security-tracker.debian.org/tracker/CVE-2026-42171


## v1.0.20 — Native NSIS compiler invocation correction (9 December 2026)

The hosted build of commit `6585d45c91fa15558ef8f53a1e65c460b8158f9d` passed 763/763 tests, typecheck, Electron and 7-Zip preparation, verified NSIS 3.12 archive download and payload allowlist generation, then failed at intermediate uninstaller compilation with `makensis.cmd` exit 1: `Error: unterminated string parsing line at <command line>:42`. No completed installer, production evidence or native safety results were produced by that run.

Upstream [electron-builder PR #10676](https://github.com/electron-userland/electron-builder/pull/10676), merged 5 December 2026, documents the exact interaction with security-patched cross-spawn >=7.1.0. The locked version here is 7.1.2. Batch-file argument quoting corrupts the quoted NSIS `-X` arguments. The upstream solution is to launch the native compiler directly with NSISDIR set to the Windows data root. NSIS toolset 1.2.1 uses the real compiler in `windows/Bin/makensis.exe`; `windows/makensis.exe` is a launcher stub, not a duplicate compiler. The newer alpha branch includes the fix; no alpha migration or dependency downgrade is authorised here.

The build-only wrapper `scripts/build-win.mjs` uses the existing locked electron-builder API and temporarily replaces only its CommonJS `getMakeNsisPath` resolver with a version- and toolset-checked direct executable path. It restores the original on exit (including failure) and refuses an installer build that does not call the reviewed resolver. It does not modify installed dependency files, bypass compiler checks, change plug-in/elevation helper resolution, or enable publication. Both `dist:win` and `pack:win` use it. The pinned archive and core licence checks remain in force. A disposable Windows preflight compiles a tiny executable with a quoted `-XOutFile` path containing spaces before the full installer build; it never executes or distributes that executable. The collector now records the real Bin compiler. Remove this temporary compatibility wrapper when migrating to a reviewed stable builder containing the upstream fix; do not blindly broaden its version pin.

Local Linux validation: 768/768 regression tests passed (five added); focused Stage 6 tests 38/38; production TypeScript check passed using available TypeScript 5.8.3 and Node types. The actual Windows compiler, smoke compilation, complete production package and native acceptance remain untested in this environment. No change to application runtime, dependency lockfile, installer safety hooks, guest harness, signing or release workflow. Re-run the existing dedicated hosted workflow; require the native quoted-argument preflight, production verification, modern NSIS inspection and safety scenarios to succeed. The modern component licence review remains outstanding, Stage 6B open, Stage 6C on hold.

## 2026-12-09 — Patched toolset hosted acceptance and exact upstream legal evidence

Run `48392609723`, source `0e1ecdf89ea6b5b4a3963e95856880f6905a2b4c`, installer size 125,158,864 bytes, SHA-256 `ee953bc176198878047acb295fd1fadeb4131261199174db1889c5f574bff89f`. Both jobs succeeded. The production report, safety report and modern NSIS review identify the same binary; 21/21 executed native cases passed and two were explicitly not run (historical upgrade and non-admin token). The exact archive SHA-256 matches the pin, compiler `windows/Bin/makensis.exe` reports `v3.12`, and all 13 embedded DLL instances plus packaged elevate match their cache entries. Seven packaged legal files were verified. The collector recorded zero errors; this is not legal approval. The extracted cache identity limitation remains. Outer listing identifies Deflate compression. The four community DLLs are byte-identical to the earlier legacy-toolset evidence; the core DLLs and elevate helper changed. `legal/nsis/accepted-3.12-components.json` records exact accepted component sizes/hashes bound to this specific installer and run; it is not a licence allowlist.

The exact upstream build recipe for `nsis@1.2.1` pins the following downloads, all SHA-256 pinned in the evidence collector, not guessed from current downloads:

- [Windows base and community input recipe](https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/assets/nsis-windows.sh): NSIS 3.12, StdUtils 1.14 (2018-10-27), UAC.zip, WinShell.zip, Nsis7z_19.00.7z.
- [Elevate source build recipe](https://github.com/electron-userland/electron-builder-binaries/blob/nsis%401.2.1/packages/nsis/assets/nsis-elevate.sh): elevate 1.3.0, rebuilt with MinGW, an include-path modification and a CRT stub. Original upstream source/archive inspection alone is not reproducible proof of the shipped binary.
- [StdUtils author documentation](https://muldersoft.com/docs/stdutils_readme.html), [UAC wiki](https://nsis.sourceforge.io/UAC_plug-in), [WinShell wiki](https://nsis.sourceforge.io/WinShell_plug-in), [Nsis7z wiki](https://nsis.sourceforge.io/Nsis7z_plug-in), [elevate upstream](https://code.kliu.org/misc/elevate/).

WinShell's public listing describes it as freeware; explicit redistribution rights remain unresolved. The wiki documents a System plug-in alternative, but a replacement needs separate implementation review, exact shortcut behaviour and new installer acceptance. Nsis7z 19.00 is a separate embedded component from the packaged 7-Zip 26.06 tool, and corresponding source/licence evidence for the older embedded version must be collected or the component replaced. StdUtils requires exact LGPL terms/clarification and corresponding source/replacement obligations review. UAC's public listing declares zlib; obtain the exact notice/source material from the pinned archive. Elevate requires applicable BSD copyright/terms including review of rebuilt source inputs. The already included core notice is retained; this step does not resolve any conditional CPL or other obligations beyond previously verified evidence.

Next: manually dispatch **Stage 6B - NSIS upstream legal evidence** on the default branch. It prepares the existing verified 7-Zip inspection tool, downloads only six upstream archives with original recipe SHA-256 pins, lists exact members, streams selected notice/source-header material and binary candidates without executing any component or extracting files by archive-provided paths, and compares component hashes against the accepted candidate. It records mismatches and download errors, and uploads evidence even on failure. Return `stage6b-nsis-upstream-legal-1.zip` (or the run attempt suffix), and the failed step log if no artifact is available. No installer build or publication occurs in this workflow. The exact source archives may not include complete corresponding source; further source retrieval or replacement remains possible. The collector never certifies compliance. After reviewing results, implement actual notice/source packaging and/or necessary replacement; rebuild and repeat final hosted/manual acceptance only once the required changes are ready. Do not publish the test installer. Stage 6C remains on hold.
