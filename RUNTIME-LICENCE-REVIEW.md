# Runtime redistribution review — 10 December 2026

Scope: v1.0.20, run 48452161169, source `3ba8dec60c1244721c2df76d25a59861c14e6faf`, installer SHA-256 `f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d`. This is an engineering compliance review, not legal certification or publication approval.

## Accepted installer-specific evidence

All three uploaded archives passed integrity checks. The production report, checksum, NSIS report, distribution report and safety report agree on the installer identity (162,605,077 bytes). The two copies of the distribution report are identical. All 14 distribution files were independently hashed and matched the production inventory, including 12 verified upstream legal records. The notice now accurately describes removed WinShell, nsis7z, nsisunz and elevate components, the current native payload path, and the original electron-builder MIT terms. Both jobs succeeded; 23 hosted cases passed, two explicitly not run. Four positive installation/recovery scenarios each verified 92 files (368 checks). All ten embedded plug-in instances and seven application DLLs matched the reviewed inputs; zero inspection errors. The maintainer-reported eight manual checks on run 48446612150 remain the functional baseline; no manual test of the new exact binary was reported. Only shipped notice wording and distribution evidence changed in the finalisation candidate.

## Review of the actual runtime notices

The 5,705,935-byte `LICENSES.chromium.html` (SHA-256 `18dafa1588a758ede0cd0026f2878c8d613a88b99f05930816307b4ec340228e`) contains 500 component notice entries. These notices describe the wider Chromium build ecosystem; a name in the credits is not proof of inclusion in the Windows binary. In particular, do not infer GPL/AGPL distribution from cross-references in MPL text, dual-license alternatives or license aggregation. Preserve the entire upstream HTML verbatim. Review scope:

| Entry / group in actual notices | Finding and required follow-up |
| --- | --- |
| ffmpeg | LGPL 2.1 or later; the production inventory includes `ffmpeg.dll` (3,097,600 bytes, SHA-256 `cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385`). Obtain exact patched corresponding source, build configuration, licence and usable replacement instructions; check against official Windows binary. Review codec/patent considerations separately; do not assume open-source copyright licences grant patent permission. |
| WebKit | Mixed notices, including LGPL code; assess exact covered code and corresponding-source/relinking obligations in the Chromium/Electron tree. |
| AXE-CORE, Eigen, Mozilla Windows Cert code, NSPR, symphonia and its listed subcomponents | MPL notices; confirm covered sources and any applicable source availability/modification notice duties against exact build dependencies. |
| hunspell, ISimpleDOM, Mozilla Personal Security Manager | MPL 1.1 or alternative licences; determine applicable option and source provenance, including Chromium modifications. |
| Braille Translation Library, glibc, gtk, libbrlapi, libsecret, libusbx, plasma-wayland-protocols, Speech Dispatcher, v4l-utils | LGPL-related notices, some associated with non-Windows platforms. Determine actual inclusion before concluding an obligation is inapplicable. |
| hunspell dictionaries, hyphenation-patterns | Mixed individual data licences; assess relevant distributed assets, not just the code licence. |
| Android NDK, DirectX-Shader-Compiler, grpc, ScreenAI Library, Node.js | Aggregated notices with multiple licences; inspect component/build inclusion. |
| JSZip, url_parse and other notices mentioning alternative licences | Do not treat a textual reference to GPL as proof that GPL is the applicable option. |

This is a triage of source/relinking risks, not a completed per-component legal assessment of all 500 entries. The project licence is GPLv3; third-party rights are not superseded by it. At publication, source and notices must be accessible alongside the matching installer without extra payment. Maintain the ability to replace/rebuild LGPL components under their terms. Verify scope with qualified legal review if uncertainty persists.

## Exact FFmpeg source provenance

Electron v45.6.1 tag resolves to `5be310e6f2e0fe786f6496fb7cfbf113f99c8139`. Its DEPS pins Chromium 156.0.8078.129 (tag commit `1a2e4e6fe632976b81792a677a258fff32de7c05`) and Node v24.23.0. Chromium DEPS blob `a88ef7adc9994f0dd062fc5f2c8bbe9a3b150bea` pins FFmpeg `9db86ce5b5b454dfc96c435f9f0723012980c37f`. Electron's `patches/config.json` identifies the FFmpeg patch directory; its `.patches` file lists five patches in order. The release.gn file explicitly sets `is_component_ffmpeg = true` for dynamic linkage; all.gn sets `ffmpeg_branding = "Chrome"`. Sources: https://github.com/electron/electron/tree/v45.6.1 ; https://github.com/chromium/chromium/blob/156.0.8078.129/DEPS ; https://chromium.googlesource.com/chromium/third_party/ffmpeg/+/9db86ce5b5b454dfc96c435f9f0723012980c37f ; https://www.ffmpeg.org/legal.html .

Run the separate manual workflow **Stage 6B - Runtime source evidence**. It fetches the two immutable source trees and exact Chromium DEPS, validates pins, checks and applies the Electron patch series in order without executing supplier scripts, creates source archives and records the patched tree ID. It independently downloads the official Windows x64 Electron binary archive, verifies the upstream published checksum and compares its FFmpeg DLL to the accepted production manifest hash. The generated manifest and checksums are evidence only. Source reproduction, full Chromium dependency closure and replacement behavior remain unverified; the workflow does not build Chromium, execute FFmpeg, test DLL replacement or publish anything. The larger Electron source archive is retained to provide the matching patch/build integration, not as proof that all Chromium and Node source obligations are satisfied.

Next: review the collected source and exact licenses, assess MPL/LGPL and data license scope and remaining source availability, then integrate required matching materials into release preparation (Stage 6C). No release approval or relaxation of Stage 6A audit, signing, runtime source or publication gates. No need to rerun the installer safety workflow for this evidence-only checkpoint.
