import asyncio
import config


async def collect():
    results = {}
    for svc in config.SERVICES:
        proc = await asyncio.create_subprocess_exec(
            "systemctl", "is-active", svc,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await proc.communicate()
        results[svc] = stdout.decode().strip()

    # Docker container status
    proc = await asyncio.create_subprocess_exec(
        "docker", "inspect", "-f", "{{.State.Running}}", "saseul-node",
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, _ = await proc.communicate()
    results["saseul-node (docker)"] = "active" if stdout.decode().strip().lower() == "true" else "inactive"

    return results
