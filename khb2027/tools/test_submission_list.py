"""Local structural checks; supply the retained template with KHB_LIST_TEMPLATE.

Run with a Python 3 runtime. Uses only the standard library and PowerShell.
Visual pagination must additionally be checked in Word.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import zipfile
import xml.etree.ElementTree as ET

NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
SCRIPT = Path(__file__).with_name("New-SubmissionList.ps1")
TEMPLATE = Path(os.environ.get("KHB_LIST_TEMPLATE", "missing-template"))
SHELL = os.environ.get("KHB_LIST_POWERSHELL") or shutil.which("powershell") or shutil.which("pwsh")


def sample(count):
    rounds = []
    for r, label in enumerate(["リーグ戦①", "リーグ戦②", "リーグ戦③", "準決勝", "決勝戦"]):
        poems = []
        for team in range(count):
            for position in (["先鋒", "次鋒", "中堅", "副将", "大将"] if r == 4 else ["先鋒", "中堅", "大将"]):
                poems.append(dict(number=len(poems) + 1, team=f"試験チーム{team + 1}", position=position,
                                  poem=f"試験句{r + 1}・{team + 1}・{position}〈&〉𠮷", author=f"試験作者{position}"))
        rounds.append(dict(label=label, title=f"試験兼題{r + 1}", poems=poems))
    return dict(schema="khb2027-submission-list-v1", competitionName="関西俳句バトル2027", teamCount=count, rounds=rounds)


def text(node):
    return "".join(t.text or "" for t in node.findall(".//w:t", NS))


@unittest.skipUnless(TEMPLATE.is_file() and SHELL, "Set KHB_LIST_TEMPLATE and install PowerShell")
class SubmissionList(unittest.TestCase):
    def generate(self, count, directory):
        data = sample(count)
        data_path = Path(directory) / "data.json"
        output = Path(directory) / "named.docx"
        data_path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        result = subprocess.run([SHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(SCRIPT), "-DataPath", str(data_path),
                                 "-TemplatePath", str(TEMPLATE), "-OutputPath", str(output)],
                                capture_output=True, encoding="utf-8", errors="replace", timeout=60)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return data, output

    def test_template_preservation_order_and_page_boundaries(self):
        original_hash = hashlib.sha256(TEMPLATE.read_bytes()).hexdigest()
        for count, page_count in [(1, 5), (10, 6), (11, 10), (21, 16)]:
            with self.subTest(count=count), tempfile.TemporaryDirectory() as directory:
                data, output = self.generate(count, directory)
                with zipfile.ZipFile(TEMPLATE) as original, zipfile.ZipFile(output) as generated:
                    self.assertEqual(set(original.namelist()), set(generated.namelist()))
                    for part in original.namelist():
                        if part not in ("word/document.xml", "word/settings.xml"):
                            self.assertEqual(original.read(part), generated.read(part), part)
                    doc = ET.fromstring(generated.read("word/document.xml"))
                    tables = doc.findall("w:body/w:tbl", NS)
                    self.assertEqual(len(tables), page_count)
                    flat = [p for r in data["rounds"] for p in r["poems"]]
                    recovered = []
                    ti = 0
                    for round in data["rounds"]:
                        for start in range(0, len(round["poems"]), 30):
                            rows = tables[ti].findall("w:tr", NS)
                            for slot in range(30):
                                values = [text(row.findall("w:tc", NS)[29 - slot]) for row in rows]
                                index = start + slot
                                if index < len(round["poems"]):
                                    p = round["poems"][index]
                                    self.assertEqual(values, [str(p["number"]), "", p["poem"], p["team"], p["author"]])
                                    recovered.append(p)
                                else:
                                    self.assertEqual(values, [""] * 5)
                            ti += 1
                    self.assertEqual(recovered, flat)
                    self.assertEqual(ET.tostring(doc.find("w:body/w:sectPr", NS)),
                                     ET.tostring(ET.fromstring(original.read("word/document.xml")).find("w:body/w:sectPr", NS)))
                    self.assertNotIn("「」", text(doc))
                    self.assertNotIn("立命館", text(doc))
                    self.assertEqual(len(doc.findall(".//w:tbl", NS)), page_count)
        self.assertEqual(hashlib.sha256(TEMPLATE.read_bytes()).hexdigest(), original_hash)

    def test_existing_output_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            _, output = self.generate(1, directory)
            before = output.read_bytes()
            result = subprocess.run([SHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(SCRIPT), "-DataPath", str(Path(directory) / "data.json"),
                                     "-TemplatePath", str(TEMPLATE), "-OutputPath", str(output)], capture_output=True, timeout=60)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(output.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
