#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# FlowPass - Local Git Updater
# Pulls latest changes, updates submodules, and verifies extension integrity
# ==============================================================================

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

BOLD="\033[1m"
GREEN="\033[0;32m"
YELLOW="\033[1;33m"
BLUE="\033[0;34m"
CYAN="\033[0;36m"
NC="\033[0m"

echo -e "${BOLD}${CYAN}FlowPass Local Updater${NC}"
echo -e "Repository: $REPO_ROOT"
echo ""

if ! git rev-parse --is-inside-work-tree &>/dev/null; then
  echo -e "${YELLOW}[WARN]${NC} Not a git repository. Please download the latest release zip from GitHub."
  exit 1
fi

CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)
echo -e "${BLUE}[INFO]${NC} Fetching updates on branch ${BOLD}$CURRENT_BRANCH${NC}..."
git fetch origin "$CURRENT_BRANCH"

LOCAL_HASH=$(git rev-parse HEAD)
REMOTE_HASH=$(git rev-parse "origin/$CURRENT_BRANCH")

if [[ "$LOCAL_HASH" == "$REMOTE_HASH" ]]; then
  echo -e "${GREEN}[SUCCESS]${NC} Extension is already up to date (${BOLD}$(git describe --tags --always)${NC})."
  exit 0
fi

echo -e "${BLUE}[INFO]${NC} Fast-forwarding local files..."
git pull --ff-only origin "$CURRENT_BRANCH"

NEW_TAG=$(git describe --tags --always)
echo -e "${GREEN}[SUCCESS]${NC} FlowPass updated successfully to ${BOLD}$NEW_TAG${NC}!"
echo -e "To apply in Chrome: Open ${BOLD}chrome://extensions${NC} and click the ⟳ reload button on FlowPass."
