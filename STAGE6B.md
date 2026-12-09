# Stage 6B — Installer safety and legal compliance (v1.0.20)

Status: implementation candidate; native verification and complete licence review outstanding. The maintainer accepted the v1.0.19 production/test typecheck split. Stage 6A's development dependency audit is still a mandatory release gate. No change to that policy.

## Installer policy

- Keep the assisted NSIS installer, GPLv3 licence page, existing app ID and application data directory. Disable elevation and force current-user mode. Only the standard `%LOCALAPPDATA%\Programs\STL Library Manager` location is supported. Other locations, existing machine-wide registrations, contradictory uninstall registrations, and redirected paths are refused, not migrated. A command-line `/D=` override to a different path is refused. A fresh target must be empty. Never put a model library inside the installation directory.
- `afterPack` generates an NSIS allowlist from the actual unpacked package. The list includes only exact file paths, their parents, the generated uninstaller and explicitly named NSIS helper/marker files. It rejects ambiguous names, links and model files. The generated include is build-only, ignored by Git and regenerated every build. The release verifier compares it against the final unpacked payload. New uninstallers validate the tree before removing only named files and empty directories; no recursive directory removal in our hooks. An unexpected file or directory causes refusal. Both installer and uninstaller reject `--delete-app-data` to prevent the upstream opt-in profile deletion path.
- Locked electron-builder 26.18.0 templates were reviewed (installer.nsi, assistedInstaller.nsh, multiUserUi.nsh, installSection.nsh, uninstaller.nsh and include/installUtil.nsh). The supported customInit, customInstallMode, customUnInit, customUnInstall, customRemoveFiles and customUnInstallCheck hooks are used. The upstream template can run SetOutPath before the hooks; it may create an empty directory at an invalid requested destination before refusal. Older uninstallers still have their original recursive-removal behaviour; the new installer preflights the registered tree before invoking them. Refusal is not a migration mechanism. An invalid path is not automatically repaired; back up and arrange a reviewed migration. Do not run an old uninstaller from an unsafe custom location.
- These checks reduce accidental data-loss risk. They are not a guarantee against concurrent tampering between validation and removal, hostile processes with write access, or maliciously modified registry and installed program files. Native compile and runtime tests are mandatory, especially for actual Windows reparse points and the old-uninstaller path. Do not release until these pass.

## Windows acceptance

Build on the normal development machine using `npm test`, `npm run typecheck`, `npm run dist:win`. Expect 739 passing tests and zero production TypeScript diagnostics. Build must generate `assets/stage6b-payload.generated.nsh`, `release/evidence/production-files.json` (including `thirdPartyNotices`) and `SHA256SUMS.txt`. If NSIS compilation or verification fails, retain the complete output. Do not bypass the verifier or edit the generated allowlist.

Test ordinary upgrades only if the current installation is the standard per-user installation and the actual library is stored separately. Check existing settings, supplier authentication and library catalogue. For all destructive/negative testing, use a disposable Windows VM or separate isolated test environment with no real library, account or credentials. Snapshot it first. Do not change registry entries, create junctions, or run old uninstallers against your real model library. A refusal should be nonzero (our guards return 2); verify file hashes and profile contents, not just UI messages.

| Case | Required result |
|---|---|
| Fresh standard-user install | Installs without elevation, GPLv3 page visible, bundled 7-Zip works |
| Upgrade from accepted v1.0.18 with normal path | Installs and preserves profile/settings/library; no duplicate install |
| `/S` normal install and upgrade | Same safe result without UI |
| `/D=` to a sacrificial directory with a sentinel | Refused; sentinel and existing install unchanged |
| Old custom registry path (VM only) | Refused; no old uninstaller invoked; sentinel unchanged |
| `/allusers` or prior machine-wide registration | Refused; no elevation or machine-wide installation |
| Junction in standard install path or payload subdirectory | Refused; target sentinel unchanged |
| Unexpected nested file or unknown directory in install folder | Upgrade and uninstall refused; file unchanged |
| Standard uninstall | Removes installed payload/shortcuts/registration; library and profile remain |
| `--delete-app-data` on installer/uninstaller | Refused; profile and library sentinels retained |
| Reinstall after standard uninstall | Existing settings and authentication restored |

## Legal evidence

The verifier checks `LICENSE.electron.txt` and `LICENSES.chromium.html` against the installed Electron distribution (`node_modules/electron/dist/LICENSE` and `LICENSES.chromium.html`). The latter contains the upstream component notices. It also checks all four prepared upstream 7-Zip legal/source files against those copied into the package, in addition to the existing pinned source archive and binary manifest checks. The report records six exact hashes; npm lockfile inventory is separate from distributed runtime inventory.

Review remaining NSIS obligations against the **actual** toolset and embedded stub/plug-ins. Do not infer the complete set from npm licence metadata or a current NSIS web page. Keep the full Windows build output identifying the NSIS compiler and resources archives, and inspect the exact cached compiler/resources under the electron-builder cache (usually `%LOCALAPPDATA%\electron-builder\Cache`, or the configured `ELECTRON_BUILDER_CACHE`). Record actual versions, licence files, copyright notices and source URLs, including third-party plug-ins and any elevate helper. Compare installer contents to these inputs. The current locked toolset's exact artefacts could not be inspected here. Upstream references: https://nsis.sourceforge.io/License ; https://github.com/electron-userland/electron-builder-binaries ; https://www.electron.build/v26/docs/nsis/ . Review the applicable zlib/libpng, bzip2, CPL/LZMA exception and plug-in-specific terms; supply complete applicable notices/source material as required before publication. Do not treat this checklist as legal certification.

Review exact Electron/Chromium/Node component obligations, 7-Zip LGPL and other notices, and GPLv3 corresponding source for the release commit. Retain third-party rights separately and do not apply the application's GPL restrictions to independent components. Public release remains blocked by dependency audit, native installer checks, complete licence review, live workflow/signing and other existing release gates.

Verification: 739/739 runtime tests passed (735 retained + four added), Linux Node 22.16.0 experimental type stripping, concurrency 4. Production tsc 5.8.3 with available Node types passed. Native Windows NSIS compile and execution, exact installer component licensing, and live GitHub Actions are not verified.
