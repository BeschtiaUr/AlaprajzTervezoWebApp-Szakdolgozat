// Szintadatok normalizálása, elem-azonosítók és pillanatképek kezelése
Object.assign(RealtimeManager, {
    // Stabil elem-azonosítók és topológiai integritás-ellenőrző
    normalizeFloorData(rawFloor, options = {}) {
        const { dropUnusedNodes = false } = options;
        const src = rawFloor || {};
        const rawNodes = Array.isArray(src.nodes) ? src.nodes : [];
        const rawWalls = Array.isArray(src.walls) ? src.walls : [];
        const rawWindows = Array.isArray(src.windows) ? src.windows : [];
        const rawDoors = Array.isArray(src.doors) ? src.doors : [];
        const rawFurns = Array.isArray(src.furnitures) ? src.furnitures : [];

        const cleanNodes = [];
        const oldNodeIdxToNew = new Map();
        const nodeIdToNew = new Map();

        rawNodes.forEach((n, oldIdx) => {
            if (!n || !Number.isFinite(Number(n.x)) || !Number.isFinite(Number(n.y))) return;
            const id = (typeof n.id === 'string' && n.id) ? n.id : this.generateElementId('n');
            if (nodeIdToNew.has(id)) {
                oldNodeIdxToNew.set(oldIdx, nodeIdToNew.get(id));
                return;
            }
            const newIdx = cleanNodes.length;
            cleanNodes.push({ id, x: Number(n.x), y: Number(n.y) });
            oldNodeIdxToNew.set(oldIdx, newIdx);
            nodeIdToNew.set(id, newIdx);
        });

        const cleanWalls = [];
        const oldWallIdxToNew = new Map();
        const wallIdToNew = new Map();

        rawWalls.forEach((w, oldIdx) => {
            if (!w) return;
            let sIdx = (w.startNodeId && nodeIdToNew.has(w.startNodeId))
                ? nodeIdToNew.get(w.startNodeId)
                : oldNodeIdxToNew.get(w.startNode);
            let eIdx = (w.endNodeId && nodeIdToNew.has(w.endNodeId))
                ? nodeIdToNew.get(w.endNodeId)
                : oldNodeIdxToNew.get(w.endNode);

            if (sIdx === undefined || eIdx === undefined || sIdx === eIdx) return;

            const id = (typeof w.id === 'string' && w.id) ? w.id : this.generateElementId('w');
            if (wallIdToNew.has(id)) return;

            const thickness = Number.isFinite(Number(w.thickness)) && Number(w.thickness) > 0
                ? Number(w.thickness)
                : 20;

            const newIdx = cleanWalls.length;
            const wallObj = {
                id,
                startNode: sIdx,
                endNode: eIdx,
                startNodeId: cleanNodes[sIdx].id,
                endNodeId: cleanNodes[eIdx].id,
                thickness
            };
            if (typeof w.color === 'string' && w.color.length >= 4 && w.color.length <= 20) wallObj.color = w.color;
            if (typeof w.colorA === 'string' && w.colorA.length >= 4 && w.colorA.length <= 20) wallObj.colorA = w.colorA;
            if (typeof w.colorB === 'string' && w.colorB.length >= 4 && w.colorB.length <= 20) wallObj.colorB = w.colorB;
            if (typeof w.texture === 'string' && w.texture.length >= 1 && w.texture.length <= 24) wallObj.texture = w.texture;
            if (typeof w.textureA === 'string' && w.textureA.length >= 1 && w.textureA.length <= 24) wallObj.textureA = w.textureA;
            if (typeof w.textureB === 'string' && w.textureB.length >= 1 && w.textureB.length <= 24) wallObj.textureB = w.textureB;
            cleanWalls.push(wallObj);
            oldWallIdxToNew.set(oldIdx, newIdx);
            wallIdToNew.set(id, newIdx);
        });

        // Opcionális árva csomópont takarítás (pl. fal törlése után)
        if (dropUnusedNodes) {
            const usedSet = new Set();
            cleanWalls.forEach(w => {
                usedSet.add(w.startNode);
                usedSet.add(w.endNode);
            });
            if (usedSet.size < cleanNodes.length) {
                const keptNodes = [];
                const remap = new Map();
                cleanNodes.forEach((n, idx) => {
                    if (usedSet.has(idx)) {
                        remap.set(idx, keptNodes.length);
                        keptNodes.push(n);
                    }
                });
                cleanNodes.length = 0;
                cleanNodes.push(...keptNodes);
                cleanWalls.forEach(w => {
                    w.startNode = remap.get(w.startNode);
                    w.endNode = remap.get(w.endNode);
                });
            }
        }

        const cleanWindows = [];
        const seenWinIds = new Set();
        rawWindows.forEach((win) => {
            if (!win) return;
            const wIdx = (win.wallId && wallIdToNew.has(win.wallId))
                ? wallIdToNew.get(win.wallId)
                : oldWallIdxToNew.get(win.wallIndex);
            if (wIdx === undefined || !cleanWalls[wIdx]) return;
            const id = (typeof win.id === 'string' && win.id) ? win.id : this.generateElementId('win');
            if (seenWinIds.has(id)) return;
            seenWinIds.add(id);

            const pos = Number.isFinite(Number(win.position)) ? Math.max(0.05, Math.min(0.95, Number(win.position))) : 0.5;
            const len = Number.isFinite(Number(win.length)) && Number(win.length) > 0 ? Number(win.length) : 60;
            cleanWindows.push({
                id,
                wallIndex: wIdx,
                wallId: cleanWalls[wIdx].id,
                position: pos,
                length: len
            });
        });

        const cleanDoors = [];
        const seenDoorIds = new Set();
        rawDoors.forEach((door) => {
            if (!door) return;
            const wIdx = (door.wallId && wallIdToNew.has(door.wallId))
                ? wallIdToNew.get(door.wallId)
                : oldWallIdxToNew.get(door.wallIndex);
            if (wIdx === undefined || !cleanWalls[wIdx]) return;
            const id = (typeof door.id === 'string' && door.id) ? door.id : this.generateElementId('d');
            if (seenDoorIds.has(id)) return;
            seenDoorIds.add(id);

            const pos = Number.isFinite(Number(door.position)) ? Math.max(0.05, Math.min(0.95, Number(door.position))) : 0.5;
            const len = Number.isFinite(Number(door.length)) && Number(door.length) > 0 ? Number(door.length) : 50;
            const rot = Number.isFinite(Number(door.doorRotation)) ? ((parseInt(door.doorRotation, 10) % 4) + 4) % 4 : 0;
            cleanDoors.push({
                id,
                wallIndex: wIdx,
                wallId: cleanWalls[wIdx].id,
                position: pos,
                length: len,
                doorRotation: rot
            });
        });

        const cleanFurns = [];
        const seenFurnIds = new Set();
        rawFurns.forEach((f) => {
            if (!f || !Number.isFinite(Number(f.x)) || !Number.isFinite(Number(f.y))) return;
            const id = (typeof f.id === 'string' && f.id) ? f.id : this.generateElementId('f');
            if (seenFurnIds.has(id)) return;
            seenFurnIds.add(id);

            const item = {
                id,
                type: f.type || 'table',
                x: Number(f.x),
                y: Number(f.y),
                angle: Number.isFinite(Number(f.angle)) ? Number(f.angle) : 0,
                size: Number.isFinite(Number(f.size)) ? Number(f.size) : 100
            };
            if (f.w !== undefined && Number.isFinite(Number(f.w))) item.w = Number(f.w);
            if (f.h !== undefined && Number.isFinite(Number(f.h))) item.h = Number(f.h);
            if (typeof f.pattern === 'string' && f.pattern.length >= 1 && f.pattern.length <= 24) item.pattern = f.pattern;
            if (typeof f.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(f.color)) item.color = f.color;
            if (typeof f.texture === 'string' && f.texture.length >= 1 && f.texture.length <= 24 && f.texture !== 'default') item.texture = f.texture;
            if (Array.isArray(f.stairSegments) && f.stairSegments.length > 0) {
                item.stairSegments = f.stairSegments.slice(0, 10).map((seg, idx) => ({
                    length: Math.max(20, Math.min(800, Number(seg && seg.length) || 90)),
                    width: Math.max(20, Math.min(400, Number(seg && seg.width) || 50)),
                    turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(seg && seg.turnAngleDeg) || 0))
                }));
            }
            cleanFurns.push(item);
        });

        const floorPattern = (src && typeof src.floorPattern === 'string' && src.floorPattern.length <= 24)
            ? src.floorPattern
            : 'smooth';

        return {
            nodes: cleanNodes,
            walls: cleanWalls,
            windows: cleanWindows,
            doors: cleanDoors,
            furnitures: cleanFurns,
            floorPattern,
            historyStack: []
        };
    },

    // Helyi aktív szint tömbjein helyben biztosítja a stabil azonosítókat
    ensureLiveFloorIds() {
        if (!Array.isArray(nodes)) return;
        nodes.forEach(n => {
            if (n && !n.id) n.id = this.generateElementId('n');
        });
        walls.forEach(w => {
            if (!w) return;
            if (!w.id) w.id = this.generateElementId('w');
            if (nodes[w.startNode]) w.startNodeId = nodes[w.startNode].id;
            if (nodes[w.endNode]) w.endNodeId = nodes[w.endNode].id;
        });
        windows.forEach(win => {
            if (!win) return;
            if (!win.id) win.id = this.generateElementId('win');
            if (walls[win.wallIndex]) win.wallId = walls[win.wallIndex].id;
        });
        doors.forEach(door => {
            if (!door) return;
            if (!door.id) door.id = this.generateElementId('d');
            if (walls[door.wallIndex]) door.wallId = walls[door.wallIndex].id;
        });
        furnitures.forEach(f => {
            if (f && !f.id) f.id = this.generateElementId('f');
        });
    },

    captureCurrentPlanSnapshot() {
        this.ensureLiveFloorIds();
        const activeIdx = currentFloor || 0;
        const clonedFloors = JSON.parse(JSON.stringify(floorPlans || []));
        const activePattern = (floorPlans[activeIdx] && floorPlans[activeIdx].floorPattern) || 'smooth';
        clonedFloors[activeIdx] = {
            nodes: JSON.parse(JSON.stringify(nodes || [])),
            walls: JSON.parse(JSON.stringify(walls || [])),
            windows: JSON.parse(JSON.stringify(windows || [])),
            doors: JSON.parse(JSON.stringify(doors || [])),
            furnitures: JSON.parse(JSON.stringify(furnitures || [])),
            floorPattern: activePattern,
            historyStack: []
        };

        const normalizedFloors = clonedFloors.map(f => this.normalizeFloorData(f));

        // Aktuális szint visszaszinkronizálása az azonosítókkal
        const activeNorm = normalizedFloors[activeIdx];
        if (activeNorm) {
            nodes.length = 0; nodes.push(...JSON.parse(JSON.stringify(activeNorm.nodes)));
            walls.length = 0; walls.push(...JSON.parse(JSON.stringify(activeNorm.walls)));
            windows.length = 0; windows.push(...JSON.parse(JSON.stringify(activeNorm.windows)));
            doors.length = 0; doors.push(...JSON.parse(JSON.stringify(activeNorm.doors)));
            furnitures.length = 0; furnitures.push(...JSON.parse(JSON.stringify(activeNorm.furnitures)));
        }

        return JSON.parse(JSON.stringify({
            floorPlans: normalizedFloors,
            currentFloor: activeIdx,
            wallHeight: wallHeight || 135
        }));
    },

    applyLobbySnapshotToEditor(snapshot, planName, linkedPlanId = null, linkedPlanOwnerUid = null) {
        AppStore._isLoadingPlan = true;
        try {
            AppStore.resetEditorSession();
            currentPlanId = linkedPlanId || null;
            currentPlanOwnerUid = linkedPlanOwnerUid || null;
            currentPlanName = planName || 'Közös alaprajz';

            const incomingFloors = (snapshot && Array.isArray(snapshot.floorPlans) && snapshot.floorPlans.length > 0)
                ? snapshot.floorPlans.map(f => this.normalizeFloorData(f))
                : [this.normalizeFloorData({})];

            floorPlans = incomingFloors;
            currentFloor = Math.max(0, Math.min(incomingFloors.length - 1, snapshot && snapshot.currentFloor ? snapshot.currentFloor : 0));
            wallHeight = (snapshot && snapshot.wallHeight) ? snapshot.wallHeight : 135;

            const active = floorPlans[currentFloor];
            nodes.push(...JSON.parse(JSON.stringify(active.nodes)));
            walls.push(...JSON.parse(JSON.stringify(active.walls)));
            windows.push(...JSON.parse(JSON.stringify(active.windows)));
            doors.push(...JSON.parse(JSON.stringify(active.doors)));
            furnitures.push(...JSON.parse(JSON.stringify(active.furnitures)));

            const hasContent = incomingFloors.some(f => (f.walls && f.walls.length > 0) || (f.furnitures && f.furnitures.length > 0));
            if (linkedPlanId && hasContent) {
                AppStore._lastKnownNonEmptyPlanId = linkedPlanId;
            }
        } finally {
            AppStore._isLoadingPlan = false;
        }

        AppStore.state.project.isCloudSynced = true;
        if (typeof syncWallHeightUI === 'function') syncWallHeightUI();
        if (typeof switchScreen === 'function') switchScreen('editor');
        AppStore.updateCacheStatusUI('Közös lobbi betöltve', true);
        if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
        if (typeof updateLowerFloorGhostUI === 'function') updateLowerFloorGhostUI();
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        else if (typeof draw === 'function') draw();
        if (typeof updateDataBar === 'function') updateDataBar();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged(true);
    }
});
