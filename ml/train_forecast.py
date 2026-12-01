"""Placement forecast for UIT reports (PLACEMENT_FORECAST).

Question: of the students looking for an internship now, how many will have one by the end of the term?
Per student the model gives P(placed by the end date) from where their applications stand today; the report adds
the probabilities (expected count) and gives a 90% interval from the variance of a sum of independent Bernoullis.

Data: the platform has too few finished seasons, so a season is simulated (like train_risk.py): each student has a
hidden "readiness"; they apply over the weeks, and each application moves through forwarded -> interview -> offer
with chances that rise with readiness. A snapshot is taken at a random week; the label is whether the student is
placed by the end. With --data a CSV exported from real seasons is used instead (features..., label).

    python ml/train_forecast.py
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
MODEL_PATH = os.path.join(ROOT, "backend", "src", "main", "resources", "ml", "placement-forecast.json")
CASES_PATH = os.path.join(ROOT, "backend", "src", "test", "resources", "ml", "placement-forecast-cases.json")
REPORT_PATH = os.path.join(HERE, "reports", "forecast-metrics.json")
SEED = 20261201
SEASON_WEEKS = 16

# Same order as PlacementForecastFeatures.NAMES in Java.
FEATURES = ["applications", "active_applications", "forwarded", "interviews", "offers", "rejections",
            "best_stage", "weeks_since_first", "weeks_left", "gpa", "skills", "has_verified_cv"]


def sigmoid(value):
    return 1 / (1 + math.exp(-value))


def simulate_student(rng, snapshot):
    """One student's season; returns (features at the snapshot week, placed by the end)."""
    readiness = rng.normal()
    gpa = float(np.clip(2.8 + 0.45 * readiness + rng.normal(0, 0.35), 1.5, 4.0))
    skills = int(np.clip(round(3 + 2 * readiness + rng.normal(0, 2)), 0, 15))
    verified_cv = rng.random() < sigmoid(1.2 + 0.8 * readiness)
    rate = math.exp(-0.6 + 0.35 * readiness) * (1.0 if verified_cv else 0.3)   # applications per week
    apps = []          # (week sent, stage reached by week: list of (week, stage))
    placed_week = None
    for week in range(SEASON_WEEKS):
        if placed_week is not None:
            break
        for _ in range(rng.poisson(rate)):
            events = [(week, 0)]   # 0 sent
            t = week
            if rng.random() < sigmoid(1.0 + 0.4 * readiness):                 # UIT forwards
                t += 1 + rng.poisson(0.5); events.append((t, 1))
                if rng.random() < sigmoid(-0.6 + 0.9 * readiness + 0.08 * skills):   # interview
                    t += 1 + rng.poisson(1.0); events.append((t, 2))
                    if rng.random() < sigmoid(-0.4 + 1.0 * readiness):        # offer
                        t += 1 + rng.poisson(0.7); events.append((t, 3))
                        if rng.random() < 0.85:                                # accepted and confirmed
                            t += 1; events.append((t, 4))
                    else:
                        t += 1 + rng.poisson(0.7); events.append((t, -1))     # rejected after interview
                else:
                    t += 1 + rng.poisson(1.0); events.append((t, -1))         # not suitable
            else:
                events.append((t + 1, -1))
            apps.append(events)
            done = [e for e in events if e[1] == 4]
            if done:
                placed_week = min(placed_week if placed_week is not None else 99, done[0][0])
    seen = [[e for e in events if e[0] <= snapshot] for events in apps if events[0][0] <= snapshot]
    stages = [max(s for _, s in events) if any(s >= 0 for _, s in events) else 0 for events in seen]
    rejected = [any(s == -1 for _, s in events) for events in seen]
    placed_now = any(s == 4 for events in seen for _, s in events)
    first = min((events[0][0] for events in seen), default=None)
    features = [
        len(seen),
        sum(1 for r, events in zip(rejected, seen) if not r and not any(s == 4 for _, s in events)),
        sum(1 for st in stages if st >= 1),
        sum(1 for st in stages if st >= 2),
        sum(1 for st in stages if st >= 3),
        sum(rejected),
        max(stages, default=-1) + 1,          # 0 none, 1 sent, 2 forwarded, 3 interview, 4 offer, 5 placed
        float(snapshot - first) if first is not None else 0.0,
        float(SEASON_WEEKS - snapshot),
        gpa,
        skills,
        1.0 if verified_cv else 0.0,
    ]
    return features, placed_now, placed_week is not None and placed_week <= SEASON_WEEKS


