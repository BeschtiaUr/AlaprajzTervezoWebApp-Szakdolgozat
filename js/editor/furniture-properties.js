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
    // Meglévő talaj-/födémlapok és födémkivágások sarkaihoz való tapadás (résmentes illesztéshez)
    for (let i = 0; i < furnitures.length; i++) {
        const f = furnitures[i];
        if (!f || (f.type !== 'floor_slab' && f.type !== 'floor_cutout')) continue;
        const dims = getFurnitureDimensions(f);
        const hw = dims.w / 2, hh = dims.h / 2;
        const ang = f.angle || 0;
        const c = Math.cos(ang), s = Math.sin(ang);
        const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
        for (let ci = 0; ci < corners.length; ci++) {
            const wx = f.x + corners[ci][0] * c - corners[ci][1] * s;
            const wy = f.y + corners[ci][0] * s + corners[ci][1] * c;
            const d = Math.hypot(pos.x - wx, pos.y - wy);
            if (d < bestDist) {
                bestDist = d;
                bestX = wx;
                bestY = wy;
            }
        }
    }
    if (bestDist < snapR) return { x: bestX, y: bestY };

    // Alsó szint fal- és lépcsősarkainak tapadása ghost vagy Padló nézetben
    const snapLower = (typeof showLowerFloorGhost !== 'undefined' && showLowerFloorGhost) ||
        (typeof isFloorEditMode !== 'undefined' && isFloorEditMode);
    if (snapLower && currentFloor > 0) {
        const prevFloor = floorPlans[currentFloor - 1];
        if (prevFloor) {
            if (Array.isArray(prevFloor.nodes)) {
                for (let i = 0; i < prevFloor.nodes.length; i++) {
                    const n = prevFloor.nodes[i];
                    if (!n) continue;
                    const d = Math.hypot(pos.x - n.x, pos.y - n.y);
                    if (d < bestDist) { bestDist = d; bestX = n.x; bestY = n.y; }
                }
            }
            if (Array.isArray(prevFloor.furnitures) && typeof computeParametricStairGeometry === 'function') {
                for (let i = 0; i < prevFloor.furnitures.length; i++) {
                    const sf = prevFloor.furnitures[i];
                    if (!sf || (typeof isStairType === 'function' ? !isStairType(sf.type) : sf.type !== 'stairs')) continue;
                    const geom = computeParametricStairGeometry(sf);
                    const ang = sf.angle || 0;
                    const c = Math.cos(ang), s = Math.sin(ang);
                    const testLocal = (lx, ly) => {
                        const wx = sf.x + lx * c - ly * s;
                        const wy = sf.y + lx * s + ly * c;
                        const d = Math.hypot(pos.x - wx, pos.y - wy);
                        if (d < bestDist) { bestDist = d; bestX = wx; bestY = wy; }
                    };
                    geom.flights.forEach(fl => fl.corners.forEach(pt => testLocal(pt.x, pt.y)));
                    geom.landings.forEach(la => la.poly.forEach(pt => testLocal(pt.x, pt.y)));
                }
            }
            if (bestDist < snapR) return { x: bestX, y: bestY };
        }
    }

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

// 3D / 2D bútor színének és anyag-textúrájának szerkesztése
function applySelectedFurnitureAppearance(nextColor, nextTexture, immediateSync = true) {
    if (selectedElement.type !== 'furniture') return;
    const idx = selectedElement.index;
    const f = furnitures[idx];
    if (!f) return;
    if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', idx)) {
        updatePropertyPanelUI();
        return;
    }
    if (immediateSync) saveStateToHistory();
    if (nextColor !== undefined) {
        if (nextColor === null) delete f.color;
        else f.color = nextColor;
    }
    if (nextTexture !== undefined) {
        if (!nextTexture || nextTexture === 'default') delete f.texture;
        else f.texture = nextTexture;
    }
    if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(idx, immediateSync);
    if (window.AppStore && typeof AppStore.dispatch === 'function') {
        AppStore.dispatch('SCENE_MUTATED', { immediate3D: immediateSync, saveCache: true });
    } else {
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(immediateSync);
    }
}

