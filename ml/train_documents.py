"""Document type classifier for UIT document verification (DOCUMENT_CHECK).

Students upload PDFs declared as CV, TRANSCRIPT (bảng điểm), STUDENT_CONFIRMATION (giấy xác nhận sinh viên) or
OTHER. UIT checks the file is what it claims. This trains a multinomial logistic regression on binary word features
of the PDF text; the backend runs it on text read on the server (PDFBox), so the document never leaves it.

Data: no licensed corpus of Vietnamese student documents exists, so Gemini writes realistic texts of each type,
with made-up names (ml/datasets/documents_synthetic_vi.jsonl, reused on later runs). Split 60/20/20 per class;
the regularisation C is chosen on validation, results reported on test next to a keyword baseline.

    python ml/train_documents.py --env-file ../uit-career-hub-main/.env
"""
import argparse
import json
import os
import random
import re

import numpy as np
from sklearn.feature_selection import chi2
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss

import gemini

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "datasets", "documents_synthetic_vi.jsonl")
MODEL_OUT = os.path.join(HERE, "..", "backend", "src", "main", "resources", "ml", "document-classifier.json")
CASES_OUT = os.path.join(HERE, "..", "backend", "src", "test", "resources", "ml", "document-cases.json")
REPORT_OUT = os.path.join(HERE, "reports", "document-metrics.json")
CLASSES = ["CV", "TRANSCRIPT", "STUDENT_CONFIRMATION", "OTHER"]
PER_CLASS = 30
VOCAB = 400
SEED = 20261201

PROMPTS = {
    "CV": "CV xin việc/thực tập của sinh viên ngành CNTT (họ tên, liên hệ, mục tiêu, học vấn, kỹ năng, dự án, kinh nghiệm, hoạt động). Đa dạng cách trình bày, có bản tiếng Anh xen kẽ.",
    "TRANSCRIPT": "bảng điểm / kết quả học tập của sinh viên một trường đại học CNTT (mã môn, tên môn, số tín chỉ, điểm hệ 10 và hệ 4, điểm trung bình học kỳ, tích lũy, xếp loại).",
    "STUDENT_CONFIRMATION": "giấy xác nhận sinh viên do phòng công tác sinh viên của trường cấp (quốc hiệu, tiêu ngữ, xác nhận đang học, khóa, ngành, lý do xác nhận, ngày ký, chức vụ người ký).",
    "OTHER": "tài liệu khác sinh viên có thể tải nhầm: thư giới thiệu, chứng chỉ ngoại ngữ, đơn xin nghỉ học, hóa đơn, bài báo cáo môn học, thời khóa biểu, hợp đồng thuê nhà, giấy khám sức khỏe.",
}

SYSTEM = """Bạn tạo dữ liệu kiểm thử: viết nội dung chữ của các tài liệu PDF như thật, bằng tiếng Việt (có thể xen tiếng
Anh nếu tự nhiên). Dùng tên người, mã số, trường, công ty hư cấu. Mỗi tài liệu 80-250 từ, không dùng markdown.
Mỗi tài liệu phải khác nhau về bố cục và chi tiết."""

SCHEMA = {"type": "OBJECT", "properties": {"documents": {"type": "ARRAY", "items": {"type": "STRING"}}}, "required": ["documents"]}

WORD = re.compile(r"\w+")

# Baseline: the type whose keywords appear most (ties and no hit -> OTHER).
KEYWORDS = {
    "CV": ["kỹ", "năng", "dự", "án", "kinh", "nghiệm", "mục", "tiêu", "skills", "projects", "experience"],
    "TRANSCRIPT": ["bảng", "điểm", "tín", "chỉ", "học", "phần", "trung", "bình", "tích", "lũy", "gpa"],
    "STUDENT_CONFIRMATION": ["xác", "nhận", "giấy", "hiện", "đang", "là", "sinh", "viên", "cộng", "hòa", "phòng"],
}


def tokens(text):
    return WORD.findall(text.lower())


def generate(key):
    rows = [json.loads(line) for line in open(DATA, encoding="utf-8")] if os.path.exists(DATA) else []
    for label in CLASSES:
        while sum(1 for r in rows if r["label"] == label) < PER_CLASS:
            answer = gemini.generate_json(key, SYSTEM, f"Viết 5 tài liệu loại: {PROMPTS[label]}", SCHEMA)
            rows += [{"label": label, "text": t} for t in answer["documents"] if len(t.split()) >= 30]
            with open(DATA, "w", encoding="utf-8", newline="\n") as out:
                for row in rows:
                    out.write(json.dumps(row, ensure_ascii=False) + "\n")
            print(label, sum(1 for r in rows if r["label"] == label))
    return rows


