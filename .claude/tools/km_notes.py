#!/usr/bin/env python3
"""K&M 공용 업무 노트 (비공개 저장소 km-notes) 읽기·저장 도구. Claude와 Muse가 같은 노트를 씁니다.

  km_notes.py                    README(규칙) + 진행중 출력 (세션 시작 때)
  km_notes.py show 빌더           파일 하나 (상세/ 안의 파일은 이름만 써도 됨, 예: show Baseline)
  km_notes.py search 단어         모든 노트에서 찾기
  km_notes.py start              고치기 전: 최신 노트를 받아 작업 브랜치를 준비하고 폴더 경로를 출력
  km_notes.py publish "무엇을 고쳤는지"   고친 뒤: 커밋 → PR → 바로 머지

읽기는 항상 GitHub의 최신 main 기준입니다. 저장소 폴더가 없으면 GitHub API로 읽기만 합니다.
이 파일은 공개 저장소에 있으므로 노트 내용은 여기에 적지 않습니다.
"""
import base64, json, os, subprocess, sys, time

REPO = "jiheelim04180419-dotcom/km-notes"
HERE = os.path.dirname(os.path.abspath(__file__))
HEAD_FILES = ["README.md", "진행중.md"]


def run(*cmd, cwd=None, check=True):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=120)
    if check and r.returncode:
        raise RuntimeError(f"{' '.join(cmd[:3])}: {(r.stderr or r.stdout).strip()[:400]}")
    return r.stdout


def clone_dir():
    root = os.path.dirname(os.path.dirname(HERE))
    for d in (os.environ.get("KM_NOTES_DIR"), os.path.join(os.path.dirname(root), "km-notes")):
        if d and os.path.isdir(os.path.join(d, ".git")):
            return d
    return None


def git(d, *a, check=True):
    return run("git", "-c", "core.quotepath=false", *a, cwd=d, check=check)


def read_all():
    """{경로: 내용} — 최신 main. 실패하면 RuntimeError."""
    d = clone_dir()
    if d:
        git(d, "fetch", "--quiet", "origin", "main")
        names = [n for n in git(d, "ls-tree", "-r", "--name-only", "origin/main").splitlines() if n.endswith(".md")]
        return {n: git(d, "show", f"origin/main:{n}") for n in names}
    tree = json.loads(run("gh", "api", f"repos/{REPO}/git/trees/main?recursive=1"))["tree"]
    out = {}
    for t in tree:
        if t["type"] == "blob" and t["path"].endswith(".md"):
            b = json.loads(run("gh", "api", f"repos/{REPO}/git/blobs/{t['sha']}"))
            out[t["path"]] = base64.b64decode(b["content"]).decode()
    return out


def need_clone():
    d = clone_dir()
    if not d:
        sys.exit("km-notes 폴더가 없습니다. 프로젝트 저장소 목록에 km-notes가 있는지 확인하세요 (읽기는 됨).")
    return d


def branch(d):
    b = git(d, "branch", "--show-current").strip()
    return b if b.startswith("claude/") else f"claude/notes-{int(time.time())}"


def ahead(d):
    """main에 아직 안 들어간 내 커밋이 있으면 True. (PR이 머지됐으면 커밋이 남아 있어도 False)"""
    if not git(d, "log", "--oneline", "origin/main..HEAD").strip():
        return False
    sha = git(d, "rev-parse", "HEAD").strip()
    prs = json.loads(run("gh", "api", f"repos/{REPO}/pulls?state=closed&per_page=50"))
    return not any(p.get("merged_at") and p["head"]["sha"] == sha for p in prs)


def start():
    d = need_clone()
    if git(d, "status", "--porcelain").strip():
        sys.exit(f"{d} 에 저장 안 된 수정이 있습니다. 내용을 보고 publish 하세요.")
    git(d, "fetch", "--quiet", "--prune", "origin")
    if ahead(d):
        sys.exit(f"{d} 에 아직 main에 안 들어간 커밋이 있습니다. 먼저 publish \"이어서 저장\" 을 하세요.")
    git(d, "checkout", "--quiet", "-B", branch(d), "origin/main")
    print("준비됨:", d)


def publish(msg):
    """커밋 → main과 합치기 → push → PR → 머지. 중간에 실패하면 다시 실행해서 이어 갈 수 있다."""
    d = need_clone()
    git(d, "fetch", "--quiet", "--prune", "origin")
    if git(d, "ls-files", "--unmerged").strip():
        sys.exit("충돌한 줄이 남아 있습니다. 고치고 git add 한 뒤 다시 publish 하세요.")
    b = branch(d)
    if git(d, "branch", "--show-current").strip() != b:
        git(d, "checkout", "--quiet", "-b", b)
    if git(d, "status", "--porcelain").strip():
        git(d, "add", "-A")
        git(d, "commit", "--quiet", "-m", msg)
    elif not ahead(d):
        sys.exit("고친 내용이 없습니다.")
    try:
        git(d, "merge", "--quiet", "--no-edit", "origin/main")   # 그 사이 다른 AI가 고친 것과 합침
    except RuntimeError:
        sys.exit(f"다른 AI가 같은 곳을 고쳤습니다. {d} 에서 충돌한 줄(<<<<<<<)을 둘 다 살려 고치고 "
                 "git add 한 뒤 publish를 다시 하세요.")
    git(d, "push", "--quiet", "--force-with-lease", "-u", "origin", b)
    owner = REPO.split("/")[0]
    prs = json.loads(run("gh", "api", f"repos/{REPO}/pulls?state=open&head={owner}:{b}"))
    pr = prs[0]["number"] if prs else json.loads(run(
        "gh", "api", f"repos/{REPO}/pulls", "-f", f"title={msg}", "-f", f"head={b}",
        "-f", "base=main", "-f", "body=공용 업무 노트 업데이트"))["number"]
    sha = git(d, "rev-parse", "HEAD").strip()
    for i in range(4):
        try:
            run("gh", "api", "-X", "PUT", f"repos/{REPO}/pulls/{pr}/merge", "-f", "merge_method=squash", "-f", f"sha={sha}")
            break
        except RuntimeError as e:
            if i == 3:
                sys.exit(f"PR #{pr}은 만들었지만 머지가 안 됐습니다. 잠시 뒤 publish를 다시 하세요. ({e})")
            time.sleep(3)
    git(d, "fetch", "--quiet", "origin", "main")
    git(d, "checkout", "--quiet", "-B", b, "origin/main")
    print(f"저장됨: PR #{pr} 머지")


def main():
    a = sys.argv[1:]
    if a and a[0] in ("-h", "--help"):
        return print(__doc__)
    try:
        if a[:1] == ["start"]:
            return start()
        if a[:1] == ["publish"] and len(a) == 2:
            return publish(a[1])
        notes = read_all()
        if not a:
            for f in HEAD_FILES:
                print(f"===== {f}\n{notes.get(f, '(없음)')}\n")
            print("다른 파일:", ", ".join(n for n in notes if n not in HEAD_FILES))
        elif a[0] == "show" and len(a) == 2:
            hit = [n for n in notes if a[1].removesuffix(".md").lower() == os.path.basename(n)[:-3].lower()]
            print(notes[hit[0]] if hit else "없는 파일. 있는 것: " + ", ".join(notes))
        elif a[0] == "search" and len(a) == 2:
            for n, s in notes.items():
                for i, l in enumerate(s.splitlines(), 1):
                    if a[1].lower() in l.lower():
                        print(f"{n}:{i}: {l}")
        else:
            sys.exit(__doc__)
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as e:
        sys.exit(f"km-notes 접속 실패: {e}")


if __name__ == "__main__":
    main()
