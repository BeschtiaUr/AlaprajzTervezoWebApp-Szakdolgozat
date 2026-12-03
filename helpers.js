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

// 9. HÉT: Segédfüggvények a 3D / Osztott nézet valós idejű szinkronizációjához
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

// Memento állapotmentés + Böngésző Cache szinkronizáció
function saveStateToHistory() {
    const stateCopy = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        walls: JSON.parse(JSON.stringify(walls)),
        windows: JSON.parse(JSON.stringify(windows)),
        doors: JSON.parse(JSON.stringify(doors)),
        furnitures: JSON.parse(JSON.stringify(furnitures))
    };
    historyStack.push(stateCopy);
    if (historyStack.length > 20) historyStack.shift();

    // Automatikus helyi mentés a böngésző memóriájába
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
    const lastState = historyStack.pop();

    nodes.length = 0; nodes.push(...lastState.nodes);
    walls.length = 0; walls.push(...lastState.walls);
    windows.length = 0; windows.push(...lastState.windows);
    doors.length = 0; doors.push(...lastState.doors);
    furnitures.length = 0; furnitures.push(...lastState.furnitures);

    isDrawing = false;
    currentStartNode = null;
    maybeDraggingWallIndex = null;
    draggedWallIndex = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;

    cleanUpNodes();
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.syncReplaceCurrentFloor();
    }
    notify3DSceneChanged();
    if (typeof updateDataBar === "function") updateDataBar();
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
        historyStack: [...historyStack]
    };

    while (targetIndex >= floorPlans.length) {
        floorPlans.push({
            nodes: [], walls: [], windows: [], doors: [], furnitures: [], floorPattern: 'smooth', historyStack: []
        });
    }

    currentFloor = targetIndex;
    const data = floorPlans[currentFloor];

    nodes.length = 0; nodes.push(...data.nodes);
    walls.length = 0; walls.push(...data.walls);
    windows.length = 0; windows.push(...data.windows);
    doors.length = 0; doors.push(...data.doors);
    furnitures.length = 0; furnitures.push(...data.furnitures);
    historyStack.length = 0; historyStack.push(...data.historyStack);

    isDrawing = false;
    currentStartNode = null;
    hoveredWallIndex = null;
    draggedWallIndex = null;
    cleanUpNodes();

    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.onFloorChanged(currentFloor);
        RealtimeManager.renderLobbyUI();
    }

    updateFloorIndicator();
    if (typeof updateFloorPatternUI === 'function') updateFloorPatternUI();
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    notify3DSceneChanged(true);
}

// ============================================================================
// KÖZÖS SEGÉDFÜGGVÉNYEK: FAL OLDAL-STÍLUS ÉS KANYARODÓ LÉPCSŐ GEOMETRIA
// ============================================================================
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

