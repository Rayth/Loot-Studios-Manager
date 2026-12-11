# Stage 6A — dependency and compiler remediation (partial candidate)

Version: 1.0.19. Accepted baseline: corrected v1.0.18 (ASAR verifier path fix), locally accepted by maintainer, 728 regression tests. This candidate is **not release-approved** and does not replace the accepted installed baseline. No remote changes or public releases made.

## Compiler progress

Reproduced 943 TypeScript errors in the baseline and 874 in the candidate, using the same local TypeScript 5.8.3, Node types 25.1.0, Node 22.16.0 (Linux). These are strict checks of the configured TypeScript files, not an assertion that every JavaScript runtime module is statically checked. All reported baseline diagnostics were in tests. The project's lock instead specifies TypeScript 5.9.3 and Node types 24.19.4; these were not obtainable in this environment. The supported Node 24/locked Windows compiler check is outstanding.

- Documented actual injected execution and filesystem dependency contracts in bundled archive tool, Windows volume checks and storage policy. This corrects erroneous inference of complete overloaded Node APIs when the real contract is much smaller.
- Documented extraction member streams (optional stop callback already handled in production), inspection reports, recovery transfer and supplier filter input contracts. Annotated test fixtures and callback arguments in archive extraction/inspection; asserted presence where tests access optional records. Corrected JSON parse callback arity and the assertion overload in portability tests. No runtime algorithm or safety condition has changed.
- Six previously failing test files now have zero reported compiler diagnostics: archive-extraction, archive-inspection, filter-evidence, first-run, portability, publication. Routine-plan-refresh also has zero diagnostics. Additional diagnostics removed from download-engine, download-resume and variant-recovery tests. Total net reduction: 69. Remaining: 874. No changed file has more compiler diagnostics than its baseline.
- No @ts-ignore, @ts-nocheck, tsconfig relaxation, test exclusion, or change to signing gates was introduced. The remaining compiler failures are release blockers, not warnings to waive. Work should continue with typed schemas for plan, catalogue, classification, publication and recovery report boundaries, explicit fixture types and checked presence of optional results. Do not add blanket casts or change tests into unchecked JavaScript to make the gate pass.

## Dependencies — unresolved

The lock still resolves electron-builder 26.18.0, tar 7.5.24, glob 7.2.3 and minimatch 10.2.6 (plus nested minimatch versions). The package graph and integrity values are unchanged. npm registry DNS resolution fails in this environment. No fresh successful audit or verified updated dependency resolution is claimed.

Upstream tracker https://github.com/electron-userland/electron-builder/issues/10683 (2–8 December 2026) documents that the fixed tar and minimatch major versions cannot be reached through the current stable ranges. The latest prerelease 27.0.0-alpha.17, released 6 December, updates its direct tar dependency, but the 8 December upstream comment notes node-gyp still depends on tar 7. See also https://www.electron.build/docs/migration/v26-to-v27/ . Do not treat the prerelease as a verified full dependency fix, or force a major override/downgrade. Recheck live audit against exact installed graph and evaluate compatible upstream fixes using an isolated candidate with a new lockfile and full native installer tests. A build-only vulnerability is still relevant to the release supply chain. Never skip the dependency audit or lower its threshold to pass signing.

## Windows evidence needed

Use the candidate in a separate source directory or extract over the usual dev workspace after keeping the accepted v1.0.18 archive. Do not reinstall the application merely to collect diagnostics. Use Node 24 and the existing matching locked dependencies (npm ci if missing or mismatched). Run `npm run diagnose:release`. The command collects actual npm audit (including development dependencies), installed dependency paths, strict compiler output and a summary in a new `stage6a-diagnostics/run-*` directory. An expected nonzero exit means a check did not pass. Review the files for private information before sharing. Provide summary.json, npm-audit.json, dependency-tree.json, typecheck.txt and relevant stderr files. No dependency mutations, publication, library changes or application installation occur. The command does not itself fix dependencies or certify a release.

## Regression verification

730/730 runtime tests passed on Linux Node 22.16.0 with experimental TypeScript stripping: 728 existing plus two new diagnostic checks. These are not the strict compiler result. Existing historical fixtures and all dependency resolutions remain byte-for-byte unchanged; compiler configuration and release workflow are identical to baseline. Native Windows build/installer testing and the exact locked toolchain have not been run here. GPLv3, application identity, session and production verifier remain unchanged. No new runtime dependencies added.