def split(rows):
    rng = random.Random(SEED)
    parts = {"train": [], "val": [], "test": []}
    for label in CLASSES:
        items = [r for r in rows if r["label"] == label][:PER_CLASS]
        rng.shuffle(items)
        n = len(items)
        parts["train"] += items[:int(0.6 * n)]
        parts["val"] += items[int(0.6 * n):int(0.8 * n)]
        parts["test"] += items[int(0.8 * n):]
    return parts


def matrix(rows, vocab):
    index = {w: i for i, w in enumerate(vocab)}
    x = np.zeros((len(rows), len(vocab)))
    for r, row in enumerate(rows):
        for t in set(tokens(row["text"])):
            if t in index:
                x[r, index[t]] = 1.0
    return x


def keyword_predict(text):
    words = tokens(text)
    scores = {label: sum(words.count(k) for k in keys) for label, keys in KEYWORDS.items()}
    best = max(scores, key=scores.get)
    return best if scores[best] > 0 and list(scores.values()).count(scores[best]) == 1 else "OTHER"


def report(truth, predicted):
    truth, predicted = np.array(truth), np.array(predicted)
    per_class = {}
    for label in CLASSES:
        tp = int(np.sum((predicted == label) & (truth == label)))
        fp = int(np.sum((predicted == label) & (truth != label)))
        fn = int(np.sum((predicted != label) & (truth == label)))
        p = tp / (tp + fp) if tp + fp else 0.0
        r = tp / (tp + fn) if tp + fn else 0.0
        per_class[label] = {"precision": p, "recall": r, "f1": 2 * p * r / (p + r) if p + r else 0.0}
    return {"accuracy": float(np.mean(truth == predicted)), "macroF1": float(np.mean([c["f1"] for c in per_class.values()])),
            "perClass": per_class}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", default=None)
    args = parser.parse_args()
    rows = generate(gemini.load_key(args.env_file))
    parts = split(rows)

    # Vocabulary from training texts only: words in >= 2 documents, top VOCAB by chi-squared with the label.
    counts = {}
    for row in parts["train"]:
        for t in set(tokens(row["text"])):
            counts[t] = counts.get(t, 0) + 1
    candidates = sorted(w for w, c in counts.items() if c >= 2)
    x_all = matrix(parts["train"], candidates)
    y_train = np.array([CLASSES.index(r["label"]) for r in parts["train"]])
    scores, _ = chi2(x_all, y_train)
    order = np.argsort(-np.nan_to_num(scores), kind="stable")[:VOCAB]
    vocab = [candidates[i] for i in sorted(order)]

    x_train, x_val, x_test = (matrix(parts[p], vocab) for p in ("train", "val", "test"))
    y_val = [r["label"] for r in parts["val"]]
    # Best validation macro-F1; ties (common on a small set) go to the lower log-loss, so probabilities are usable.
    y_val_index = np.array([CLASSES.index(label) for label in y_val])
    best_c, best_score, model = None, None, None
    for c in [0.03, 0.1, 0.3, 1.0, 3.0, 10.0]:
        candidate = LogisticRegression(C=c, max_iter=5000).fit(x_train, y_train)
        f1 = report(y_val, [CLASSES[i] for i in candidate.predict(x_val)])["macroF1"]
        loss = log_loss(y_val_index, candidate.predict_proba(x_val), labels=candidate.classes_)
        score = (round(f1, 6), -loss)
        if best_score is None or score > best_score:
            best_c, best_score, model = c, score, candidate

    y_test = [r["label"] for r in parts["test"]]
    metrics = {
        "rows": {p: len(parts[p]) for p in parts},
        "chosenC": best_c,
        "validation": {"macroF1": best_score[0], "logLoss": -best_score[1]},
        "test": {
            "keywords": report(y_test, [keyword_predict(r["text"]) for r in parts["test"]]),
            "logisticRegression": report(y_test, [CLASSES[i] for i in model.predict(x_test)]),
        },
    }
    out = {"name": "document-classifier", "version": "gemini-generated-20261201", "trainedOn": "gemini-generated",
           "classes": [CLASSES[i] for i in model.classes_], "vocabulary": vocab,
           "coef": model.coef_.tolist(), "intercept": model.intercept_.tolist(),
           "test": {"accuracy": metrics["test"]["logisticRegression"]["accuracy"],
                    "macroF1": metrics["test"]["logisticRegression"]["macroF1"]}}
    cases = [{"text": r["text"], "probabilities": model.predict_proba(matrix([r], vocab))[0].tolist()}
             for r in parts["test"][::6]]
    for path, data in ((MODEL_OUT, out), (CASES_OUT, {"classes": out["classes"], "cases": cases}), (REPORT_OUT, metrics)):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=None if path == MODEL_OUT else 1)
    print(json.dumps(metrics["test"], ensure_ascii=False, indent=1)[:2500])


if __name__ == "__main__":
    main()
