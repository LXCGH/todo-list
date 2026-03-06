#!/usr/bin/env sh
set -eu
mkdir -p .ai/tasks
echo "# TODO" > .ai/tasks/todo-$(date +%s).md
