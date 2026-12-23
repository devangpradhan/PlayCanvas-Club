const HUB_PORT = 4000;
const HUB_API = `http://127.0.0.1:${HUB_PORT}`;
const DEFAULT_HUB_ROOT = 'C:\\Preinstall\\Game Engine\\PlayCanvas-Club';
const DEFAULT_INSTALL_ROOT = 'C:\\Preinstall\\Game Engine\\PlayCanvas-Club\\PlayCanvas';

const appsGrid = document.getElementById('apps-grid');
const rootPathEl = document.getElementById('root-path');
const backendPill = document.getElementById('backend-pill');
const summaryPill = document.getElementById('summary-pill');
const logsDialog = document.getElementById('logs-dialog');
const logsTitle = document.getElementById('logs-title');
const logsContent = document.getElementById('logs-content');
const updateBanner = document.getElementById('update-banner');
const updateBannerText = document.getElementById('update-banner-text');
const installMissingBtn = document.getElementById('install-missing-btn');
const checkUpdatesBtn = document.getElementById('check-updates-btn');
const updateAllBtn = document.getElementById('update-all-btn');
const installRootInput = document.getElementById('install-root-input');
const searchInput = document.getElementById('search-input');
const browserTabsBar = document.getElementById('browser-tabs-bar');
const internalBrowserView = document.getElementById('internal-browser-view');
const ibFramesHost = document.getElementById('ib-frames-host');
const ibTitle = document.getElementById('ib-title');
const ibUrlInput = document.getElementById('ib-url');

let latestProducts = [];
let currentInstallRoot = DEFAULT_INSTALL_ROOT;
let initializedCliPaths = false;
let lastScaffoldedProjectDir = '';
let spawnedHubProcess = null;
let isShuttingDown = false;
let backendReady = false;
let activeTabId = 'hub';
const openTabs = new Map();
const busyIds = new Set();
const installingIds = new Set();
const updatingIds = new Set();

function showBanner(msg) {
    updateBannerText.textContent = msg;
    updateBanner.classList.add('visible');
}

function setBackendPill(text, stateClass) {
    backendPill.textContent = text;
    backendPill.className = `pill ${stateClass || ''}`.trim();
}

function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

