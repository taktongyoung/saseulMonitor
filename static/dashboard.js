const state = {
    status: null,
    history: null,
    charts: {},
};

// ─── Init ───
document.addEventListener('DOMContentLoaded', init);

async function init() {
    initCharts();
    await Promise.all([fetchStatus(), fetchHistory(), fetchHashrateHistory()]);
    setInterval(fetchStatus, 5000);
    setInterval(fetchHashrateHistory, 10000);
    setInterval(fetchHistory, 60000);
}

// ─── Connection Status ───
function setConnected(ok, msg) {
    const dot = document.getElementById('connection-dot');
    const text = document.getElementById('connection-text');
    if (ok) {
        dot.className = '';
        text.textContent = 'Live';
    } else {
        dot.className = 'offline';
        text.textContent = msg || 'Offline';
    }
}

// ─── Fetch: /api/status ───
async function fetchStatus() {
    try {
        const r = await fetch('/api/status');
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        state.status = await r.json();
        renderStatus();
        setConnected(true);
    } catch (e) {
        setConnected(false, e.message);
    }
}

// ─── Fetch: /api/history ───
async function fetchHistory() {
    try {
        const r = await fetch('/api/history');
        state.history = await r.json();
        renderHistory();
    } catch (_) {}
}

// ─── Fetch: /api/hashrate-history ───
async function fetchHashrateHistory() {
    try {
        const r = await fetch('/api/hashrate-history');
        const data = await r.json();
        renderHashrateChart(data);
    } catch (_) {}
}

// ─── Render Status ───
function renderStatus() {
    const d = state.status;
    if (!d) return;

    // Summary cards
    const gpuData = d.gpu || {};
    const totalMhs = gpuData.total_mhs || 0;
    const ghps = (totalMhs / 1000).toFixed(3);
    setText('s-hashrate', `${ghps} GH/s`);
    setText('s-hashrate-sub', `${totalMhs.toFixed(1)} MH/s | ${(gpuData.gpus || []).length} GPUs`);

    const estH = gpuData.est_block_hours || 0;
    if (estH > 24) {
        setText('s-est', `${(estH / 24).toFixed(1)}d`);
    } else {
        setText('s-est', `${estH.toFixed(1)}h`);
    }
    setText('s-est-sub', `Uptime: ${formatSec(gpuData.uptime_sec || 0)}`);

    const diff = gpuData.difficulty || '0';
    const diffNum = parseFloat(diff);
    setText('s-diff', formatLargeNum(diffNum));
    setText('s-diff-sub', `Height: ${(gpuData.resource_height || 0).toLocaleString()}`);

    // GPU grid
    const gpus = gpuData.gpus || [];
    const gpuGrid = document.getElementById('gpu-grid');
    gpuGrid.innerHTML = gpus.map(g => {
        const tempClass = g.temp_c > 80 ? 'color-red' : g.temp_c > 65 ? 'color-amber' : 'color-emerald';
        const barColor = g.temp_c > 80 ? 'bg-red' : g.temp_c > 65 ? 'bg-amber' : 'bg-emerald';
        return `
        <div class="gpu-card">
            <div class="gpu-header">
                <span class="gpu-id">GPU ${g.index}</span>
                <span class="gpu-name">${g.name}</span>
            </div>
            <div class="gpu-stats">
                <div class="gpu-stat">
                    <div class="stat-label">Hashrate</div>
                    <div class="stat-value color-cyan">${g.hashrate_mhs.toFixed(1)} MH/s</div>
                </div>
                <div class="gpu-stat">
                    <div class="stat-label">Temp</div>
                    <div class="stat-value ${tempClass}">${g.temp_c}&deg;C</div>
                </div>
                <div class="gpu-stat">
                    <div class="stat-label">Power</div>
                    <div class="stat-value">${g.power_w.toFixed(1)} W</div>
                </div>
                <div class="gpu-stat">
                    <div class="stat-label">VRAM</div>
                    <div class="stat-value">${g.mem_used_mb}/${g.mem_total_mb} MB</div>
                </div>
            </div>
            <div class="progress-bar">
                <div class="progress-fill ${barColor}" style="width:${Math.min(g.gpu_util, 100)}%"></div>
            </div>
        </div>`;
    }).join('');

    // Blockchain
    const bc = d.blockchain || {};
    document.getElementById('blockchain-info').innerHTML = infoRows([
        ['Status', badge(bc.status === 'is_running' ? 'active' : bc.status, bc.status === 'is_running')],
        ['Mining', badge(bc.mining ? 'ON' : 'OFF', bc.mining)],
        ['Version', bc.version || '-'],
        ['Main Height', (bc.main_height || 0).toLocaleString()],
        ['Resource Height', (bc.resource_height || 0).toLocaleString()],
        ['Difficulty', formatLargeNum(parseFloat(bc.difficulty || 0))],
        ['Miner', shortHash(bc.miner)],
    ]);

    // Services
    const svcs = d.services || {};
    document.getElementById('service-status').innerHTML = Object.entries(svcs).map(([k, v]) => {
        const isActive = v === 'active';
        const name = k.replace('.service', '');
        return `<div class="info-row">
            <span class="info-label">${name}</span>
            <span>${badge(v, isActive)}</span>
        </div>`;
    }).join('');

    // System
    const sys = d.system || {};
    document.getElementById('system-info').innerHTML = infoRows([
        ['Host', sys.hostname || '-'],
        ['Kernel', sys.kernel || '-'],
        ['Uptime', sys.uptime || '-'],
        ['Load', sys.load_avg || '-'],
        ['Memory', `${sys.mem_used_mb}/${sys.mem_total_mb} MB (${sys.mem_pct}%)`],
        ['Disk', `${sys.disk_used_gb}/${sys.disk_total_gb} GB (${sys.disk_pct}%)`],
    ]);

    // Today blocks from history
    if (state.history) {
        setText('s-blocks', state.history.today_count);
    }

    // Health
    renderHealth(d.health);
}