// ============================================================================
// ZÁRT FALAK (HELYISÉGEK) PLANÁRIS FELISMERÉSE ÉS BELSŐ / KÜLTÉRI ZÓNA VALIDÁCIÓ
// ============================================================================
function getEnclosedWallPolygons(srcNodes = nodes, srcWalls = walls) {
    if (!Array.isArray(srcNodes) || !Array.isArray(srcWalls) || srcWalls.length < 3) return [];

    // 1. Nyers falszakaszok összegyűjtése
    const rawSegs = [];
    for (let i = 0; i < srcWalls.length; i++) {
        const w = srcWalls[i];
        if (!w) continue;
        const a = srcNodes[w.startNode];
        const b = srcNodes[w.endNode];
        if (!a || !b) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
        rawSegs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    if (rawSegs.length < 3) return [];

    // 2. T-csatlakozások és kereszteződések felbontása elemi planáris élekre
    const splitParams = rawSegs.map(() => [0, 1]);
    const epsTol = 2.5;

    for (let i = 0; i < rawSegs.length; i++) {
        const s1 = rawSegs[i];
        const dx1 = s1.x2 - s1.x1, dy1 = s1.y2 - s1.y1;
        const len1Sq = dx1 * dx1 + dy1 * dy1;

        for (let j = i + 1; j < rawSegs.length; j++) {
            const s2 = rawSegs[j];
            const dx2 = s2.x2 - s2.x1, dy2 = s2.y2 - s2.y1;
            const len2Sq = dx2 * dx2 + dy2 * dy2;

            // Kereszteződés teszt
            const denom = dx1 * dy2 - dy1 * dx2;
            if (Math.abs(denom) > 1e-6) {
                const t = ((s2.x1 - s1.x1) * dy2 - (s2.y1 - s1.y1) * dx2) / denom;
                const u = ((s2.x1 - s1.x1) * dy1 - (s2.y1 - s1.y1) * dx1) / denom;
                if (t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4) {
                    splitParams[i].push(t);
                    splitParams[j].push(u);
                }
            }

            // T-csatlakozás: végpontok vetítése a másik szakasz belső részére
            const checkEndpointOnSeg = (px, py, seg, lenSq, targetIdx) => {
                const t = ((px - seg.x1) * (seg.x2 - seg.x1) + (py - seg.y1) * (seg.y2 - seg.y1)) / lenSq;
                if (t > 1e-3 && t < 1 - 1e-3) {
                    const qx = seg.x1 + t * (seg.x2 - seg.x1);
                    const qy = seg.y1 + t * (seg.y2 - seg.y1);
                    if (Math.hypot(px - qx, py - qy) <= epsTol) {
                        splitParams[targetIdx].push(t);
                    }
                }
            };
            checkEndpointOnSeg(s1.x1, s1.y1, s2, len2Sq, j);
            checkEndpointOnSeg(s1.x2, s1.y2, s2, len2Sq, j);
            checkEndpointOnSeg(s2.x1, s2.y1, s1, len1Sq, i);
            checkEndpointOnSeg(s2.x2, s2.y2, s1, len1Sq, i);
        }
    }

    // 3. Csúcsok összevonása 2.5 px tűréssel és duplikált élek kiszűrése
    const verts = [];
    const getVertId = (x, y) => {
        for (let k = 0; k < verts.length; k++) {
            if (Math.hypot(verts[k].x - x, verts[k].y - y) <= epsTol) return k;
        }
        verts.push({ x, y });
        return verts.length - 1;
    };

    const edgeKeySet = new Set();
    const edges = [];
    for (let i = 0; i < rawSegs.length; i++) {
        const s = rawSegs[i];
        const ts = splitParams[i].sort((a, b) => a - b);
        const uniq = [ts[0]];
        for (let k = 1; k < ts.length; k++) {
            if (ts[k] - uniq[uniq.length - 1] > 1e-4) uniq.push(ts[k]);
        }
        for (let k = 0; k < uniq.length - 1; k++) {
            const t0 = uniq[k], t1 = uniq[k + 1];
            const ax = s.x1 + t0 * (s.x2 - s.x1), ay = s.y1 + t0 * (s.y2 - s.y1);
            const bx = s.x1 + t1 * (s.x2 - s.x1), by = s.y1 + t1 * (s.y2 - s.y1);
            const u = getVertId(ax, ay);
            const v = getVertId(bx, by);
            if (u === v) continue;
            const key = u < v ? `${u}_${v}` : `${v}_${u}`;
            if (!edgeKeySet.has(key)) {
                edgeKeySet.add(key);
                edges.push([u, v]);
            }
        }
    }

    // 4. Zsákutca (1 fokszámú) falvégek iteratív lemetszése – csak a zárt hurkok maradnak
    const adj = Array.from({ length: verts.length }, () => new Set());
    edges.forEach(([u, v]) => { adj[u].add(v); adj[v].add(u); });
    const queue = [];
    for (let i = 0; i < verts.length; i++) {
        if (adj[i].size === 1) queue.push(i);
    }
    while (queue.length > 0) {
        const u = queue.pop();
        if (adj[u].size !== 1) continue;
        const v = [...adj[u]][0];
        adj[u].delete(v);
        adj[v].delete(u);
        if (adj[v].size === 1) queue.push(v);
    }

    // 5. Fél-él (Half-Edge) minimális tartomány-felismerés (Canvas Y-lefelé koordinátarendszerben)
    const halfEdges = [];
    const outgoing = Array.from({ length: verts.length }, () => []);
    const heMap = new Map();

    for (let u = 0; u < verts.length; u++) {
        adj[u].forEach(v => {
            if (u < v) {
                const id1 = halfEdges.length;
                const id2 = id1 + 1;
                const ang1 = Math.atan2(verts[v].y - verts[u].y, verts[v].x - verts[u].x);
                const ang2 = Math.atan2(verts[u].y - verts[v].y, verts[u].x - verts[v].x);
                halfEdges.push({ id: id1, from: u, to: v, twin: id2, angle: ang1, visited: false });
                halfEdges.push({ id: id2, from: v, to: u, twin: id1, angle: ang2, visited: false });
                outgoing[u].push(id1);
                outgoing[v].push(id2);
                heMap.set(`${u}_${v}`, id1);
                heMap.set(`${v}_${u}`, id2);
            }
        });
    }

    outgoing.forEach(list => {
        list.sort((a, b) => halfEdges[a].angle - halfEdges[b].angle);
    });

    const rooms = [];
    for (let i = 0; i < halfEdges.length; i++) {
        if (halfEdges[i].visited) continue;
        const cycle = [];
        let cur = i;
        let guard = 0;
        while (!halfEdges[cur].visited && guard < 2000) {
            guard++;
            halfEdges[cur].visited = true;
            cycle.push(verts[halfEdges[cur].from]);
            const v = halfEdges[cur].to;
            const twinId = halfEdges[cur].twin;
            const outList = outgoing[v];
            const idx = outList.indexOf(twinId);
            if (idx === -1) break;
            cur = outList[(idx - 1 + outList.length) % outList.length];
            if (cur === i) break;
        }
        if (cycle.length < 3) continue;

        // Előjeles terület (shoelace): Y-lefelé rendszerben a zárt belső helyiségek előjele POZITÍV!
        let area2 = 0;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let k = 0; k < cycle.length; k++) {
            const p1 = cycle[k];
            const p2 = cycle[(k + 1) % cycle.length];
            area2 += (p1.x * p2.y - p2.x * p1.y);
            if (p1.x < minX) minX = p1.x;
            if (p1.x > maxX) maxX = p1.x;
            if (p1.y < minY) minY = p1.y;
            if (p1.y > maxY) maxY = p1.y;
        }
        const area = area2 * 0.5;
        if (area <= 120) continue; // Külső végtelen tartomány (negatív) vagy túl apró degenerált hurok kizárva

        // Garantált belső mintapontok gyűjtése (konkáv L/U helyiségekhez is!)
        const interiorPts = [];
        let avgX = 0, avgY = 0;
        cycle.forEach(p => { avgX += p.x; avgY += p.y; });
        avgX /= cycle.length; avgY /= cycle.length;
        if (pointInPolygon2D(avgX, avgY, cycle)) {
            interiorPts.push({ x: avgX, y: avgY });
        }
        for (let k = 0; k < cycle.length; k++) {
            const p1 = cycle[k];
            const p2 = cycle[(k + 1) % cycle.length];
            const ex = p2.x - p1.x, ey = p2.y - p1.y;
            const eLen = Math.hypot(ex, ey);
            if (eLen < 4) continue;
            // Jobbra (belső) normális CW irányú ciklusnál Y-lefelé rendszerben: (-ey/len, ex/len)
            const nx = -ey / eLen, ny = ex / eLen;
            const mx = (p1.x + p2.x) * 0.5 + nx * 4;
            const my = (p1.y + p2.y) * 0.5 + ny * 4;
            if (pointInPolygon2D(mx, my, cycle)) {
                interiorPts.push({ x: mx, y: my });
                if (interiorPts.length >= 6) break;
            }
        }

        rooms.push({ poly: cycle, area, minX, maxX, minY, maxY, interiorPts });
    }

    return rooms;
}