async function apiFetch(route, options = {}, timeoutMs = 120000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${HUB_API}${route}`, {
            ...options,
            signal: controller.signal
        });
        const data = await res.json();
        return { ok: res.ok, status: res.status, data };
    } finally {
        clearTimeout(timer);
    }
}

async function pathExists(targetPath) {
    try {
        await Neutralino.filesystem.getStats(targetPath);
        return true;
    } catch {
        return false;
    }
}

async function findHubServerPath() {
    const baseCandidates = [];
    if (typeof NL_PATH === 'string' && NL_PATH) {
        const clean = NL_PATH.replace(/[\\/]+$/, '');
        baseCandidates.push(
            `${clean}\\server.mjs`,
            `${clean}\\..\\server.mjs`,
            `${clean}\\..\\..\\server.mjs`,
            `${clean}\\..\\..\\..\\server.mjs`
        );
    }
    if (typeof NL_CWD === 'string' && NL_CWD) {
        const cleanCwd = NL_CWD.replace(/[\\/]+$/, '');
        baseCandidates.push(
            `${cleanCwd}\\server.mjs`,
            `${cleanCwd}\\..\\server.mjs`
        );
    }
    baseCandidates.push(`${DEFAULT_HUB_ROOT}\\server.mjs`);

    for (const candidate of baseCandidates) {
        if (await pathExists(candidate)) {
            return await Neutralino.filesystem.getNormalizedPath(candidate);
        }
    }
    return null;
}

async function probeHubBackend() {
    try {
        const { ok, data } = await apiFetch('/api/products', {}, 1200);
        return ok && Array.isArray(data?.products);
    } catch {
        return false;
    }
}

async function ensureHubBackendRunning() {
    if (await probeHubBackend()) {
        backendReady = true;
        setBackendPill(`Backend: Connected (:${HUB_PORT})`, 'ok');
        return true;
    }

    setBackendPill('Backend: Launching...', 'warn');
    const serverPath = await findHubServerPath();
    if (!serverPath) {
        setBackendPill('Backend: server.mjs missing', '');
        showBanner(`Could not find server.mjs. Expected at ${DEFAULT_HUB_ROOT}\\server.mjs`);
        return false;
    }

    try {
        spawnedHubProcess = await Neutralino.os.spawnProcess(`node "${serverPath}"`);
    } catch (err) {
        const msg = err?.message || String(err);
        setBackendPill('Backend: Start failed', '');
        showBanner(`Failed to start Node backend (${msg}). Ensure Node.js is on PATH.`);
        return false;
    }

    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        if (await probeHubBackend()) {
            backendReady = true;
            setBackendPill(`Backend: Running (:${HUB_PORT})`, 'ok');
            return true;
        }
        await new Promise((r) => setTimeout(r, 350));
    }

    setBackendPill('Backend: Timed out', '');
    showBanner('Timed out waiting for the PlayCanvas Hub backend on port 4000.');
    return false;
}

async function openInEdge(url) {
    try {
        const { ok, data } = await apiFetch('/api/open-edge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        }, 5000);
        if (ok && data?.ok) return;
    } catch {
        // Fallback to OS default browser via Neutralino
    }
    await Neutralino.os.open(url);
}

async function openInNeutralinoWindow(title, url) {
    try {
        await Neutralino.window.create(url, {
            title,
            width: 1360,
            height: 860,
            center: true,
            resizable: true,
            exitProcessOnClose: true,
            enableInspector: false
        });
        return true;
    } catch {
        await openInEdge(url);
        return false;
    }
}

function renderTabsBar() {
    if (!browserTabsBar) return;
    const tabsHtml = [`<button type="button" class="tab-chip ${activeTabId === 'hub' ? 'active' : ''}" data-tab-id="hub">Club Dashboard</button>`];
    for (const [id, tab] of openTabs.entries()) {
        tabsHtml.push(`
            <button type="button" class="tab-chip ${activeTabId === id ? 'active' : ''}" data-tab-id="${escapeHtml(id)}">
                <span>${escapeHtml(tab.title)}</span>
                <span class="tab-close" data-close-tab="${escapeHtml(id)}" title="Close Tab">&times;</span>
            </button>
        `);
    }
    browserTabsBar.innerHTML = tabsHtml.join('');
}

function activateTab(tabId) {
    activeTabId = tabId;
    const isHub = tabId === 'hub' || !openTabs.has(tabId);
    if (isHub) {
        activeTabId = 'hub';
        document.body.classList.remove('browser-mode');
        internalBrowserView.hidden = true;
    } else {
        const tab = openTabs.get(tabId);
        document.body.classList.add('browser-mode');
        internalBrowserView.hidden = false;
        ibTitle.textContent = tab.title;
        ibUrlInput.value = tab.url;
        for (const [id, item] of openTabs.entries()) {
            item.frame.hidden = id !== tabId;
        }
        setTimeout(() => tab.frame.focus(), 50);
    }
    renderTabsBar();
}

function openInternalTab(id, title, url) {
    if (!openTabs.has(id)) {
        const frame = document.createElement('iframe');
        frame.className = 'ib-frame';
        frame.allow = 'fullscreen; clipboard-read; clipboard-write; xr-spatial-tracking';
        frame.src = url;
        ibFramesHost.appendChild(frame);
        openTabs.set(id, { id, title, url, frame });
    } else {
        const existing = openTabs.get(id);
        existing.title = title;
        if (existing.url !== url) {
            existing.url = url;
            existing.frame.src = url;
        }
    }
    activateTab(id);
}

function closeInternalTab(id) {
    const tab = openTabs.get(id);
    if (!tab) return;
    tab.frame.remove();
    openTabs.delete(id);
    if (activeTabId === id) {
        const remaining = Array.from(openTabs.keys());
        activateTab(remaining.length ? remaining[remaining.length - 1] : 'hub');
    } else {
        renderTabsBar();
    }
}

async function openProductTarget(product, mode = 'internal') {
    const targetUrl = buildOpenUrl({ ...product, openUrl: product.openUrl });
    if (mode === 'edge') {
        await openInEdge(targetUrl);
        return;
    }
    if (mode === 'window' || product.canEmbed === false) {
        await openInNeutralinoWindow(product.name, targetUrl);
        return;
    }
    openInternalTab(product.id, product.name, targetUrl);
}

async function openFolder(dir) {
    if (!dir) return;
    try {
        await apiFetch('/api/open-folder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dir })
        }, 5000);
    } catch (err) {
        showBanner(`Failed to open folder: ${err?.message || err}`);
    }
}

function formatUpdateMeta(p) {
    if (p.builtin) {
        return { cls: 'up-to-date', text: 'Built-in Local Studio (Offline)' };
    }
    if (p.installing || installingIds.has(p.id)) {
        return { cls: 'has-update', text: 'Installing from GitHub...' };
    }
    if (p.updating || updatingIds.has(p.id)) {
        return { cls: 'has-update', text: 'Updating...' };
    }
    if (!p.installed) {
        return { cls: '', text: `Repo: ${p.repoUrl}` };
    }
    const info = p.updateInfo;
    if (!info) return { cls: '', text: 'Update status: not checked' };
    if (info.notInstalled) return { cls: '', text: `Repo: ${p.repoUrl}` };
    if (info.error) return { cls: '', text: `Check failed: ${info.error}` };
    const localShort = info.localSha ? info.localSha.slice(0, 7) : '?';
    const remoteShort = info.remoteSha ? info.remoteSha.slice(0, 7) : '?';
    if (info.updateAvailable) {
        return { cls: 'has-update', text: `Update available (${localShort} -> ${remoteShort})` };
    }
    return { cls: 'up-to-date', text: `Up to date (${localShort})` };
}

function statusLabel(status) {
    if (status === 'running') return 'Running';
    if (status === 'starting') return 'Starting...';
    if (status === 'installing') return 'Installing...';
    if (status === 'updating') return 'Updating...';
    if (status === 'ready') return 'CLI Ready';
    if (status === 'not_installed') return 'Not Installed';
    if (status === 'not_built') return 'Not Built';
    return 'Stopped';
}

function buildOpenUrl(product) {
    if (product.supportsSceneId) {
        const input = document.getElementById('editor-scene-id');
        const sceneId = input ? input.value.trim() : '';
        if (product.openUrl && product.openUrl.startsWith('http://localhost:')) {
            return `http://localhost:${product.port || 3487}/editor/scene/${encodeURIComponent(sceneId || '1')}`;
        }
        if (sceneId) {
            return `https://playcanvas.com/editor/scene/${encodeURIComponent(sceneId)}?use_local_frontend`;
        }
    }
    return product.openUrl;
}

