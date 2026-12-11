// Árva csomópontok takarítása
function cleanUpNodes() {
    for (let i = nodes.length - 1; i >= 0; i--) {
        const isUsed = walls.some(wall => wall.startNode === i || wall.endNode === i);
        if (!isUsed) {
            nodes.splice(i, 1);
            walls.forEach(wall => {
                if (wall.startNode > i) wall.startNode--;
                if (wall.endNode > i) wall.endNode--;
            });
        }
    }
}

// Egér pontos helyzete a belső világkoordináta-rendszerben
function getMousePos(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width ? (canvas.width / rect.width) : 1;
    const scaleY = rect.height ? (canvas.height / rect.height) : 1;
    return {
        x: (((evt.clientX - rect.left) * scaleX) - cameraOffset.x) / zoomFactor,
        y: (((evt.clientY - rect.top) * scaleY) - cameraOffset.y) / zoomFactor
    };
}

// Segédfüggvények a 3D / Osztott nézet valós idejű szinkronizációjához
function is3DViewVisible() {
    return viewMode === '3d' || viewMode === 'split';
}

function notify3DSceneChanged(immediate = false) {
    if (!is3DViewVisible() || !window.Viewer3D) return;
    if (immediate) {
        Viewer3D.rebuild3DScene();
    } else {
        Viewer3D.scheduleRebuild();
    }
}

// Legközelebbi csomópont keresése (Snapping)
function findClosestNode(x, y) {
    for (let i = 0; i < nodes.length; i++) {
        const dx = nodes[i].x - x;
        const dy = nodes[i].y - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < SNAP_DISTANCE) {
            return i;
        }
    }
    return null;
}

// Alatta lévő szint csomópontjára tapadás (amikor az "Alsó szint halványan" be van kapcsolva)
function findClosestLowerFloorNode(x, y) {
    if (typeof showLowerFloorGhost === 'undefined' || !showLowerFloorGhost) return null;
    if (typeof currentFloor === 'undefined' || currentFloor <= 0) return null;
    const prevFloor = floorPlans[currentFloor - 1];
    if (!prevFloor || !Array.isArray(prevFloor.nodes)) return null;
    let best = null;
    let bestDist = SNAP_DISTANCE;
    for (let i = 0; i < prevFloor.nodes.length; i++) {
        const n = prevFloor.nodes[i];
        if (!n) continue;
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < bestDist) {
            bestDist = d;
            best = n;
        }
    }
    return best;
}

// Pont-szakasz ortogonális távolság
function getDistanceToLine(px, py, x1, y1, x2, y2) {
    let A = px - x1; let B = py - y1; let C = x2 - x1; let D = y2 - y1;
    let dot = A * C + B * D; let len_sq = C * C + D * D;
    let param = -1;
    if (len_sq !== 0) param = dot / len_sq;
    let xx, yy;
    if (param < 0) { xx = x1; yy = y1; }
    else if (param > 1) { xx = x2; yy = y2; }
    else { xx = x1 + param * C; yy = y1 + param * D; }
    let dx = px - xx; let dy = py - yy;
    return Math.sqrt(dx * dx + dy * dy);
}

// 90 fokos ortogonális kényszerítés
function applyNinetyDegrees(startX, startY, currentX, currentY) {
    const dx = Math.abs(currentX - startX);
    const dy = Math.abs(currentY - startY);
    if (dx > dy) {
        return { x: currentX, y: startY };
    } else {
        return { x: startX, y: currentY };
    }
}