function isPointInAnyRoomPoly(px, py, rooms) {
    for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (px < r.minX || px > r.maxX || py < r.minY || py > r.maxY) continue;
        if (pointInPolygon2D(px, py, r.poly)) return true;
    }
    return false;
}

// Ellenőrzi, hogy egy forgatott/tengelypárhuzamos padló- vagy kültéri talajzóna megfelel-e a fal-szabálynak:
// - 'indoor': teljes egészében zárt falakon belül kell lennie
// - 'outdoor': sehol sem lóghat be zárt falakon belülre (és nem foglalhat magába zárt helyiséget sem)
function validateGroundZonePlacement(rect, scope, srcNodes = nodes, srcWalls = walls) {
    if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y) || rect.w < 4 || rect.h < 4) {
        return { valid: false, reason: 'Túl kicsi kijelölt terület!' };
    }
    const rooms = getEnclosedWallPolygons(srcNodes, srcWalls);

    if (scope === 'indoor') {
        if (rooms.length === 0) {
            return { valid: false, reason: 'Belső padló csak zárt falakon belülre helyezhető el!' };
        }
    } else {
        if (rooms.length === 0) {
            return { valid: true, reason: '' };
        }
    }

    const ang = rect.angle || 0;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const toWorld = (lx, ly) => ({
        x: rect.x + lx * cosA - ly * sinA,
        y: rect.y + lx * sinA + ly * cosA
    });
    const toLocal = (wx, wy) => {
        const dx = wx - rect.x, dy = wy - rect.y;
        return { x: dx * cosA + dy * sinA, y: -dx * sinA + dy * cosA };
    };

    const inset = Math.min(2.5, rect.w * 0.1, rect.h * 0.1);
    const hw = Math.max(0.5, rect.w / 2 - inset);
    const hh = Math.max(0.5, rect.h / 2 - inset);
    const nx = Math.max(3, Math.min(22, Math.ceil(rect.w / 14)));
    const ny = Math.max(3, Math.min(22, Math.ceil(rect.h / 14)));

    if (scope === 'indoor') {
        for (let ix = 0; ix <= nx; ix++) {
            const lx = -hw + (ix / nx) * (hw * 2);
            for (let iy = 0; iy <= ny; iy++) {
                const ly = -hh + (iy / ny) * (hh * 2);
                const wp = toWorld(lx, ly);
                if (isPointInAnyRoomPoly(wp.x, wp.y, rooms)) continue;
                // Ha pontosan két szomszédos helyiség közös belső válaszfalára esik a pont, fogadjuk el
                const onSharedInteriorWall =
                    (isPointInAnyRoomPoly(wp.x + 2, wp.y, rooms) && isPointInAnyRoomPoly(wp.x - 2, wp.y, rooms)) ||
                    (isPointInAnyRoomPoly(wp.x, wp.y + 2, rooms) && isPointInAnyRoomPoly(wp.x, wp.y - 2, rooms));
                if (!onSharedInteriorWall) {
                    return { valid: false, reason: 'A belső padló csak zárt falakon belülre húzható!' };
                }
            }
        }
        return { valid: true, reason: '' };
    }

    // scope === 'outdoor': egyetlen belső mintapont sem lehet helyiségben, és egyetlen helyiség sem lehet a kültéri zónában!
    for (let ix = 0; ix <= nx; ix++) {
        const lx = -hw + (ix / nx) * (hw * 2);
        for (let iy = 0; iy <= ny; iy++) {
            const ly = -hh + (iy / ny) * (hh * 2);
            const wp = toWorld(lx, ly);
            if (isPointInAnyRoomPoly(wp.x, wp.y, rooms)) {
                return { valid: false, reason: 'Kültéri talaj nem helyezhető zárt falakon belülre!' };
            }
        }
    }
    for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
        const r = rooms[rIdx];
        for (let pIdx = 0; pIdx < r.interiorPts.length; pIdx++) {
            const lp = toLocal(r.interiorPts[pIdx].x, r.interiorPts[pIdx].y);
            if (Math.abs(lp.x) < hw && Math.abs(lp.y) < hh) {
                return { valid: false, reason: 'Kültéri talaj nem fedheti le a falakon belüli területet!' };
            }
        }
    }
    return { valid: true, reason: '' };
}