## Completion gates

Stage 6A remains open until the locked Windows compiler passes without suppression, the current dependency audit meets the existing threshold, any dependency migration is validated by a clean install/build/full regression run and the production package verifies. Stage 6B installer destination safety and licensing, 6C live CI, 6D SignPath and 6E final acceptance remain outstanding. Public unsigned beta may help the SignPath eligibility requirement only after the relevant safety, licence and acceptance gates are satisfied and the maintainer authorises publication. Do not publish this partial candidate.

## Follow-up using Windows diagnostic run RRSk7k

The supplied Windows Node 24.21.0 / locked TypeScript 5.9.3 diagnostic run reported exactly 874 compiler diagnostics, all in test files, and 12 npm audit entries (11 moderate, one high). The audit included build dependencies; it is not a clean audit. The lock still resolves electron-builder 26.18.0 and vulnerable paths through asar/rimraf glob 7, universal minimatch 9, app-builder-lib minimatch 10, and node-gyp/app-builder-lib tar 7. Do not use forced downgrade or broad major overrides. The registry is still inaccessible here.

Follow-up candidate (same v1.0.19, not an accepted release): corrected inferred contracts for catalogue scanning, summary exports, and UI progress timer injection; added checked presence assertions for optional test values. Local compiler diagnostics reduced from 874 to 828 (46 additional resolved; 115 total from corrected v1.0.18). All 24 targeted runtime tests passed on Linux Node 22.16.0. Full rerun reached execution timeout; no complete follow-up regression pass claimed. Strict configuration, all existing test cases, historical JSON fixtures, existing dependency lock and release gates remain unchanged. Exact Windows compiler and native packaging still require verification. No runtime algorithm changes.

