# Reusable private core candidate assembly — 11 December 2026

Engineering preparation only. The accepted private installer is v1.0.20 (run 48696357064). The first intended public beta is v1.0.21-beta.1; its final binary does not exist yet. No public release or signing is authorised. This tool does not decide whether an open-source licence has been satisfied.

## Inputs and verification

Use an independently reviewed pin record, never construct trusted identities from an untrusted download. `STAGE6B-CORRECTED-INSTALLER-ACCEPTANCE.json` records the current accepted run, exact source commit and package/lock Git-byte hashes, candidate and four evidence archive identities, the ordinary safety cases, the separate historical case results, and seven maintainer-reported checks. Retain original ZIPs and the candidate test-inputs archive in `keep-these/` and a separate backup. Do not commit those archives. The legacy test refers to the one fixed historical v26 installer; it is not universal legacy compatibility evidence. The existing ordinary safety report correctly has two not-run cases; the separate historical report and reported standard-user test supplement rather than rewrite that report.

The offline verifier can run without the installer ZIP. It checks all four evidence archives against their reviewed digests, uses the established production, legal, shortcut, NSIS, audit and safety checks, then verifies historical install/upgrade/removal operations and exact manual acceptance identity. It requires no internet, npm install or installer execution. Python 3.11+ is required for engineering tooling, not for application users.

Example (engineering command, not a required maintainer action now):

```powershell
python scripts/prepare-private-candidate.py --record STAGE6B-CORRECTED-INSTALLER-ACCEPTANCE.json --build 'keep-these/accepted-build.zip' --safety 'keep-these/accepted-safety.zip' --materials 'keep-these/accepted-materials.zip' --historical 'keep-these/accepted-v26-upgrade.zip'
```

The filenames in this example are local aliases; use the exact retained files, not a different run or a newly compressed ZIP. To stage the core assets, add `--root . --candidate 'keep-these/accepted-test-inputs.zip' --output 'keep-these/private-core-48696357064'`. Output must be a new directory. The exact tested commit must be available in the local Git object store. The assembler archives that commit, not the current working tree; it verifies manifest/lock hashes and runtime configuration and matches the test-input guest script to the committed script (normalizing checkout line endings only). It checks the candidate bytes against the accepted payload and installer evidence, preserves all 14 separate legal materials, and creates a private manifest and SHA256SUMS. It does not extract arbitrary archive paths, install or execute the binary, sign, upload or publish. Failure may leave a partial private directory; do not distribute it or reuse it as an accepted output. Use a new directory for retry.

## Outputs and remaining gates

Core assets: versioned installer, matching Git source ZIP, separate third-party materials ZIP, PRIVATE-CANDIDATE-MANIFEST.json, SHA256SUMS.txt. The private manifest explicitly forbids publication and lists unresolved gates. It intentionally does **not** generate RELEASE-MANIFEST.json (required by the public release checker). Neither a successful core assembly nor the previously accepted fixed historical dry run is final release acceptance.

Still required before publication:

- Determine the actual applicable runtime corresponding-source and relink/modification obligations, collect and verify matching complete materials and provide durable recipient access. The retained source supplement and source-route profile are partial engineering evidence. No legal opinion or third-party guidance received is asserted.
- Complete final assembly with exact lockfile SBOM, runtime-source assets and notice index, native PE version and actual signature-status checks, final release notes and public manifest/checksum verification. Verify final installer identities against reviewed runtime and licence inputs; no blanket reuse of historical binary hashes.
- Synchronize version fields to the chosen beta version only when the distribution route is ready; fresh zero installed audit, locked compiler, full Windows tests, exact installer checks including historical upgrade and final private runtime/standard-user acceptance. Retain exact source and SBOM from the tested commit. No dummy public release, no automatic publication.
- Maintainer's separate explicit approval to publish an unsigned beta. The signing/distribution gate stays closed. No waiver of safety, privacy, security or licence requirements.

This checkpoint verified the actual four retained ZIPs and exercised synthetic private assembly components locally. It did not independently download the accepted installer ZIP or execute a full private asset assembly on that binary. The workflow remains unchanged. No new installer build or local dependency installation is required.
