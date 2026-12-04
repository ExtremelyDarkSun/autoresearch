# GENERATED-BY: agent implementation, 2026-11-23 +08:00
# LAST-EDIT: 2026-12-04（只改了匹配范围：从「全文所有 Ran N tests」改为「明确标记的当前发现数区块」）
# PURPOSE: 拦住「文档里的测试计数悄悄过期」——副机 L69 实测发现文档写 1218，实际 1360。
# ORIGIN: none（新文件）。文档与代码不符是这个项目明确要抓的缺口类别之一，
#         而「测试数量」是最容易过期、最没人复查的一个数字：它只增不减，写一次就错。
# CUMULATIVE-DELTA: 2026-12-04 修一处**误匹配**：原实现扫全文 `Ran N tests`，会把文档里
#   **历史实跑记录**（例如某次回归真的 `Ran 1589 tests`）也当成当前计数要求它跟着改，
#   逼人伪造历史。现在只认明确标记的「当前测试发现数量」一行，历史读数一字不动。
"""文档里的当前测试发现数必须等于实际能发现的测试数。

为什么要专门写个测试：这个数字只增不减，**写进文档那天就开始过期**，而没人会为了核对它
去跑一遍全量自测。副机 L69 顺手量了一次，发现文档写 1218、实际 1360 —— 151 个测试的差距，
也就是说这句话已经错了一段时间没人发现。

口径（2026-12-04 起）：
- 只核对文档里**明确标记**的一行「当前测试发现数量」，不扫全文的自报数字；
- 文档里的**历史实跑**数字（如「2026-11-13 记录 Ran 1589 tests」）是历史事实，**不再参与对账**，
  也⛔ 不允许为了过测试把它们改成当前值；
- 用 `unittest.TestLoader().discover()` 只发现、不执行，与 `selftest` 打印的 `Ran N tests` 同一个量。
"""
from __future__ import annotations

import pathlib
import re
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

DOCS = {
    "QUICKSTART": ROOT / "docs" / "QUICKSTART.md",
    "REPRODUCIBILITY": ROOT / "docs" / "REPRODUCIBILITY.md",
}

# 当前发现数的唯一标记行（两份文档都必须有，且数字必须与实测一致）。
CURRENT_LINE = re.compile(r"当前测试发现数量：runtime \*\*(\d+)\*\* · 仓库 \*\*(\d+)\*\* · 合计 \*\*(\d+)\*\*")


def discovered_counts() -> tuple[int, int]:
    """返回 (kernel/autoresearch/runtime 的用例数, tests 的用例数)。"""
    loader = unittest.TestLoader()
    kernel = loader.discover(str(ROOT / "kernel" / "autoresearch" / "runtime"))
    tests = unittest.TestLoader().discover(str(ROOT / "tests"))
    return kernel.countTestCases(), tests.countTestCases()


def current_numbers(text: str) -> tuple[int, int, int] | None:
    """取文档里标记行的 (runtime, 仓库, 合计)；没有返回 None。"""
    match = CURRENT_LINE.search(text)
    if match is None:
        return None
    return tuple(int(group) for group in match.groups())


class TestDocumentedCounts(unittest.TestCase):
    def test_current_discovery_line_matches_reality(self):
        kernel_n, tests_n = discovered_counts()
        for name, path in DOCS.items():
            with self.subTest(doc=name):
                found = current_numbers(path.read_text(encoding="utf-8"))
                self.assertIsNotNone(
                    found,
                    f"{name} 里没有「当前测试发现数量：runtime **N** · 仓库 **N** · 合计 **N**」标记行；"
                    "文档结构变了就同步这一行，不要改动历史实跑读数",
                )
                self.assertEqual(
                    found,
                    (kernel_n, tests_n, kernel_n + tests_n),
                    f"{name} 里的当前计数 {found} 与实际 {(kernel_n, tests_n, kernel_n + tests_n)} 不符；"
                    f"改了测试就同步这一行（kernel={kernel_n} / tests={tests_n}）",
                )

    def test_documented_total_equals_sum(self):
        kernel_n, tests_n = discovered_counts()
        for name, path in DOCS.items():
            with self.subTest(doc=name):
                found = current_numbers(path.read_text(encoding="utf-8"))
                self.assertIsNotNone(found, f"{name} 缺少当前计数标记行")
                self.assertEqual(
                    found[2], kernel_n + tests_n,
                    f"{name} 的合计 {found[2]} 不等于 kernel({kernel_n}) + 仓库({tests_n})",
                )


if __name__ == "__main__":
    unittest.main(verbosity=2)