// ─── Render History ───
function renderHistory() {
    const h = state.history;
    if (!h) return;

    setText('s-blocks', h.today_count);
    const lastSuccess = h.recent && h.recent.length > 0 ? h.recent[0].ts : 'N/A';
    setText('s-blocks-sub', `Last: ${lastSuccess}`);

    // Daily chart
    const daily = h.daily || [];
    const chart = state.charts.history;
    if (chart) {
        chart.data.labels = daily.map(d => d.date);
        chart.data.datasets[0].data = daily.map(d => d.count);
        chart.data.datasets[0].backgroundColor = daily.map(d =>
            d.count === 0 ? 'rgba(248,113,113,0.3)' : 'rgba(52,211,153,0.6)'
        );
        chart.update('none');
    }

    // Recent log table
    const tbody = document.getElementById('log-tbody');
    const recent = h.recent || [];
    if (recent.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-secondary)">No records</td></tr>';
        return;
    }
    tbody.innerHTML = recent.map(e => `
        <tr>
            <td>${e.ts}</td>
            <td>${e.height.toLocaleString()}</td>
            <td>${e.main_height.toLocaleString()}</td>
            <td class="color-cyan">${e.ghps.toFixed(4)}</td>
            <td>${(e.elapsed_ms / 1000).toFixed(1)}s</td>
            <td>GPU ${e.winner_gpu}</td>
        </tr>
    `).join('');
}

