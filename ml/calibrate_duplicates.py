"""Calibrate near-duplicate job detection (DUPLICATE_JOBS).

A repost is the same job rewritten: new title order, sentences reordered or reworded, a line added or dropped.
Gemini writes one repost for each of 80 synthetic posts (saved in ml/datasets/job_reposts_vi.jsonl, so later runs
reuse them). Every post is embedded as a document, like the backend does for search. Positive pairs are
(original, repost); negative pairs are two different posts, including posts of the same category.

The cosine threshold is chosen on the validation half (best F1) and reported on the test half, next to the
word-overlap (Jaccard) rule used by the moderation checks, which only sees copies that keep the same words.

    python ml/calibrate_duplicates.py --env-file ../uit-career-hub-main/.env
"""
import argparse
import json
import os
import random
import re

import numpy as np

import gemini
from train_text import CACHE, Embeddings  # same embedding cache as train_text.py

HERE = os.path.dirname(os.path.abspath(__file__))
JOBS = os.path.join(HERE, "datasets", "jobs_synthetic_vi.jsonl")
REPOSTS = os.path.join(HERE, "datasets", "job_reposts_vi.jsonl")
MODEL_OUT = os.path.join(HERE, "..", "backend", "src", "main", "resources", "ml", "duplicate-model.json")
REPORT_OUT = os.path.join(HERE, "reports", "duplicate-metrics.json")
SAMPLE = 80
SEED = 20261201

REPOST_SYSTEM = """Bạn giúp tạo dữ liệu kiểm thử. Với mỗi tin tuyển dụng thực tập được đưa, hãy viết lại thành một tin
"đăng lại" của CÙNG công việc như một doanh nghiệp thật hay làm: đổi cách đặt tiêu đề, đảo thứ tự câu, dùng từ đồng
nghĩa, có thể thêm hoặc bỏ một câu không quan trọng. Giữ nguyên công việc, kỹ năng và yêu cầu chính. Tiếng Việt.
Trả về đúng "index" của tin gốc."""

SCHEMA = {"type": "OBJECT", "properties": {"items": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
    "index": {"type": "INTEGER"}, "title": {"type": "STRING"}, "description": {"type": "STRING"},
    "requirements": {"type": "STRING"}}, "required": ["index", "title", "description", "requirements"]}}},
    "required": ["items"]}


def words(text):
    return set(re.findall(r"\w+", text.lower()))


def jaccard(a, b):
    a, b = words(a), words(b)
    return len(a & b) / len(a | b) if a and b else 0.0


def document(job):
    return gemini.as_document(job["title"], f"{job['description']} {job['requirements']}")


def body(job):
    return f"{job['description']} {job['requirements']}"


def reposts(key, jobs, picked):
    done = {}
    if os.path.exists(REPOSTS):
        for line in open(REPOSTS, encoding="utf-8"):
            row = json.loads(line)
            done[row["source"]] = row
    todo = [i for i in picked if i not in done]
    for start in range(0, len(todo), 10):
        chunk = todo[start:start + 10]
        user = "\n\n".join(f"<tin index=\"{i}\">\nTiêu đề: {jobs[i]['title']}\nMô tả: {jobs[i]['description']}\n"
                           f"Yêu cầu: {jobs[i]['requirements']}\n</tin>" for i in chunk)
        answer = gemini.generate_json(key, REPOST_SYSTEM, user, SCHEMA)
        for item in answer["items"]:
            if item["index"] in chunk:
                done[item["index"]] = {"source": item["index"], "title": item["title"],
                                       "description": item["description"], "requirements": item["requirements"]}
        with open(REPOSTS, "w", encoding="utf-8", newline="\n") as out:
            for source in sorted(done):
                out.write(json.dumps(done[source], ensure_ascii=False) + "\n")
    return {i: done[i] for i in picked if i in done}


def prf(scores, labels, threshold):
    predicted = scores >= threshold
    tp = int(np.sum(predicted & labels))
    fp = int(np.sum(predicted & ~labels))
    fn = int(np.sum(~predicted & labels))
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"precision": precision, "recall": recall, "f1": f1, "falsePositives": fp, "pairs": int(len(labels))}


def best(scores, labels):
    candidates = np.unique(np.round(scores[labels], 4))
    return max(candidates, key=lambda t: (prf(scores, labels, t)["f1"], t))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", default=None)
    args = parser.parse_args()
    key = gemini.load_key(args.env_file)
    jobs = [json.loads(line) for line in open(JOBS, encoding="utf-8")]
    rng = random.Random(SEED)
    picked = sorted(rng.sample(range(len(jobs)), SAMPLE))
    copies = reposts(key, jobs, picked)
    sources = sorted(copies)

    store = Embeddings(key)
    originals = store.get([document(j) for j in jobs])
    copy_vectors = dict(zip(sources, store.get([document(copies[i]) for i in sources])))

    # Split by original post, so no post is in both halves.
    order = list(range(len(jobs)))
    rng.shuffle(order)
    half = {i: ("val" if n % 2 == 0 else "test") for n, i in enumerate(order)}

    def pairs(part):
        cos, jac, label = [], [], []
        members = [i for i in range(len(jobs)) if half[i] == part]
        for i in sources:
            if half[i] != part:
                continue
            cos.append(float(originals[i] @ copy_vectors[i]))
            jac.append(jaccard(body(jobs[i]), body(copies[i])))
            label.append(True)
            for j in members:   # the repost against every other post of the half
                if j != i:
                    cos.append(float(copy_vectors[i] @ originals[j]))
                    jac.append(jaccard(body(copies[i]), body(jobs[j])))
                    label.append(False)
        for a in range(len(members)):
            for b in range(a + 1, len(members)):
                i, j = members[a], members[b]
                cos.append(float(originals[i] @ originals[j]))
                jac.append(jaccard(body(jobs[i]), body(jobs[j])))
                label.append(False)
        return np.array(cos), np.array(jac), np.array(label)

    val_cos, val_jac, val_y = pairs("val")
    test_cos, test_jac, test_y = pairs("test")
    threshold = float(best(val_cos, val_y))
    rule = 0.8   # the moderation rule's Jaccard threshold
    same_category = [float(originals[i] @ originals[j]) for i in range(len(jobs)) for j in range(i + 1, len(jobs))
                     if jobs[i]["category"] == jobs[j]["category"]]
    report = {
        "sample": {"reposts": len(sources), "posts": len(jobs), "validationPairs": int(len(val_y)), "testPairs": int(len(test_y))},
        "threshold": threshold,
        "test": {
            "embedding": prf(test_cos, test_y, threshold),
            "jaccardRule": prf(test_jac, test_y, rule),
        },
        "distribution": {
            "repostCosineMedian": float(np.median(np.concatenate([val_cos[val_y], test_cos[test_y]]))),
            "sameCategoryCosineP99": float(np.percentile(same_category, 99)),
            "repostJaccardMedian": float(np.median(np.concatenate([val_jac[val_y], test_jac[test_y]]))),
        },
    }
    model = {"name": "duplicate-jobs", "version": "gemini-reposts-20261201", "embedding": gemini.EMBEDDING_MODEL,
             "threshold": round(threshold, 4), "test": report["test"]["embedding"], "trainedOn": "gemini-generated"}
    os.makedirs(os.path.dirname(REPORT_OUT), exist_ok=True)
    json.dump(report, open(REPORT_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(model, open(MODEL_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