// Alapértelmezett vagy normalizált lépcső-szakasz lista egy lépcső elemhez
function getNormalizedStairSegments(f) {
    if (f && Array.isArray(f.stairSegments) && f.stairSegments.length > 0) {
        return f.stairSegments.slice(0, 10).map((seg, idx) => ({
            length: Math.max(20, Math.min(800, Number(seg.length) || 90)),
            width: Math.max(20, Math.min(400, Number(seg.width) || 50)),
            turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(seg.turnAngleDeg) || 0))
        }));
    }

    const baseW = (f && Number.isFinite(Number(f.w))) ? Number(f.w) : 50;
    const baseH = (f && Number.isFinite(Number(f.h))) ? Number(f.h) : 130;

    // Visszafelé kompatibilitás korábbi preset típusokra
    if (f && f.type === 'stairs_l_right') {
        const rw = Math.max(24, Math.min(baseW, baseH) * 0.46);
        return [
            { length: Math.max(30, baseH - rw), width: rw, turnAngleDeg: 0 },
            { length: Math.max(30, baseW - rw), width: rw, turnAngleDeg: 90 }
        ];
    }
    if (f && f.type === 'stairs_l_left') {
        const rw = Math.max(24, Math.min(baseW, baseH) * 0.46);
        return [
            { length: Math.max(30, baseH - rw), width: rw, turnAngleDeg: 0 },
            { length: Math.max(30, baseW - rw), width: rw, turnAngleDeg: -90 }
        ];
    }
    if (f && f.type === 'stairs_u') {
        const rw = Math.max(24, (baseW - 8) / 2);
        const len = Math.max(35, baseH - rw);
        return [
            { length: len, width: rw, turnAngleDeg: 0 },
            { length: len, width: rw, turnAngleDeg: 180 }
        ];
    }

    return [{ length: Math.max(20, baseH), width: Math.max(20, baseW), turnAngleDeg: 0 }];
}

