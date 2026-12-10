# Third-party notices and dependency inventory

STL Library Manager v1.0.20 — Ryan Morrison. The project licence does not replace any third-party licence. This inventory records declared lockfile metadata, not verified complete licence texts. The Stage 6B verifier requires byte-for-byte matches to the Electron distribution notices and the prepared upstream 7-Zip licence/source files; the verified hashes appear in production-files.json. The current installer component inventory below is based on hosted binary inspection; the source and notice delivery requirements apply to every public release. Build-time dependency declarations are not a binary inventory or a legal certification.

## Distributed runtime and external tools

- Electron (MIT), Chromium and Node.js (their respective upstream licences and component notices). Preserve the runtime distribution notices, including LICENSE.electron.txt and LICENSES.chromium.html where supplied. Verify exact filenames, contents and any additional required notices in the unpacked Windows artifact. Electron source: https://github.com/electron/electron ; Chromium: https://www.chromium.org/ ; Node.js: https://github.com/nodejs/node .
- NSIS installer tooling and included runtime components: retain applicable upstream notices and verify redistribution terms in the generated installer. https://nsis.sourceforge.io/License
- 7-Zip 26.06 is bundled by the Windows build as separate unmodified x64 `7z.exe` and `7z.dll` processes/components, copyright Igor Pavlov (1999–2026). It is subject to GNU LGPL 2.1-or-later, applicable BSD licences and the unRAR restriction (not for developing RAR compression). The project licence does not restrict third-party rights. Build preparation verifies the official binary archive and matching source archive hashes; the installer includes the upstream binary `License.txt`, source notice `Source-License.txt`, `copying.txt` and `7z2606-src.7z` under `resources/legal/7zip`. Upstream: https://www.7-zip.org/ ; source and releases: https://github.com/ip7z/7zip/releases/tag/26.06 . The release must provide equivalent access to the corresponding source and notices alongside the installer. The separate tools retain their upstream licence terms; nothing in the application licence restricts recipients from modifying or replacing these components under their licences.
- Loot Studios names, catalogue information and assets remain the property of their respective owners. The maintainer confirms permission to create the application; this project licence does not license supplier assets or grant model ownership. No supplier printable models are intended to be included in the installer.

## Locked development/build dependency declarations

Electron is a development dependency in npm metadata but is distributed as the packaged runtime. All other entries require assessment according to actual artifact inclusion; do not infer that a build-time licence declaration satisfies redistribution obligations. Entries without a declaration require separate review.

