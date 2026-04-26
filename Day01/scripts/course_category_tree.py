import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[1]
HELPER_SCRIPT = ROOT_DIR / "scripts" / "course-category-tree-helper.js"
DEFAULT_OUTPUT = Path(r"D:\PranavData\NIELIT Courses\course-category-tree.txt")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Export all courses and the Course Category -> Courses tree "
            "from the NIELIT dashboard into text and JSON files."
        )
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_OUTPUT),
        help="Text output path. JSON will be saved beside it with the same base name.",
    )
    parser.add_argument(
        "--login-url",
        default="https://uat.nielit.gov.in/adminLogin",
        help="Login URL for the dashboard.",
    )
    parser.add_argument(
        "--dashboard-url",
        default="https://uat.nielit.gov.in/Dashboard",
        help="Dashboard URL to open after OTP.",
    )
    parser.add_argument(
        "--username",
        default="Pranav",
        help="Login username.",
    )
    parser.add_argument(
        "--password",
        default="nielit@123456",
        help="Login password.",
    )
    parser.add_argument(
        "--headless",
        action="store_true",
        help="Run browser in headless mode. Default is visible browser for manual OTP.",
    )
    return parser.parse_args()


def ensure_prerequisites() -> None:
    node_path = shutil.which("node")
    if not node_path:
        raise RuntimeError("Node.js was not found in PATH.")

    if not HELPER_SCRIPT.exists():
        raise RuntimeError(f"Helper script not found: {HELPER_SCRIPT}")


def build_text_report(payload: dict) -> str:
    generated_at = payload.get("generatedAt", datetime.now().isoformat())
    all_courses = payload.get("allCourses", [])
    category_tree = payload.get("categoryTree", [])

    lines = [
        "NIELIT COURSE CATEGORY TREE",
        f"Generated At: {generated_at}",
        f"Dashboard URL: {payload.get('dashboardUrl', '')}",
        f"Total Unique Courses: {len(all_courses)}",
        f"Total Course Categories: {len(category_tree)}",
        "",
        "ALL COURSES",
    ]

    if all_courses:
        for index, course in enumerate(all_courses, start=1):
            lines.append(f"{index}. {course}")
    else:
        lines.append("No courses found.")

    lines.extend(["", "COURSE CATEGORY -> COURSES"])

    if category_tree:
        for item in category_tree:
            category = item.get("category", "").strip() or "Unnamed Category"
            courses = item.get("courses", [])
            lines.append(f"- {category} ({len(courses)})")
            if courses:
                for course in courses:
                    lines.append(f"  - {course}")
            else:
                lines.append("  - No courses found")
            lines.append("")
    else:
        lines.append("No categories found.")

    return "\n".join(lines).rstrip() + "\n"


def run_helper(args: argparse.Namespace, json_output: Path) -> None:
    command = [
        "node",
        str(HELPER_SCRIPT),
        "--json-out",
        str(json_output),
        "--login-url",
        args.login_url,
        "--dashboard-url",
        args.dashboard_url,
        "--username",
        args.username,
        "--password",
        args.password,
        "--headless",
        "true" if args.headless else "false",
    ]

    print("Opening browser and waiting for OTP completion...")
    subprocess.run(command, cwd=ROOT_DIR, check=True)


def main() -> int:
    args = parse_args()
    ensure_prerequisites()

    text_output = Path(args.output).resolve()
    text_output.parent.mkdir(parents=True, exist_ok=True)
    json_output = text_output.with_suffix(".json")

    with tempfile.TemporaryDirectory(prefix="course-tree-") as temp_dir:
        temp_json = Path(temp_dir) / "course-tree.json"
        run_helper(args, temp_json)

        payload = json.loads(temp_json.read_text(encoding="utf-8"))
        report = build_text_report(payload)

    text_output.write_text(report, encoding="utf-8")
    json_output.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print("")
    print(f"Text report saved to: {text_output}")
    print(f"JSON report saved to: {json_output}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as error:
        print(f"Helper process failed with exit code {error.returncode}.", file=sys.stderr)
        raise SystemExit(error.returncode)
    except Exception as error:  # pragma: no cover
        print(f"Failed to export course category tree: {error}", file=sys.stderr)
        raise SystemExit(1)
