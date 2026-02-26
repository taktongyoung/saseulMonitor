import asyncio
import time
from collections import deque
from datetime import datetime, timezone

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from collectors import gpu, blockchain, services, system, mining_logs
from collectors import health as health_checker
import config

app = FastAPI(title="SASEUL Mining Monitor")

# In-memory hashrate ring buffer (1 hour at 5s interval = 720 entries)
hashrate_buffer: deque = deque(maxlen=720)


@app.on_event("startup")
async def startup():
    asyncio.create_task(_hashrate_collector())


async def _hashrate_collector():
    while True:
        try:
            data = gpu._read_gpu_status()
            if data and "gpus" in data:
                hashrate_buffer.append({
                    "ts": int(time.time()),
                    "gpus": data["gpus"],
                    "total_mhs": data.get("total_mhs", 0),
                })
        except Exception:
            pass
        await asyncio.sleep(5)


@app.get("/")
async def index():
    return FileResponse("static/index.html")


@app.get("/api/status")
async def get_status():
    gpu_data, bc_data, svc_data, sys_data = await asyncio.gather(
        gpu.collect(),
        blockchain.collect(),
        services.collect(),
        system.collect(),
    )
    result = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "gpu": gpu_data,
        "blockchain": bc_data,
        "services": svc_data,
        "system": sys_data,
    }
    result["health"] = health_checker.evaluate(result)
    return result


@app.get("/api/history")
async def get_history(days: int = 30, recent: int = 20):
    return await mining_logs.collect(days=days, recent=recent)


@app.get("/api/hashrate-history")
async def get_hashrate_history():
    return list(hashrate_buffer)


@app.get("/api/health")
async def health():
    return {"status": "ok", "ts": int(time.time())}


app.mount("/static", StaticFiles(directory="static"), name="static")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=config.HOST, port=config.PORT)
