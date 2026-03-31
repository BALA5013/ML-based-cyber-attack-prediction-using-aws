// ============================================
// Cyber Attack Predictor — Frontend Logic
// ============================================

let triggerTimestamp = 0;
let pollInterval = null;
let pollCount = 0;
const MAX_POLLS = 40;        // stop after ~3.3 minutes
const POLL_DELAY_MS = 5000;  // 5 seconds between polls
let lastResultCount = 0;     // track previous count
let stableCount = 0;         // how many polls returned same count

// ---- DOM refs ----
const btnGenerate   = document.getElementById('btn-generate');
const btnRefresh    = document.getElementById('btn-refresh');
const statusDot     = document.getElementById('status-dot');
const statusText    = document.getElementById('status-text');
const resultsGrid   = document.getElementById('results-grid');
const statTotal     = document.getElementById('stat-total');
const statAttacks   = document.getElementById('stat-attacks');
const statSafe      = document.getElementById('stat-safe');
const statTypes     = document.getElementById('stat-types');

// ---- Generate Traffic ----
async function generateTraffic() {
    try {
        setLoading(true);
        setStatus('loading', 'Invoking Lambda…');

        const resp = await fetch('/generate', { method: 'POST' });
        const data = await resp.json();

        if (data.status === 'success') {
            triggerTimestamp = data.timestamp;
            showToast('success', '🚀 ' + data.message);
            setStatus('loading', 'Pipeline processing… polling for results');
            startPolling();
        } else {
            showToast('error', '❌ ' + data.message);
            setStatus('error', 'Generation failed');
            setLoading(false);
        }
    } catch (err) {
        showToast('error', '❌ Network error: ' + err.message);
        setStatus('error', 'Connection error');
        setLoading(false);
    }
}

// ---- Polling ----
function startPolling() {
    stopPolling();
    pollCount = 0;
    lastResultCount = 0;
    stableCount = 0;
    showSkeletons();
    poll();
    pollInterval = setInterval(poll, POLL_DELAY_MS);
}

function stopPolling() {
    if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
    }
}

async function poll() {
    pollCount++;
    if (pollCount > MAX_POLLS) {
        stopPolling();
        setStatus('error', 'Timed out waiting for results');
        setLoading(false);
        showToast('info', '⏱️ Polling timed out. Click Refresh to try again.');
        return;
    }

    setStatus('loading', `Polling for results… (${pollCount}/${MAX_POLLS})`);

    try {
        const resp = await fetch(`/results?timestamp=${triggerTimestamp}`);
        const data = await resp.json();

        if (data.status === 'success' && data.results && data.results.length > 0) {
            renderResults(data.results);
            setStatus('loading', `${data.count} predictions so far… waiting for more (${pollCount}/${MAX_POLLS})`);

            // Check if count stabilized (same for 3 consecutive polls = pipeline done)
            if (data.results.length === lastResultCount) {
                stableCount++;
            } else {
                stableCount = 0;
            }
            lastResultCount = data.results.length;

            if (stableCount >= 3) {
                stopPolling();
                setStatus('ready', `${data.count} predictions loaded`);
                setLoading(false);
                showToast('success', `✅ ${data.count} predictions received!`);
            }
        }
    } catch (err) {
        console.error('Poll error:', err);
    }
}

// ---- Manual Refresh ----
async function refreshResults() {
    if (!triggerTimestamp) {
        showToast('info', 'ℹ️ Generate traffic first!');
        return;
    }
    setStatus('loading', 'Refreshing…');
    try {
        const resp = await fetch(`/results?timestamp=${triggerTimestamp}`);
        const data = await resp.json();
        if (data.status === 'success' && data.results.length > 0) {
            renderResults(data.results);
            setStatus('ready', `${data.count} predictions loaded`);
            showToast('success', `✅ ${data.count} predictions`);
        } else {
            showToast('info', '⏳ ' + (data.message || 'No results yet'));
            setStatus('ready', 'No results yet');
        }
    } catch (err) {
        showToast('error', '❌ ' + err.message);
    }
}

// ---- Rendering ----
function renderResults(results) {
    let attackCount = 0;
    let safeCount = 0;
    const attackTypes = new Set();

    let html = '';
    results.forEach((r, i) => {
        const isAttack = r.prediction.toLowerCase() !== 'no attack';
        if (isAttack) {
            attackCount++;
            attackTypes.add(r.prediction);
        } else {
            safeCount++;
        }

        const badgeClass = isAttack ? 'badge--attack' : 'badge--safe';
        const badgeIcon = isAttack ? '⚠️' : '✅';

        // Build input summary
        let inputHtml = '';
        if (r.input && Object.keys(r.input).length > 0) {
            const pairs = Object.entries(r.input)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · ');
            inputHtml = `<div class="result-card__input-summary">${pairs}</div>`;
        }

        html += `
        <div class="result-card" style="animation-delay: ${i * 0.05}s">
            <div class="result-card__header">
                <span class="result-card__number"># ${String(i + 1).padStart(3, '0')}</span>
                <span class="badge ${badgeClass}">${badgeIcon} ${isAttack ? 'THREAT' : 'SAFE'}</span>
            </div>
            <div class="result-card__prediction">${escapeHtml(r.prediction)}</div>
            ${inputHtml}
            <hr class="result-card__divider">
            <div class="result-card__mitigation-title">🛡️ Mitigation</div>
            <div class="result-card__mitigation">${escapeHtml(r.mitigation)}</div>
        </div>`;
    });

    resultsGrid.innerHTML = html;

    // Update stats
    statTotal.textContent = results.length;
    statAttacks.textContent = attackCount;
    statSafe.textContent = safeCount;
    statTypes.textContent = attackTypes.size;
}

function showSkeletons() {
    let html = '';
    for (let i = 0; i < 6; i++) {
        html += `
        <div class="skeleton-card">
            <div class="skeleton-line"></div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line"></div>
        </div>`;
    }
    resultsGrid.innerHTML = html;
}

// ---- Helpers ----
function setLoading(loading) {
    if (loading) {
        btnGenerate.classList.add('loading');
        btnGenerate.disabled = true;
    } else {
        btnGenerate.classList.remove('loading');
        btnGenerate.disabled = false;
    }
}

function setStatus(type, text) {
    statusDot.className = 'status-dot' + (type !== 'ready' ? ` ${type}` : '');
    statusText.textContent = text;
}

function showToast(type, message) {
    // Remove existing toast
    const old = document.querySelector('.toast');
    if (old) old.remove();

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add('show');
    });

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ---- Event listeners ----
btnGenerate.addEventListener('click', generateTraffic);
btnRefresh.addEventListener('click', refreshResults);

// Initial status
setStatus('ready', 'Ready — click Generate Traffic to begin');
