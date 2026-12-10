#!/usr/bin/env bash
# Evidence-only, fixed upstream versions for the reviewed Windows x64 candidate.
# Run on a disposable Linux CI runner. Never run upstream build scripts.
set -euo pipefail
umask 077
readonly electron_commit=5be310e6f2e0fe786f6496fb7cfbf113f99c8139
readonly chromium_commit=1a2e4e6fe632976b81792a677a258fff32de7c05
readonly ffmpeg_commit=9db86ce5b5b454dfc96c435f9f0723012980c37f
readonly chromium_deps_blob=a88ef7adc9994f0dd062fc5f2c8bbe9a3b150bea
readonly candidate_commit=3ba8dec60c1244721c2df76d25a59861c14e6faf
readonly candidate_sha=f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d
readonly ffmpeg_dll_sha=cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385
[[ $# == 1 && -n "$1" && "$1" = /* ]] || { echo 'Supply a new absolute output directory' >&2; exit 1; }
output="$1"
mkdir -- "$output"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export GIT_TERMINAL_PROMPT=0
export GIT_CONFIG_NOSYSTEM=1
export GIT_CONFIG_GLOBAL=/dev/null
# Only fetch fixed repositories and immutable revisions; no submodule or hook execution.
fetch_tree() {
  local dest="$1" url="$2" revision="$3"
  git init -q "$dest"
  git -C "$dest" -c protocol.file.allow=never fetch --no-tags --depth=1 "$url" "$revision"
  [[ $(git -C "$dest" rev-parse FETCH_HEAD) == "$revision" ]]
  git -C "$dest" -c core.hooksPath=/dev/null checkout --detach FETCH_HEAD
}
fetch_tree "$work/electron" https://github.com/electron/electron.git "$electron_commit"
# Pin the DEPS file independently to the immutable Chromium tree blob.
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --max-time 180 \
  "https://raw.githubusercontent.com/chromium/chromium/$chromium_commit/DEPS" -o "$output/chromium-DEPS"
[[ $(git hash-object "$output/chromium-DEPS") == "$chromium_deps_blob" ]]
python3 - "$work/electron/DEPS" "$output/chromium-DEPS" "$ffmpeg_commit" <<'PY'
import pathlib,re,sys
el=pathlib.Path(sys.argv[1]).read_text(); ch=pathlib.Path(sys.argv[2]).read_text()
for field,value in [('chromium_version','156.0.8078.129'),('node_version','v24.23.0')]:
    assert re.findall(r"'"+field+r"'\s*:\s*'([^']+)'",el)==[value], field
assert re.findall(r"'ffmpeg_revision'\s*:\s*'([^']+)'",ch)==[sys.argv[3]]
PY
fetch_tree "$work/ffmpeg" https://chromium.googlesource.com/chromium/third_party/ffmpeg.git "$ffmpeg_commit"
# Electron's own ordered patch series, validated by exact pinned source commit.
patches="$work/electron/patches/ffmpeg"
mapfile -t names < "$patches/.patches"
expected=(link_with_loader_path.patch cherry-pick-f4bee18dadeb.patch cherry-pick-5eed87f44b0a.patch cherry-pick-fb424c4f78d1.patch cherry-pick-42a2a7a2b2ce.patch)
[[ "${names[*]}" == "${expected[*]}" ]]
for name in "${expected[@]}"; do
  [[ -f "$patches/$name" && ! -L "$patches/$name" ]]
  git -C "$work/ffmpeg" apply --check -- "$patches/$name"
  git -C "$work/ffmpeg" apply --index -- "$patches/$name"
done
patched_tree=$(git -C "$work/ffmpeg" write-tree)
git -C "$work/electron" archive --format=tar --prefix=electron-v45.6.1/ "$electron_commit" | gzip -n > "$output/electron-v45.6.1-source.tar.gz"
git -C "$work/ffmpeg" archive --format=tar --prefix=ffmpeg-electron-v45.6.1/ "$patched_tree" | gzip -n > "$output/ffmpeg-electron-v45.6.1-patched-source.tar.gz"
# Retain the exact base reference, patch sequence, build configuration and resulting tree.
cp -- "$work/electron/DEPS" "$output/electron-DEPS"
cp -- "$work/electron/build/args/release.gn" "$output/electron-release.gn"
cp -- "$work/electron/build/args/all.gn" "$output/electron-all.gn"
cp -- "$patches/.patches" "$output/ffmpeg-patch-order.txt"
git -C "$work/ffmpeg" ls-tree -r "$patched_tree" > "$output/ffmpeg-source-tree.txt"
git -C "$work/ffmpeg" diff --cached --stat "$ffmpeg_commit" > "$output/ffmpeg-patch-stat.txt"
# Independently check that the distributed DLL matches the official binary for this version.
# Official checksums are fetched from the immutable release tag. The independently
# recorded candidate DLL hash is also required; neither source reproduction nor
# complete license compliance is claimed by this comparison.
base=https://github.com/electron/electron/releases/download/v45.6.1
asset=electron-v45.6.1-win32-x64.zip
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --max-time 180 "$base/SHASUMS256.txt" -o "$work/SHASUMS256.txt"
awk -v asset="$asset" '$2==asset || $2=="*"asset {print}' "$work/SHASUMS256.txt" > "$output/electron-binary-checksum.txt"
[[ $(wc -l < "$output/electron-binary-checksum.txt") == 1 ]]
(cd "$work"; curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --max-time 900 "$base/$asset" -o "$asset"; sha256sum --strict -c "$output/electron-binary-checksum.txt")
python3 - "$work/$asset" "$ffmpeg_dll_sha" <<'PY'
import hashlib,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    matches=[x for x in z.infolist() if x.filename=='ffmpeg.dll']
    if len(matches)!=1 or matches[0].file_size!=3097600: raise SystemExit('Unexpected FFmpeg DLL entry')
    if hashlib.sha256(z.read(matches[0])).hexdigest()!=sys.argv[2]: raise SystemExit('Official FFmpeg DLL differs from accepted production inventory')
PY
cat > "$output/runtime-source-review.txt" <<REVIEW
status=source-collected-not-release-approval
candidate_commit=$candidate_commit
candidate_sha256=$candidate_sha
electron_commit=$electron_commit
chromium_commit=$chromium_commit
chromium_deps_blob=$chromium_deps_blob
ffmpeg_base_commit=$ffmpeg_commit
ffmpeg_patched_tree=$patched_tree
ffmpeg_dll_sha256=$ffmpeg_dll_sha
ffmpeg_dll_matches_official_release=true
patches_applied=5
limitations=No source rebuild; full Chromium build dependency closure, replacement behavior, other runtime licenses and patent considerations remain subject to review. No public release approval.
REVIEW
(cd "$output"; sha256sum -- * > SHA256SUMS.txt)