function renderApps(products) {
    const query = (searchInput?.value || '').trim().toLowerCase();
    const apps = products.filter((p) => p.kind === 'app');
    const filteredApps = query
        ? apps.filter((p) =>
            p.name.toLowerCase().includes(query) ||
            p.category.toLowerCase().includes(query) ||
            p.description.toLowerCase().includes(query))
        : apps;

    const runningCount = apps.filter((p) => p.status === 'running').length;
    summaryPill.textContent = `${runningCount} / ${apps.length} apps running`;

    const missingCount = products.filter((p) => !p.installed || !p.built).length;
    installMissingBtn.textContent = missingCount > 0 ? `Install Missing (${missingCount})` : 'All Installed';
    installMissingBtn.className = missingCount > 0 ? 'btn-primary' : '';
    installMissingBtn.disabled = missingCount === 0;

    const availCount = products.filter((p) => p.updateInfo?.updateAvailable).length;
    updateAllBtn.textContent = availCount > 0 ? `Update Available (${availCount})` : 'Update All';
    updateAllBtn.className = availCount > 0 ? 'btn-update-avail' : '';

    const sectionTitle = document.getElementById('apps-section-title');
    if (sectionTitle) {
        sectionTitle.textContent = query
            ? `Web Apps & Interactive Environments (${filteredApps.length} of ${apps.length})`
            : `Web Apps & Interactive Environments (${apps.length})`;
    }

    const prevSceneId = document.getElementById('editor-scene-id')?.value || '';

    appsGrid.innerHTML = filteredApps.map((p) => {
        const isInstalling = installingIds.has(p.id) || p.installing;
        const isUpdating = updatingIds.has(p.id) || p.updating;
        const isBusy = busyIds.has(p.id) || isInstalling || isUpdating;
        const upd = formatUpdateMeta(p);
        const sceneInput = p.supportsSceneId && p.installed && p.built
            ? `<div style="margin-top:2px;"><label for="editor-scene-id">Optional Scene ID</label><input id="editor-scene-id" placeholder="Leave blank for projects / editor home" value="${escapeHtml(prevSceneId)}" /></div>`
            : '';

        let primaryButtons = '';
        if (!p.installed) {
            primaryButtons = `
                <button type="button" class="btn-primary" data-action="install" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>
                    ${isInstalling ? 'Installing...' : 'Install from Repo'}
                </button>
            `;
        } else if (!p.built) {
            primaryButtons = `
                <button type="button" class="btn-primary" data-action="install" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>
                    ${isInstalling ? 'Building...' : 'Build / Repair'}
                </button>
            `;
        } else {
            const openLabel = p.canEmbed === false
                ? (p.status === 'running' ? 'Open App Window' : 'Start & Open Window')
                : (p.status === 'running' ? 'Open Internal' : 'Start & Open');
            primaryButtons = `
                <button type="button" class="btn-primary" data-action="launch-internal" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>
                    ${openLabel}
                </button>
                <button type="button" data-action="launch-window" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''} title="Open in dedicated desktop window">Window</button>
                <button type="button" data-action="launch" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''} title="Open in external Microsoft Edge">Edge</button>
                ${p.status === 'running' || p.status === 'starting'
                    ? `<button type="button" class="btn-danger" data-action="stop" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>Stop</button>`
                    : `<button type="button" data-action="start" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>Start</button>`}
                <button type="button" class="${p.updateInfo?.updateAvailable ? 'btn-update-avail' : ''}" data-action="update" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>${isUpdating ? 'Building...' : (p.builtin ? 'Rebuild' : 'Update')}</button>
            `;
        }

        return `
            <article class="card ${p.builtin ? 'card-featured' : ''}">
                <div class="card-head">
                    <div>
                        <div class="card-cat">${escapeHtml(p.category)}</div>
                        <h2 class="card-title">${escapeHtml(p.name)}</h2>
                    </div>
                    <span class="status-badge status-${escapeHtml(isInstalling ? 'installing' : (isUpdating ? 'updating' : p.status))}"><span class="dot"></span>${isInstalling ? 'Installing...' : (isUpdating ? 'Updating...' : (busyIds.has(p.id) ? 'Starting...' : statusLabel(p.status)))}</span>
                </div>
                <p class="desc">${escapeHtml(p.description)}</p>
                <div class="meta">Port ${escapeHtml(p.port)} &bull; ${escapeHtml(p.dir)}</div>
                <div><span class="update-pill ${upd.cls}">${escapeHtml(upd.text)}</span></div>
                ${sceneInput}
                <div class="row">
                    ${primaryButtons}
                    <button type="button" data-action="logs" data-id="${escapeHtml(p.id)}">Logs</button>
                    ${p.installed ? `<button type="button" data-action="folder" data-id="${escapeHtml(p.id)}">Folder</button>` : ''}
                    ${(!p.builtin && p.installed) ? `<button type="button" class="btn-danger" data-action="uninstall" data-id="${escapeHtml(p.id)}" ${isBusy ? 'disabled' : ''}>Delete</button>` : ''}
                </div>
            </article>
        `;
    }).join('');
}