| Lockfile path | Version | Declared licence |
|---|---|---|
| `node_modules/@electron-internal/extract-zip` | 1.0.11 | MIT |
| `node_modules/@electron/asar` | 3.4.1 | MIT |
| `node_modules/@electron/asar/node_modules/balanced-match` | 1.0.2 | MIT |
| `node_modules/@electron/asar/node_modules/brace-expansion` | 1.1.22 | MIT |
| `node_modules/@electron/asar/node_modules/minimatch` | 3.1.5 | ISC |
| `node_modules/@electron/fuses` | 1.8.0 | MIT |
| `node_modules/@electron/fuses/node_modules/fs-extra` | 9.1.0 | MIT |
| `node_modules/@electron/get` | 5.1.0 | MIT |
| `node_modules/@electron/notarize` | 2.5.0 | MIT |
| `node_modules/@electron/notarize/node_modules/fs-extra` | 9.1.0 | MIT |
| `node_modules/@electron/osx-sign` | 1.3.3 | BSD-2-Clause |
| `node_modules/@electron/osx-sign/node_modules/isbinaryfile` | 4.0.10 | MIT |
| `node_modules/@electron/rebuild` | 4.2.1 | MIT |
| `node_modules/@electron/universal` | 2.0.3 | MIT |
| `node_modules/@electron/universal/node_modules/balanced-match` | 1.0.2 | MIT |
| `node_modules/@electron/universal/node_modules/brace-expansion` | 2.1.8 | MIT |
| `node_modules/@electron/universal/node_modules/fs-extra` | 11.4.1 | MIT |
| `node_modules/@electron/universal/node_modules/minimatch` | 9.0.9 | ISC |
| `node_modules/@electron/windows-sign` | 1.2.2 | BSD-2-Clause |
| `node_modules/@electron/windows-sign/node_modules/fs-extra` | 11.4.1 | MIT |
| `node_modules/@isaacs/fs-minipass` | 4.0.1 | ISC |
| `node_modules/@malept/cross-spawn-promise` | 2.0.0 | Apache-2.0 |
| `node_modules/@malept/flatpak-bundler` | 0.4.0 | MIT |
| `node_modules/@malept/flatpak-bundler/node_modules/fs-extra` | 9.1.0 | MIT |
| `node_modules/@noble/hashes` | 1.8.2 | MIT |
| `node_modules/@peculiar/asn1-schema` | 2.11.1 | MIT |
| `node_modules/@peculiar/json-schema` | 1.1.12 | MIT |
| `node_modules/@peculiar/utils` | 2.0.3 | MIT |
| `node_modules/@peculiar/webcrypto` | 1.7.2 | MIT |
| `node_modules/@sindresorhus/is` | 4.6.0 | MIT |
| `node_modules/@szmarczak/http-timer` | 4.0.6 | MIT |
| `node_modules/@types/cacheable-request` | 6.0.3 | MIT |
| `node_modules/@types/debug` | 4.1.13 | MIT |
| `node_modules/@types/fs-extra` | 9.0.13 | MIT |
| `node_modules/@types/http-cache-semantics` | 4.2.0 | MIT |
| `node_modules/@types/keyv` | 3.1.4 | MIT |
| `node_modules/@types/ms` | 2.1.0 | MIT |
| `node_modules/@types/node` | 24.19.4 | MIT |
| `node_modules/@types/responselike` | 1.0.3 | MIT |
| `node_modules/@xmldom/xmldom` | 0.8.15 | MIT |
| `node_modules/abbrev` | 4.0.0 | ISC |
| `node_modules/agent-base` | 7.1.4 | MIT |
| `node_modules/ajv` | 8.20.0 | MIT |
| `node_modules/ansi-regex` | 5.0.1 | MIT |
| `node_modules/ansi-styles` | 4.3.0 | MIT |
| `node_modules/app-builder-lib` | 26.18.0 | MIT |
| `node_modules/app-builder-lib/node_modules/@electron/get` | 3.1.0 | MIT |
| `node_modules/app-builder-lib/node_modules/@electron/get/node_modules/fs-extra` | 8.1.0 | MIT |
| `node_modules/app-builder-lib/node_modules/@electron/get/node_modules/semver` | 6.3.2 | ISC |
| `node_modules/app-builder-lib/node_modules/ci-info` | 4.3.1 | MIT |
| `node_modules/app-builder-lib/node_modules/env-paths` | 2.2.1 | MIT |
| `node_modules/app-builder-lib/node_modules/jsonfile` | 4.0.0 | MIT |
| `node_modules/app-builder-lib/node_modules/semver` | 7.7.4 | ISC |
| `node_modules/app-builder-lib/node_modules/universalify` | 0.1.2 | MIT |
| `node_modules/argparse` | 2.0.1 | Python-2.0 |
| `node_modules/asn1js` | 3.1.0 | BSD-3-Clause |
| `node_modules/async` | 3.2.6 | MIT |
| `node_modules/async-exit-hook` | 2.0.1 | MIT |
| `node_modules/asynckit` | 0.4.0 | MIT |
| `node_modules/at-least-node` | 1.0.0 | ISC |
| `node_modules/aws4` | 1.13.2 | MIT |
| `node_modules/balanced-match` | 4.0.4 | MIT |
| `node_modules/base64-js` | 1.5.1 | MIT |
| `node_modules/bluebird` | 3.7.2 | MIT |
| `node_modules/boolean` | 3.2.0 | MIT |
| `node_modules/brace-expansion` | 5.1.4 | MIT |
| `node_modules/buffer-from` | 1.1.2 | MIT |
| `node_modules/builder-util` | 26.16.0 | MIT |
| `node_modules/builder-util-runtime` | 9.7.0 | MIT |
| `node_modules/bytestreamjs` | 2.0.1 | BSD-3-Clause |
| `node_modules/cacheable-lookup` | 5.0.4 | MIT |
| `node_modules/cacheable-request` | 7.0.4 | MIT |
| `node_modules/call-bind-apply-helpers` | 1.0.2 | MIT |
| `node_modules/chalk` | 4.1.2 | MIT |
| `node_modules/chownr` | 3.0.0 | BlueOak-1.0.0 |
| `node_modules/chromium-pickle-js` | 0.2.0 | MIT |
| `node_modules/ci-info` | 4.5.0 | MIT |
| `node_modules/cliui` | 8.0.1 | ISC |
| `node_modules/clone-response` | 1.0.3 | MIT |
| `node_modules/color-convert` | 2.0.1 | MIT |
| `node_modules/color-name` | 1.1.4 | MIT |
| `node_modules/combined-stream` | 1.0.8 | MIT |
| `node_modules/commander` | 5.1.0 | MIT |
| `node_modules/compare-version` | 0.1.2 | MIT |
| `node_modules/concat-map` | 0.0.1 | MIT |
| `node_modules/core-util-is` | 1.0.3 | MIT |
| `node_modules/cross-dirname` | 0.1.0 | MIT |
| `node_modules/cross-spawn` | 7.1.2 | MIT |
| `node_modules/cross-spawn/node_modules/isexe` | 2.0.0 | ISC |
| `node_modules/cross-spawn/node_modules/which` | 2.0.2 | ISC |
| `node_modules/debug` | 4.4.3 | MIT |
| `node_modules/decompress-response` | 6.0.0 | MIT |
| `node_modules/decompress-response/node_modules/mimic-response` | 3.1.0 | MIT |
| `node_modules/defer-to-connect` | 2.0.1 | MIT |
| `node_modules/define-data-property` | 1.1.4 | MIT |
| `node_modules/define-properties` | 1.2.1 | MIT |
| `node_modules/delayed-stream` | 1.0.0 | MIT |
| `node_modules/detect-node` | 2.1.0 | MIT |
| `node_modules/dir-compare` | 4.2.0 | MIT |
| `node_modules/dir-compare/node_modules/balanced-match` | 1.0.2 | MIT |
| `node_modules/dir-compare/node_modules/brace-expansion` | 1.1.22 | MIT |
| `node_modules/dir-compare/node_modules/minimatch` | 3.1.5 | ISC |
| `node_modules/dmg-builder` | 26.18.0 | MIT |
| `node_modules/dotenv` | 16.6.1 | BSD-2-Clause |
| `node_modules/dotenv-expand` | 11.0.7 | BSD-2-Clause |
| `node_modules/dunder-proto` | 1.0.1 | MIT |
| `node_modules/duplexer2` | 0.1.4 | BSD-3-Clause |
| `node_modules/ejs` | 3.1.10 | Apache-2.0 |
| `node_modules/electron` | 45.6.1 | MIT |
| `node_modules/electron-builder` | 26.18.0 | MIT |
| `node_modules/electron-builder-squirrel-windows` | 26.18.0 | MIT |
| `node_modules/electron-publish` | 26.18.0 | MIT |
| `node_modules/electron-winstaller` | 5.4.0 | MIT |
| `node_modules/electron-winstaller/node_modules/fs-extra` | 7.0.1 | MIT |
| `node_modules/electron-winstaller/node_modules/jsonfile` | 4.0.0 | MIT |
| `node_modules/electron-winstaller/node_modules/universalify` | 0.1.2 | MIT |
| `node_modules/emoji-regex` | 8.0.0 | MIT |
| `node_modules/end-of-stream` | 1.4.5 | MIT |
| `node_modules/env-paths` | 3.0.0 | MIT |
| `node_modules/err-code` | 2.0.3 | MIT |
| `node_modules/es-define-property` | 1.0.1 | MIT |
| `node_modules/es-errors` | 1.3.0 | MIT |
| `node_modules/es-object-atoms` | 1.1.2 | MIT |
| `node_modules/es-set-tostringtag` | 2.1.0 | MIT |
| `node_modules/es6-error` | 4.1.1 | MIT |
| `node_modules/escalade` | 3.2.0 | MIT |
| `node_modules/escape-string-regexp` | 4.0.0 | MIT |
| `node_modules/exponential-backoff` | 3.1.3 | Apache-2.0 |
| `node_modules/fast-deep-equal` | 3.1.3 | MIT |
| `node_modules/fast-uri` | 3.1.9 | BSD-3-Clause |
| `node_modules/fdir` | 6.5.0 | MIT |
| `node_modules/filelist` | 1.0.6 | Apache-2.0 |
| `node_modules/filelist/node_modules/balanced-match` | 1.0.2 | MIT |
| `node_modules/filelist/node_modules/brace-expansion` | 2.1.8 | MIT |
| `node_modules/filelist/node_modules/minimatch` | 5.1.9 | ISC |
| `node_modules/form-data` | 4.0.6 | MIT |
| `node_modules/fs-extra` | 10.1.0 | MIT |
| `node_modules/fs.realpath` | 1.0.0 | ISC |
| `node_modules/function-bind` | 1.1.2 | MIT |
| `node_modules/get-caller-file` | 2.0.5 | ISC |
| `node_modules/get-intrinsic` | 1.3.0 | MIT |
| `node_modules/get-proto` | 1.0.1 | MIT |
| `node_modules/get-stream` | 5.2.0 | MIT |
| `node_modules/glob` | 7.2.3 | ISC |
| `node_modules/glob/node_modules/balanced-match` | 1.0.2 | MIT |
| `node_modules/glob/node_modules/brace-expansion` | 1.1.22 | MIT |
| `node_modules/glob/node_modules/minimatch` | 3.1.5 | ISC |
| `node_modules/global-agent` | 3.0.0 | BSD-3-Clause |
| `node_modules/globalthis` | 1.0.4 | MIT |
| `node_modules/gopd` | 1.2.0 | MIT |
| `node_modules/got` | 11.8.6 | MIT |
| `node_modules/graceful-fs` | 4.2.12 | BlueOak-1.0.0 |
| `node_modules/has-flag` | 4.0.0 | MIT |
| `node_modules/has-property-descriptors` | 1.0.2 | MIT |
| `node_modules/has-symbols` | 1.1.0 | MIT |
| `node_modules/has-tostringtag` | 1.0.2 | MIT |
| `node_modules/hasown` | 2.0.4 | MIT |
| `node_modules/hosted-git-info` | 4.1.0 | ISC |
| `node_modules/http-cache-semantics` | 4.3.0 | BSD-2-Clause |
| `node_modules/http-proxy-agent` | 7.0.2 | MIT |
| `node_modules/http2-wrapper` | 1.0.3 | MIT |
| `node_modules/https-proxy-agent` | 7.0.6 | MIT |
| `node_modules/inflight` | 1.0.6 | ISC |
| `node_modules/inherits` | 2.0.4 | ISC |
| `node_modules/is-fullwidth-code-point` | 3.0.0 | MIT |
| `node_modules/isarray` | 1.0.0 | MIT |
| `node_modules/isbinaryfile` | 5.0.7 | MIT |
| `node_modules/isexe` | 3.1.5 | BlueOak-1.0.0 |
| `node_modules/jake` | 10.9.4 | Apache-2.0 |
| `node_modules/jiti` | 2.7.0 | MIT |
| `node_modules/js-yaml` | 4.3.3 | MIT |
| `node_modules/json-buffer` | 3.0.1 | MIT |
| `node_modules/json-schema-traverse` | 1.0.0 | MIT |
| `node_modules/json-stringify-safe` | 5.0.1 | ISC |
| `node_modules/json5` | 2.2.3 | MIT |
| `node_modules/jsonfile` | 6.2.1 | MIT |
| `node_modules/keyv` | 4.5.4 | MIT |
| `node_modules/lazy-val` | 1.0.5 | MIT |
| `node_modules/lodash` | 4.18.1 | MIT |
| `node_modules/lowercase-keys` | 2.0.0 | MIT |
| `node_modules/lru-cache` | 6.0.0 | ISC |
| `node_modules/matcher` | 3.0.0 | MIT |
| `node_modules/math-intrinsics` | 1.1.0 | MIT |
| `node_modules/mime` | 2.6.0 | MIT |
| `node_modules/mime-db` | 1.52.0 | MIT |
| `node_modules/mime-types` | 2.1.35 | MIT |
| `node_modules/mimic-response` | 1.0.1 | MIT |
| `node_modules/minimatch` | 10.2.6 | BlueOak-1.0.0 |
| `node_modules/minimist` | 1.2.8 | MIT |
| `node_modules/minipass` | 7.1.3 | BlueOak-1.0.0 |
| `node_modules/minizlib` | 3.1.0 | MIT |
| `node_modules/mkdirp` | 0.5.6 | MIT |
| `node_modules/ms` | 2.1.3 | MIT |
| `node_modules/node-abi` | 4.43.0 | MIT |
| `node_modules/node-api-version` | 0.2.1 | MIT |
| `node_modules/node-gyp` | 12.4.0 | MIT |
| `node_modules/node-gyp/node_modules/env-paths` | 2.2.1 | MIT |
| `node_modules/node-gyp/node_modules/isexe` | 4.0.0 | BlueOak-1.0.0 |
| `node_modules/node-gyp/node_modules/undici` | 6.29.2 | MIT |
| `node_modules/node-gyp/node_modules/which` | 6.0.1 | ISC |
| `node_modules/node-int64` | 0.4.0 | MIT |
| `node_modules/nopt` | 9.0.0 | ISC |
| `node_modules/normalize-url` | 6.1.0 | MIT |
| `node_modules/object-keys` | 1.1.1 | MIT |
| `node_modules/once` | 1.4.0 | ISC |
| `node_modules/p-cancelable` | 2.1.1 | MIT |
| `node_modules/p-limit` | 3.1.0 | MIT |
| `node_modules/path-is-absolute` | 1.0.1 | MIT |
| `node_modules/path-key` | 3.1.1 | MIT |
| `node_modules/pe-library` | 0.4.1 | MIT |
| `node_modules/picocolors` | 1.1.1 | ISC |
| `node_modules/picomatch` | 4.0.7 | MIT |
| `node_modules/pkijs` | 3.4.3 | BSD-3-Clause |
| `node_modules/pkijs/node_modules/@noble/hashes` | 1.8.0 | MIT |
| `node_modules/plist` | 3.1.0 | MIT |
| `node_modules/postject` | 1.0.0-alpha.6 | MIT |
| `node_modules/postject/node_modules/commander` | 9.5.0 | MIT |
| `node_modules/proc-log` | 6.1.0 | ISC |
| `node_modules/process-nextick-args` | 2.0.1 | MIT |
| `node_modules/progress` | 2.0.3 | MIT |
| `node_modules/promise-retry` | 2.0.1 | MIT |
| `node_modules/proper-lockfile` | 4.1.2 | MIT |
| `node_modules/pump` | 3.0.4 | MIT |
| `node_modules/pvtsutils` | 1.3.6 | MIT |
| `node_modules/pvutils` | 1.2.0 | MIT |
| `node_modules/quick-lru` | 5.1.1 | MIT |
| `node_modules/read-binary-file-arch` | 1.0.6 | MIT |
| `node_modules/readable-stream` | 2.3.8 | MIT |
| `node_modules/require-directory` | 2.1.1 | MIT |
| `node_modules/require-from-string` | 2.0.2 | MIT |
| `node_modules/resedit` | 1.7.2 | MIT |
| `node_modules/resolve-alpn` | 1.2.1 | MIT |
| `node_modules/responselike` | 2.0.1 | MIT |
| `node_modules/retry` | 0.12.0 | MIT |
| `node_modules/rimraf` | 2.6.3 | ISC |
| `node_modules/roarr` | 2.15.4 | BSD-3-Clause |
| `node_modules/safe-buffer` | 5.1.2 | MIT |
| `node_modules/sanitize-filename` | 1.6.5 | WTFPL OR ISC |
| `node_modules/sax` | 1.6.1 | BlueOak-1.0.0 |
| `node_modules/semver` | 7.8.6 | ISC |
| `node_modules/semver-compare` | 1.0.0 | MIT |
| `node_modules/serialize-error` | 7.0.1 | MIT |
| `node_modules/shebang-command` | 2.0.0 | MIT |
| `node_modules/shebang-regex` | 3.0.0 | MIT |
| `node_modules/signal-exit` | 3.0.7 | ISC |
| `node_modules/simple-update-notifier` | 2.0.0 | MIT |
| `node_modules/source-map` | 0.6.1 | BSD-3-Clause |
| `node_modules/source-map-support` | 0.5.21 | MIT |
| `node_modules/sprintf-js` | 1.1.3 | BSD-3-Clause |
| `node_modules/stat-mode` | 1.0.0 | MIT |
| `node_modules/string-width` | 4.2.3 | MIT |
| `node_modules/string_decoder` | 1.1.1 | MIT |
| `node_modules/strip-ansi` | 6.0.1 | MIT |
| `node_modules/sumchecker` | 3.0.1 | Apache-2.0 |
| `node_modules/supports-color` | 7.2.0 | MIT |
| `node_modules/tar` | 7.5.24 | BlueOak-1.0.0 |
| `node_modules/tar/node_modules/yallist` | 5.0.0 | BlueOak-1.0.0 |
| `node_modules/temp` | 0.9.4 | MIT |
| `node_modules/temp-file` | 3.4.0 | MIT |
| `node_modules/tiny-async-pool` | 1.3.0 | MIT |
| `node_modules/tiny-async-pool/node_modules/semver` | 5.7.3 | ISC |
| `node_modules/tinyglobby` | 0.2.17 | MIT |
| `node_modules/tmp` | 0.2.7 | MIT |
| `node_modules/tmp-promise` | 3.0.3 | MIT |
| `node_modules/truncate-utf8-bytes` | 1.0.2 | WTFPL |
| `node_modules/tslib` | 2.9.1 | 0BSD |
| `node_modules/type-fest` | 0.13.1 | (MIT OR CC0-1.0) |
| `node_modules/typescript` | 5.9.3 | Apache-2.0 |
| `node_modules/undici` | 7.30.5 | MIT |
| `node_modules/undici-types` | 7.24.6 | MIT |
| `node_modules/universalify` | 2.0.1 | MIT |
| `node_modules/unzipper` | 0.12.5 | MIT |
| `node_modules/unzipper/node_modules/fs-extra` | 11.3.1 | MIT |
| `node_modules/utf8-byte-length` | 1.0.5 | (WTFPL OR MIT) |
| `node_modules/util-deprecate` | 1.0.2 | MIT |
| `node_modules/webcrypto-core` | 1.9.2 | MIT |
| `node_modules/which` | 5.0.0 | ISC |
| `node_modules/wrap-ansi` | 7.0.0 | MIT |
| `node_modules/wrappy` | 1.0.2 | ISC |
| `node_modules/xmlbuilder` | 15.1.1 | MIT |
| `node_modules/y18n` | 5.0.8 | ISC |
| `node_modules/yallist` | 4.0.0 | ISC |
| `node_modules/yargs` | 17.7.3 | MIT |
| `node_modules/yargs-parser` | 21.1.1 | ISC |
| `node_modules/yocto-queue` | 0.1.0 | MIT |

