"""Stalled applications for UIT (STALLED_APPLICATIONS).

Question: an application is waiting on the company (forwarded, or opened but not decided). Will the company still
not have moved it 14 days from now? UIT uses the probability to decide which companies to remind first.

Data: the platform has too few seasons of company behaviour, so it is simulated (like train_forecast.py). Each
company has a hidden "responsiveness": responsive companies answer fast and rarely forget an application. What UIT
can see is noisy evidence of it: the company's past response times and share of slow answers, how long ago it last
did anything on the platform and its backlog. Response time per application is log-normal, so the longer an
application has already waited, the more likely it is forgotten. The label is whether the wait goes past 14 more
days. With --data a CSV exported from real history is used instead (features..., label).

    python ml/train_stalled.py
"""
import argparse
import json
import math
import os
import sys

import lightgbm as lgb
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.preprocessing import StandardScaler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from export_model import gbdt_json, logistic_json, write  # noqa: E402

ROOT = os.path.dirname(HERE)
MODEL_PATH = os.path.join(ROOT, "backend", "src", "main", "resources", "ml", "stalled-applications.json")
CASES_PATH = os.path.join(ROOT, "backend", "src", "test", "resources", "ml", "stalled-applications-cases.json")
REPORT_PATH = os.path.join(HERE, "reports", "stalled-metrics.json")
SEED = 20261205
HORIZON = 14            # days ahead the question is about
DEFAULT_MEDIAN = 7.0    # company with fewer than 3 past answers: what UIT would assume
DEFAULT_SLOW = 0.3
NO_ACTION_DAYS = 90.0   # company that never acted on the platform

# Same order as StalledApplicationFeatures.NAMES in Java.
FEATURES = ["days_waiting", "opened", "company_waiting", "company_answers", "company_median_days", "company_slow_share",
            "days_since_company_action", "days_to_deadline", "positions"]


def sigmoid(value):
    return 1 / (1 + math.exp(-value))


def response_days(rng, readiness, opened, backlog, deadline_passed):
    """Days from forwarding to the company's first decision; inf when the company never answers."""
    if rng.random() < sigmoid(-2.4 - 1.1 * readiness):
        return math.inf
    median = math.exp(1.6 - 0.55 * readiness) * (0.6 if opened else 1.0) * (1 + 0.06 * backlog) * (1.6 if deadline_passed else 1.0)
    return float(rng.lognormal(math.log(median), 0.85))


def sample(rng):
    """One waiting application; None when it would already be decided at the snapshot."""
    responsiveness = rng.normal()
    backlog = int(rng.poisson(1.5 + 4 * sigmoid(-responsiveness)))
    answers = int(rng.poisson(math.exp(1.4 + 0.4 * responsiveness)))
    past = [response_days(rng, responsiveness, rng.random() < 0.5, backlog, False) for _ in range(answers)]
    seen = [d for d in past if d < math.inf]
    median = float(np.median(seen)) if len(seen) >= 3 else DEFAULT_MEDIAN
    slow = sum(1 for d in past if d > HORIZON) / len(past) if len(past) >= 3 else DEFAULT_SLOW
    if answers == 0 and rng.random() < 0.5:
        last_action = NO_ACTION_DAYS
    else:
        last_action = float(min(NO_ACTION_DAYS, rng.exponential(2.5 * math.exp(-0.6 * responsiveness))))
    opened = rng.random() < sigmoid(0.3 + 0.9 * responsiveness)
    to_deadline = float(rng.integers(-30, 91))
    positions = int(rng.integers(1, 11))
    waiting = float(rng.integers(0, 31))
    total = response_days(rng, responsiveness, opened, backlog, to_deadline < 0) * (1.0 - 0.02 * min(positions, 10))
    if total <= waiting:
        return None
    features = [waiting, 1.0 if opened else 0.0, float(backlog + 1), float(answers), median, slow, last_action, to_deadline, float(positions)]
    return features, 1 if total > waiting + HORIZON else 0


