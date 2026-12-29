#!/usr/bin/env bash
# Saves the data to main. If someone else pushed in the meantime, it moves to the newest main,
# works the files out again on top of it, and tries again. It never pushes by force.
#   $1 = command that writes the files, $2 = commit message
set -euo pipefail
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for try in 1 2 3 4 5; do
  git fetch -q origin main
  git checkout -q --detach origin/main
  $1
  git add public/data config/handles.json
  if [ -d data ]; then git add data; fi
  if git diff --cached --quiet; then
    echo "Nothing new to save."
    exit 0
  fi
  git commit -q -m "$2 $(TZ=America/New_York date +%F)"
  if git push -q origin HEAD:main; then
    echo "Saved to main."
    exit 0
  fi
  echo "Someone else saved first. Trying again ($try of 5)."
  sleep $((try * 4))
done
echo "::error::Could not save the data to main after 5 tries."
exit 1