## Current installer components and corresponding source

The reviewed Windows x64 installer uses NSIS 3.12 (electron-builder toolset 1.2.1), native Deflate file embedding and the standard NSIS System, nsDialogs and nsExec plug-ins. The exact NSIS 3.12 COPYING notice is installed at `resources/legal/nsis/NSIS-3.12-COPYING.txt`. NSIS core and these plug-ins are covered by the upstream terms, including zlib/libpng; the COPYING file also preserves bzip2 and CPL/LZMA terms and the LZMA exception. Upstream source: https://github.com/NSIS-Dev/nsis/tree/v312 ; toolset recipes and provenance: https://github.com/electron-userland/electron-builder-binaries/tree/nsis%401.2.1/packages/nsis .

- UAC 0.2.4c: unmodified upstream DLL, zlib/libpng notice `resources/legal/nsis/UAC-LICENSE.txt`. Upstream: https://nsis.sourceforge.io/UAC_plug-in .
- StdUtils 1.14 (LoRd_MuldeR, 2004–2018): unmodified upstream DLL, LGPL 2.1 or later, with the author's clarification for use through the NSIS plug-in interface. See `resources/legal/nsis/StdUtils-LGPL.txt`, `StdUtils-LGPL-CLARIFICATION.txt`, `StdUtils-README.txt`, and `StdUtils.2018-10-27.Sources.tar`. Official release: https://github.com/lordmulder/stdutils/releases/tag/1.14 . The corresponding source TAR is extracted from the checksum-pinned release archive and verified in the installed payload. The application and installer source, including build scripts, is available with each public release. Recipients may modify the build scripts and rebuild the installer with a compatible modified StdUtils DLL, including adjusting the official-build checksum and verification pins for their modified library; such a build is not an official verified release. No project terms restrict modification or reverse engineering for debugging such modifications. The upstream library remains subject to its own licence.
- The reviewed installer does not distribute WinShell, nsis7z, nsisunz or elevate.exe. These are not required runtime components. Shortcut handling uses the standard NSIS System/Integration headers and Windows COM, with project source in `assets/nsis-shortcuts.nsh` and the reviewed template overlay in `scripts/nsis-shortcut-templates.mjs`.
- The separate 7-Zip 26.06 tool and source are installed as described above; its exact corresponding source archive is `resources/legal/7zip/7z2606-src.7z`.

