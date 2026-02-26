import httpx
import config


async def collect():
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{config.NODE_API_URL}/info")
            raw = resp.json()
        data = raw.get("data", {})
        last_block = data.get("last_block", {})
        last_res = data.get("last_resource_block", {})
        return {
            "status": data.get("status", "unknown"),
            "version": data.get("version", ""),
            "mining": data.get("mining", False),
            "main_height": last_block.get("height", 0),
            "main_blockhash": last_block.get("blockhash", ""),
            "resource_height": last_res.get("height", 0),
            "resource_blockhash": last_res.get("blockhash", ""),
            "difficulty": last_res.get("difficulty", "0"),
            "miner": last_res.get("miner", ""),
            "validator": last_res.get("validator", ""),
        }
    except Exception as e:
        return {"status": "error", "error": str(e)}
