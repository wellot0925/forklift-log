# 형 현장 말투 시험 질문 엑셀(시험질문_형.xlsx)을 읽어 JSON 으로 내보냄 (질문 칸이 채워진 줄만).
# node 쪽(field-questions.mjs)이 부름 — 새 npm 패키지 없이 엑셀을 읽으려고 python openpyxl 을 씀.
#   python -X utf8 read_field_questions.py <엑셀 경로>
import json, sys
import openpyxl

COLS = {"번호": "no", "모델": "model", "질문": "q", "실제 원인/답": "answer", "맞는 쪽": "pages", "메모": "memo"}


def main(path):
    ws = openpyxl.load_workbook(path, data_only=True, read_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    head = [str(h or "").strip() for h in next(rows)]
    idx = {COLS[h]: i for i, h in enumerate(head) if h in COLS}
    out = []
    for r in rows:
        get = lambda k: (str(r[idx[k]]).strip() if k in idx and idx[k] < len(r) and r[idx[k]] is not None else "")
        q = get("q")
        no = get("no")
        if not q or not no.replace(".0", "").isdigit():  # 안내 줄·빈 줄 건너뜀
            continue
        out.append({"no": int(float(no)), "model": get("model") or "D35S-7", "q": q,
                    "answer": get("answer"), "pages": get("pages"), "memo": get("memo")})
    sys.stdout.write(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