## Runtime source provenance and distribution materials

The locked Electron 45.6.1 runtime includes Chromium 156.0.8078.129 and Node.js 24.23.0. Upstream runtime release and source: https://github.com/electron/electron/releases/tag/v45.6.1 and https://github.com/electron/electron/tree/v45.6.1 . The exact Electron source tag's `DEPS` and patches identify its Chromium, Node.js, V8 and other source dependencies; see https://github.com/electron/electron/blob/v45.6.1/DEPS and https://www.electronjs.org/docs/latest/development/build-instructions-gn . Upstream Chromium: https://chromium.googlesource.com/chromium/src/+/refs/tags/156.0.8078.129/ ; Node.js: https://github.com/nodejs/node/tree/v24.23.0 . The distributed Electron and Chromium notices (`LICENSE.electron.txt` and `LICENSES.chromium.html`) remain verbatim. These source references do not replace any component-specific source or notice obligation.

The Windows x64 production build selects Electron's official alternate FFmpeg library (`ffmpeg-v45.6.1-win32-x64.zip`, from https://github.com/electron/electron/releases/tag/v45.6.1), with Chromium branding and proprietary codecs disabled in `build/args/ffmpeg.gn`. The official release ZIP SHA-256 is `efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8`; the expected dynamically linked `ffmpeg.dll` is 1,675,776 bytes, SHA-256 `7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630`. FFmpeg is distributed under the applicable GNU LGPL terms; see its upstream notices and source licences. The base source is Chromium FFmpeg commit `9db86ce5b5b454dfc96c435f9f0723012980c37f`, with the five patches in Electron commit `5be310e6f2e0fe786f6496fb7cfbf113f99c8139` applied in the recorded `.patches` order. See https://chromium.googlesource.com/chromium/third_party/ffmpeg/+/9db86ce5b5b454dfc96c435f9f0723012980c37f and https://github.com/electron/electron/tree/v45.6.1/patches/ffmpeg . The alternative build arguments are available in the exact Electron source archive (`build/args/ffmpeg.gn` imports `all.gn`, then selects `is_component_build = false`, `is_component_ffmpeg = true`, `is_official_build = true`, `ffmpeg_branding = "Chromium"`, `enable_dsyms = false`, `proprietary_codecs = false`). Offer the verified Electron source and patched FFmpeg source archives alongside the installer and notices. These materials and upstream build instructions are not a claim of a verified reproducible build or a complete legal determination.

