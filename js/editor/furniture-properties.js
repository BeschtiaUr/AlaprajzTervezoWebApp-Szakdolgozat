// Bútorok, padlózónák és szint-beállítások tulajdonságkezelése

function showEditorToast(msg) {
    if (!msg) return;
    if (window.RealtimeManager && typeof RealtimeManager.showToast === 'function') {
        RealtimeManager.showToast(msg);
        return;
    }
    const toast = document.getElementById('lobbyToast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('visible');
    if (_editorToastTimer) clearTimeout(_editorToastTimer);
    _editorToastTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

// Fal-csomópontra vagy falszakaszra finom tapadás padló-/talajzóna széthúzásakor
function snapGroundZonePoint(pos) {
    if (!pos) return { x: 0, y: 0 };
    const snapR = 12;
    let bestX = pos.x;
    let bestY = pos.y;
    let bestDist = snapR;

    // Fal-csomópontok (sarkok) előnyben részesítése
    for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n) continue;
        const d = Math.hypot(pos.x - n.x, pos.y - n.y);
        if (d < bestDist) {
            bestDist = d;
            bestX = n.x;
            bestY = n.y;
        }
    }
    if (bestDist < snapR) return { x: bestX, y: bestY };

    // Ha nincs sarok közelben, tapadjon a legközelebbi fal tengelyére (9 px-en belül)
    let bestWallDist = 9;
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const a = nodes[w.startNode], b = nodes[w.endNode];
        if (!a || !b) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1) continue;
        const t = Math.max(0, Math.min(1, ((pos.x - a.x) * dx + (pos.y - a.y) * dy) / lenSq));
        const px = a.x + t * dx, py = a.y + t * dy;
        const d = Math.hypot(pos.x - px, pos.y - py);
        if (d < bestWallDist) {
            bestWallDist = d;
            bestX = px;
            bestY = py;
        }
    }
    return { x: bestX, y: bestY };
}

const inputFurnWidthCm = document.getElementById('inputFurnWidthCm');
if (inputFurnWidthCm) {
    inputFurnWidthCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const dims = getFurnitureDimensions(f);
        const newWVal = Math.max(10 * factor, parseFloat(e.target.value) || (50 * factor));
        const nextW = newWVal / factor;
        const nextH = f.h !== undefined ? f.h : dims.h;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type) && typeof validateGroundZonePlacement === 'function') {
            const scope = getGroundZoneScope(f);
            const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: nextW, h: nextH, angle: f.angle || 0 }, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason);
                e.target.value = Math.round(dims.w * factor);
                return;
            }
        }

        f.w = nextW;
        if (f.h === undefined) f.h = dims.h;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputFurnHeightCm = document.getElementById('inputFurnHeightCm');
if (inputFurnHeightCm) {
    inputFurnHeightCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const dims = getFurnitureDimensions(f);
        const newHVal = Math.max(10 * factor, parseFloat(e.target.value) || (50 * factor));
        const nextH = newHVal / factor;
        const nextW = f.w !== undefined ? f.w : dims.w;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type) && typeof validateGroundZonePlacement === 'function') {
            const scope = getGroundZoneScope(f);
            const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: nextW, h: nextH, angle: f.angle || 0 }, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason);
                e.target.value = Math.round(dims.h * factor);
                return;
            }
        }

        f.h = nextH;
        if (f.w === undefined) f.w = dims.w;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputFurnAngleDeg = document.getElementById('inputFurnAngleDeg');
if (inputFurnAngleDeg) {
    inputFurnAngleDeg.addEventListener('input', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const deg = parseFloat(e.target.value) || 0;
        const nextAngle = (deg * Math.PI) / 180;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type) && typeof validateGroundZonePlacement === 'function') {
            const dims = getFurnitureDimensions(f);
            const scope = getGroundZoneScope(f);
            const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: dims.w, h: dims.h, angle: nextAngle }, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason);
                e.target.value = Math.round(((f.angle || 0) * 180) / Math.PI) % 360;
                return;
            }
        }

        f.angle = nextAngle;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, false);
        notify3DSceneChanged();
    });
}

// Padló- / talaj-zóna mintázatának módosítása
const inputFurnPattern = document.getElementById('inputFurnPattern');
if (inputFurnPattern) {
    inputFurnPattern.addEventListener('change', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        saveStateToHistory();
        f.pattern = e.target.value || 'parquet';
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, true);
        notify3DSceneChanged(true);
    });
}