const inputFurnColor = document.getElementById('inputFurnColor');
if (inputFurnColor) {
    inputFurnColor.addEventListener('input', (e) => {
        applySelectedFurnitureAppearance(e.target.value, undefined, false);
    });
    inputFurnColor.addEventListener('change', (e) => {
        applySelectedFurnitureAppearance(e.target.value, undefined, true);
    });
}

document.querySelectorAll('.furn-color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
        const hex = btn.dataset.color;
        if (!hex) return;
        if (inputFurnColor) inputFurnColor.value = hex;
        applySelectedFurnitureAppearance(hex, undefined, true);
    });
});

const inputFurnTexture = document.getElementById('inputFurnTexture');
if (inputFurnTexture) {
    inputFurnTexture.addEventListener('change', (e) => {
        applySelectedFurnitureAppearance(undefined, e.target.value || 'default', true);
    });
}

const resetFurnAppearanceBtn = document.getElementById('resetFurnAppearanceBtn');
if (resetFurnAppearanceBtn) {
    resetFurnAppearanceBtn.addEventListener('click', () => {
        applySelectedFurnitureAppearance(null, 'default', true);
        updatePropertyPanelUI();
    });
}

// Szintváltáskor frissítendő alsó-szint UI állapot
function updateFloorPatternUI() {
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

        const groupWalls = (typeof getSelectedWallTargets === 'function') ? getSelectedWallTargets() : [];
        const groupFurns = (typeof getSelectedFurnitureTargets === 'function') ? getSelectedFurnitureTargets() : [];
        if (type === 'group' || (type === 'furniture' && groupFurns.length > 1) || (groupWalls.length > 0 && groupFurns.length > 0)) {
            if (window.RealtimeManager) {
                for (let i = 0; i < groupWalls.length; i++) {
                    if (!RealtimeManager.canMutateElement('wall', groupWalls[i])) return;
                }
                for (let i = 0; i < groupFurns.length; i++) {
                    if (!RealtimeManager.canMutateElement('furniture', groupFurns[i])) return;
                }
            }
            saveStateToHistory();
            groupWalls.sort((a, b) => b - a).forEach(wIdx => {
                walls.splice(wIdx, 1);
                windows = windows.filter(w => w.wallIndex !== wIdx);
                doors = doors.filter(d => d.wallIndex !== wIdx);
                windows.forEach(w => { if (w.wallIndex > wIdx) w.wallIndex--; });
                doors.forEach(d => { if (d.wallIndex > wIdx) d.wallIndex--; });
            });
            groupFurns.sort((a, b) => b - a).forEach(fIdx => {
                furnitures.splice(fIdx, 1);
            });
            if (groupWalls.length > 0) cleanUpNodes();
            hoveredWallIndex = null;
            hoveredFurnitureIndex = null;
            hoveredWindowIndex = null;
            hoveredDoorIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && RealtimeManager.isInLobby()) {
                RealtimeManager.syncReplaceCurrentFloor();
            }
            if (window.AppStore) AppStore.saveToLocalCache();
            notify3DSceneChanged(true);
            updateDataBar();
            return;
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
            hoveredWallIndex = null;
            hoveredFurnitureIndex = null;
            hoveredWindowIndex = null;
            hoveredDoorIndex = null;
            clearElementSelection();
            if (window.RealtimeManager) {
                delMetas.forEach(m => { if (m) RealtimeManager.syncDeleteElement('wall', m); });
            }
            if (window.AppStore) AppStore.saveToLocalCache();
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

        hoveredWallIndex = null;
        hoveredFurnitureIndex = null;
        hoveredWindowIndex = null;
        hoveredDoorIndex = null;
        clearElementSelection();
        if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement(type, delMeta);
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
        updateDataBar();
    });
}
