#!/usr/bin/env bash
# Installs the Android SDK parts the build needs, straight from Google (no marketplace action).
# Sets ANDROID_HOME for the next steps of the Gitea Actions job.
set -euo pipefail
SDK="${ANDROID_SDK_DIR:-${RUNNER_TEMP:-/tmp}/android-sdk}"
TOOLS="$SDK/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$TOOLS" ]; then
  mkdir -p "$SDK/cmdline-tools"
  tmp="$(mktemp -d)"
  curl -sSfL -o "$tmp/tools.zip" https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
  unzip -q "$tmp/tools.zip" -d "$tmp"
  rm -rf "$SDK/cmdline-tools/latest"
  mv "$tmp/cmdline-tools" "$SDK/cmdline-tools/latest"
  rm -rf "$tmp"
fi
(yes || true) | "$TOOLS" --sdk_root="$SDK" --licenses > /dev/null
"$TOOLS" --sdk_root="$SDK" "platforms;android-35" "build-tools;35.0.0" "platform-tools" > /dev/null
echo "Android SDK ready in $SDK"
ENV_FILE="${GITEA_ENV:-${GITHUB_ENV:-}}"   # the runner's file for passing values to the next steps
if [ -n "$ENV_FILE" ]; then
  echo "ANDROID_HOME=$SDK" >> "$ENV_FILE"
  echo "ANDROID_SDK_ROOT=$SDK" >> "$ENV_FILE"
fi