// Egyetlen kijelölt fal két végpontjához tartozó nyújtó nyíl-fogantyúk kiszámítása
function getSelectedWallHandles() {
    if (typeof isDrawing !== 'undefined' && isDrawing) return [];
    if (!selectedElement || selectedElement.type !== 'wall' || selectedElement.index === null) return [];
    if (Array.isArray(selectedWallIndices) && selectedWallIndices.length > 1) return [];

    const wallIdx = selectedElement.index;
    const w = walls[wallIdx];
    if (!w) return [];
    const n1 = nodes[w.startNode];
    const n2 = nodes[w.endNode];
    if (!n1 || !n2) return [];

    const dx = n2.x - n1.x;
    const dy = n2.y - n1.y;
    const len = Math.hypot(dx, dy);
    if (len < 4) return [];

    const ux = dx / len;
    const uy = dy / len;
    const invZ = 1 / Math.max(0.25, zoomFactor || 1);
    const handleOff = 22 * invZ;

    return [
        {
            wallIndex: wallIdx,
            end: 'start',
            nodeIndex: w.startNode,
            fixedNodeIndex: w.endNode,
            nodeX: n1.x,
            nodeY: n1.y,
            x: n1.x - ux * handleOff,
            y: n1.y - uy * handleOff,
            dirX: -ux,
            dirY: -uy,
            axisX: ux,
            axisY: uy
        },
        {
            wallIndex: wallIdx,
            end: 'end',
            nodeIndex: w.endNode,
            fixedNodeIndex: w.startNode,
            nodeX: n2.x,
            nodeY: n2.y,
            x: n2.x + ux * handleOff,
            y: n2.y + uy * handleOff,
            dirX: ux,
            dirY: uy,
            axisX: ux,
            axisY: uy
        }
    ];
}

function hitTestWallEndpointHandle(worldX, worldY) {
    const handles = getSelectedWallHandles();
    if (handles.length === 0) return null;
    const invZ = 1 / Math.max(0.25, zoomFactor || 1);
    const hitRadius = 13 * invZ;
    for (let i = 0; i < handles.length; i++) {
        const h = handles[i];
        if (Math.hypot(worldX - h.x, worldY - h.y) <= hitRadius) {
            return h;
        }
    }
    return null;
}

function buildHistorySnapshot() {
    return {
        nodes: JSON.parse(JSON.stringify(nodes)),
        walls: JSON.parse(JSON.stringify(walls)),
        windows: JSON.parse(JSON.stringify(windows)),
        doors: JSON.parse(JSON.stringify(doors)),
        furnitures: JSON.parse(JSON.stringify(furnitures))
    };
}

function applyHistorySnapshot(snap) {
    nodes.length = 0; nodes.push(...snap.nodes);
    walls.length = 0; walls.push(...snap.walls);
    windows.length = 0; windows.push(...snap.windows);
    doors.length = 0; doors.push(...snap.doors);
    furnitures.length = 0; furnitures.push(...snap.furnitures);

    isDrawing = false;
    currentStartNode = null;
    maybeDraggingWallIndex = null;
    draggedWallIndex = null;
    draggedWallEndpoint = null;
    hoveredWallHandle = null;
    hoveredWallIndex = null;
    hoveredFurnitureIndex = null;
    hoveredWindowIndex = null;
    hoveredDoorIndex = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;
    groupDragState = null;
    boxSelectStart = null;
    boxSelectCurrent = null;
    fenceDrawStart = null;
    selectedElement = { type: null, index: null };
    selectedWallIndices = [];
    selectedFurnitureIndices = [];

    cleanUpNodes();
    if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.syncReplaceCurrentFloor();
    }
    notify3DSceneChanged(true);
    if (typeof updateDataBar === "function") updateDataBar();
}

// Előzmény mentése és helyi cache frissítés
function saveStateToHistory() {
    historyStack.push(buildHistorySnapshot());
    if (historyStack.length > 20) historyStack.shift();
    if (typeof redoStack !== 'undefined' && Array.isArray(redoStack)) {
        redoStack.length = 0;
    }

    setTimeout(() => {
        if (window.AppStore) AppStore.saveToLocalCache();
    }, 0);
}

function undo() {
    if (historyStack.length === 0) return;
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        if (!RealtimeManager.guardCollabEdit()) return;
        const activeRemote = RealtimeManager.hasAnyRemoteLockOnFloor(currentFloor);
        if (activeRemote) {
            RealtimeManager.showToast(`A visszavonás nem végezhető el, amíg ${activeRemote.name} egy elemet szerkeszt ezen a szinten!`);
            return;
        }
    }
    if (typeof redoStack !== 'undefined' && Array.isArray(redoStack)) {
        redoStack.push(buildHistorySnapshot());
        if (redoStack.length > 20) redoStack.shift();
    }
    const lastState = historyStack.pop();
    applyHistorySnapshot(lastState);
}