// Aktuális szint alap padlómintájának beállítása (bal oldali Szintek panel)
function updateFloorPatternUI() {
    const sel = document.getElementById('floorPatternSelect');
    if (sel) {
        const pat = (floorPlans[currentFloor] && floorPlans[currentFloor].floorPattern) || 'smooth';
        sel.value = pat;
    }
    updateLowerFloorGhostUI();
}

// Alatta lévő szint halvány megjelenítésének kapcsolója
function updateLowerFloorGhostUI() {
    const btn = document.getElementById('toggleLowerFloorGhostBtn');
    if (!btn) return;
    const isOn = !!showLowerFloorGhost;
    btn.classList.toggle('active', isOn);
    if (currentFloor === 0) {
        btn.innerText = isOn ? 'Alsó szint halványan: Be (2.+)' : 'Alsó szint halványan: Ki';
    } else {
        btn.innerText = isOn ? `Alsó szint halványan: Be (${currentFloor}. em.)` : 'Alsó szint halványan: Ki';
    }
}

const toggleLowerFloorGhostBtn = document.getElementById('toggleLowerFloorGhostBtn');
if (toggleLowerFloorGhostBtn) {
    toggleLowerFloorGhostBtn.addEventListener('click', () => {
        showLowerFloorGhost = !showLowerFloorGhost;
        updateLowerFloorGhostUI();
        draw();
    });
}

const floorPatternSelect = document.getElementById('floorPatternSelect');
if (floorPatternSelect) {
    floorPatternSelect.addEventListener('change', (e) => {
        if (window.RealtimeManager && RealtimeManager.isInLobby() && !RealtimeManager.guardCollabEdit()) {
            updateFloorPatternUI();
            return;
        }
        if (!floorPlans[currentFloor]) {
            floorPlans[currentFloor] = { nodes: [], walls: [], windows: [], doors: [], furnitures: [], floorPattern: 'smooth', historyStack: [] };
        }
        floorPlans[currentFloor].floorPattern = e.target.value || 'smooth';
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            RealtimeManager.syncReplaceCurrentFloor();
        }
        notify3DSceneChanged(true);
    });
}

const deleteSelectedElementBtn = document.getElementById('deleteSelectedElementBtn');
if (deleteSelectedElementBtn) {
    deleteSelectedElementBtn.addEventListener('click', () => {
        if (!selectedElement || selectedElement.type === null) return;
        const { type, index } = selectedElement;
        if (isDrawing) {
            isDrawing = false;
            currentStartNode = null;
            cleanUpNodes();
        }

        if (type === 'wall') {
            const wallTargets = getSelectedWallTargets();
            if (wallTargets.length === 0) return;
            for (let i = 0; i < wallTargets.length; i++) {
                if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', wallTargets[i])) return;
            }
            const delMetas = wallTargets.map(idx => (window.RealtimeManager ? RealtimeManager.getElementLockMeta('wall', idx) : null));
            saveStateToHistory();
            // Csökkenő sorrendben töröljük, hogy az indexek ne csússzanak el
            wallTargets.sort((a, b) => b - a).forEach(wIdx => {
                walls.splice(wIdx, 1);
                windows = windows.filter(w => w.wallIndex !== wIdx);
                doors = doors.filter(d => d.wallIndex !== wIdx);
                windows.forEach(w => { if (w.wallIndex > wIdx) w.wallIndex--; });
                doors.forEach(d => { if (d.wallIndex > wIdx) d.wallIndex--; });
            });
            cleanUpNodes();
            clearElementSelection();
            if (window.RealtimeManager) {
                delMetas.forEach(m => { if (m) RealtimeManager.syncDeleteElement('wall', m); });
            }
            notify3DSceneChanged(true);
            updateDataBar();
            return;
        }

        if (window.RealtimeManager && !RealtimeManager.canMutateElement(type, index)) return;
        const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta(type, index) : null;

        saveStateToHistory();

        if (type === 'window') {
            windows.splice(index, 1);
        } else if (type === 'door') {
            doors.splice(index, 1);
        } else if (type === 'furniture') {
            furnitures.splice(index, 1);
        }

        clearElementSelection();
        if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement(type, delMeta);
        notify3DSceneChanged(true);
        updateDataBar();
    });
}
