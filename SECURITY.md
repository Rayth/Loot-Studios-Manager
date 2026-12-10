# Security policy

STL Library Manager is in pre-public-release preparation. Report security issues with a version, affected component, concise description and reproduction using synthetic evidence where possible. Never publish live credentials, signed URLs, private account information, raw diagnostic reports or exploits affecting other users.

A private reporting channel must be established by the maintainer before public beta. Until then, do not post sensitive security details to GitHub issues. The public issue tracker at https://github.com/Rayth/STL-Library-Manager/issues is for non-sensitive problems and for requesting a private contact without revealing the issue itself. No guaranteed response time is established.

Only trusted, verified upstream components are permitted in release builds. Preserve independent verification and deletion safeguards. Do not run forced dependency downgrades or bypass Windows security warnings. The manual release check is a metadata-only convenience, not verification of a release or binary. It contacts only the fixed public GitHub API endpoint on request, rejects redirects and invalid metadata, and never downloads or launches executables. Independently verify the published checksum and signature status; automatic installation is not implemented. The published support and update policy will be finalised before public beta.