function redo() {
    if (typeof redoStack === 'undefined' || !Array.isArray(redoStack) || redoStack.length === 0) return;
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        if (!RealtimeManager.guardCollabEdit()) return;
        const activeRemote = RealtimeManager.hasAnyRemoteLockOnFloor(currentFloor);
        if (activeRemote) {
            RealtimeManager.showToast(`Az ismétlés nem végezhető el, amíg ${activeRemote.name} egy elemet szerkeszt ezen a szinten!`);
            return;
        }
    }
    historyStack.push(buildHistorySnapshot());
    if (historyStack.length > 20) historyStack.shift();
    const nextState = redoStack.pop();
    applyHistorySnapshot(nextState);
}

function switchFloor(targetIndex) {
    if (targetIndex < 0) return;
    if (targetIndex === currentFloor) return;

    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.releaseMyLocks();
    }

    const curFloorPattern = (floorPlans[currentFloor] && floorPlans[currentFloor].floorPattern) || 'smooth';
    floorPlans[currentFloor] = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        walls: JSON.parse(JSON.stringify(walls)),
        windows: JSON.parse(JSON.stringify(windows)),
        doors: JSON.parse(JSON.stringify(doors)),
        furnitures: JSON.parse(JSON.stringify(furnitures)),
        floorPattern: curFloorPattern,
        historyStack: [...historyStack],
        redoStack: (typeof redoStack !== 'undefined' && Array.isArray(redoStack)) ? [...redoStack] : []
    };

    while (targetIndex >= floorPlans.length) {
        floorPlans.push({
            nodes: [], walls: [], windows: [], doors: [], furnitures: [], floorPattern: 'smooth', historyStack: [], redoStack: []
        });
    }

    currentFloor = targetIndex;
    const data = floorPlans[currentFloor];

    nodes.length = 0; nodes.push(...JSON.parse(JSON.stringify(data.nodes || [])));
    walls.length = 0; walls.push(...JSON.parse(JSON.stringify(data.walls || [])));
    windows.length = 0; windows.push(...JSON.parse(JSON.stringify(data.windows || [])));
    doors.length = 0; doors.push(...JSON.parse(JSON.stringify(data.doors || [])));
    furnitures.length = 0; furnitures.push(...JSON.parse(JSON.stringify(data.furnitures || [])));
    historyStack.length = 0; historyStack.push(...(data.historyStack || []));
    if (typeof redoStack !== 'undefined' && Array.isArray(redoStack)) {
        redoStack.length = 0;
        redoStack.push(...(data.redoStack || []));
    }

    isDrawing = false;
    currentStartNode = null;
    maybeDraggingWallIndex = null;
    hoveredWallIndex = null;
    hoveredFurnitureIndex = null;
    hoveredWindowIndex = null;
    hoveredDoorIndex = null;
    draggedWallIndex = null;
    draggedWallEndpoint = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;
    hoveredWallHandle = null;
    groupDragState = null;
    boxSelectStart = null;
    boxSelectCurrent = null;
    zoneDragStart = null;
    zoneDragCurrent = null;
    fenceDrawStart = null;
    selectedElement = { type: null, index: null };
    selectedWallIndices = [];
    selectedFurnitureIndices = [];
    cleanUpNodes();
    if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();

    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.onFloorChanged(currentFloor);
        RealtimeManager.renderLobbyUI();
    }

    updateFloorIndicator();
    if (typeof updateLowerFloorGhostUI === 'function') updateLowerFloorGhostUI();
    if (viewMode !== '3d') {
        draw();
    }
    if (window.AppStore) AppStore.saveToLocalCache();
    if (is3DViewVisible() && window.Viewer3D && typeof Viewer3D.switchWalkFloorFast === 'function' &&
        Viewer3D.switchWalkFloorFast(currentFloor)) {
        return;
    }
    notify3DSceneChanged(true);
}

