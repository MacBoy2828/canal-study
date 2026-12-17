#!/usr/bin/env bash
# Decides what a release run should do, so a re-run never bumps twice.
#
# Usage: scripts/release-plan.sh <patch|minor|major|none>
# Run from the repository root with tags fetched. Uses `gh` (GH_TOKEN) to
# look up existing GitHub releases; set RELEASE_PLAN_SKIP_GH=1 to skip.
#
# Prints key=value lines (append them to $GITHUB_OUTPUT):
#   mode=new     bump (unless "none"), build, commit, tag, release
#   mode=resume  the latest commit already is "Release Canal Study vX" for
#                the version in app.json: no bump, finish tag and release
# Exits non-zero, before anything is built or pushed, when the release
# already exists or a tag is in the way.
set -euo pipefail

bump="${1:?bump type required}"
current=$(node -p "require('./app.json').expo.version")
head_subject=$(git log -1 --format=%s)

tag_exists() { git rev-parse -q --verify "refs/tags/$1" >/dev/null; }
release_exists() {
  [ "${RELEASE_PLAN_SKIP_GH:-}" = "1" ] && return 1
  gh release view "$1" >/dev/null 2>&1
}

if [ "$head_subject" = "Release Canal Study v$current" ]; then
  mode=resume
  version="$current"
  tag="v$version"
  if tag_exists "$tag" && [ "$(git rev-list -n1 "$tag")" != "$(git rev-parse HEAD)" ]; then
    echo "::error::Tag $tag exists but points at another commit. Check the tags before releasing."
    exit 1
  fi
else
  mode=new
  if [ "$bump" = "none" ]; then
    version="$current"
  else
    version=$(node scripts/bump-version.cjs "$bump" --dry-run)
  fi
  tag="v$version"
  if tag_exists "$tag"; then
    echo "::error::Tag $tag already exists, so this version was released before. Pick a bigger bump, or check whether main is missing that release's commits."
    exit 1
  fi
fi

if release_exists "$tag"; then
  echo "::error::GitHub release $tag already exists. Nothing to do."
  exit 1
fi

echo "mode=$mode"
echo "version=$version"
echo "tag=$tag"
