import asyncio
import json
import config


async def collect():
    gpu_hw = await _nvidia_smi()
    gpu_mining = _read_gpu_status()

    gpus = []
    for hw in gpu_hw:
        idx = str(hw["index"])
        hashrate = gpu_mining.get("gpus", {}).get(idx, 0)
        gpus.append({**hw, "hashrate_mhs": hashrate})

    total_mhs = gpu_mining.get("total_mhs", 0)
    difficulty = gpu_mining.get("difficulty", "0")
    diff_int = int(difficulty)
    total_hs = total_mhs * 1e6
    est_hours = (diff_int / total_hs / 3600) if total_hs > 0 else 0

    return {
        "gpus": gpus,
        "total_mhs": total_mhs,
        "resource_height": gpu_mining.get("height", 0),
        "difficulty": difficulty,
        "uptime_sec": gpu_mining.get("uptime_sec", 0),
        "total_hashes": gpu_mining.get("total_hashes", 0),
        "est_block_hours": round(est_hours, 2),
    }


def _read_gpu_status():
    try:
        with open(config.GPU_STATUS_FILE, "r") as f:
            return json.load(f)
    except Exception:
        return {}


async def _nvidia_smi():
    try:
        proc = await asyncio.create_subprocess_exec(
            "nvidia-smi",
            "--query-gpu=index,name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw",
            "--format=csv,noheader,nounits",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await proc.communicate()
        gpus = []
        for line in stdout.decode().strip().split("\n"):
            if not line.strip():
                continue
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 7:
                continue
            gpus.append({
                "index": int(parts[0]),
                "name": parts[1],
                "temp_c": int(parts[2]),
                "gpu_util": int(parts[3]),
                "mem_used_mb": int(parts[4]),
                "mem_total_mb": int(parts[5]),
                "power_w": float(parts[6]),
            })
        return gpus
    except Exception:
        return []