async function refresh() {
    if (!backendReady && !(await probeHubBackend())) {
        return;
    }
    try {
        const { ok, data } = await apiFetch('/api/products', {}, 5000);
        if (!ok || !data?.products) return;

        backendReady = true;
        setBackendPill(`Backend: Connected (:${data.hubPort || HUB_PORT})`, 'ok');
        latestProducts = data.products;
        currentInstallRoot = data.installRoot || data.rootDir || DEFAULT_INSTALL_ROOT;
        installRootInput.value = currentInstallRoot;
        rootPathEl.textContent = `App: ${data.hubRoot || DEFAULT_HUB_ROOT} • PlayCanvas Club (Offline Studio & Suite Manager)`;

        if (!initializedCliPaths) {
            document.getElementById('cp-dir').value = `${currentInstallRoot}\\projects`;
            const st = latestProducts.find((p) => p.id === 'splat-transform');
            if (st) document.getElementById('st-cwd').value = st.dir;
            initializedCliPaths = true;
        }

        for (const cliId of ['create-playcanvas', 'splat-transform']) {
            const item = latestProducts.find((p) => p.id === cliId);
            const badge = document.getElementById(`badge-${cliId}`);
            const pill = document.getElementById(`update-pill-${cliId}`);
            const installBtn = document.querySelector(`button[data-cli-install="${cliId}"]`);
            const updateBtn = document.querySelector(`button[data-cli-update="${cliId}"]`);
            const isInst = item && (item.installing || installingIds.has(cliId));
            const isUpd = item && (item.updating || updatingIds.has(cliId));

            if (item && badge) {
                const effStatus = isInst ? 'installing' : (isUpd ? 'updating' : item.status);
                badge.className = `status-badge status-${effStatus}`;
                badge.innerHTML = `<span class="dot"></span>${statusLabel(effStatus)}`;
            }
            if (item && pill) {
                const upd = formatUpdateMeta(item);
                pill.className = `update-pill ${upd.cls}`;
                pill.textContent = upd.text;
            }
            if (item && installBtn) {
                installBtn.style.display = (!item.installed || !item.built) ? 'inline-flex' : 'none';
                installBtn.disabled = isInst || isUpd;
                installBtn.textContent = isInst ? 'Installing...' : (item.installed ? 'Build / Repair' : 'Install from Repo');
            }
            if (item && updateBtn) {
                updateBtn.style.display = (item.installed && item.built) ? 'inline-flex' : 'none';
                updateBtn.disabled = isInst || isUpd;
                updateBtn.textContent = isUpd ? 'Updating...' : 'Update';
                updateBtn.className = item.updateInfo?.updateAvailable ? 'btn-update-avail' : '';
            }
            const delBtn = document.querySelector(`button[data-cli-delete="${cliId}"]`);
            if (item && delBtn) {
                delBtn.style.display = item.installed ? 'inline-flex' : 'none';
                delBtn.disabled = isInst || isUpd;
            }
        }
        renderApps(latestProducts);
    } catch {
        backendReady = false;
        setBackendPill('Backend: Disconnected', 'warn');
    }
}

