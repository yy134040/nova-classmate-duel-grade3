#!/usr/bin/env python3
"""把 banks/ 的三科题库集成进 src/questions.json 与 src/decks.json。

输入（由题库子代理产出，位于 repo 上一级的 banks/）：
  chinese.json / math.json / english.json / math99.json : rows 数组
      row = [题干, 正确答案, 干扰1, 干扰2, 干扰3, 解析]，row[6] 可为题型
      （判断题/数字填空/多选题/排序题/随机计算），row[7] 可为图片标识。
      随机计算行的 row[1] 是规格码（见 RANDOM_SPECS，与 src/rich.js 一致），
      出题时由游戏现场生成数字，干扰项留空。
  english-deck.json : 词卡数组 [[英文词, 中文义], ...]

输出：
  src/questions.json = [["语文 · 三上", rows], ["数学 · 三上", rows],
                        ["英语 · 三上", rows], ["数学 · 九九乘法表", rows]]
  src/decks.json     = [["三上 · 单词卡", [[词, 义], ...]]]

用法：
  python3 scripts/integrate-banks.py            # 校验并写入
  python3 scripts/integrate-banks.py --check    # 只校验不写入
可选参数 --banks <目录> 指定 banks 目录（默认 ../banks）。
"""
import argparse
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
KINDS = {"", "判断题", "数字填空", "多选题", "排序题", "单词拼写", "整题截图", "随机计算"}
# 与 src/rich.js 的 randomSpecs 保持一致
RANDOM_SPECS = {"mul9", "div9", "mulMissing", "koujue", "add3", "sub3",
                "mixedMulAdd", "mixedDivSub", "paren", "decimalAdd",
                "unitConvert", "money", "weekday"}


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def check_rows(rows, label):
    if not isinstance(rows, list) or len(rows) < 16:
        raise ValueError(f"{label}: 需要至少 16 道题（经典对决每人 8 题），实际 {len(rows) if isinstance(rows, list) else '非数组'}")
    seen = set()
    for i, row in enumerate(rows):
        where = f"{label} 第 {i + 1} 题"
        if not isinstance(row, list) or not 6 <= len(row) <= 8:
            raise ValueError(f"{where}: row 应为 6~8 个元素的数组")
        if not all(isinstance(x, str) for x in row):
            raise ValueError(f"{where}: row 元素必须都是字符串")
        prompt, answer = row[0].strip(), row[1].strip()
        if not prompt or not answer:
            raise ValueError(f"{where}: 题干和正确答案不能为空")
        kind = row[6] if len(row) > 6 else ""
        if kind not in KINDS:
            raise ValueError(f"{where}: 未知题型 {kind!r}")
        if kind in ("",) and not any(x.strip() for x in row[2:5]):
            raise ValueError(f"{where}: 单选题至少要有一个干扰项（或改题型）")
        if kind == "随机计算" and answer not in RANDOM_SPECS:
            raise ValueError(f"{where}: 随机计算规格码未知 {answer!r}")
        if kind == "判断题" and answer not in ("对", "错"):
            raise ValueError(f"{where}: 判断题正确答案应为 对/错")
        if prompt in seen:
            raise ValueError(f"{where}: 题干重复 {prompt[:30]}")
        seen.add(prompt)
    return rows


def check_deck(deck):
    if not isinstance(deck, list) or len(deck) < 8:
        raise ValueError("english-deck: 词卡至少 8 张")
    for i, card in enumerate(deck):
        if not (isinstance(card, list) and len(card) == 2 and all(isinstance(x, str) and x.strip() for x in card)):
            raise ValueError(f"english-deck 第 {i + 1} 张: 应为 [英文词, 中文义]")
    return deck


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--banks", default=str(ROOT.parent / "banks"))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    banks = pathlib.Path(args.banks)
    try:
        chinese = check_rows(load(banks / "chinese.json"), "语文")
        math = check_rows(load(banks / "math.json"), "数学")
        english = check_rows(load(banks / "english.json"), "英语")
        math99 = check_rows(load(banks / "math99.json"), "九九乘法表")
        deck = check_deck(load(banks / "english-deck.json"))
    except FileNotFoundError as e:
        print(f"题库文件未就绪: {e.filename}", file=sys.stderr)
        return 2
    except (ValueError, json.JSONDecodeError) as e:
        print(f"题库校验失败: {e}", file=sys.stderr)
        return 1
    questions = [["语文 · 三上", chinese], ["数学 · 三上", math],
                 ["英语 · 三上", english], ["数学 · 九九乘法表", math99]]
    decks = [["三上 · 单词卡", deck]]
    print(f"校验通过: 语文 {len(chinese)} / 数学 {len(math)} / 英语 {len(english)} / 九九乘法表 {len(math99)} / 词卡 {len(deck)}")
    if args.check:
        return 0
    (ROOT / "src/questions.json").write_text(json.dumps(questions, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "src/decks.json").write_text(json.dumps(decks, ensure_ascii=False, indent=1), encoding="utf-8")
    print("已写入 src/questions.json 与 src/decks.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
