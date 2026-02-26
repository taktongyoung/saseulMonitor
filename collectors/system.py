import os


async def collect():
    hostname = os.uname().nodename
    kernel = os.uname().release

    # uptime
    try:
        with open("/proc/uptime", "r") as f:
            uptime_sec = int(float(f.read().split()[0]))
        days, rem = divmod(uptime_sec, 86400)
        hours, rem = divmod(rem, 3600)
        mins, _ = divmod(rem, 60)
        uptime_str = f"{days}d {hours}h {mins}m"
    except Exception:
        uptime_str = "N/A"

    # load average
    try:
        load1, load5, load15 = os.getloadavg()
        load_str = f"{load1:.2f} / {load5:.2f} / {load15:.2f}"
    except Exception:
        load_str = "N/A"

    # memory
    try:
        with open("/proc/meminfo", "r") as f:
            meminfo = {}
            for line in f:
                parts = line.split(":")
                if len(parts) == 2:
                    key = parts[0].strip()
                    val = int(parts[1].strip().split()[0])
                    meminfo[key] = val
        total_mb = meminfo.get("MemTotal", 0) // 1024
        avail_mb = meminfo.get("MemAvailable", 0) // 1024
        used_mb = total_mb - avail_mb
        mem_pct = round(used_mb / total_mb * 100, 1) if total_mb > 0 else 0
    except Exception:
        total_mb = used_mb = 0
        mem_pct = 0

    # disk
    try:
        st = os.statvfs("/")
        disk_total_gb = round(st.f_blocks * st.f_frsize / 1e9, 1)
        disk_free_gb = round(st.f_bavail * st.f_frsize / 1e9, 1)
        disk_used_gb = round(disk_total_gb - disk_free_gb, 1)
        disk_pct = round(disk_used_gb / disk_total_gb * 100, 1) if disk_total_gb > 0 else 0
    except Exception:
        disk_total_gb = disk_used_gb = disk_free_gb = 0
        disk_pct = 0

    return {
        "hostname": hostname,
        "kernel": kernel,
        "uptime": uptime_str,
        "load_avg": load_str,
        "mem_used_mb": used_mb,
        "mem_total_mb": total_mb,
        "mem_pct": mem_pct,
        "disk_used_gb": disk_used_gb,
        "disk_total_gb": disk_total_gb,
        "disk_pct": disk_pct,
    }