async function startApp(id, openMode) {
    const product = latestProducts.find((p) => p.id === id);
    if (!product) return;
    busyIds.add(id);
    renderApps(latestProducts);
    showBanner(`Starting ${product.name}...`);
    try {
        const { data } = await apiFetch(`/api/start/${id}`, { method: 'POST' }, 110000);
        if (!data.ok) {
            showBanner(`Failed to start ${product.name}: ${data.error || 'Unknown error'}`);
            await openLogs(id, product.name);
        } else {
            showBanner(`${product.name} is running on port ${product.port}.`);
            if (openMode) {
                const mode = openMode === true ? 'edge' : openMode;
                await openProductTarget({ ...product, openUrl: data.url || product.openUrl }, mode);
            }
        }
    } finally {
        busyIds.delete(id);
        await refresh();
    }
}

async function openLogs(id, name) {
    const { data } = await apiFetch(`/api/logs/${id}`, {}, 5000);
    logsTitle.textContent = `${name} Logs`;
    logsContent.textContent = (data.logs && data.logs.length) ? data.logs.join('\n') : '(No logs yet)';
    if (!logsDialog.open) {
        logsDialog.showModal();
    }
}

async function installOne(id) {
    const product = latestProducts.find((p) => p.id === id);
    if (!product) return;
    installingIds.add(id);
    renderApps(latestProducts);
    showBanner(`Installing ${product.name} from ${product.repoUrl}...`);
    try {
        const { data } = await apiFetch(`/api/install/${id}`, { method: 'POST' }, 600000);
        if (!data.ok) {
            showBanner(`Install failed for ${product.name}: ${data.error || 'See logs'}`);
            await openLogs(id, product.name);
        } else {
            showBanner(`Installed ${product.name} (${data.afterSha?.slice(0, 7) || 'ready'}).`);
        }
    } finally {
        installingIds.delete(id);
        await refresh();
    }
}

async function uninstallOne(id) {
    const product = latestProducts.find((p) => p.id === id);
    if (!product || product.builtin) return;
    const extraNote = (id === 'engine' || id === 'examples')
        ? ' (deletes local build/dependencies only, keeping core source safe)'
        : ` from ${product.repoDir || product.dir}`;
    if (!window.confirm(`Delete / uninstall "${product.name}"${extraNote}?`)) {
        return;
    }
    if (openTabs.has(id)) closeInternalTab(id);
    showBanner(`Deleting ${product.name}...`);
    const { ok, data } = await apiFetch(`/api/uninstall/${id}`, { method: 'POST' }, 60000);
    if (!ok || !data?.ok) {
        showBanner(`Delete failed for ${product.name}: ${data?.error || 'Unknown error'}`);
    } else {
        showBanner(`Deleted ${product.name}. You can reinstall it anytime from Repo.`);
    }
    await refresh();
}

