#!/usr/bin/env bash
# TEAMGEN → GitHub. 사용: ./push_github.sh   (토큰을 한 번 붙여넣으면 끝)
set -euo pipefail
REPO="shingum08/TEAMGEN"
BRANCH="master"
cd "$(dirname "$0")"

printf '\n TEAMGEN 을 GitHub 로 올립니다: https://github.com/%s\n\n' "$REPO"
printf ' GitHub 토큰 (Fine-grained PAT · Contents: Read and write): '
read -rs TOKEN; echo
[ -z "${TOKEN:-}" ] && { echo " 토큰이 비어 있습니다."; exit 1; }

echo " [1/4] 저장소 확인..."
code=$(curl -s -o /tmp/_tg_repo.json -w '%{http_code}' -H "Authorization: Bearer $TOKEN" \
  -H "User-Agent: TEAMGEN" "https://api.github.com/repos/$REPO")
if [ "$code" = "200" ]; then
  echo "  저장소 있음"
elif [ "$code" = "404" ]; then
  echo "  저장소 없음 → 생성"
  curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "User-Agent: TEAMGEN" \
    -H "Content-Type: application/json" \
    -d '{"name":"TEAMGEN","private":false,"description":"AI 팀 메신저 — Run/Step 저널 기반","auto_init":false}' \
    "https://api.github.com/user/repos" > /tmp/_tg_new.json
  grep -q '"full_name"' /tmp/_tg_new.json || { echo "  생성 실패:"; cat /tmp/_tg_new.json; exit 1; }
  echo "  생성됨"
else
  echo "  토큰 또는 권한 문제 (HTTP $code)"; cat /tmp/_tg_repo.json; exit 1
fi

echo " [2/4] 원격 설정..."
git remote remove origin >/dev/null 2>&1 || true
git remote add origin "https://github.com/$REPO.git"

echo " [3/4] 푸시..."
git -c credential.helper= push "https://x-access-token:$TOKEN@github.com/$REPO.git" "$BRANCH:$BRANCH"

echo " [4/4] 기본 브랜치..."
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "User-Agent: TEAMGEN" \
  -H "Content-Type: application/json" -d "{\"default_branch\":\"$BRANCH\"}" \
  "https://api.github.com/repos/$REPO" >/dev/null || true

printf '\n 완료: https://github.com/%s\n 이제 토큰을 폐기하세요: https://github.com/settings/tokens\n\n' "$REPO"
