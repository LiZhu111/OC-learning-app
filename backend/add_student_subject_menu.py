from pathlib import Path


index_path = Path(__file__).resolve().parents[1] / "index.html"
source = index_path.read_text(encoding="utf-8")
old = "[['开始计划中的练习','startplan'],"
new = "[['选择科目开始练习','map'],['开始计划中的练习','startplan'],"
if old not in source:
    raise SystemExit("Could not find the student menu")
index_path.write_text(source.replace(old, new, 1), encoding="utf-8")
print("Added direct subject selection to the student menu.")