// ─── Charts ───
function initCharts() {
    Chart.defaults.color = '#7a7e8a';
    Chart.defaults.borderColor = '#1e2230';
    Chart.defaults.font.family = "'Courier New', monospace";

    // Hashrate chart
    const hrCtx = document.getElementById('hashrate-chart').getContext('2d');
    state.charts.hashrate = new Chart(hrCtx, {
        type: 'line',
        data: {
            datasets: [
                {
                    label: 'GPU 0',
                    borderColor: '#22d3ee',
                    backgroundColor: 'rgba(34,211,238,0.05)',
                    borderWidth: 1.5,
                    pointRadius: 0,
                    tension: 0.3,
                    data: [],
                },
                {
                    label: 'GPU 1',
                    borderColor: '#34d399',
                    backgroundColor: 'rgba(52,211,153,0.05)',
                    borderWidth: 1.5,
                    pointRadius: 0,
                    tension: 0.3,
                    data: [],
                },
                {
                    label: 'Total',
                    borderColor: '#fbbf24',
                    backgroundColor: 'rgba(251,191,36,0.08)',
                    borderWidth: 2,
                    pointRadius: 0,
                    tension: 0.3,
                    fill: true,
                    data: [],
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            scales: {
                x: {
                    type: 'time',
                    time: { unit: 'minute', displayFormats: { minute: 'HH:mm' } },
                    grid: { display: false },
                },
                y: {
                    title: { display: true, text: 'MH/s' },
                    min: 0,
                },
            },
            plugins: {
                legend: { position: 'top', labels: { boxWidth: 12, padding: 15 } },
            },
            animation: { duration: 200 },
        },
    });

    // Daily history chart
    const hcCtx = document.getElementById('history-chart').getContext('2d');
    state.charts.history = new Chart(hcCtx, {
        type: 'bar',
        data: {
            labels: [],
            datasets: [{
                label: 'Blocks Found',
                data: [],
                backgroundColor: 'rgba(52,211,153,0.6)',
                borderRadius: 4,
                maxBarThickness: 30,
            }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true, ticks: { stepSize: 1 } },
            },
            plugins: {
                legend: { display: false },
            },
        },
    });
}

function renderHashrateChart(data) {
    const chart = state.charts.hashrate;
    if (!chart || !data || data.length === 0) return;

    const gpuKeys = new Set();
    data.forEach(d => Object.keys(d.gpus || {}).forEach(k => gpuKeys.add(k)));
    const keys = Array.from(gpuKeys).sort();

    keys.forEach((key, i) => {
        if (i < 2 && chart.data.datasets[i]) {
            chart.data.datasets[i].data = data.map(d => ({
                x: d.ts * 1000,
                y: (d.gpus || {})[key] || 0,
            }));
        }
    });

    // Total
    if (chart.data.datasets[2]) {
        chart.data.datasets[2].data = data.map(d => ({
            x: d.ts * 1000,
            y: d.total_mhs || 0,
        }));
    }

    chart.update('none');
}

// ─── Render Health ───
function renderHealth(health) {
    const el = document.getElementById('health-content');
    if (!health || !el) return;

    const level = health.level || 'NORMAL';
    const issues = health.issues || [];

    const config = {
        NORMAL:   { cls: 'health-normal',   icon: '&#10004;', label: 'NORMAL',   desc: 'All systems operational' },
        CAUTION:  { cls: 'health-caution',  icon: '&#9888;',  label: 'CAUTION',  desc: 'Minor issues detected' },
        WARNING:  { cls: 'health-warning',  icon: '&#9888;',  label: 'WARNING',  desc: 'Significant issues require attention' },
        CRITICAL: { cls: 'health-critical', icon: '&#10006;', label: 'CRITICAL', desc: 'Major failure - immediate action needed' },
    };
    const c = config[level] || config.NORMAL;

    let html = `
        <div class="health-banner ${c.cls}">
            <span class="health-icon">${c.icon}</span>
            <div>
                <div class="health-level">${c.label}</div>
                <div class="health-desc">${c.desc}</div>
            </div>
        </div>`;

    if (issues.length > 0) {
        html += '<div class="health-issues">';
        issues.forEach(issue => {
            const badgeCls = `issue-badge-${issue.level.toLowerCase()}`;
            html += `
                <div class="health-issue">
                    <span class="issue-badge ${badgeCls}">${issue.level}</span>
                    <span>${issue.msg}</span>
                </div>`;
        });
        html += '</div>';
    }

    el.innerHTML = html;
}

// ─── Helpers ───
function setText(id, v) {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
}

function badge(text, isActive) {
    const cls = isActive ? 'badge-active' : 'badge-inactive';
    return `<span class="badge ${cls}">${text}</span>`;
}

function infoRows(rows) {
    return rows.map(([label, value]) =>
        `<div class="info-row">
            <span class="info-label">${label}</span>
            <span class="info-value">${value}</span>
        </div>`
    ).join('');
}

function formatSec(sec) {
    if (sec < 60) return `${sec}s`;
    if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h ${m}m`;
}

function formatLargeNum(n) {
    if (n >= 1e15) return (n / 1e15).toFixed(2) + 'P';
    if (n >= 1e12) return (n / 1e12).toFixed(2) + 'T';
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'G';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return n.toString();
}

function shortHash(h) {
    if (!h || h.length < 12) return h || '-';
    return h.substring(0, 8) + '...' + h.substring(h.length - 6);
}
