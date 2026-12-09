# Code signing policy

Status: preparing an application for free code signing through [SignPath.io](https://signpath.io/) and [SignPath Foundation](https://signpath.org/). Approval and production certificates are not yet available; no signature is claimed. If approved, update this notice to state: Free code signing provided by SignPath.io, certificate by SignPath Foundation. The certificate identifies the Foundation, not Ryan Morrison personally.

- Author/committer, reviewer and release/signing approver: Ryan Morrison (GitHub repository owner). Proposed contributions from other people require maintainer review. Use MFA on GitHub and SignPath. Review build scripts, dependency changes and workflow changes as code.
- Sign only artifacts built from reviewed source in this public repository on GitHub-hosted runners, never arbitrary uploaded binaries. Obtain explicit manual approval for each production signing request. Never re-sign third-party Electron or 7-Zip binaries with the project's certificate.
- Restrict product name to STL Library Manager and product version to the approved build version in SignPath artifact configuration. The initial workflow submits only the outer NSIS installer; inner executable and uninstaller signing requires separate approved integration and verification before claiming full signing coverage.
- Privacy: see [privacy notice](PRIVACY.md). Supplier authentication and download traffic are described there; supplier website behaviour is subject to its own policies. No automatic diagnostics upload. Report suspected signature misuse privately to the maintainer or SignPath.
- Publication is a separate explicit maintainer action, never automatic after signing. Use the release procedure and include a link to this policy on every download page.
