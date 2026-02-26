"""
Health status levels (severity order):
  - NORMAL:   All systems operational
  - CAUTION:  Minor issues (high temp, low hashrate variance)
  - WARNING:  Significant issues (service down, GPU offline, very high temp)
  - CRITICAL: Major failure (all GPUs down, node offline, mining stopped)
"""


def evaluate(status: dict) -> dict:
    issues = []
    level = "NORMAL"

    gpu = status.get("gpu", {})
    bc = status.get("blockchain", {})
    svcs = status.get("services", {})

    # --- GPU checks ---
    gpus = gpu.get("gpus", [])
    total_mhs = gpu.get("total_mhs", 0)

    if not gpus or total_mhs == 0:
        issues.append({"level": "CRITICAL", "msg": "No GPU hashrate detected"})
    else:
        for g in gpus:
            idx = g.get("index", "?")
            hr = g.get("hashrate_mhs", 0)
            temp = g.get("temp_c", 0)

            if hr == 0:
                issues.append({"level": "WARNING", "msg": f"GPU {idx}: hashrate is 0"})
            elif hr < 500:
                issues.append({"level": "CAUTION", "msg": f"GPU {idx}: low hashrate ({hr:.0f} MH/s)"})

            if temp >= 90:
                issues.append({"level": "CRITICAL", "msg": f"GPU {idx}: critical temp ({temp}C)"})
            elif temp >= 80:
                issues.append({"level": "WARNING", "msg": f"GPU {idx}: high temp ({temp}C)"})
            elif temp >= 70:
                issues.append({"level": "CAUTION", "msg": f"GPU {idx}: warm ({temp}C)"})

    # --- Blockchain checks ---
    bc_status = bc.get("status", "")
    if bc.get("error"):
        issues.append({"level": "CRITICAL", "msg": f"Node API error: {bc['error']}"})
    elif bc_status != "is_running":
        issues.append({"level": "CRITICAL", "msg": f"Node status: {bc_status}"})

    if bc.get("mining") is False and not bc.get("error"):
        issues.append({"level": "WARNING", "msg": "Mining is disabled on node"})

    # --- Service checks ---
    for svc_name, svc_status in svcs.items():
        if svc_status != "active":
            issues.append({"level": "WARNING", "msg": f"{svc_name}: {svc_status}"})

    # Determine overall level
    severity = {"NORMAL": 0, "CAUTION": 1, "WARNING": 2, "CRITICAL": 3}
    for issue in issues:
        if severity.get(issue["level"], 0) > severity.get(level, 0):
            level = issue["level"]

    return {
        "level": level,
        "issues": issues,
        "issue_count": len(issues),
    }
