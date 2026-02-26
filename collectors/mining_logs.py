import json
import os
from datetime import datetime, timedelta
import config


async def collect(days: int = 30, recent: int = 20):
    daily = _daily_stats(days)
    recents = _recent_successes(recent)
    today_str = datetime.now().strftime("%Y-%m-%d")
    today_count = next((d["count"] for d in daily if d["date"] == today_str), 0)
    return {
        "daily": daily,
        "recent": recents,
        "today_count": today_count,
    }


def _daily_stats(days: int):
    results = []
    today = datetime.now().date()
    for i in range(days):
        d = today - timedelta(days=i)
        date_str = d.strftime("%Y-%m-%d")
        filepath = os.path.join(config.SUCCESS_LOG_DIR, f"{date_str}.jsonl")
        if not os.path.exists(filepath):
            results.append({"date": date_str, "count": 0, "avg_ghps": 0})
            continue
        count = 0
        total_ghps = 0.0
        try:
            with open(filepath, "r") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        entry = json.loads(line)
                        if entry.get("result") == "found":
                            count += 1
                            total_ghps += entry.get("ghps", 0)
                    except json.JSONDecodeError:
                        continue
        except Exception:
            pass
        avg_ghps = round(total_ghps / count, 4) if count > 0 else 0
        results.append({"date": date_str, "count": count, "avg_ghps": avg_ghps})

    results.reverse()
    return results


def _recent_successes(n: int):
    files = sorted(
        [f for f in os.listdir(config.SUCCESS_LOG_DIR) if f.endswith(".jsonl")],
        reverse=True,
    )
    entries = []
    for fname in files:
        if len(entries) >= n:
            break
        filepath = os.path.join(config.SUCCESS_LOG_DIR, fname)
        try:
            with open(filepath, "r") as f:
                lines = f.readlines()
            for line in reversed(lines):
                if len(entries) >= n:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                    if entry.get("result") == "found":
                        entries.append({
                            "ts": entry.get("ts", ""),
                            "height": entry.get("height", 0),
                            "main_height": entry.get("main_height", 0),
                            "ghps": round(entry.get("ghps", 0), 4),
                            "elapsed_ms": round(entry.get("elapsed_ms", 0), 0),
                            "winner_gpu": entry.get("winner_gpu", -1),
                        })
                except json.JSONDecodeError:
                    continue
        except Exception:
            continue
    return entries
