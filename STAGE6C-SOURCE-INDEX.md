# Draft source index — STL Library Manager v1.0.20

**Dry-run only; not a public distribution approval.** This index is bound to tested commit `ffef92d2a7ce81493b5b8041d3c8fa6f486c34e3` and the unsigned installer SHA-256 `73f2900f47e1b201aa297e54869521f7d74594aada799f313dde3a835b652cd7`. No licence determination is implied by asset preparation. The final release must provide applicable corresponding source from the release location, free of charge; the CI artifact is not permanent source access.

| Asset | Contents / provenance |
|---|---|
| `STL-Library-Manager-1.0.20-Source.zip` | Exact tested Git commit; GPLv3-only. Extract, use Node 24+, `npm ci`, `npm test`, `npm run typecheck`, `npm run dist:win` on Windows. See README and build scripts. |
| `STL-Library-Manager-1.0.20-Third-Party-Materials.zip` | Exact 14 legal/source files in the accepted installer including Electron/Chromium credits, 7-Zip 26.06 source, StdUtils source and notices, NSIS and project notices, and manifest. |
| `electron-v45.6.1-source.tar.gz` | Electron commit `5be310e6f2e0fe786f6496fb7cfbf113f99c8139`; ordered upstream patch series and build scripts. |
| `ffmpeg-electron-v45.6.1-patched-source.tar.gz` | Chromium FFmpeg commit `9db86ce5b5b454dfc96c435f9f0723012980c37f` with all five Electron patches, resulting tree `3e26900e9b80e2bd58d37dc8cd36d5e83c4c8416`. |
| `STL-Library-Manager-1.0.20-Runtime-Build-Materials.zip` | Exact Electron and Chromium DEPS, original release build args, alternate FFmpeg GN configuration, patch order/stat and patched source inventory. Historical source collection used the original DLL; the alternate shares the source tree but changes configuration. |
| `SBOM.cdx.json` | Exact lockfile-based npm graph, not a full binary SBOM. |
| `RELEASE-MANIFEST.json`, `SHA256SUMS.txt` | Distinct tested source and workflow commits, runtime configuration, candidate identity, checksums, inventory and unresolved gates. |

## Runtime build and replacement

The alternate official Electron DLL uses `build/args/ffmpeg.gn` with `is_component_ffmpeg=true`, `ffmpeg_branding="Chromium"`, `proprietary_codecs=false`. See exact [Electron GN build guide](https://github.com/electron/electron/blob/5be310e6f2e0fe786f6496fb7cfbf113f99c8139/docs/development/build-instructions-gn.md), its DEPS and patch tooling. The upstream alternate binary and its hash are recorded in the production inventory. Recipients must be permitted to rebuild/replace the DLL with a compatible modified version; use a disposable copy, close the app, retain the original DLL, and use the same architecture/interface. No claim of an independent modified-source build, complete build closure or legally sufficient relinking materials. A modified DLL will not match the official build's production verification checksum; that is a packaging verification gate, not a prohibition on recipient modification.

## Additional covered source — unresolved, not represented as supplied

- Chromium 156.0.8078.129: [exact commit](https://github.com/chromium/chromium/tree/1a2e4e6fe632976b81792a677a258fff32de7c05), including Blink/WebKit, modified Hunspell and vendored Rust components. Apply relevant Electron patches. Determine actual Windows covered source and required build/relinking materials; this index is not a substitute.
- Eigen: [exact upstream revision](https://chromium.googlesource.com/external/gitlab.com/libeigen/eigen.git/+/04bfe22876d3bab4260f39491cce7a8df17daa40); include Chromium wrapper and applicable changes. Hunspell dictionaries: [exact revision](https://chromium.googlesource.com/chromium/deps/hunspell_dictionaries.git/+/cee14e319bb7603a1157bb4d1e216be64ee82b77); review actual distributed locales and terms.
- Node v24.23.0: [upstream tag](https://github.com/nodejs/node/tree/v24.23.0), with Electron patches and pinned build dependencies as applicable.
- NSPR: [Chromium modified source](https://github.com/chromium/chromium/tree/1a2e4e6fe632976b81792a677a258fff32de7c05/base/third_party/nspr), upstream 4.38.2 revision `488a7a069c8d7405696fd8171ec8fc369834158b`, MPL 2.0; use the modified Chromium copy.
- Review other actual notice entries, hyphenation data, LGPL static linkage and all remaining corresponding-source obligations before publication. This dry run intentionally does not claim complete Chromium source coverage or patent clearance.