// Közös segédfüggvények: fal oldal-stílus és kanyarodó lépcső geometria
function getWallSideStyle(wall, side = 'A') {
    const fallbackColor = (wall && typeof wall.color === 'string' && wall.color) ? wall.color : '#f8f9fa';
    const fallbackTex = (wall && typeof wall.texture === 'string' && wall.texture) ? wall.texture : 'smooth';
    if (side === 'B') {
        return {
            color: (wall && typeof wall.colorB === 'string' && wall.colorB) ? wall.colorB : fallbackColor,
            texture: (wall && typeof wall.textureB === 'string' && wall.textureB) ? wall.textureB : fallbackTex
        };
    }
    return {
        color: (wall && typeof wall.colorA === 'string' && wall.colorA) ? wall.colorA : fallbackColor,
        texture: (wall && typeof wall.textureA === 'string' && wall.textureA) ? wall.textureA : fallbackTex
    };
}

function isStairType(type) {
    return type === 'stairs' || type === 'stairs_l_right' || type === 'stairs_l_left' || type === 'stairs_u';
}

function isGroundZoneType(type) {
    if (!type || typeof FURNITURE_CATALOG === 'undefined') return false;
    const meta = FURNITURE_CATALOG[type];
    return !!(meta && meta.isGroundZone);
}

function isFloorSlabType(typeOrObj) {
    const type = (typeOrObj && typeof typeOrObj === 'object') ? typeOrObj.type : typeOrObj;
    return type === 'floor_slab';
}

function isFloorCutoutType(typeOrObj) {
    const type = (typeOrObj && typeof typeOrObj === 'object') ? typeOrObj.type : typeOrObj;
    return type === 'floor_cutout';
}

function getFurnitureDefaultColor(type) {
    const defaults = {
        sofa: '#d9483b',
        armchair: '#e67e22',
        tv_unit: '#8e6e53',
        coffee_table: '#d2b48c',
        bookshelf: '#a07855',
        fireplace: '#8d7b6d',
        rug: '#dfd3c3',
        table: '#ecf0f1',
        kitchen_counter: '#d5dbdf',
        kitchen_sink: '#cbd5e1',
        cooktop: '#1e293b',
        stove: '#dfe6e9',
        fridge: '#f5f6fa',
        bed: '#f1c40f',
        wardrobe: '#a07855',
        nightstand: '#c89d7c',
        bathtub: '#ffffff',
        toilet: '#ffffff',
        desk: '#dba829',
        plant: '#c06c47',
        stairs: '#c99c6b',
        stairs_l_right: '#c99c6b',
        stairs_l_left: '#c99c6b',
        stairs_u: '#c99c6b',
        swing: '#8c5832',
        sandbox: '#a67549',
        bench: '#8c5832',
        fence: '#9c734e',
        grill: '#2d3436'
    };
    return defaults[type] || '#c89d7c';
}

function darkenHexColor(hex, factor = 0.8) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return '#7f8c8d';
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const r = clamp(parseInt(hex.slice(1, 3), 16) * factor);
    const g = clamp(parseInt(hex.slice(3, 5), 16) * factor);
    const b = clamp(parseInt(hex.slice(5, 7), 16) * factor);
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

function getGroundZonePattern(fOrType) {
    if (fOrType && typeof fOrType === 'object') {
        if (typeof fOrType.pattern === 'string' && fOrType.pattern) return fOrType.pattern;
        const meta = (typeof FURNITURE_CATALOG !== 'undefined') ? FURNITURE_CATALOG[fOrType.type] : null;
        return (meta && meta.defaultPattern) ? meta.defaultPattern : 'parquet';
    }
    const meta = (typeof FURNITURE_CATALOG !== 'undefined') ? FURNITURE_CATALOG[fOrType] : null;
    return (meta && meta.defaultPattern) ? meta.defaultPattern : 'parquet';
}