def simulate(rng, students):
    rows, labels = [], []
    while len(rows) < students:
        snapshot = int(rng.integers(2, SEASON_WEEKS - 2))
        features, placed_now, label = simulate_student(rng, snapshot)
        if placed_now:
            continue   # already placed students are counted as placed, not predicted
        rows.append(features)
        labels.append(1 if label else 0)
    return np.array(rows, dtype=float), np.array(labels)


def interval(probabilities, z=1.645):
    mean = float(np.sum(probabilities))
    sd = float(np.sqrt(np.sum(probabilities * (1 - probabilities))))
    return mean, max(0.0, mean - z * sd), mean + z * sd


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", help="CSV of real seasons (features..., label)")
    args = parser.parse_args()
    rng = np.random.default_rng(SEED)
    if args.data:
        raw = np.genfromtxt(args.data, delimiter=",", skip_header=1)
        x, y, source = raw[:, :-1], raw[:, -1].astype(int), "real"
    else:
        x, y = simulate(rng, 6000)
        source = "simulated"
    order = rng.permutation(len(y))
    test, valid, train = order[: len(y) // 5], order[len(y) // 5: len(y) * 2 // 5], order[len(y) * 2 // 5:]

    # Baseline UIT could compute today: placed if the student already has an interview.
    baseline = (x[:, FEATURES.index("best_stage")] >= 3).astype(float)
    results = {"baseline_has_interview": {"auc": roc_auc_score(y[test], baseline[test]), "brier": brier_score_loss(y[test], baseline[test])}}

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

    # Chosen on validation by Brier score: the report sums probabilities, so calibration matters more than ranking.
    validation = {name: brier_score_loss(y[valid], score(x[valid])) for name, score in (("logistic_regression", lr), ("lightgbm", gb))}
    chosen = min(validation, key=validation.get)
    score = gb if chosen == "lightgbm" else lr

    # Cohort check: 200 test-like cohorts of 150 students, does the 90% interval cover the true count?
    cohort_rng = np.random.default_rng(SEED + 1)
    covered, errors = 0, []
    p_test = score(x[test])
    for _ in range(200):
        pick = cohort_rng.choice(len(test), size=150, replace=False)
        mean, low, high = interval(p_test[pick])
        actual = int(y[test][pick].sum())
        covered += low <= actual <= high
        errors.append(abs(mean - actual) / 150)
    results["cohorts"] = {"intervalCoverage90": covered / 200, "meanAbsErrorShare": float(np.mean(errors))}

    meta = {"name": "placement-forecast", "version": f"{source}-{SEED}-{chosen}", "trainedOn": source, "rows": int(len(train)),
            "seasonWeeks": SEASON_WEEKS, "positiveRate": round(float(y.mean()), 4),
            "test": {"auc": results[chosen]["auc"], "brier": results[chosen]["brier"], **results["cohorts"]}}
    write(MODEL_PATH, gbdt_json(booster, FEATURES, meta) if chosen == "lightgbm" else logistic_json(scaler, logistic, FEATURES, meta))
    cases = [{"features": x[i].tolist(), "probability": float(score(x[i:i + 1])[0])} for i in test[:12]]
    write(CASES_PATH, {"cases": cases})
    report = {"source": source, "rows": int(len(y)), "positive_rate": float(y.mean()), "results": results,
              "validation_brier": validation, "deployed": chosen,
              "logistic_coefficients": dict(zip(FEATURES, np.round(logistic.coef_[0], 3).tolist()))}
    os.makedirs(os.path.dirname(REPORT_PATH), exist_ok=True)
    json.dump(report, open(REPORT_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