async function updateOne(id) {
    const product = latestProducts.find((p) => p.id === id);
    if (!product) return;
    updatingIds.add(id);
    renderApps(latestProducts);
    showBanner(`Updating ${product.name}...`);
    try {
        const { data } = await apiFetch(`/api/update/${id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        }, 600000);
        if (!data.ok) {
            showBanner(`Update failed for ${product.name}: ${data.error || 'See logs'}`);
            await openLogs(id, product.name);
        } else if (data.updated) {
            showBanner(`Updated ${product.name} (${data.beforeSha?.slice(0, 7)} -> ${data.afterSha?.slice(0, 7)}).`);
        } else {
            showBanner(`${product.name} is already up to date (${data.afterSha?.slice(0, 7) || 'head'}).`);
        }
    } finally {
        updatingIds.delete(id);
        await refresh();
    }
}

appsGrid.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    const product = latestProducts.find((p) => p.id === id);
    if (!product) return;

    if (action === 'launch-internal') {
        if (product.status === 'running') {
            await openProductTarget(product, 'internal');
        } else {
            await startApp(id, 'internal');
        }
    } else if (action === 'launch-window') {
        if (product.status === 'running') {
            await openProductTarget(product, 'window');
        } else {
            await startApp(id, 'window');
        }
    } else if (action === 'launch') {
        if (product.status === 'running') {
            await openProductTarget(product, 'edge');
        } else {
            await startApp(id, 'edge');
        }
    } else if (action === 'start') {
        await startApp(id, false);
    } else if (action === 'stop') {
        if (openTabs.has(id)) closeInternalTab(id);
        await apiFetch(`/api/stop/${id}`, { method: 'POST' }, 10000);
        await refresh();
    } else if (action === 'install') {
        await installOne(id);
    } else if (action === 'uninstall') {
        await uninstallOne(id);
    } else if (action === 'update') {
        await updateOne(id);
    } else if (action === 'logs') {
        await openLogs(id, product.name);
    } else if (action === 'folder') {
        await openFolder(product.dir);
    }
});

document.querySelectorAll('button[data-cli-install]').forEach((btn) => {
    btn.addEventListener('click', () => installOne(btn.dataset.cliInstall));
});

document.querySelectorAll('button[data-cli-update]').forEach((btn) => {
    btn.addEventListener('click', () => updateOne(btn.dataset.cliUpdate));
});

document.querySelectorAll('button[data-cli-delete]').forEach((btn) => {
    btn.addEventListener('click', () => uninstallOne(btn.dataset.cliDelete));
});

document.querySelectorAll('button[data-cli-logs]').forEach((btn) => {
    btn.addEventListener('click', () => {
        const id = btn.dataset.cliLogs;
        const p = latestProducts.find((x) => x.id === id);
        openLogs(id, p ? p.name : id);
    });
});

document.getElementById('change-install-root-btn').addEventListener('click', async () => {
    const selected = await Neutralino.os.showFolderDialog('Select PlayCanvas Local Install Folder', {
        defaultPath: currentInstallRoot || DEFAULT_INSTALL_ROOT
    });
    if (!selected) return;
    const { ok, data } = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ installRoot: selected })
    }, 15000);
    if (ok && data?.ok) {
        initializedCliPaths = false;
        showBanner(`Install folder set to ${data.installRoot}`);
        await refresh();
    } else {
        showBanner(`Failed to set install folder: ${data?.error || 'Unknown error'}`);
    }
});

document.getElementById('open-install-root-btn').addEventListener('click', () => {
    openFolder(currentInstallRoot);
});

installMissingBtn.addEventListener('click', async () => {
    installMissingBtn.disabled = true;
    showBanner('Installing missing PlayCanvas tools from GitHub (this can take a few minutes)...');
    try {
        const { data } = await apiFetch('/api/install-all', { method: 'POST' }, 1800000);
        const results = data.results || [];
        const okCount = results.filter((r) => r.ok).length;
        showBanner(results.length === 0
            ? 'All PlayCanvas tools are already installed and built.'
            : `Installed ${okCount} / ${results.length} missing tool(s).`);
        await refresh();
    } finally {
        await refresh();
    }
});

checkUpdatesBtn.addEventListener('click', async () => {
    checkUpdatesBtn.disabled = true;
    checkUpdatesBtn.textContent = 'Checking...';
    try {
        const { data } = await apiFetch('/api/check-updates', { method: 'POST' }, 60000);
        const results = data.results || [];
        const avail = results.filter((r) => r.updateAvailable).length;
        const missing = results.filter((r) => r.notInstalled).length;
        if (avail > 0) {
            showBanner(`${avail} tool(s) have updates available.`);
        } else if (missing > 0) {
            showBanner(`All installed tools are up to date (${missing} not installed in this folder).`);
        } else {
            showBanner('All 11 PlayCanvas tools are up to date.');
        }
        await refresh();
    } finally {
        checkUpdatesBtn.disabled = false;
        checkUpdatesBtn.textContent = 'Check Updates';
    }
});

updateAllBtn.addEventListener('click', async () => {
    updateAllBtn.disabled = true;
    showBanner('Checking and updating tools with available updates...');
    try {
        const { data } = await apiFetch('/api/update-all', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        }, 1800000);
        const results = data.results || [];
        if (results.length === 0) {
            showBanner('All installed PlayCanvas tools are already up to date.');
        } else {
            const okCount = results.filter((r) => r.ok).length;
            showBanner(`Updated ${okCount} / ${results.length} tool(s).`);
        }
        await refresh();
    } finally {
        updateAllBtn.disabled = false;
    }
});

searchInput.addEventListener('input', () => renderApps(latestProducts));
document.getElementById('update-banner-close').addEventListener('click', () => {
    updateBanner.classList.remove('visible');
});
document.getElementById('refresh-btn').addEventListener('click', refresh);
document.getElementById('stop-all-btn').addEventListener('click', async () => {
    for (const id of Array.from(openTabs.keys())) {
        closeInternalTab(id);
    }
    await apiFetch('/api/stop-all', { method: 'POST' }, 10000);
    await refresh();
});
document.getElementById('launch-official-editor-btn').addEventListener('click', async () => {
    const product = latestProducts.find((p) => p.id === 'editor');
    if (!product) return;
    if (product.status === 'running') {
        await openProductTarget(product, 'internal');
    } else {
        await startApp('editor', 'internal');
    }
});
document.getElementById('launch-offline-editor-btn').addEventListener('click', async () => {
    const product = latestProducts.find((p) => p.id === 'offline-editor');
    if (!product) return;
    if (product.status === 'running') {
        await openProductTarget(product, 'internal');
    } else {
        await startApp('offline-editor', 'internal');
    }
});
browserTabsBar.addEventListener('click', (ev) => {
    const closeEl = ev.target.closest('[data-close-tab]');
    if (closeEl) {
        ev.stopPropagation();
        closeInternalTab(closeEl.dataset.closeTab);
        return;
    }
    const tabBtn = ev.target.closest('[data-tab-id]');
    if (tabBtn) {
        activateTab(tabBtn.dataset.tabId);
    }
});
document.getElementById('ib-reload').addEventListener('click', () => {
    const tab = openTabs.get(activeTabId);
    if (tab) {
        tab.frame.src = tab.url;
    }
});
document.getElementById('ib-popout').addEventListener('click', async () => {
    const tab = openTabs.get(activeTabId);
    if (tab) {
        await openInNeutralinoWindow(tab.title, tab.url);
    }
});
document.getElementById('ib-edge').addEventListener('click', async () => {
    const tab = openTabs.get(activeTabId);
    if (tab) {
        await openInEdge(tab.url);
    }
});
document.getElementById('ib-close-tab').addEventListener('click', () => {
    if (activeTabId !== 'hub') {
        closeInternalTab(activeTabId);
    }
});
document.getElementById('logs-close').addEventListener('click', () => logsDialog.close());

document.getElementById('cp-browse').addEventListener('click', async () => {
    const current = document.getElementById('cp-dir').value.trim();
    const selected = await Neutralino.os.showFolderDialog('Select Parent Folder for New Project', {
        defaultPath: current || currentInstallRoot
    });
    if (selected) {
        document.getElementById('cp-dir').value = selected;
    }
});

document.getElementById('cp-open-folder').addEventListener('click', async () => {
    const dir = lastScaffoldedProjectDir || document.getElementById('cp-dir').value.trim();
    await openFolder(dir);
});

document.getElementById('st-browse-cwd').addEventListener('click', async () => {
    const current = document.getElementById('st-cwd').value.trim();
    const selected = await Neutralino.os.showFolderDialog('Select SplatTransform Working Directory', {
        defaultPath: current || currentInstallRoot
    });
    if (selected) {
        document.getElementById('st-cwd').value = selected;
    }
});

document.getElementById('st-pick-file').addEventListener('click', async () => {
    const current = document.getElementById('st-cwd').value.trim();
    const entries = await Neutralino.os.showOpenDialog('Select Splat / 3D Asset File', {
        defaultPath: current || currentInstallRoot,
        filters: [
            { name: 'Gaussian Splat & 3D Files', extensions: ['ply', 'sog', 'spz', 'splat', 'glb', 'gltf', 'ksplat', 'lcc'] },
            { name: 'All Files', extensions: ['*'] }
        ]
    });
    if (entries && entries.length > 0) {
        const filePath = entries[0];
        const argsEl = document.getElementById('st-args');
        const currentArgs = argsEl.value.trim();
        const quoted = `"${filePath}"`;
        argsEl.value = currentArgs === '--help' || currentArgs === '--version' || !currentArgs
            ? quoted
            : `${currentArgs} ${quoted}`;
    }
});

async function runCreatePlayCanvas(helpOnly) {
    const out = document.getElementById('cp-out');
    out.textContent = 'Running create-playcanvas...';
    const { data } = await apiFetch('/api/cli/create-playcanvas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            help: helpOnly,
            projectName: document.getElementById('cp-name').value,
            format: document.getElementById('cp-format').value,
            starter: document.getElementById('cp-starter').value,
            parentDir: document.getElementById('cp-dir').value
        })
    }, 45000);
    if (data.projectPath && data.exitCode === 0) {
        lastScaffoldedProjectDir = data.projectPath;
    }
    const text = [data.stdout, data.stderr, data.error].filter(Boolean).join('\n').trim();
    out.textContent = (data.projectPath ? `Target: ${data.projectPath}\n\n` : '') + (text || `Exited with code ${data.exitCode}`);
}

document.getElementById('cp-run').addEventListener('click', () => runCreatePlayCanvas(false));
document.getElementById('cp-help').addEventListener('click', () => runCreatePlayCanvas(true));

async function runSplatTransform(overrideArgs) {
    const out = document.getElementById('st-out');
    const args = overrideArgs ?? document.getElementById('st-args').value;
    out.textContent = `Running splat-transform ${args}...`;
    const { data } = await apiFetch('/api/cli/splat-transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            args,
            cwd: document.getElementById('st-cwd').value
        })
    }, 65000);
    const text = [data.stdout, data.stderr, data.error].filter(Boolean).join('\n').trim();
    out.textContent = text || `Exited with code ${data.exitCode}`;
}

document.getElementById('st-run').addEventListener('click', () => runSplatTransform());
document.getElementById('st-help').addEventListener('click', () => runSplatTransform('--help'));
document.getElementById('st-ver').addEventListener('click', () => runSplatTransform('--version'));

function setupTray() {
    if (typeof NL_MODE !== 'undefined' && NL_MODE !== 'window') return;
    Neutralino.os.setTray({
        icon: '/resources/icons/trayIcon.png',
        menuItems: [
            { id: 'SHOW', text: 'Show PlayCanvas Club' },
            { id: 'STOP_ALL', text: 'Stop All Servers' },
            { id: 'SEP', text: '-' },
            { id: 'QUIT', text: 'Quit PlayCanvas Club' }
        ]
    }).catch(() => {});
}

function notifyBackendShutdownSync() {
    try {
        if (navigator.sendBeacon) {
            navigator.sendBeacon(`${HUB_API}/api/shutdown`, '');
        }
    } catch {
        // ignore
    }
    try {
        fetch(`${HUB_API}/api/shutdown`, { method: 'POST', keepalive: true }).catch(() => {});
    } catch {
        // ignore
    }
}

async function shutdownAndExit() {
    if (isShuttingDown) {
        try { await Neutralino.app.exit(); } catch {}
        return;
    }
    isShuttingDown = true;
    setBackendPill('Shutting down...', 'warn');
    notifyBackendShutdownSync();
    try {
        await apiFetch('/api/shutdown', { method: 'POST' }, 1000);
    } catch {
        // Backend may already be stopped
    }
    if (spawnedHubProcess && typeof spawnedHubProcess.id === 'number') {
        try {
            await Promise.race([
                Neutralino.os.updateSpawnedProcess(spawnedHubProcess.id, 'exit'),
                new Promise((r) => setTimeout(r, 600))
            ]);
        } catch {
            // Ignore if already exited
        }
    }
    try {
        await Neutralino.app.exit();
    } catch {
        window.close();
    }
}

Neutralino.init();

Neutralino.events.on('trayMenuItemClicked', async (event) => {
    const id = event?.detail?.id;
    if (id === 'SHOW') {
        await Neutralino.window.show();
        await Neutralino.window.focus();
    } else if (id === 'STOP_ALL') {
        await apiFetch('/api/stop-all', { method: 'POST' }, 5000).catch(() => {});
        await refresh();
    } else if (id === 'QUIT') {
        await shutdownAndExit();
    }
});

Neutralino.events.on('windowClose', shutdownAndExit);
window.addEventListener('beforeunload', notifyBackendShutdownSync);

setupTray();

(async () => {
    await ensureHubBackendRunning();
    await refresh();
    setInterval(refresh, 4000);
})();