function getGroundZoneScope(fOrType) {
    const type = (fOrType && typeof fOrType === 'object') ? fOrType.type : fOrType;
    const meta = (typeof FURNITURE_CATALOG !== 'undefined' && type) ? FURNITURE_CATALOG[type] : null;
    if (meta && meta.zoneScope) return meta.zoneScope;
    const pat = getGroundZonePattern(fOrType);
    if (typeof FLOOR_PATTERNS !== 'undefined' && FLOOR_PATTERNS[pat] && FLOOR_PATTERNS[pat].scope) {
        return FLOOR_PATTERNS[pat].scope;
    }
    return 'indoor';
}

// Meglévő kerítésszakaszok két végpontjának összegyűjtése
function getFenceEndpoints() {
    const pts = [];
    if (typeof furnitures === 'undefined' || !Array.isArray(furnitures)) return pts;
    for (let i = 0; i < furnitures.length; i++) {
        const f = furnitures[i];
        if (!f || f.type !== 'fence') continue;
        const dims = (typeof getFurnitureDimensions === 'function')
            ? getFurnitureDimensions(f)
            : { w: f.w || 120, h: f.h || 10 };
        const hw = dims.w / 2;
        const ang = f.angle || 0;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        pts.push({ x: f.x - hw * c, y: f.y - hw * s });
        pts.push({ x: f.x + hw * c, y: f.y + hw * s });
    }
    return pts;
}

// Kerítés végpont tapadása más kerítésekhez, falcsomópontokhoz és 90°-os irányhoz
function snapFencePoint(rawPos, startPt = null) {
    if (!rawPos) return { x: 0, y: 0, snapped: false, alignX: null, alignY: null };
    let tx = rawPos.x;
    let ty = rawPos.y;
    let lockX = false;
    let lockY = false;

    if (startPt && typeof isNinetyDegreeMode !== 'undefined' && isNinetyDegreeMode) {
        const p90 = applyNinetyDegrees(startPt.x, startPt.y, tx, ty);
        lockY = Math.abs(p90.y - startPt.y) < 0.001 && Math.abs(p90.x - startPt.x) >= 0.001;
        lockX = !lockY;
        tx = p90.x;
        ty = p90.y;
    }

    const targets = [];
    if (typeof nodes !== 'undefined' && Array.isArray(nodes)) {
        for (let i = 0; i < nodes.length; i++) {
            if (nodes[i]) targets.push(nodes[i]);
        }
    }
    const fencePts = getFenceEndpoints();
    for (let i = 0; i < fencePts.length; i++) {
        targets.push(fencePts[i]);
    }

    const snapRadius = (typeof SNAP_DISTANCE !== 'undefined') ? SNAP_DISTANCE : 14;
    let bestDirect = null;
    let bestDirectDist = snapRadius;
    let alignX = null;
    let bestDx = 6;
    let alignY = null;
    let bestDy = 6;

    for (let i = 0; i < targets.length; i++) {
        const p = targets[i];
        if (startPt && Math.hypot(p.x - startPt.x, p.y - startPt.y) < 1) continue;

        const d = Math.hypot(p.x - tx, p.y - ty);
        if (d <= bestDirectDist) {
            bestDirectDist = d;
            bestDirect = p;
        }
        if (!lockX) {
            const dx = Math.abs(p.x - tx);
            if (dx <= bestDx && Math.abs(p.y - ty) > 10) {
                bestDx = dx;
                alignX = p;
            }
        }
        if (!lockY) {
            const dy = Math.abs(p.y - ty);
            if (dy <= bestDy && Math.abs(p.x - tx) > 10) {
                bestDy = dy;
                alignY = p;
            }
        }
    }

    if (bestDirect) {
        return { x: bestDirect.x, y: bestDirect.y, snapped: true, alignX: null, alignY: null };
    }
    if (alignX) tx = alignX.x;
    if (alignY) ty = alignY.y;
    return { x: tx, y: ty, snapped: false, alignX, alignY };
}