`npm run probe:release-dependencies` resolves two isolated candidate lockfiles (registry's current stable electron-builder and 27.0.0-alpha.17), with lifecycle scripts disabled and without installing node_modules. It audits each candidate including development dependencies and writes evidence under `stage6a-diagnostics/dependency-probe-*`. It preserves original manifest/lockfile and does not apply candidates or change the library. Upload the probe directory as a ZIP for review. The script has been syntax-checked but cannot be exercised against npm here. An audit-clean candidate still requires compatibility review, clean install, full tests, compiler check and native installer verification before promotion. Stage 6A remains blocked; do not publish this candidate.

## Dependency probe review — fzOE8A (9 December 2026)

Windows probe resolved electron-builder 27.0.0-alpha.17; audit recorded zero moderate, one high, total one. The remaining node_modules/node-gyp/node_modules/tar is 7.5.24, required by node-gyp 12.4.0 via @electron/rebuild 4.2.1. The candidate resolves main tar 8.1.5, glob 14.0.9 and minimatch 11.0.12. This is a resolution-only experiment, not a successful native installer build. Original manifest and lock were reported unchanged. Stable query returned ["26.18.0"] and was skipped by the old parser. The new parser handles scalar or singleton-array output, rejects ambiguity, and checks lookup success. No repeat probe is required until upstream versions change.

Upstream node-gyp PR https://github.com/nodejs/node-gyp/pull/3396 is still in progress; tar 8 changes extraction API, so do not force an override simply to pass audit. Follow https://github.com/electron-userland/electron-builder/issues/10683 for compatible releases. Keep stable locked dependencies for current development, do not promote the alpha or waive the audit gate. Strict compiler remediation (828 diagnostics at last local check) is independent and remains outstanding. No production code or dependency changes are made in this probe correction.


## Stage 6A — continued compiler remediation (9 December 2026)

The probe-reviewed v1.0.19 baseline reproduced 828 strict TypeScript diagnostics. This candidate reduces that count to 586 (242 fewer in this pass, 357 fewer than the original 943). JSON fixture types now resolve from the existing recorded JSON through `resolveJsonModule`; fixture bytes are unchanged. Shared plan, coverage, queue and option contracts use JSDoc in seven JavaScript modules; a TypeScript AST comparison with comments removed confirmed no executable code changes. Typed download test fixtures, explicit non-null evidence assertions, and standards-based Fetch header inspection preserve the regression expectations. The `requireValue` helper rejects null/undefined without rejecting valid falsy values; two tests cover it. No diagnostic suppressions, test exclusions, new `any` annotations, or relaxed strict compiler options were introduced.

All 733 tests passed across three non-overlapping batches (278 + 274 + 181; 79 test files), using Linux Node 22.16.0 with experimental type stripping and test concurrency 4. The single-command final rerun hit an execution time limit after 449 passes; batch execution subsequently covered the entire final suite. Compiler check used TypeScript 5.8.3 and @types/node 25.1.0 available locally; exact locked Windows compiler output is not verified. All 23 recorded JSON fixtures, package metadata, dependency lock and release workflow are unchanged. No installer build, fresh security audit, upstream dependency change or publication was performed. Stage 6A is still blocked by 586 compiler diagnostics and the unresolved build-dependency audit. Do not publish. The accepted installed baseline remains corrected v1.0.18.


## Stage 6A — production/test compiler policy split (9 December 2026)

The maintainer confirmed 586 compiler diagnostics in 49 test files on the locked Windows toolchain and explicitly approved separate checks. This supersedes the prior combined-check release policy. Original compiler options remain unchanged: `tsconfig.json` selects `src/**/*.ts`; `tsconfig.tests.json` extends it and selects `tests/**/*.ts` with imported dependencies. `npm run typecheck` is the mandatory strict production TypeScript check; `npm run typecheck:tests` reports strict test typing separately; `npm run typecheck:all` runs production then tests (fail-fast on production errors). No diagnostic suppression is used. JavaScript is not comprehensively statically checked.

All prior runtime tests and JSON fixtures are retained. The workflow retains mandatory runtime tests and the audit and production compiler signing gates, archiving `typecheck-tests.txt` as advisory evidence. The diagnostic collector distinguishes required and advisory results, preserves exit statuses and reports `allChecksPassed` separately. Failed required checks block public release even if an unsigned diagnostic artifact is available.

The 586 test-only diagnostics remain technical debt, not corrected errors. Dependency vulnerabilities, installer safety, third-party compliance, private reporting/contact, native acceptance, live workflow validation and signing remain outstanding. No runtime or dependency changes, remote changes or publication. The accepted installed baseline remains corrected v1.0.18.

Verification: all 735 runtime tests passed (733 retained, two added) under Linux Node 22.16.0 with experimental type stripping and concurrency 4. TypeScript 5.8.3 with local Node types 25.1.0 reports zero production errors and the same 586 test diagnostics. Windows locked-toolchain verification and live GitHub Actions validation remain required. Source comparison confirms all production source, desktop files, recorded fixtures and lockfile unchanged.

## 10 December 2026 — upstream dependency checkpoint

Upstream node-gyp PR 3396 merged 8 December and v13.2.0 released 9 December (see BETA-READINESS.md). Electron Rebuild main still declares node-gyp ^12.2.0 and latest release is v4.2.1; electron-builder issue 10683 remains open, newest builder prerelease is 27.0.0-alpha.17. The upstream fix is promising but not an accepted compatible locked dependency chain. No audit was rerun in this checkpoint, no package/lock changes or security gate waiver. Wait for compatible dependency-chain evidence before promoting a build candidate; independently advance private beta preparation.

## 10 December 2026 — locked audit evidence and next experiment

Run 48653328339 confirmed 12 package findings (11 moderate, one high). Uploaded artifact digest and CRLF input identities independently matched. See `STAGE6A-BETA-CANDIDATE.md` for the bounded cross-major resolution-only candidate experiment; no dependency installation, production override, native migration or gate waiver. Supersedes the prior instruction to wait passively for compatible releases, not the prohibition on promoting unverified overrides.


## 10 December 2026 — audit-clean beta dependency experiment and native migration

Run 48662089303 accepted as audit-clean resolution only; zero findings, exact candidate lock retained, no promotion. See STAGE6A-BETA-CANDIDATE.md. Hosted-only isolated migration prepared for v27 ESM template binding, existing pinned NSIS native compiler and unchanged application payload checks. Baseline production manifest/lock unchanged. Native build, installer safety, security promotion and distribution licensing remain pending; no publication. Stage 7 accepted; six of ten stages complete.

## 11 December 2026 — v27 production promotion checkpoint

Accepted isolated run 48678864475 (845 Windows tests, zero audit findings, 23 native safety passes, 2 not run). Exact accepted package/lock promoted to ordinary build tooling; production native acceptance still pending. See STAGE6A-BETA-CANDIDATE.md and STAGE6A-NATIVE-ACCEPTANCE.json for scope, hashes, install policy and next steps. Distribution gates remain closed.