def simulate(rng, rows):
    x, y = [], []
    while len(x) < rows:
        drawn = sample(rng)
        if drawn is None:
            continue
        x.append(drawn[0])
        y.append(drawn[1])
    return np.array(x, dtype=float), np.array(y)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", help="CSV of real history (features..., label)")
    args = parser.parse_args()
    rng = np.random.default_rng(SEED)
    if args.data:
        raw = np.genfromtxt(args.data, delimiter=",", skip_header=1)
        x, y, source = raw[:, :-1], raw[:, -1].astype(int), "real"
    else:
        x, y = simulate(rng, 12000)
        source = "simulated"
    order = rng.permutation(len(y))
    test, valid, train = order[: len(y) // 5], order[len(y) // 5: len(y) * 2 // 5], order[len(y) * 2 // 5:]

    # Rule UIT uses today in the report: waiting more than 14 days already.
    baseline = (x[:, FEATURES.index("days_waiting")] > HORIZON).astype(float)
    results = {"baseline_waiting_over_14_days": {"auc": roc_auc_score(y[test], baseline[test]), "brier": brier_score_loss(y[test], baseline[test])}}

    scaler = StandardScaler().fit(x[train])
    logistic = LogisticRegression(max_iter=3000).fit(scaler.transform(x[train]), y[train])
    lr = lambda rows: logistic.predict_proba(scaler.transform(rows))[:, 1]
    params = {"objective": "binary", "learning_rate": 0.05, "num_leaves": 15, "min_data_in_leaf": 40, "lambda_l2": 1.0,
              "verbose": -1, "seed": SEED, "deterministic": True, "force_row_wise": True}
    booster = lgb.train(params, lgb.Dataset(x[train], y[train], feature_name=FEATURES), num_boost_round=600,
                        valid_sets=[lgb.Dataset(x[valid], y[valid], feature_name=FEATURES)],
                        callbacks=[lgb.early_stopping(40, verbose=False)])
    gb = lambda rows: booster.predict(rows)
    for name, score in (("logistic_regression", lr), ("lightgbm", gb)):
        p = score(x[test])
        results[name] = {"auc": roc_auc_score(y[test], p), "brier": brier_score_loss(y[test], p)}

    validation = {name: brier_score_loss(y[valid], score(x[valid])) for name, score in (("logistic_regression", lr), ("lightgbm", gb))}
    chosen = min(validation, key=validation.get)
    score = gb if chosen == "lightgbm" else lr

    # Thresholds: "high" flags about the 20% most likely, "medium" the next 30%, from the validation split.
    p_valid = np.sort(score(x[valid]))
    high, medium = float(np.quantile(p_valid, 0.8)), float(np.quantile(p_valid, 0.5))
    p_test = score(x[test])
    flagged = p_test >= high
    results["high_flag"] = {"share": float(flagged.mean()), "precision": float(y[test][flagged].mean()),
                            "recall": float(y[test][flagged].sum() / max(1, y[test].sum()))}

    meta = {"name": "stalled-applications", "version": f"{source}-{SEED}-{chosen}", "trainedOn": source, "rows": int(len(train)),
            "horizonDays": HORIZON, "positiveRate": round(float(y.mean()), 4),
            "thresholds": {"high": round(high, 4), "medium": round(medium, 4)},
            "test": {"auc": results[chosen]["auc"], "brier": results[chosen]["brier"], **results["high_flag"]}}
    write(MODEL_PATH, gbdt_json(booster, FEATURES, meta) if chosen == "lightgbm" else logistic_json(scaler, logistic, FEATURES, meta))
    cases = [{"features": x[i].tolist(), "probability": float(score(x[i:i + 1])[0])} for i in test[:12]]
    write(CASES_PATH, {"cases": cases})
    report = {"source": source, "rows": int(len(y)), "positive_rate": float(y.mean()), "results": results,
              "validation_brier": validation, "deployed": chosen, "thresholds": meta["thresholds"],
              "logistic_coefficients": dict(zip(FEATURES, np.round(logistic.coef_[0], 3).tolist()))}
    os.makedirs(os.path.dirname(REPORT_PATH), exist_ok=True)
    json.dump(report, open(REPORT_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
