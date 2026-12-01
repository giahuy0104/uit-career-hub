"""Retrieval for the help assistant (HELP_ASSISTANT).

The assistant answers only from backend/src/main/resources/help/huong-dan.md. A question is embedded and compared
with every section; the top sections go to Gemini, or, when even the best section is not close enough, the assistant
says the guide does not cover it without calling Gemini at all (no invented answers).

This script measures that step and picks the "close enough" cosine. Gemini writes 3 questions a user might ask for
each section (answerable) and 30 questions the guide cannot answer (tuition, grades, other websites, chit-chat);
saved in ml/datasets/help_questions_vi.jsonl. Split in halves: the threshold is chosen on one (best F1 for
"answerable"), Recall@k and the threshold are reported on the other.

    python ml/evaluate_help.py --env-file ../uit-career-hub-main/.env
"""
import argparse
import json
import os
import random
import re

import numpy as np

import gemini
from train_text import Embeddings

HERE = os.path.dirname(os.path.abspath(__file__))
GUIDE = os.path.join(HERE, "..", "backend", "src", "main", "resources", "help", "huong-dan.md")
QUESTIONS = os.path.join(HERE, "datasets", "help_questions_vi.jsonl")
MODEL_OUT = os.path.join(HERE, "..", "backend", "src", "main", "resources", "ml", "help-model.json")
REPORT_OUT = os.path.join(HERE, "reports", "help-metrics.json")
SEED = 20261201
TOP_K = 3

SCHEMA = {"type": "OBJECT", "properties": {"questions": {"type": "ARRAY", "items": {"type": "STRING"}}}, "required": ["questions"]}


def sections():
    text = open(GUIDE, encoding="utf-8").read()
    parts = re.split(r"^## ", text, flags=re.M)[1:]
    return [(p.split("\n", 1)[0].strip(), p.split("\n", 1)[1].strip()) for p in parts]


def questions(key, guide):
    rows = [json.loads(line) for line in open(QUESTIONS, encoding="utf-8")] if os.path.exists(QUESTIONS) else []
    have = {r["section"] for r in rows}
    system = ("Bạn tạo câu hỏi kiểm thử cho trợ lý hỏi đáp của hệ thống UIT Career Hub. Viết như người dùng thật gõ "
              "(sinh viên, doanh nghiệp hoặc cán bộ UIT), ngắn, đa dạng cách hỏi, không lặp lại nguyên văn tiêu đề.")
    for title, body in guide:
        if title in have:
            continue
        answer = gemini.generate_json(key, system, f"Viết 3 câu hỏi mà đoạn hướng dẫn sau trả lời được.\nTiêu đề: {title}\n{body}", SCHEMA)
        rows += [{"section": title, "question": q} for q in answer["questions"][:3]]
    if "__none__" not in have:
        answer = gemini.generate_json(key, system, "Viết 30 câu hỏi mà một hướng dẫn sử dụng hệ thống tuyển dụng thực tập "
                                      "KHÔNG trả lời được: học phí, điểm thi, lịch học, chính sách công ty cụ thể, lương "
                                      "một vị trí cụ thể, tin tức, chuyện ngoài lề, câu hỏi về website khác.", SCHEMA)
        rows += [{"section": "__none__", "question": q} for q in answer["questions"][:30]]
    with open(QUESTIONS, "w", encoding="utf-8", newline="\n") as out:
        for row in rows:
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", default=None)
    args = parser.parse_args()
    key = gemini.load_key(args.env_file)
    guide = sections()
    rows = questions(key, guide)
    store = Embeddings(key)
    docs = store.get([gemini.as_document(t, b) for t, b in guide])
    qs = store.get([gemini.as_query(r["question"]) for r in rows])
    titles = [t for t, _ in guide]
    sims = qs @ docs.T

    rng = random.Random(SEED)
    order = list(range(len(rows)))
    rng.shuffle(order)
    half = {i: ("val" if n % 2 == 0 else "test") for n, i in enumerate(order)}

    def part(name):
        idx = [i for i in range(len(rows)) if half[i] == name]
        best = sims[idx].max(axis=1)
        answerable = np.array([rows[i]["section"] != "__none__" for i in idx])
        return idx, best, answerable

    def f1(best, answerable, t):
        pred = best >= t
        tp, fp, fn = np.sum(pred & answerable), np.sum(pred & ~answerable), np.sum(~pred & answerable)
        p = tp / (tp + fp) if tp + fp else 0.0
        r = tp / (tp + fn) if tp + fn else 0.0
        return 2 * p * r / (p + r) if p + r else 0.0, p, r

    _, val_best, val_ans = part("val")
    threshold = float(max(np.unique(np.round(val_best, 4)), key=lambda t: (f1(val_best, val_ans, t)[0], -t)))
    test_idx, test_best, test_ans = part("test")
    test_f1, test_p, test_r = f1(test_best, test_ans, threshold)
    recall = {}
    for k in (1, TOP_K):
        hits = [rows[i]["section"] in [titles[j] for j in np.argsort(-sims[i])[:k]] for i in test_idx if rows[i]["section"] != "__none__"]
        recall[f"recall@{k}"] = float(np.mean(hits))
    none_test = [i for i in test_idx if rows[i]["section"] == "__none__"]
    report = {
        "sections": len(guide), "questions": len(rows),
        "answerable": sum(1 for r in rows if r["section"] != "__none__"), "outOfScope": sum(1 for r in rows if r["section"] == "__none__"),
        "threshold": threshold,
        "test": {**recall, "answerableF1": test_f1, "answerablePrecision": test_p, "answerableRecall": test_r,
                 "outOfScopeRefused": float(np.mean([sims[i].max() < threshold for i in none_test])) if none_test else None},
    }
    model = {"name": "help-retrieval", "version": "gemini-questions-20261201", "embedding": gemini.EMBEDDING_MODEL,
             "threshold": round(threshold, 4), "topK": TOP_K, "test": report["test"]}
    os.makedirs(os.path.dirname(REPORT_OUT), exist_ok=True)
    json.dump(report, open(REPORT_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(model, open(MODEL_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