// 2D pont-poligon teszt (konvex/egyszerű poligonhoz, Belső Séta és 2D hit-test számára)
function pointInPolygon2D(px, py, poly) {
    if (!poly || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

// 2D konvex burok (Monotone Chain) – tetszőleges szögű törésponti pihenő tökéletes hézagmentes lefedéséhez
function computeConvexHull2D(points) {
    if (!points || points.length <= 3) return points ? [...points] : [];
    const pts = points.map(p => ({ x: p.x, y: p.y })).sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (let i = 0; i < pts.length; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) {
            lower.pop();
        }
        lower.push(pts[i]);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) {
            upper.pop();
        }
        upper.push(pts[i]);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
}

// Egységes parametrikus lépcső-geometria (tetszőleges számú és tetszőleges szögű töréssel!)
// Lokális koordinátarendszerben (a lépcső (f.x, f.y) és f.angle köré) számol minden 2D/3D/DXF/Walk szegmenst.
function computeParametricStairGeometry(fOrSegments) {
    const segSpecs = Array.isArray(fOrSegments)
        ? fOrSegments
        : getNormalizedStairSegments(fOrSegments);

    const totalFlightLen = segSpecs.reduce((acc, s) => acc + Math.max(10, s.length), 0) || 1;
    const flights = [];
    const landings = [];
    const arrowPath = [];

    // 1. kar indulópontja: (0, +firstLen/2), irány -Y (-PI/2), így 1 egyenes karnál a közepe (0, 0) marad!
    let curX = 0;
    let curY = segSpecs[0].length / 2;
    let curAngle = -Math.PI / 2;
    let accLen = 0;

    for (let i = 0; i < segSpecs.length; i++) {
        const spec = segSpecs[i];
        const len = Math.max(20, spec.length);
        const width = Math.max(20, spec.width);
        const halfW = width / 2;

        if (i > 0) {
            const prevFlight = flights[flights.length - 1];
            const prevHalfW = prevFlight.width / 2;
            const turnDeg = spec.turnAngleDeg || 0;
            const turnRad = (turnDeg * Math.PI) / 180;
            const prevAngle = curAngle;
            const nextAngle = curAngle + turnRad;

            const u1x = Math.cos(prevAngle), u1y = Math.sin(prevAngle);
            const p1x = -u1y, p1y = u1x; // jobbra merőleges (Canvas-ban +90° = jobbra!)
            const u2x = Math.cos(nextAngle), u2y = Math.sin(nextAngle);
            const p2x = -u2y, p2y = u2x;

            // Előző kar vége (2 sarok)
            const e1L = { x: prevFlight.endX - p1x * prevHalfW, y: prevFlight.endY - p1y * prevHalfW };
            const e1R = { x: prevFlight.endX + p1x * prevHalfW, y: prevFlight.endY + p1y * prevHalfW };

            let nextStartX, nextStartY, landPoly, landCenterX, landCenterY;
            const absTurn = Math.abs(turnDeg);

            if (absTurn >= 150) {
                // U-forduló (150°..180°): oldalirányú eltolás, hogy a két kar ne fedje egymást!
                const sideSign = turnDeg >= 0 ? 1 : -1;
                const gap = 6;
                const landDepth = Math.max(26, Math.min(prevFlight.width, width) * 0.9);
                const lateralShift = prevHalfW + halfW + gap;

                const s2BaseX = prevFlight.endX + p1x * (sideSign * lateralShift);
                const s2BaseY = prevFlight.endY + p1y * (sideSign * lateralShift);
                nextStartX = s2BaseX;
                nextStartY = s2BaseY;

                const s2L = { x: nextStartX - p2x * halfW, y: nextStartY - p2y * halfW };
                const s2R = { x: nextStartX + p2x * halfW, y: nextStartY + p2y * halfW };

                // Pihenő kinyúlása előre az 1. kar irányában (landDepth)
                const far1L = { x: e1L.x + u1x * landDepth, y: e1L.y + u1y * landDepth };
                const far1R = { x: e1R.x + u1x * landDepth, y: e1R.y + u1y * landDepth };
                const far2L = { x: s2L.x + u1x * landDepth, y: s2L.y + u1y * landDepth };
                const far2R = { x: s2R.x + u1x * landDepth, y: s2R.y + u1y * landDepth };

                landPoly = computeConvexHull2D([e1L, e1R, s2L, s2R, far1L, far1R, far2L, far2R]);
                landCenterX = (prevFlight.endX + nextStartX) / 2 + u1x * (landDepth * 0.5);
                landCenterY = (prevFlight.endY + nextStartY) / 2 + u1y * (landDepth * 0.5);

                arrowPath.push(
                    { x: prevFlight.endX + u1x * (landDepth * 0.5), y: prevFlight.endY + u1y * (landDepth * 0.5) },
                    { x: nextStartX + u1x * (landDepth * 0.5), y: nextStartY + u1y * (landDepth * 0.5) }
                );
            } else {
                // Tetszőleges szögű törés (-149° .. +149°): közös csukló-pihenő, amely mindkét karhoz pontosan illeszkedik
                const pivotDist1 = Math.max(prevHalfW, halfW) * (absTurn > 10 ? 1.05 : 0.3);
                const pivotDist2 = Math.max(prevHalfW, halfW) * (absTurn > 10 ? 1.05 : 0.3);

                const pivotX = prevFlight.endX + u1x * pivotDist1;
                const pivotY = prevFlight.endY + u1y * pivotDist1;

                nextStartX = pivotX + u2x * pivotDist2;
                nextStartY = pivotY + u2y * pivotDist2;

                const s2L = { x: nextStartX - p2x * halfW, y: nextStartY - p2y * halfW };
                const s2R = { x: nextStartX + p2x * halfW, y: nextStartY + p2y * halfW };

                // Külső kanyarsarok hozzáadása, hogy 90°-nál szép szögletes sarokpihenő legyen
                const outerPts = [e1L, e1R, s2L, s2R];
                if (absTurn >= 15) {
                    const outSign = turnDeg > 0 ? -1 : 1; // Jobbra fordulásnál a bal oldal (-p) a külső sarok
                    const cornerX = pivotX + p1x * (outSign * prevHalfW) + u1x * (halfW * Math.sin(Math.abs(turnRad)));
                    const cornerY = pivotY + p1y * (outSign * prevHalfW) + u1y * (halfW * Math.sin(Math.abs(turnRad)));
                    outerPts.push({ x: cornerX, y: cornerY });
                }

                landPoly = computeConvexHull2D(outerPts);
                landCenterX = pivotX;
                landCenterY = pivotY;

                arrowPath.push({ x: pivotX, y: pivotY });
            }

            const landFrac = accLen / totalFlightLen;
            let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity;
            landPoly.forEach(pt => {
                if (pt.x < lMinX) lMinX = pt.x;
                if (pt.x > lMaxX) lMaxX = pt.x;
                if (pt.y < lMinY) lMinY = pt.y;
                if (pt.y > lMaxY) lMaxY = pt.y;
            });

            landings.push({
                index: i - 1,
                poly: landPoly,
                cx: landCenterX,
                cy: landCenterY,
                minX: lMinX, maxX: lMaxX, minY: lMinY, maxY: lMaxY,
                fHeight: landFrac,
                turnAngleDeg: turnDeg
            });

            curX = nextStartX;
            curY = nextStartY;
            curAngle = nextAngle;
        }

        const ux = Math.cos(curAngle), uy = Math.sin(curAngle);
        const px = -uy, py = ux;
        const startX = curX;
        const startY = curY;
        const endX = startX + ux * len;
        const endY = startY + uy * len;
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;

        const corners = [
            { x: startX - px * halfW, y: startY - py * halfW },
            { x: endX   - px * halfW, y: endY   - py * halfW },
            { x: endX   + px * halfW, y: endY   + py * halfW },
            { x: startX + px * halfW, y: startY + py * halfW }
        ];

        const fStart = accLen / totalFlightLen;
        accLen += len;
        const fEnd = accLen / totalFlightLen;

        flights.push({
            index: i,
            startX, startY, endX, endY, midX, midY,
            length: len,
            width,
            dirAngle: curAngle,
            ux, uy, px, py,
            corners,
            fStart,
            fEnd,
            turnAngleDeg: spec.turnAngleDeg || 0
        });

        if (i === 0) {
            arrowPath.push({ x: startX + ux * Math.min(10, len * 0.2), y: startY + uy * Math.min(10, len * 0.2) });
        }
        if (i === segSpecs.length - 1) {
            arrowPath.push({ x: endX - ux * Math.min(10, len * 0.2), y: endY - uy * Math.min(10, len * 0.2) });
        }

        curX = endX;
        curY = endY;
    }

    // Teljes lokális bounding box
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    flights.forEach(fl => fl.corners.forEach(c => {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
    }));
    landings.forEach(la => la.poly.forEach(c => {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
    }));

    return {
        segments: segSpecs,
        flights,
        landings,
        arrowPath,
        bounds: { minX, maxX, minY, maxY }
    };
}