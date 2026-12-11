#!/usr/bin/env bash
# Puts an APK on a Gitea release, so BrochStore picks it up.
# Usage: gitea-release.sh <tag> <apk-file> <asset-name> [title]
# Needs: GITEA_API (e.g. https://git.example.com/api/v1/repos/owner/repo), GITEA_TOKEN.
# The release is made as a draft first and published only after the APK is attached:
# Gitea's "published" webhook then reaches the store when the APK is already there.
set -euo pipefail
tag="$1"; apk="$2"; asset="$3"; title="${4:-$1}"
auth=(-H "Authorization: token ${GITEA_TOKEN}")
# release notes = the tag's message (git tag -a v1.2.3 -m "- what changed")
notes="$(git tag -l --format='%(contents)' "$tag" 2>/dev/null | sed '/-----BEGIN PGP/,$d' || true)"
body="$(jq -n --arg t "$tag" --arg n "$title" --arg b "$notes" '{tag_name:$t, name:$n, body:$b, draft:true}')"

id="$(curl -sf "${auth[@]}" "${GITEA_API}/releases/tags/${tag}" | jq -r '.id // empty' || true)"
if [ -z "$id" ]; then
  id="$(curl -sf -X POST "${auth[@]}" -H 'Content-Type: application/json' -d "$body" "${GITEA_API}/releases" | jq -r .id)"
fi
curl -sf -X POST "${auth[@]}" -F "attachment=@${apk}" "${GITEA_API}/releases/${id}/assets?name=${asset}" > /dev/null
curl -sf -X PATCH "${auth[@]}" -H 'Content-Type: application/json' -d '{"draft":false}' "${GITEA_API}/releases/${id}" > /dev/null
echo "release ${tag} published with ${asset}"