For recipients wishing to use a compatible modified FFmpeg library, close the application and use a separate copy of its installed application directory; replace only `ffmpeg.dll` in that copy with a compatible Windows x64 build of the matching library and launch the copied executable. Retain the original official installation and library data. Official build pins apply to official releases, not to recipients' modifications. No project terms restrict reverse engineering for debugging such modifications. Compatibility with independently rebuilt modified libraries has not yet been verified; public distribution remains gated on the applicable source and replacement obligations. Disabling proprietary codecs does not establish patent clearance.

For each public release, offer the exact matching project source ZIP (including build scripts, lockfile and project licence) and the verified third-party source/notice materials from the same release page as the installer, without requiring installation or additional payment. The materials include the two corresponding-source archives above, their original notices, the NSIS core and UAC notices, and the exact runtime notices. Review all applicable runtime component obligations from the actual Chromium/Electron notices, including any additional corresponding source or build/relinking materials required, before publication. Build scripts and lockfile identify the inputs; build-only packages are not automatically distributed. Do not imply upstream endorsement or a legal certification. The public release gates remain in force.

## electron-builder installer template licence

Portions of the generated installer use electron-builder 26.18.0 templates (with reviewed project adaptations). Upstream: https://github.com/electron-userland/electron-builder/tree/electron-builder%4026.18.0 . Original MIT notice:

```text
The MIT License (MIT)

Copyright (c) 2015 Loopline Systems

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
