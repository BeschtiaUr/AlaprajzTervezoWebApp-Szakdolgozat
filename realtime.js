// ============================================================================
// 10–11. HÉT: VALÓS IDEJŰ SZERVERKAPCSOLAT, LINK ALAPÚ LOBBIK,
//             2D ADATSZINKRONIZÁCIÓ ÉS DETERMINISZTIKUS KONFLIKTUSKEZELÉS
// ============================================================================

const RealtimeManager = {
    HEARTBEAT_INTERVAL_MS: 15000,
    STALE_PARTICIPANT_MS: 45000,
    LOCK_TTL_MS: 12000,
    LOCK_RENEW_INTERVAL_MS: 4000,
    DRAG_SYNC_THROTTLE_MS: 100,
    CURSOR_BROADCAST_THROTTLE_MS: 75,
    CURSOR_MIN_DELTA_PX: 1.5,
    STALE_CURSOR_MS: 12000,
    AVATAR_COLORS: [
        '#e67e22', '#3498db', '#9b59b6', '#e74c3c',
        '#16a085', '#f39c12', '#2980b9', '#d35400'
    ],

    _unsubLobby: null,
    _unsubParticipants: null,
    _unsubCursors: null,
    _unsubFloors: null,
    _unsubFloorLocks: null,
    _heartbeatTimer: null,
    _staleCheckTimer: null,
    _lockRenewTimer: null,
    _dragSyncTimer: null,
    _pendingDragOp: null,
    _cursorSendTimer: null,
    _pendingCursorPos: null,
    _lastSentCursor: null,
    _remoteCursorAnimMap: {},
    _cursorAnimFrameId: null,
    _isInitialCursorSnapshot: true,
    _commitChain: Promise.resolve(),
    _recentClientOpIds: new Set(),
    _serverFloors: {},
    _preDragSnapshot: null,
    _lockSessionCounter: 0,
    _rawParticipants: [],
    _isInitialized: false,
    _toastTimer: null,
    _lastGuardToastAt: 0,
    _conflictResetTimer: null,

    // ------------------------------------------------------------------------
    // 1. INICIALIZÁLÁS ÉS MEGHÍVÓ LINK FELDOLGOZÁSA (10. HÉT)
    // ------------------------------------------------------------------------
    init() {
        if (this._isInitialized) return;
        this._isInitialized = true;

        this.checkUrlForLobbyInvite();
        this.bindUIEvents();
        this.bindNetworkEvents();
        this.renderLobbyUI();
    },

    getState() {
        return AppStore.state.collaboration;
    },

    setCollabState(partial) {
        AppStore.setState('collaboration', partial, 'ui');
        this.renderLobbyUI();
    },

    isInLobby() {
        const c = this.getState();
        return !!(c && c.lobbyId && c.connectionStatus !== 'disconnected');
    },

    // 11–13. HÉT: Közös szerkesztés 2D és Osztott (2D/3D) nézetben is aktív; 3D nézetben élő követés fut
    getCurrentViewMode() {
        if (typeof viewMode !== 'undefined') return viewMode;
        return (AppStore && AppStore.state && AppStore.state.editor && AppStore.state.editor.viewMode) || '2d';
    },

    isCollabEditingAllowed() {
        if (!this.isInLobby()) return true;
        const m = this.getCurrentViewMode();
        return m === '2d' || m === 'split';
    },

    guardCollabEdit(options = {}) {
        if (this.isCollabEditingAllowed()) return true;
        if (!options.silent) {
            const now = Date.now();
            if (now - this._lastGuardToastAt > 2000) {
                this._lastGuardToastAt = now;
                this.showToast('Közös szerkesztéshez válts 2D Tervrajz vagy Osztott (2D/3D) nézetre!');
            }
        }
        return false;
    },

    onViewModeChanged(mode) {
        if (this.isInLobby() && mode === '3d') {
            this.releaseMyLocks();
            this.clearMyCursor();
            if (typeof isDrawing !== 'undefined' && isDrawing) {
                isDrawing = false;
                currentStartNode = null;
            }
        }
        this.updateReadOnlyBanner();
    },

    updateReadOnlyBanner() {
        const banner = document.getElementById('collabReadOnlyBanner');
        if (!banner) return;
        banner.style.display = 'none';
    },

    getLobbyDocRef(lobbyId = null) {
        const id = lobbyId || this.getState().lobbyId;
        if (!id || typeof db === 'undefined') return null;
        return db.collection('lobbies').doc(id);
    },

    getMyUid() {
        return (typeof auth !== 'undefined' && auth.currentUser) ? auth.currentUser.uid : null;
    },

    getMyDisplayName() {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        const raw = (AppStore.state.auth.userName || (user && (user.displayName || user.email)) || 'Felhasználó').trim();
        return (raw || 'Felhasználó').slice(0, 80);
    },

    generateLobbyCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const part = (len) => {
            let out = '';
            for (let i = 0; i < len; i++) {
                out += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            return out;
        };
        return `${part(4)}-${part(4)}`;
    },

    generateElementId(prefix = 'el') {
        const rand = Math.random().toString(36).slice(2, 7);
        const ts = Date.now().toString(36).slice(-5);
        return `${prefix}_${ts}${rand}`;
    },

    parseLobbyCode(rawInput) {
        if (!rawInput || typeof rawInput !== 'string') return null;
        const trimmed = rawInput.trim();
        if (!trimmed) return null;

        const paramMatch = trimmed.match(/[?&#]lobby=([A-Za-z0-9_-]{4,32})/i);
        if (paramMatch && paramMatch[1]) {
            return paramMatch[1].toUpperCase();
        }

        try {
            if (/^https?:\/\//i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
                const parsed = new URL(trimmed);
                const q = parsed.searchParams.get('lobby');
                if (q) return q.trim().toUpperCase();
                if (parsed.hash) {
                    const hm = parsed.hash.match(/lobby=([A-Za-z0-9_-]{4,32})/i);
                    if (hm && hm[1]) return hm[1].toUpperCase();
                }
            }
        } catch (e) { /* nem teljes URL */ }

        const cleaned = trimmed.replace(/\s+/g, '').toUpperCase();
        if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned)) return cleaned;
        if (/^[A-Z0-9]{8}$/.test(cleaned)) return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
        if (/^[A-Z0-9_-]{4,32}$/.test(cleaned)) return cleaned;

        return null;
    },

    buildInviteUrl(lobbyId) {
        const base = window.location.href.split('?')[0].split('#')[0];
        return `${base}?lobby=${encodeURIComponent(lobbyId)}`;
    },

    syncUrlLobbyParam(lobbyId) {
        try {
            if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
                const url = new URL(window.location.href);
                if (lobbyId) {
                    url.searchParams.set('lobby', lobbyId);
                } else {
                    url.searchParams.delete('lobby');
                }
                window.history.replaceState({}, '', url.toString());
            } else if (window.location.protocol === 'file:') {
                const targetHash = lobbyId ? `#lobby=${encodeURIComponent(lobbyId)}` : '';
                if (window.location.hash !== targetHash) {
                    window.location.hash = targetHash;
                }
            }
        } catch (e) { /* ignore */ }
    },

    checkUrlForLobbyInvite() {
        let code = null;
        try {
            const params = new URLSearchParams(window.location.search);
            const fromQuery = params.get('lobby');
            if (fromQuery) code = this.parseLobbyCode(fromQuery);
        } catch (e) { /* ignore */ }

        if (!code && window.location.hash) {
            code = this.parseLobbyCode(window.location.hash);
        }

        if (code) {
            this.setCollabState({ pendingJoinLobbyId: code });
        }
        return code;
    },

    hasPendingInvite() {
        return !!this.getState().pendingJoinLobbyId;
    },

    async onUserAuthenticated(user) {
        if (!user) return;
        const pending = this.getState().pendingJoinLobbyId;
        if (pending) {
            this.setCollabState({ pendingJoinLobbyId: null });
            await this.joinLobby(pending, { fromInviteLink: true });
        } else {
            this.renderLobbyUI();
        }
    },

    getParticipantColor(uid) {
        if (!uid) return this.AVATAR_COLORS[0];
        let hash = 0;
        for (let i = 0; i < uid.length; i++) {
            hash = ((hash << 5) - hash) + uid.charCodeAt(i);
            hash |= 0;
        }
        return this.AVATAR_COLORS[Math.abs(hash) % this.AVATAR_COLORS.length];
    },

    getInitials(name) {
        const clean = (name || 'U').trim();
        if (!clean) return 'U';
        const parts = clean.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return clean.slice(0, 2).toUpperCase();
    },

    escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    // ------------------------------------------------------------------------
    // 2. STABIL ELEM-AZONOSÍTÓK ÉS TOPOLÓGIAI INTEGRITÁS-ELLENŐRZŐ (11. HÉT)
    // ------------------------------------------------------------------------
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
        clonedFloors[activeIdx] = {
            nodes: JSON.parse(JSON.stringify(nodes || [])),
            walls: JSON.parse(JSON.stringify(walls || [])),
            windows: JSON.parse(JSON.stringify(windows || [])),
            doors: JSON.parse(JSON.stringify(doors || [])),
            furnitures: JSON.parse(JSON.stringify(furnitures || [])),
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

        if (typeof syncWallHeightUI === 'function') syncWallHeightUI();
        if (typeof switchScreen === 'function') switchScreen('editor');
        if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        else if (typeof draw === 'function') draw();
        if (typeof updateDataBar === 'function') updateDataBar();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged(true);
    },

    // ------------------------------------------------------------------------
    // 3. DETERMINISZTIKUS ZÁROLÁS ÉS KONFLIKTUSKEZELÉS (11. HÉT)
    // ------------------------------------------------------------------------
    makeLockKey(type, elementId) {
        return `${type}:${elementId}`;
    },

    getElementLockMeta(type, index) {
        this.ensureLiveFloorIds();
        if (type === 'wall' && walls[index]) {
            const w = walls[index];
            const nodeIds = [];
            if (w.startNodeId) nodeIds.push(w.startNodeId);
            if (w.endNodeId) nodeIds.push(w.endNodeId);
            return {
                type: 'wall',
                elementId: w.id,
                lockKey: this.makeLockKey('wall', w.id),
                nodeIds,
                wallId: w.id
            };
        }
        if (type === 'window' && windows[index]) {
            const win = windows[index];
            const wallId = win.wallId || (walls[win.wallIndex] ? walls[win.wallIndex].id : null);
            return {
                type: 'window',
                elementId: win.id,
                lockKey: this.makeLockKey('window', win.id),
                nodeIds: [],
                wallId
            };
        }
        if (type === 'door' && doors[index]) {
            const door = doors[index];
            const wallId = door.wallId || (walls[door.wallIndex] ? walls[door.wallIndex].id : null);
            return {
                type: 'door',
                elementId: door.id,
                lockKey: this.makeLockKey('door', door.id),
                nodeIds: [],
                wallId
            };
        }
        if (type === 'furniture' && furnitures[index]) {
            const f = furnitures[index];
            return {
                type: 'furniture',
                elementId: f.id,
                lockKey: this.makeLockKey('furniture', f.id),
                nodeIds: [],
                wallId: null
            };
        }
        return null;
    },

    findConflictingLockInMap(locksMap, myUid, lockKey, nodeIds = [], wallId = null, targetType = null, now = Date.now()) {
        if (!locksMap) return null;
        const entries = Object.entries(locksMap);
        for (let i = 0; i < entries.length; i++) {
            const [k, lock] = entries[i];
            if (!lock || lock.uid === myUid) continue;
            if (lock.expiresAtMs && lock.expiresAtMs <= now) continue;

            // 1. Pontosan ugyanaz az elem zárolva van
            if (k === lockKey) return lock;

            // 2. Fal csomópont-megosztási ütközés (szomszédos falak közös sarka!)
            if (nodeIds && nodeIds.length > 0 && Array.isArray(lock.nodes) && lock.nodes.length > 0) {
                for (let j = 0; j < nodeIds.length; j++) {
                    if (lock.nodes.includes(nodeIds[j])) return lock;
                }
            }

            // 3. Fal <-> Nyílászáró reláció ütközés (ne lehessen falat mozgatni/törölni, ha rajta ajtót/ablakot szerkesztenek, és fordítva)
            if (wallId) {
                if (targetType === 'wall' && (lock.type === 'window' || lock.type === 'door') && lock.wallId === wallId) {
                    return lock;
                }
                if ((targetType === 'window' || targetType === 'door') && lock.type === 'wall' && lock.elementId === wallId) {
                    return lock;
                }
            }
        }
        return null;
    },

    getRemoteLockForElement(floorIdx, type, index) {
        if (!this.isInLobby()) return null;
        const myUid = this.getMyUid();
        const floorLocks = (this.getState().activeLocks || {})[floorIdx];
        if (!floorLocks) return null;

        const meta = (floorIdx === currentFloor) ? this.getElementLockMeta(type, index) : null;
        if (!meta) return null;

        return this.findConflictingLockInMap(
            floorLocks,
            myUid,
            meta.lockKey,
            meta.nodeIds,
            meta.wallId,
            meta.type,
            Date.now()
        );
    },

    hasAnyRemoteLockOnFloor(floorIdx) {
        if (!this.isInLobby()) return null;
        const myUid = this.getMyUid();
        const floorLocks = (this.getState().activeLocks || {})[floorIdx];
        if (!floorLocks) return null;
        const now = Date.now();
        const values = Object.values(floorLocks);
        for (let i = 0; i < values.length; i++) {
            const lock = values[i];
            if (lock && lock.uid !== myUid && (!lock.expiresAtMs || lock.expiresAtMs > now)) {
                return lock;
            }
        }
        return null;
    },

    canMutateElement(type, index, options = {}) {
        if (!this.isInLobby()) return true;
        if (!this.guardCollabEdit(options)) return false;

        const remoteLock = this.getRemoteLockForElement(currentFloor, type, index);
        if (remoteLock) {
            if (!options.silent) {
                this.showToast(`Ezt az elemet jelenleg ${remoteLock.name} szerkeszti!`);
            }
            return false;
        }
        return true;
    },

    // Determinisztikus szerveroldali tranzakciós zárszerzés
    async acquireElementLockOnServer(floorIdx, meta) {
        const lobbyRef = this.getLobbyDocRef();
        const myUid = this.getMyUid();
        if (!lobbyRef || !myUid || !meta) return { granted: true, serverSeq: 0 };

        const lockDocRef = lobbyRef.collection('floorLocks').doc(`floor_${floorIdx}`);
        const myName = this.getMyDisplayName();
        const myColor = this.getParticipantColor(myUid);

        try {
            return await db.runTransaction(async (tx) => {
                const snap = await tx.get(lockDocRef);
                const now = Date.now();
                const raw = snap.exists ? (snap.data() || {}) : {};
                const prevLocks = raw.locks ? JSON.parse(JSON.stringify(raw.locks)) : {};

                // Lejárt zárak automatikus kitisztítása (kliens lefagyás / bontás elleni védelem)
                Object.keys(prevLocks).forEach(k => {
                    if (prevLocks[k] && prevLocks[k].expiresAtMs && prevLocks[k].expiresAtMs <= now) {
                        delete prevLocks[k];
                    }
                });

                const conflict = this.findConflictingLockInMap(
                    prevLocks,
                    myUid,
                    meta.lockKey,
                    meta.nodeIds,
                    meta.wallId,
                    meta.type,
                    now
                );

                if (conflict) {
                    return { granted: false, holder: conflict };
                }

                // Saját korábbi más elem-záraink elengedése ezen a szinten
                Object.keys(prevLocks).forEach(k => {
                    if (prevLocks[k] && prevLocks[k].uid === myUid && k !== meta.lockKey) {
                        delete prevLocks[k];
                    }
                });

                const nextSeq = (raw.seq || 0) + 1;
                prevLocks[meta.lockKey] = {
                    uid: myUid,
                    name: myName,
                    color: myColor,
                    type: meta.type,
                    elementId: meta.elementId,
                    nodes: meta.nodeIds || [],
                    wallId: meta.wallId || null,
                    acquiredAtMs: now,
                    expiresAtMs: now + this.LOCK_TTL_MS,
                    serverSeq: nextSeq
                };

                tx.set(lockDocRef, {
                    floorIndex: floorIdx,
                    seq: nextSeq,
                    locks: prevLocks,
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                return { granted: true, serverSeq: nextSeq };
            });
        } catch (err) {
            console.warn('Zárszerzési tranzakciós hiba:', err);
            return { granted: false, error: err };
        }
    },

    tryBeginDragLock(type, index) {
        if (!this.isInLobby()) return true;
        if (!this.guardCollabEdit()) return false;

        const meta = this.getElementLockMeta(type, index);
        if (!meta) return false;

        const remoteLock = this.getRemoteLockForElement(currentFloor, type, index);
        if (remoteLock) {
            this.showToast(`Ezt az elemet jelenleg ${remoteLock.name} szerkeszti!`);
            return false;
        }

        // Húzás előtti tiszta állapot elmentése esetleges azonnali konfliktus-visszagörgetéshez
        this._preDragSnapshot = this.normalizeFloorData({
            nodes, walls, windows, doors, furnitures
        });

        const sessionToken = ++this._lockSessionCounter;
        const floorIdx = currentFloor;
        const lockEntry = {
            floorIdx,
            lockKey: meta.lockKey,
            type: meta.type,
            elementId: meta.elementId,
            nodeIds: meta.nodeIds,
            wallId: meta.wallId,
            pending: true,
            sessionToken
        };

        this.setCollabState({ myActiveLock: lockEntry });
        this.startLockRenewal();

        // Nem blokkoló szerveroldali determinisztikus tranzakció
        this.acquireElementLockOnServer(floorIdx, meta).then((result) => {
            const active = this.getState().myActiveLock;
            if (!active || active.sessionToken !== sessionToken) {
                // Ha a felhasználó már elengedte az egeret, amíg a tranzakció futott, engedjük el a zárat
                if (result && result.granted) {
                    this.releaseLockOnServer(floorIdx, meta.lockKey);
                }
                return;
            }

            if (result && result.granted) {
                active.pending = false;
                active.serverSeq = result.serverSeq;
                this.setCollabState({ myActiveLock: { ...active } });
                // Ha közben gyűlt össze mozgás, azonnal küldjük
                if (this._pendingDragOp) {
                    this.flushPendingDragSync();
                }
            } else {
                // KONFLIKTUS! A szerver determinisztikusan a másik felhasználónak ítélte a zárat.
                this.handleDragLockConflict(floorIdx, result ? result.holder : null);
            }
        });

        return true;
    },

    handleDragLockConflict(floorIdx, holder) {
        this.stopLockRenewal();
        this.cancelPendingDragSync();

        // Aktív húzási állapotok azonnali, fagyásmentes leállítása
        if (typeof draggedWallIndex !== 'undefined') draggedWallIndex = null;
        if (typeof maybeDraggingWallIndex !== 'undefined') maybeDraggingWallIndex = null;
        if (typeof draggedFurnitureIndex !== 'undefined') draggedFurnitureIndex = null;
        if (typeof draggedWindowIndex !== 'undefined') draggedWindowIndex = null;
        if (typeof draggedDoorIndex !== 'undefined') draggedDoorIndex = null;

        const nextConflicts = (this.getState().conflictCount || 0) + 1;
        const holderName = (holder && holder.name) ? holder.name : 'egy másik szerkesztő';

        this.setCollabState({
            myActiveLock: null,
            syncStatus: 'conflict',
            conflictCount: nextConflicts,
            lastSyncMessage: `Konfliktus feloldva (${holderName} zárolása érvényesült)`
        });

        // Visszaállás a hiteles szerverállapotra (vagy a húzás előtti tiszta pillanatképre)
        const authoritative = this._serverFloors[floorIdx] || this._preDragSnapshot;
        if (authoritative && floorIdx === currentFloor) {
            this.applyFloorToLiveGlobals(this.normalizeFloorData(authoritative), false);
            if (typeof draw === 'function') draw();
            if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged();
            if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
        }
        this._preDragSnapshot = null;

        this.showToast(`Ütközés feloldva: ${holderName} hamarabb kezdte szerkeszteni ezt az elemet!`);

        if (this._conflictResetTimer) clearTimeout(this._conflictResetTimer);
        this._conflictResetTimer = setTimeout(() => {
            if (this.getState().syncStatus === 'conflict') {
                this.setCollabState({ syncStatus: 'synced' });
            }
        }, 2800);
    },

    startLockRenewal() {
        this.stopLockRenewal();
        this._lockRenewTimer = setInterval(() => {
            const active = this.getState().myActiveLock;
            if (!active || !this.isInLobby()) {
                this.stopLockRenewal();
                return;
            }
            this.renewMyLockOnServer(active);
        }, this.LOCK_RENEW_INTERVAL_MS);
    },

    stopLockRenewal() {
        if (this._lockRenewTimer) {
            clearInterval(this._lockRenewTimer);
            this._lockRenewTimer = null;
        }
    },

    async renewMyLockOnServer(activeLock) {
        const lobbyRef = this.getLobbyDocRef();
        const myUid = this.getMyUid();
        if (!lobbyRef || !myUid || !activeLock) return;

        const lockDocRef = lobbyRef.collection('floorLocks').doc(`floor_${activeLock.floorIdx}`);
        try {
            await db.runTransaction(async (tx) => {
                const snap = await tx.get(lockDocRef);
                if (!snap.exists) return;
                const raw = snap.data() || {};
                const locks = raw.locks ? JSON.parse(JSON.stringify(raw.locks)) : {};
                if (locks[activeLock.lockKey] && locks[activeLock.lockKey].uid === myUid) {
                    locks[activeLock.lockKey].expiresAtMs = Date.now() + this.LOCK_TTL_MS;
                    tx.update(lockDocRef, {
                        locks,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }
            });
        } catch (e) { /* ignore */ }
    },

    async releaseLockOnServer(floorIdx, lockKey = null) {
        const lobbyRef = this.getLobbyDocRef();
        const myUid = this.getMyUid();
        if (!lobbyRef || !myUid) return;

        const lockDocRef = lobbyRef.collection('floorLocks').doc(`floor_${floorIdx}`);
        try {
            await db.runTransaction(async (tx) => {
                const snap = await tx.get(lockDocRef);
                if (!snap.exists) return;
                const raw = snap.data() || {};
                const locks = raw.locks ? JSON.parse(JSON.stringify(raw.locks)) : {};
                let changed = false;

                Object.keys(locks).forEach(k => {
                    if (locks[k] && locks[k].uid === myUid && (!lockKey || k === lockKey)) {
                        delete locks[k];
                        changed = true;
                    }
                });

                if (changed) {
                    tx.update(lockDocRef, {
                        locks,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }
            });
        } catch (e) { /* ignore */ }
    },

    releaseMyLocks() {
        this.stopLockRenewal();
        const active = this.getState().myActiveLock;
        this._preDragSnapshot = null;
        if (!active) return;

        const { floorIdx, lockKey } = active;
        this.setCollabState({ myActiveLock: null });
        this.releaseLockOnServer(floorIdx, lockKey);
    },

    // ------------------------------------------------------------------------
    // 4. MŰVELET-ALAPÚ ADATSZINKRONIZÁCIÓ ÉS SZERVEROLDALI ÖSSZEFÉSÜLÉS (11. HÉT)
    // ------------------------------------------------------------------------
    applyOpToFloorData(serverFloor, op) {
        const data = this.normalizeFloorData(serverFloor);

        switch (op.type) {
            case 'move_wall': {
                const coords = op.nodeCoords || {};
                data.nodes.forEach(n => {
                    if (coords[n.id] && Number.isFinite(coords[n.id].x) && Number.isFinite(coords[n.id].y)) {
                        n.x = Number(coords[n.id].x);
                        n.y = Number(coords[n.id].y);
                    }
                });
                return this.normalizeFloorData(data);
            }

            case 'update_wall': {
                const wall = data.walls.find(w => w.id === op.wallId);
                if (!wall) return null; // Másik felhasználó időközben törölte
                if (op.thickness !== undefined && Number.isFinite(Number(op.thickness))) {
                    wall.thickness = Math.max(3, Number(op.thickness));
                }
                if (typeof op.color === 'string' && op.color.length >= 4 && op.color.length <= 20) wall.color = op.color;
                if (typeof op.colorA === 'string' && op.colorA.length >= 4 && op.colorA.length <= 20) wall.colorA = op.colorA;
                if (typeof op.colorB === 'string' && op.colorB.length >= 4 && op.colorB.length <= 20) wall.colorB = op.colorB;
                if (typeof op.texture === 'string' && op.texture.length >= 1 && op.texture.length <= 24) wall.texture = op.texture;
                if (typeof op.textureA === 'string' && op.textureA.length >= 1 && op.textureA.length <= 24) wall.textureA = op.textureA;
                if (typeof op.textureB === 'string' && op.textureB.length >= 1 && op.textureB.length <= 24) wall.textureB = op.textureB;
                const coords = op.nodeCoords || {};
                data.nodes.forEach(n => {
                    if (coords[n.id] && Number.isFinite(coords[n.id].x) && Number.isFinite(coords[n.id].y)) {
                        n.x = Number(coords[n.id].x);
                        n.y = Number(coords[n.id].y);
                    }
                });
                return this.normalizeFloorData(data);
            }

            case 'add_wall': {
                if (!op.wall || !op.startNodeObj || !op.endNodeObj) return null;
                if (data.walls.some(w => w.id === op.wall.id)) return data; // Idempotencia

                const ensureNode = (nodeObj) => {
                    let idx = data.nodes.findIndex(n => n.id === nodeObj.id);
                    if (idx === -1) {
                        idx = data.nodes.length;
                        data.nodes.push({ id: nodeObj.id, x: Number(nodeObj.x), y: Number(nodeObj.y) });
                    }
                    return idx;
                };

                const sIdx = ensureNode(op.startNodeObj);
                const eIdx = ensureNode(op.endNodeObj);
                if (sIdx === eIdx) return null;

                const addedWall = {
                    id: op.wall.id,
                    startNode: sIdx,
                    endNode: eIdx,
                    startNodeId: data.nodes[sIdx].id,
                    endNodeId: data.nodes[eIdx].id,
                    thickness: Number(op.wall.thickness) || 20
                };
                if (typeof op.wall.color === 'string' && op.wall.color) addedWall.color = op.wall.color;
                if (typeof op.wall.colorA === 'string' && op.wall.colorA) addedWall.colorA = op.wall.colorA;
                if (typeof op.wall.colorB === 'string' && op.wall.colorB) addedWall.colorB = op.wall.colorB;
                if (typeof op.wall.texture === 'string' && op.wall.texture) addedWall.texture = op.wall.texture;
                if (typeof op.wall.textureA === 'string' && op.wall.textureA) addedWall.textureA = op.wall.textureA;
                if (typeof op.wall.textureB === 'string' && op.wall.textureB) addedWall.textureB = op.wall.textureB;
                data.walls.push(addedWall);
                return this.normalizeFloorData(data);
            }

            case 'add_opening': {
                const list = op.kind === 'door' ? data.doors : data.windows;
                if (!op.opening || list.some(item => item.id === op.opening.id)) return data;
                const wIdx = data.walls.findIndex(w => w.id === op.opening.wallId);
                if (wIdx === -1) return null; // Szülő fal közben törölve lett
                list.push({ ...op.opening, wallIndex: wIdx, wallId: data.walls[wIdx].id });
                return this.normalizeFloorData(data);
            }

            case 'update_opening': {
                const list = op.kind === 'door' ? data.doors : data.windows;
                const target = list.find(item => item.id === op.opening.id);
                if (!target) return null;
                const wIdx = data.walls.findIndex(w => w.id === op.opening.wallId);
                if (wIdx === -1) return null;
                target.wallIndex = wIdx;
                target.wallId = data.walls[wIdx].id;
                if (op.opening.position !== undefined) target.position = Number(op.opening.position);
                if (op.opening.length !== undefined) target.length = Number(op.opening.length);
                if (op.kind === 'door' && op.opening.doorRotation !== undefined) {
                    target.doorRotation = parseInt(op.opening.doorRotation, 10) || 0;
                }
                return this.normalizeFloorData(data);
            }

            case 'add_furniture': {
                if (!op.furniture || data.furnitures.some(f => f.id === op.furniture.id)) return data;
                data.furnitures.push({ ...op.furniture });
                return this.normalizeFloorData(data);
            }

            case 'update_furniture': {
                if (!op.furniture) return null;
                const target = data.furnitures.find(f => f.id === op.furniture.id);
                if (!target) return null;
                target.x = Number(op.furniture.x);
                target.y = Number(op.furniture.y);
                target.angle = Number(op.furniture.angle) || 0;
                if (op.furniture.size !== undefined) target.size = Number(op.furniture.size);
                if (op.furniture.w !== undefined) target.w = Number(op.furniture.w);
                if (op.furniture.h !== undefined) target.h = Number(op.furniture.h);
                if (typeof op.furniture.pattern === 'string' && op.furniture.pattern.length <= 24) {
                    target.pattern = op.furniture.pattern;
                }
                if (Array.isArray(op.furniture.stairSegments) && op.furniture.stairSegments.length > 0) {
                    target.stairSegments = op.furniture.stairSegments.slice(0, 10).map((seg, idx) => ({
                        length: Math.max(20, Math.min(800, Number(seg && seg.length) || 90)),
                        width: Math.max(20, Math.min(400, Number(seg && seg.width) || 50)),
                        turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(seg && seg.turnAngleDeg) || 0))
                    }));
                }
                return this.normalizeFloorData(data);
            }

            case 'delete_element': {
                if (op.elementType === 'wall') {
                    const exists = data.walls.some(w => w.id === op.elementId);
                    if (!exists) return data;
                    data.walls = data.walls.filter(w => w.id !== op.elementId);
                    data.windows = data.windows.filter(win => win.wallId !== op.elementId);
                    data.doors = data.doors.filter(door => door.wallId !== op.elementId);
                    return this.normalizeFloorData(data, { dropUnusedNodes: true });
                }
                if (op.elementType === 'window') {
                    data.windows = data.windows.filter(win => win.id !== op.elementId);
                    return this.normalizeFloorData(data);
                }
                if (op.elementType === 'door') {
                    data.doors = data.doors.filter(door => door.id !== op.elementId);
                    return this.normalizeFloorData(data);
                }
                if (op.elementType === 'furniture') {
                    data.furnitures = data.furnitures.filter(f => f.id !== op.elementId);
                    return this.normalizeFloorData(data);
                }
                return data;
            }

            case 'replace_floor': {
                return this.normalizeFloorData(op.floorData || {});
            }

            default:
                return data;
        }
    },

    getOpLockCheckParams(op) {
        if (!op) return null;
        if (op.type === 'move_wall' || op.type === 'update_wall') {
            return {
                lockKey: this.makeLockKey('wall', op.wallId),
                nodeIds: Object.keys(op.nodeCoords || {}),
                wallId: op.wallId,
                targetType: 'wall'
            };
        }
        if (op.type === 'update_opening' && op.opening) {
            return {
                lockKey: this.makeLockKey(op.kind, op.opening.id),
                nodeIds: [],
                wallId: op.opening.wallId || null,
                targetType: op.kind
            };
        }
        if (op.type === 'add_opening' && op.opening) {
            return {
                lockKey: this.makeLockKey(op.kind, op.opening.id),
                nodeIds: [],
                wallId: op.opening.wallId || null,
                targetType: op.kind
            };
        }
        if (op.type === 'update_furniture' && op.furniture) {
            return {
                lockKey: this.makeLockKey('furniture', op.furniture.id),
                nodeIds: [],
                wallId: null,
                targetType: 'furniture'
            };
        }
        if (op.type === 'delete_element') {
            return {
                lockKey: this.makeLockKey(op.elementType, op.elementId),
                nodeIds: op.nodeIds || [],
                wallId: op.elementType === 'wall' ? op.elementId : (op.wallId || null),
                targetType: op.elementType
            };
        }
        return null;
    },

    enqueueFloorOp(floorIdx, op) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return Promise.resolve({ committed: false });

        this._commitChain = this._commitChain
            .catch(() => {})
            .then(() => this.commitFloorOp(floorIdx, op));

        return this._commitChain;
    },

    async commitFloorOp(floorIdx, op) {
        const lobbyRef = this.getLobbyDocRef();
        const myUid = this.getMyUid();
        if (!lobbyRef || !myUid) return { committed: false };

        const floorDocRef = lobbyRef.collection('floors').doc(`floor_${floorIdx}`);
        const lockDocRef = lobbyRef.collection('floorLocks').doc(`floor_${floorIdx}`);
        const clientOpId = this.generateElementId('op');
        const myName = this.getMyDisplayName();

        this._recentClientOpIds.add(clientOpId);
        if (this._recentClientOpIds.size > 80) {
            const first = this._recentClientOpIds.values().next().value;
            this._recentClientOpIds.delete(first);
        }

        this.setCollabState({ syncStatus: 'syncing' });

        try {
            const res = await db.runTransaction(async (tx) => {
                const [floorSnap, lockSnap] = await Promise.all([
                    tx.get(floorDocRef),
                    tx.get(lockDocRef)
                ]);

                const now = Date.now();
                const locks = (lockSnap.exists && lockSnap.data() && lockSnap.data().locks)
                    ? lockSnap.data().locks
                    : {};

                // Szerveroldali determinisztikus zár-ellenőrzés írás előtt
                if (op.type === 'replace_floor') {
                    const anyRemote = Object.values(locks).find(
                        l => l && l.uid !== myUid && (!l.expiresAtMs || l.expiresAtMs > now)
                    );
                    if (anyRemote) {
                        return { committed: false, conflictHolder: anyRemote };
                    }
                } else {
                    const check = this.getOpLockCheckParams(op);
                    if (check) {
                        const conflict = this.findConflictingLockInMap(
                            locks,
                            myUid,
                            check.lockKey,
                            check.nodeIds,
                            check.wallId,
                            check.targetType,
                            now
                        );
                        if (conflict) {
                            return { committed: false, conflictHolder: conflict };
                        }
                    }
                }

                const existing = floorSnap.exists ? (floorSnap.data() || {}) : {};
                const baseData = existing.data || this._serverFloors[floorIdx] || { nodes: [], walls: [], windows: [], doors: [], furnitures: [] };
                const nextData = this.applyOpToFloorData(baseData, op);

                if (!nextData) {
                    return { committed: false, staleTarget: true, serverData: this.normalizeFloorData(baseData) };
                }

                const nextRev = (existing.revision || 0) + 1;
                tx.set(floorDocRef, {
                    floorIndex: floorIdx,
                    revision: nextRev,
                    updatedByUid: myUid,
                    updatedByName: myName,
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                    clientOpId,
                    data: nextData
                });

                return { committed: true, revision: nextRev, nextData };
            });

            if (res.committed) {
                this._serverFloors[floorIdx] = res.nextData;
                const revs = { ...(this.getState().floorRevisions || {}), [floorIdx]: res.revision };
                this.setCollabState({
                    syncStatus: 'synced',
                    floorRevisions: revs,
                    lastSyncMessage: `Szinkronizálva (rev #${res.revision})`
                });
                return res;
            }

            if (res.conflictHolder) {
                const nextConflicts = (this.getState().conflictCount || 0) + 1;
                this.setCollabState({
                    syncStatus: 'conflict',
                    conflictCount: nextConflicts,
                    lastSyncMessage: `Ütközés blokkolva (${res.conflictHolder.name})`
                });
                this.showToast(`Ütközés elhárítva: ${res.conflictHolder.name} zárolása védi ezt az elemet!`);
                if (this._serverFloors[floorIdx] && floorIdx === currentFloor) {
                    this.applyFloorToLiveGlobals(this.normalizeFloorData(this._serverFloors[floorIdx]), false);
                    if (typeof draw === 'function') draw();
                    if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
                }
            } else if (res.staleTarget && res.serverData && floorIdx === currentFloor) {
                this._serverFloors[floorIdx] = res.serverData;
                this.applyFloorToLiveGlobals(res.serverData, false);
                if (typeof draw === 'function') draw();
                if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
                this.setCollabState({ syncStatus: 'synced' });
            } else {
                this.setCollabState({ syncStatus: 'synced' });
            }

            return res;
        } catch (err) {
            console.error('Valós idejű szinkronizációs hiba:', err);
            this.setCollabState({
                syncStatus: 'idle',
                lastError: this.formatFirestoreError(err, 'Nem sikerült szinkronizálni a módosítást.')
            });
            return { committed: false, error: err };
        }
    },

    // Folyamatos húzás közbeni throttle-ölt (100 ms) valós idejű szinkronizáció
    scheduleLiveDragSync(floorIdx, op) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this._pendingDragOp = { floorIdx, op };

        // Ha a szerveroldali zár még függőben van, megvárjuk amíg jóváhagyja, aztán azonnal küldjük
        const activeLock = this.getState().myActiveLock;
        if (activeLock && activeLock.pending) return;

        if (!this._dragSyncTimer) {
            this._dragSyncTimer = setTimeout(() => {
                this._dragSyncTimer = null;
                this.flushPendingDragSync();
            }, this.DRAG_SYNC_THROTTLE_MS);
        }
    },

    flushPendingDragSync() {
        if (this._dragSyncTimer) {
            clearTimeout(this._dragSyncTimer);
            this._dragSyncTimer = null;
        }
        if (!this._pendingDragOp) return Promise.resolve();
        const { floorIdx, op } = this._pendingDragOp;
        this._pendingDragOp = null;
        return this.enqueueFloorOp(floorIdx, op);
    },

    cancelPendingDragSync() {
        if (this._dragSyncTimer) {
            clearTimeout(this._dragSyncTimer);
            this._dragSyncTimer = null;
        }
        this._pendingDragOp = null;
    },

    // --- Kényelmi szinkron hívások a szerkesztő (events.js / helpers.js) számára ---
    syncAddWall(wallIndex) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const w = walls[wallIndex];
        if (!w || !nodes[w.startNode] || !nodes[w.endNode]) return;
        this.enqueueFloorOp(currentFloor, {
            type: 'add_wall',
            wall: {
                id: w.id,
                thickness: w.thickness || 20,
                ...(w.color ? { color: w.color } : {}),
                ...(w.colorA ? { colorA: w.colorA } : {}),
                ...(w.colorB ? { colorB: w.colorB } : {}),
                ...(w.texture ? { texture: w.texture } : {}),
                ...(w.textureA ? { textureA: w.textureA } : {}),
                ...(w.textureB ? { textureB: w.textureB } : {})
            },
            startNodeObj: { id: nodes[w.startNode].id, x: nodes[w.startNode].x, y: nodes[w.startNode].y },
            endNodeObj: { id: nodes[w.endNode].id, x: nodes[w.endNode].x, y: nodes[w.endNode].y }
        });
    },

    syncWallDrag(wallIndex, immediate = false) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const w = walls[wallIndex];
        if (!w || !nodes[w.startNode] || !nodes[w.endNode]) return;
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const op = {
            type: 'move_wall',
            wallId: w.id,
            nodeCoords: {
                [n1.id]: { x: n1.x, y: n1.y },
                [n2.id]: { x: n2.x, y: n2.y }
            }
        };
        if (immediate) {
            this.cancelPendingDragSync();
            this.enqueueFloorOp(currentFloor, op);
        } else {
            this.scheduleLiveDragSync(currentFloor, op);
        }
    },

    syncUpdateWall(wallIndex, immediate = true) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const w = walls[wallIndex];
        if (!w || !nodes[w.startNode] || !nodes[w.endNode]) return;
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const op = {
            type: 'update_wall',
            wallId: w.id,
            thickness: w.thickness || 20,
            ...(w.color ? { color: w.color } : {}),
            ...(w.colorA ? { colorA: w.colorA } : {}),
            ...(w.colorB ? { colorB: w.colorB } : {}),
            ...(w.texture ? { texture: w.texture } : {}),
            ...(w.textureA ? { textureA: w.textureA } : {}),
            ...(w.textureB ? { textureB: w.textureB } : {}),
            nodeCoords: {
                [n1.id]: { x: n1.x, y: n1.y },
                [n2.id]: { x: n2.x, y: n2.y }
            }
        };
        if (immediate) {
            this.cancelPendingDragSync();
            this.enqueueFloorOp(currentFloor, op);
        } else {
            this.scheduleLiveDragSync(currentFloor, op);
        }
    },

    syncAddOpening(kind, openingIndex) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const list = kind === 'door' ? doors : windows;
        const item = list[openingIndex];
        if (!item) return;
        this.enqueueFloorOp(currentFloor, {
            type: 'add_opening',
            kind,
            opening: JSON.parse(JSON.stringify(item))
        });
    },

    syncUpdateOpening(kind, openingIndex, immediate = false) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const list = kind === 'door' ? doors : windows;
        const item = list[openingIndex];
        if (!item) return;
        const op = {
            type: 'update_opening',
            kind,
            opening: JSON.parse(JSON.stringify(item))
        };
        if (immediate) {
            this.cancelPendingDragSync();
            this.enqueueFloorOp(currentFloor, op);
        } else {
            this.scheduleLiveDragSync(currentFloor, op);
        }
    },

    syncAddFurniture(furnIndex) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const f = furnitures[furnIndex];
        if (!f) return;
        this.enqueueFloorOp(currentFloor, {
            type: 'add_furniture',
            furniture: JSON.parse(JSON.stringify(f))
        });
    },

    syncUpdateFurniture(furnIndex, immediate = false) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        const f = furnitures[furnIndex];
        if (!f) return;
        const op = {
            type: 'update_furniture',
            furniture: JSON.parse(JSON.stringify(f))
        };
        if (immediate) {
            this.cancelPendingDragSync();
            this.enqueueFloorOp(currentFloor, op);
        } else {
            this.scheduleLiveDragSync(currentFloor, op);
        }
    },

    syncDeleteElement(elementType, meta) {
        if (!this.isInLobby() || !this.isCollabEditingAllowed() || !meta) return;
        this.cancelPendingDragSync();
        this.enqueueFloorOp(currentFloor, {
            type: 'delete_element',
            elementType,
            elementId: meta.elementId,
            nodeIds: meta.nodeIds || [],
            wallId: meta.wallId || null
        });
    },

    syncReplaceCurrentFloor() {
        if (!this.isInLobby() || !this.isCollabEditingAllowed()) return;
        this.ensureLiveFloorIds();
        this.cancelPendingDragSync();
        const curFloorPattern = (floorPlans[currentFloor] && floorPlans[currentFloor].floorPattern) || 'smooth';
        const normalized = this.normalizeFloorData({ nodes, walls, windows, doors, furnitures, floorPattern: curFloorPattern });
        this.enqueueFloorOp(currentFloor, {
            type: 'replace_floor',
            floorData: normalized
        });
    },

    onFloorChanged(targetFloorIdx) {
        if (!this.isInLobby()) return;
        this.releaseMyLocks();
        // Ha az egér a vásznon volt, frissítjük a szintet a kurzor-jelenlétben
        if (this._lastSentCursor && this._lastSentCursor.active) {
            this.sendCursorToServer(this._lastSentCursor.x, this._lastSentCursor.y, targetFloorIdx, true);
        }
        // Ha a szerveren már létezik frissebb adat erre a szintre, töltsük be
        if (this._serverFloors[targetFloorIdx]) {
            this.applyFloorToLiveGlobals(this.normalizeFloorData(this._serverFloors[targetFloorIdx]), false);
        }
    },

    // ------------------------------------------------------------------------
    // 4/b. 12. HÉT: ÉLŐ JELENLÉT – VALÓS IDEJŰ KURZOROK A 2D VÁSZNON
    // ------------------------------------------------------------------------
    broadcastCursor(worldX, worldY) {
        if (!this.isInLobby()) return;
        if (this.getCurrentViewMode() === '3d') return;
        if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return;

        const floorIdx = Math.max(0, Math.min(20, parseInt(currentFloor, 10) || 0));
        const rx = Math.round(worldX * 10) / 10;
        const ry = Math.round(worldY * 10) / 10;

        if (this._lastSentCursor && this._lastSentCursor.active && this._lastSentCursor.floorIndex === floorIdx) {
            const dx = Math.abs(rx - this._lastSentCursor.x);
            const dy = Math.abs(ry - this._lastSentCursor.y);
            if (dx < this.CURSOR_MIN_DELTA_PX && dy < this.CURSOR_MIN_DELTA_PX) {
                return;
            }
        }

        this._pendingCursorPos = { x: rx, y: ry, floorIndex: floorIdx };

        if (!this._cursorSendTimer) {
            this._cursorSendTimer = setTimeout(() => {
                this._cursorSendTimer = null;
                if (!this._pendingCursorPos) return;
                const pos = this._pendingCursorPos;
                this._pendingCursorPos = null;
                this.sendCursorToServer(pos.x, pos.y, pos.floorIndex, true);
            }, this.CURSOR_BROADCAST_THROTTLE_MS);
        }
    },

    clearMyCursor() {
        if (this._cursorSendTimer) {
            clearTimeout(this._cursorSendTimer);
            this._cursorSendTimer = null;
        }
        this._pendingCursorPos = null;
        if (!this.isInLobby()) return;
        if (this._lastSentCursor && !this._lastSentCursor.active) return;

        const x = this._lastSentCursor ? this._lastSentCursor.x : 0;
        const y = this._lastSentCursor ? this._lastSentCursor.y : 0;
        const floorIdx = Math.max(0, Math.min(20, parseInt(currentFloor, 10) || 0));
        this.sendCursorToServer(x, y, floorIdx, false);
    },

    sendCursorToServer(x, y, floorIndex, active) {
        const lobbyRef = this.getLobbyDocRef();
        const myUid = this.getMyUid();
        if (!lobbyRef || !myUid) return;

        const clampedX = Math.max(-1000000, Math.min(1000000, Number(x) || 0));
        const clampedY = Math.max(-1000000, Math.min(1000000, Number(y) || 0));
        const safeFloor = Math.max(0, Math.min(20, parseInt(floorIndex, 10) || 0));
        const payload = {
            uid: myUid,
            name: this.getMyDisplayName().slice(0, 80),
            color: this.getParticipantColor(myUid),
            x: clampedX,
            y: clampedY,
            floorIndex: safeFloor,
            active: !!active,
            updatedAtMs: Date.now()
        };

        this._lastSentCursor = payload;
        lobbyRef.collection('cursors').doc(myUid).set(payload).catch(() => {});
    },

    handleIncomingCursorsSnapshot(querySnap) {
        if (!querySnap) return;
        const myUid = this.getMyUid();
        const now = Date.now();
        let needsRedraw = false;
        let needsAnimation = false;

        const changes = typeof querySnap.docChanges === 'function' ? querySnap.docChanges() : [];
        changes.forEach(change => {
            const doc = change.doc;
            const uid = doc.id;
            if (!uid || uid === myUid) return;

            if (change.type === 'removed') {
                if (this._remoteCursorAnimMap[uid]) {
                    delete this._remoteCursorAnimMap[uid];
                    needsRedraw = true;
                }
                return;
            }

            const data = doc.data();
            if (!data || !data.active || !Number.isFinite(Number(data.x)) || !Number.isFinite(Number(data.y))) {
                if (this._remoteCursorAnimMap[uid]) {
                    delete this._remoteCursorAnimMap[uid];
                    needsRedraw = true;
                }
                return;
            }

            // Kezdeti csatlakozáskor a régi, elhagyott kurzorokat figyelmen kívül hagyjuk
            if (this._isInitialCursorSnapshot && data.updatedAtMs && Math.abs(now - data.updatedAtMs) > 35000) {
                return;
            }

            const prev = this._remoteCursorAnimMap[uid];
            const tx = Number(data.x);
            const ty = Number(data.y);
            const fIdx = Number.isInteger(data.floorIndex) ? data.floorIndex : 0;

            if (!prev || prev.floorIndex !== fIdx) {
                this._remoteCursorAnimMap[uid] = {
                    uid,
                    name: data.name || 'Munkatárs',
                    color: data.color || this.getParticipantColor(uid),
                    targetX: tx,
                    targetY: ty,
                    renderX: tx,
                    renderY: ty,
                    floorIndex: fIdx,
                    active: true,
                    remoteUpdatedAtMs: data.updatedAtMs || now,
                    localReceivedAtMs: now
                };
                needsRedraw = true;
            } else {
                prev.name = data.name || prev.name;
                prev.color = data.color || prev.color;
                prev.targetX = tx;
                prev.targetY = ty;
                prev.floorIndex = fIdx;
                prev.active = true;
                if (data.updatedAtMs !== prev.remoteUpdatedAtMs) {
                    prev.remoteUpdatedAtMs = data.updatedAtMs;
                    prev.localReceivedAtMs = now;
                }
                needsAnimation = true;
            }
        });

        this._isInitialCursorSnapshot = false;
        this.syncRemoteCursorsStore();

        if (needsAnimation) {
            this.startCursorAnimationLoop();
        } else if (needsRedraw && typeof draw === 'function') {
            draw();
        }
    },

    syncRemoteCursorsStore() {
        const snapshot = {};
        Object.entries(this._remoteCursorAnimMap).forEach(([uid, c]) => {
            if (c && c.active) {
                snapshot[uid] = {
                    uid: c.uid,
                    name: c.name,
                    color: c.color,
                    x: c.targetX,
                    y: c.targetY,
                    floorIndex: c.floorIndex,
                    active: true,
                    updatedAtMs: c.localReceivedAtMs
                };
            }
        });
        if (AppStore && AppStore.state && AppStore.state.collaboration) {
            AppStore.state.collaboration.remoteCursors = snapshot;
        }
    },

    startCursorAnimationLoop() {
        if (this._cursorAnimFrameId) return;

        const step = () => {
            this._cursorAnimFrameId = null;
            if (!this.isInLobby()) return;

            const now = Date.now();
            let keepGoing = false;
            let movedOnCurrentFloor = false;
            const activeFloor = parseInt(currentFloor, 10) || 0;

            Object.keys(this._remoteCursorAnimMap).forEach(uid => {
                const c = this._remoteCursorAnimMap[uid];
                if (!c || !c.active) return;

                if (now - c.localReceivedAtMs > this.STALE_CURSOR_MS) {
                    delete this._remoteCursorAnimMap[uid];
                    if (c.floorIndex === activeFloor) movedOnCurrentFloor = true;
                    return;
                }

                const dx = c.targetX - c.renderX;
                const dy = c.targetY - c.renderY;
                if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
                    c.renderX += dx * 0.32;
                    c.renderY += dy * 0.32;
                    keepGoing = true;
                    if (c.floorIndex === activeFloor) movedOnCurrentFloor = true;
                } else if (dx !== 0 || dy !== 0) {
                    c.renderX = c.targetX;
                    c.renderY = c.targetY;
                    if (c.floorIndex === activeFloor) movedOnCurrentFloor = true;
                }
            });

            if (movedOnCurrentFloor && typeof draw === 'function' && this.getCurrentViewMode() !== '3d') {
                draw();
            }

            if (keepGoing) {
                this._cursorAnimFrameId = requestAnimationFrame(step);
            }
        };

        this._cursorAnimFrameId = requestAnimationFrame(step);
    },

    stopCursorAnimationLoop() {
        if (this._cursorAnimFrameId) {
            cancelAnimationFrame(this._cursorAnimFrameId);
            this._cursorAnimFrameId = null;
        }
        if (this._cursorSendTimer) {
            clearTimeout(this._cursorSendTimer);
            this._cursorSendTimer = null;
        }
        this._pendingCursorPos = null;
        this._lastSentCursor = null;
        this._remoteCursorAnimMap = {};
        this._isInitialCursorSnapshot = true;
        if (AppStore && AppStore.state && AppStore.state.collaboration) {
            AppStore.state.collaboration.remoteCursors = {};
        }
    },

    pruneStaleRemoteCursors() {
        const now = Date.now();
        const onlineUids = new Set((this.getState().participants || []).map(p => p.uid));
        let changed = false;

        Object.keys(this._remoteCursorAnimMap).forEach(uid => {
            const c = this._remoteCursorAnimMap[uid];
            const expired = !c || !c.active || (now - c.localReceivedAtMs > this.STALE_CURSOR_MS);
            const offline = onlineUids.size > 0 && !onlineUids.has(uid);
            if (expired || offline) {
                delete this._remoteCursorAnimMap[uid];
                changed = true;
            }
        });

        if (changed) {
            this.syncRemoteCursorsStore();
            if (typeof draw === 'function' && this.getCurrentViewMode() !== '3d') draw();
        }
    },

    getVisibleRemoteCursors(floorIdx) {
        if (!this.isInLobby()) return [];
        const targetFloor = parseInt(floorIdx, 10) || 0;
        const now = Date.now();
        const result = [];

        Object.values(this._remoteCursorAnimMap).forEach(c => {
            if (!c || !c.active) return;
            if (c.floorIndex !== targetFloor) return;
            if (now - c.localReceivedAtMs > this.STALE_CURSOR_MS) return;
            result.push({
                uid: c.uid,
                name: c.name,
                color: c.color,
                x: c.renderX,
                y: c.renderY
            });
        });

        return result;
    },

    // ------------------------------------------------------------------------
    // 5. BEJÖVŐ TÁVOLI MÓDOSÍTÁSOK BIZTONSÁGOS ALKALMAZÁSA (11. HÉT)
    // ------------------------------------------------------------------------
    applyFloorToLiveGlobals(normalizedFloor, preserveMyActiveInteraction = true) {
        this.ensureLiveFloorIds();

        // Aktuális helyi kijelölés / húzás / rajzolás stabil azonosítóinak kimentése
        let selectedId = null;
        let selectedType = null;
        if (selectedElement && selectedElement.type && selectedElement.index !== null) {
            selectedType = selectedElement.type;
            const meta = this.getElementLockMeta(selectedElement.type, selectedElement.index);
            if (meta) selectedId = meta.elementId;
        }

        const myLock = preserveMyActiveInteraction ? this.getState().myActiveLock : null;
        let draggedType = null;
        let draggedId = null;
        let localDraggedData = null;

        if (myLock && myLock.floorIdx === currentFloor) {
            draggedType = myLock.type;
            draggedId = myLock.elementId;
            if (draggedType === 'wall' && draggedWallIndex !== null && walls[draggedWallIndex]) {
                const w = walls[draggedWallIndex];
                const n1 = nodes[w.startNode];
                const n2 = nodes[w.endNode];
                if (n1 && n2) {
                    localDraggedData = {
                        [n1.id]: { x: n1.x, y: n1.y },
                        [n2.id]: { x: n2.x, y: n2.y }
                    };
                }
            } else if (draggedType === 'furniture' && draggedFurnitureIndex !== null && furnitures[draggedFurnitureIndex]) {
                localDraggedData = JSON.parse(JSON.stringify(furnitures[draggedFurnitureIndex]));
            } else if (draggedType === 'window' && draggedWindowIndex !== null && windows[draggedWindowIndex]) {
                localDraggedData = JSON.parse(JSON.stringify(windows[draggedWindowIndex]));
            } else if (draggedType === 'door' && draggedDoorIndex !== null && doors[draggedDoorIndex]) {
                localDraggedData = JSON.parse(JSON.stringify(doors[draggedDoorIndex]));
            }
        }

        let draftStartNode = null;
        if (preserveMyActiveInteraction && isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
            draftStartNode = JSON.parse(JSON.stringify(nodes[currentStartNode]));
        }

        // Összefésülés: a szerver frissítései érvényesülnek, miközben a saját aktívan húzott elemünk sima marad
        const merged = JSON.parse(JSON.stringify(normalizedFloor));

        if (localDraggedData) {
            if (draggedType === 'wall') {
                merged.nodes.forEach(n => {
                    if (localDraggedData[n.id]) {
                        n.x = localDraggedData[n.id].x;
                        n.y = localDraggedData[n.id].y;
                    }
                });
            } else if (draggedType === 'furniture') {
                const f = merged.furnitures.find(item => item.id === draggedId);
                if (f) {
                    f.x = localDraggedData.x;
                    f.y = localDraggedData.y;
                    f.angle = localDraggedData.angle;
                }
            } else if (draggedType === 'window') {
                const win = merged.windows.find(item => item.id === draggedId);
                if (win) {
                    win.position = localDraggedData.position;
                    const wIdx = merged.walls.findIndex(w => w.id === localDraggedData.wallId);
                    if (wIdx !== -1) {
                        win.wallIndex = wIdx;
                        win.wallId = merged.walls[wIdx].id;
                    }
                }
            } else if (draggedType === 'door') {
                const door = merged.doors.find(item => item.id === draggedId);
                if (door) {
                    door.position = localDraggedData.position;
                    const wIdx = merged.walls.findIndex(w => w.id === localDraggedData.wallId);
                    if (wIdx !== -1) {
                        door.wallIndex = wIdx;
                        door.wallId = merged.walls[wIdx].id;
                    }
                }
            }
        }

        if (draftStartNode) {
            const existsIdx = merged.nodes.findIndex(n => n.id === draftStartNode.id);
            if (existsIdx === -1) {
                merged.nodes.push(draftStartNode);
            }
        }

        const safeFloor = this.normalizeFloorData(merged);

        // Globális 2D tömbök frissítése helyben
        nodes.length = 0; nodes.push(...safeFloor.nodes);
        walls.length = 0; walls.push(...safeFloor.walls);
        windows.length = 0; windows.push(...safeFloor.windows);
        doors.length = 0; doors.push(...safeFloor.doors);
        furnitures.length = 0; furnitures.push(...safeFloor.furnitures);

        floorPlans[currentFloor] = {
            nodes: JSON.parse(JSON.stringify(safeFloor.nodes)),
            walls: JSON.parse(JSON.stringify(safeFloor.walls)),
            windows: JSON.parse(JSON.stringify(safeFloor.windows)),
            doors: JSON.parse(JSON.stringify(safeFloor.doors)),
            furnitures: JSON.parse(JSON.stringify(safeFloor.furnitures)),
            floorPattern: safeFloor.floorPattern || 'smooth',
            historyStack: [...(historyStack || [])]
        };
        if (typeof updateFloorPatternUI === 'function') updateFloorPatternUI();

        // Helyi indexek újrakötése a stabil azonosítók alapján (törlés / átrendeződés sem törheti el!)
        if (selectedType && selectedId) {
            let newIdx = -1;
            if (selectedType === 'wall') newIdx = walls.findIndex(w => w.id === selectedId);
            else if (selectedType === 'window') newIdx = windows.findIndex(w => w.id === selectedId);
            else if (selectedType === 'door') newIdx = doors.findIndex(d => d.id === selectedId);
            else if (selectedType === 'furniture') newIdx = furnitures.findIndex(f => f.id === selectedId);

            if (newIdx !== -1) {
                selectedElement = { type: selectedType, index: newIdx };
            } else {
                selectedElement = { type: null, index: null };
            }
        }

        if (draggedWallIndex !== null) {
            const idx = draggedId ? walls.findIndex(w => w.id === draggedId) : -1;
            draggedWallIndex = idx !== -1 ? idx : null;
        }
        if (draggedFurnitureIndex !== null) {
            const idx = draggedId ? furnitures.findIndex(f => f.id === draggedId) : -1;
            draggedFurnitureIndex = idx !== -1 ? idx : null;
        }
        if (draggedWindowIndex !== null) {
            const idx = draggedId ? windows.findIndex(w => w.id === draggedId) : -1;
            draggedWindowIndex = idx !== -1 ? idx : null;
        }
        if (draggedDoorIndex !== null) {
            const idx = draggedId ? doors.findIndex(d => d.id === draggedId) : -1;
            draggedDoorIndex = idx !== -1 ? idx : null;
        }

        if (draftStartNode) {
            const idx = nodes.findIndex(n => n.id === draftStartNode.id);
            currentStartNode = idx !== -1 ? idx : null;
            if (currentStartNode === null) isDrawing = false;
        }

        // Hover indexek biztonsági határ-ellenőrzése
        if (hoveredWallIndex !== null && !walls[hoveredWallIndex]) hoveredWallIndex = null;
        if (hoveredFurnitureIndex !== null && !furnitures[hoveredFurnitureIndex]) hoveredFurnitureIndex = null;
        if (hoveredWindowIndex !== null && !windows[hoveredWindowIndex]) hoveredWindowIndex = null;
        if (hoveredDoorIndex !== null && !doors[hoveredDoorIndex]) hoveredDoorIndex = null;
    },

    handleIncomingFloorDoc(floorIdx, docData) {
        if (!docData || !docData.data) return;

        const incomingRev = docData.revision || 0;
        const currentRev = (this.getState().floorRevisions || {})[floorIdx] || 0;
        const isSelfEcho = !!(docData.clientOpId && this._recentClientOpIds.has(docData.clientOpId));

        const normalized = this.normalizeFloorData(docData.data);
        this._serverFloors[floorIdx] = normalized;

        if (incomingRev > currentRev) {
            const nextRevs = { ...(this.getState().floorRevisions || {}), [floorIdx]: incomingRev };
            const who = docData.updatedByName ? ` • ${docData.updatedByName}` : '';
            this.setCollabState({
                floorRevisions: nextRevs,
                syncStatus: this.getState().syncStatus === 'conflict' ? 'conflict' : 'synced',
                lastSyncMessage: `Frissítve (rev #${incomingRev}${who})`
            });
        }

        // Saját műveletünk visszhangjára nem kell felülírni a folyamatban lévő helyi rajzot
        if (isSelfEcho && incomingRev <= currentRev) return;

        while (floorPlans.length <= floorIdx) {
            floorPlans.push(this.normalizeFloorData({}));
        }

        if (floorIdx !== currentFloor) {
            const prevHist = (floorPlans[floorIdx] && floorPlans[floorIdx].historyStack) ? floorPlans[floorIdx].historyStack : [];
            floorPlans[floorIdx] = { ...JSON.parse(JSON.stringify(normalized)), historyStack: prevHist };
            if (!isSelfEcho && typeof showAllFloors3D !== 'undefined' && showAllFloors3D && floorIdx < currentFloor) {
                if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged();
            }
            return;
        }

        if (isSelfEcho) return;

        // Aktuális szint azonnali frissítése 2D-ben és 3D / Osztott nézetben egyaránt
        this.applyFloorToLiveGlobals(normalized, true);
        if (typeof draw === 'function') draw();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged();

        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag) && typeof updatePropertyPanelUI === 'function') {
            updatePropertyPanelUI();
        }
        if (typeof updateDataBar === 'function') updateDataBar();
    },

    // ------------------------------------------------------------------------
    // 6. LOBBI LÉTREHOZÁSA, CSATLAKOZÁS ÉS KILÉPÉS (10–11. HÉT)
    // ------------------------------------------------------------------------
    async createLobby(options = {}) {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!user) {
            this.setCollabState({ lastError: 'A közös lobbi létrehozásához bejelentkezés szükséges.' });
            return null;
        }
        if (typeof db === 'undefined') {
            this.setCollabState({ lastError: 'A valós idejű szerverkapcsolat nem elérhető.' });
            return null;
        }

        if (this.isInLobby()) {
            await this.leaveLobby({ silent: true });
        }

        if (AppStore.state.navigation.activeScreen !== 'editor') {
            if (typeof switchScreen === 'function') switchScreen('editor');
        }

        // 11. HÉT: Közös szerkesztéshez alapértelmezett 2D Tervrajz nézetre váltunk
        if (this.getCurrentViewMode() !== '2d' && typeof switchViewMode === 'function') {
            switchViewMode('2d');
        }

        const lobbyId = this.generateLobbyCode();
        const linkedPlanId = (options && options.linkedPlanId !== undefined) ? options.linkedPlanId : (currentPlanId || null);
        const displayName = this.getMyDisplayName();
        const planTitle = ((currentPlanName || 'Közös alaprajz').trim() || 'Közös alaprajz').slice(0, 120);
        const inviteUrl = this.buildInviteUrl(lobbyId);
        const snapshot = this.captureCurrentPlanSnapshot();

        this.setCollabState({
            connectionStatus: 'connecting',
            syncStatus: 'syncing',
            lastError: null
        });

        try {
            const t0 = performance.now();
            const lobbyRef = db.collection('lobbies').doc(lobbyId);

            await lobbyRef.set({
                lobbyId,
                planId: linkedPlanId,
                planName: planTitle,
                hostUid: user.uid,
                hostName: displayName,
                status: 'active',
                floorCount: snapshot.floorPlans.length,
                wallHeight: snapshot.wallHeight,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                initialSnapshot: snapshot
            });

            // 11. HÉT: Szintenkénti szinkronizációs dokumentumok és zártáblák inicializálása
            const initFloorRevs = {};
            this._serverFloors = {};
            const initPromises = [];

            snapshot.floorPlans.forEach((fp, idx) => {
                const norm = this.normalizeFloorData(fp);
                this._serverFloors[idx] = norm;
                initFloorRevs[idx] = 1;

                initPromises.push(
                    lobbyRef.collection('floors').doc(`floor_${idx}`).set({
                        floorIndex: idx,
                        revision: 1,
                        updatedByUid: user.uid,
                        updatedByName: displayName,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                        clientOpId: 'init',
                        data: norm
                    })
                );
                initPromises.push(
                    lobbyRef.collection('floorLocks').doc(`floor_${idx}`).set({
                        floorIndex: idx,
                        seq: 0,
                        locks: {},
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    })
                );
            });

            initPromises.push(this.registerParticipant(lobbyId, user, displayName, true));
            await Promise.all(initPromises);

            const latency = Math.max(1, Math.round(performance.now() - t0));

            this.setCollabState({
                connectionStatus: 'connected',
                syncStatus: 'synced',
                lobbyId,
                linkedPlanId,
                isHost: true,
                hostUid: user.uid,
                hostName: displayName,
                lobbyPlanName: planTitle,
                inviteUrl,
                serverLatencyMs: latency,
                floorRevisions: initFloorRevs,
                activeLocks: {},
                myActiveLock: null,
                conflictCount: 0,
                lastSyncMessage: 'Élő 2D szinkron aktív (rev #1)',
                lastError: null
            });

            this.syncUrlLobbyParam(lobbyId);
            this.subscribeToLobby(lobbyId);
            this.startHeartbeat();
            this.updateReadOnlyBanner();
            if (!options || !options.silentToast) {
                this.showToast(`Közös lobbi létrehozva (${lobbyId}) – élő 2D szinkronizáció aktív!`);
            }
            return lobbyId;
        } catch (err) {
            console.error('Hiba a lobbi létrehozásakor:', err);
            this.setCollabState({
                connectionStatus: 'error',
                syncStatus: 'idle',
                lastError: this.formatFirestoreError(err, 'Nem sikerült létrehozni a közös lobbit.')
            });
            return null;
        }
    },

    async joinLobby(rawInput, options = {}) {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!user) {
            const pendingCode = this.parseLobbyCode(rawInput);
            if (pendingCode) {
                this.setCollabState({ pendingJoinLobbyId: pendingCode });
            }
            return false;
        }
        if (typeof db === 'undefined') {
            this.setCollabState({ lastError: 'A valós idejű szerverkapcsolat nem elérhető.' });
            return false;
        }

        const lobbyId = this.parseLobbyCode(rawInput);
        if (!lobbyId) {
            this.setCollabState({ lastError: 'Érvénytelen meghívó link vagy lobbi kód.' });
            return false;
        }

        if (this.getState().lobbyId === lobbyId && this.getState().connectionStatus === 'connected') {
            this.showToast(`Már csatlakozva vagy ehhez a lobbihoz (${lobbyId}).`);
            return true;
        }

        if (this.isInLobby()) {
            await this.leaveLobby({ silent: true });
        }

        this.setCollabState({
            connectionStatus: 'connecting',
            syncStatus: 'syncing',
            lastError: null
        });

        try {
            const t0 = performance.now();
            const lobbyRef = db.collection('lobbies').doc(lobbyId);
            const doc = await lobbyRef.get();

            if (!doc.exists) {
                this.syncUrlLobbyParam(null);
                this.setCollabState({
                    connectionStatus: 'disconnected',
                    syncStatus: 'idle',
                    lastError: `A(z) „${lobbyId}” azonosítójú lobbi nem található.`
                });
                if (options.fromInviteLink) this.openLobbyModal();
                return false;
            }

            const data = doc.data();
            if (data.status === 'closed') {
                this.syncUrlLobbyParam(null);
                this.setCollabState({
                    connectionStatus: 'disconnected',
                    syncStatus: 'idle',
                    lastError: `A(z) „${lobbyId}” lobbit a létrehozó már lezárta.`
                });
                if (options.fromInviteLink) this.openLobbyModal();
                return false;
            }

            // 11. HÉT: A legfrissebb élő szintek betöltése a floors alkollekcióból (később csatlakozók is a legújabb rajzot kapják!)
            const [floorsSnap, locksSnap] = await Promise.all([
                lobbyRef.collection('floors').get(),
                lobbyRef.collection('floorLocks').get()
            ]);

            const assembledFloors = [];
            const loadedRevs = {};
            this._serverFloors = {};

            if (floorsSnap && typeof floorsSnap.forEach === 'function') {
                floorsSnap.forEach(fDoc => {
                    const fData = fDoc.data();
                    if (!fData || !fData.data) return;
                    const idx = Number.isInteger(fData.floorIndex)
                        ? fData.floorIndex
                        : parseInt(String(fDoc.id).replace('floor_', ''), 10) || 0;
                    const norm = this.normalizeFloorData(fData.data);
                    assembledFloors[idx] = norm;
                    this._serverFloors[idx] = norm;
                    loadedRevs[idx] = fData.revision || 1;
                });
            }

            const loadedLocks = {};
            if (locksSnap && typeof locksSnap.forEach === 'function') {
                locksSnap.forEach(lDoc => {
                    const lData = lDoc.data();
                    if (!lData) return;
                    const idx = Number.isInteger(lData.floorIndex)
                        ? lData.floorIndex
                        : parseInt(String(lDoc.id).replace('floor_', ''), 10) || 0;
                    loadedLocks[idx] = lData.locks || {};
                });
            }

            let effectiveSnapshot;
            if (assembledFloors.length > 0) {
                for (let i = 0; i < assembledFloors.length; i++) {
                    if (!assembledFloors[i]) assembledFloors[i] = this.normalizeFloorData({});
                }
                effectiveSnapshot = {
                    floorPlans: assembledFloors,
                    currentFloor: (data.initialSnapshot && data.initialSnapshot.currentFloor) || 0,
                    wallHeight: data.wallHeight || (data.initialSnapshot && data.initialSnapshot.wallHeight) || 135
                };
            } else {
                effectiveSnapshot = data.initialSnapshot;
            }

            const displayName = this.getMyDisplayName();
            const isHost = (data.hostUid === user.uid);

            await this.registerParticipant(lobbyId, user, displayName, isHost);
            const latency = Math.max(1, Math.round(performance.now() - t0));

            const linkedPlanId = (options && options.linkedPlanId) ? options.linkedPlanId : null;
            const linkedPlanOwnerUid = (options && options.linkedPlanOwnerUid) ? options.linkedPlanOwnerUid : null;
            this.applyLobbySnapshotToEditor(effectiveSnapshot, data.planName, linkedPlanId, linkedPlanOwnerUid);

            const inviteUrl = this.buildInviteUrl(lobbyId);
            this.setCollabState({
                connectionStatus: 'connected',
                syncStatus: 'synced',
                lobbyId,
                linkedPlanId: linkedPlanId || data.planId || null,
                isHost,
                hostUid: data.hostUid || null,
                hostName: data.hostName || 'Ismeretlen',
                lobbyPlanName: data.planName || 'Közös alaprajz',
                inviteUrl,
                serverLatencyMs: latency,
                floorRevisions: loadedRevs,
                activeLocks: loadedLocks,
                myActiveLock: null,
                conflictCount: 0,
                lastSyncMessage: 'Élő 2D szinkron aktív',
                lastError: null
            });

            this.syncUrlLobbyParam(lobbyId);
            this.subscribeToLobby(lobbyId);
            this.startHeartbeat();
            this.updateReadOnlyBanner();
            this.closeLobbyModal();
            this.showToast(`Csatlakozva: ${data.planName || lobbyId} – élő 2D szinkronizáció aktív!`);
            return true;
        } catch (err) {
            console.error('Hiba a lobbihoz való csatlakozáskor:', err);
            this.setCollabState({
                connectionStatus: 'error',
                syncStatus: 'idle',
                lastError: this.formatFirestoreError(err, 'Nem sikerült csatlakozni a lobbihoz.')
            });
            if (options.fromInviteLink) this.openLobbyModal();
            return false;
        }
    },

    async registerParticipant(lobbyId, user, displayName, isHost) {
        const partRef = db.collection('lobbies').doc(lobbyId).collection('participants').doc(user.uid);
        await partRef.set({
            uid: user.uid,
            name: displayName.slice(0, 80),
            color: this.getParticipantColor(user.uid),
            isHost: !!isHost,
            isOnline: true,
            joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
            lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
            lastSeenClientMs: Date.now()
        }, { merge: true });
    },

    // ------------------------------------------------------------------------
    // 7. VALÓS IDEJŰ ONSNAPSHOT CSATORNÁK (LOBBI + RÉSZTVEVŐK + SZINTEK + ZÁRAK)
    // ------------------------------------------------------------------------
    subscribeToLobby(lobbyId) {
        this.unsubscribeListeners();
        const lobbyRef = db.collection('lobbies').doc(lobbyId);

        // 1. Lobbi dokumentum figyelése
        this._unsubLobby = lobbyRef.onSnapshot(
            { includeMetadataChanges: true },
            (snap) => {
                if (!snap.exists) {
                    this.handleLobbyClosedRemotely('A közös lobbi megszűnt.');
                    return;
                }
                const data = snap.data();
                if (data.status === 'closed') {
                    this.handleLobbyClosedRemotely('A host lezárta a közös lobbit.');
                    return;
                }

                const isOfflineCache = snap.metadata && snap.metadata.fromCache && !navigator.onLine;
                const nextStatus = isOfflineCache ? 'reconnecting' : 'connected';

                this.setCollabState({
                    connectionStatus: nextStatus,
                    lobbyPlanName: data.planName || this.getState().lobbyPlanName,
                    hostName: data.hostName || this.getState().hostName
                });
            },
            (err) => {
                console.error('Valós idejű lobbi figyelési hiba:', err);
                this.setCollabState({
                    connectionStatus: 'error',
                    lastError: this.formatFirestoreError(err, 'Megszakadt a valós idejű lobbi kapcsolat.')
                });
            }
        );

        // 2. Résztvevők valós idejű figyelése
        this._unsubParticipants = lobbyRef.collection('participants').onSnapshot(
            (querySnap) => {
                const raw = [];
                querySnap.forEach(doc => {
                    raw.push({ id: doc.id, ...doc.data() });
                });
                this._rawParticipants = raw;
                this.recomputeActiveParticipants();
            },
            (err) => {
                console.warn('Résztvevők figyelési hiba:', err);
            }
        );

        // 2/b. 12. HÉT: Csatlakozott munkatársak kurzorainak valós idejű figyelése
        this._isInitialCursorSnapshot = true;
        this._remoteCursorAnimMap = {};
        this._unsubCursors = lobbyRef.collection('cursors').onSnapshot(
            (querySnap) => {
                this.handleIncomingCursorsSnapshot(querySnap);
            },
            (err) => {
                console.warn('Kurzor-jelenlét figyelési hiba:', err);
            }
        );

        // 3. 11. HÉT: Szintek valós idejű adatszinkronizációja
        this._unsubFloors = lobbyRef.collection('floors').onSnapshot(
            (querySnap) => {
                if (!querySnap || typeof querySnap.forEach !== 'function') return;
                querySnap.forEach(fDoc => {
                    const fData = fDoc.data();
                    if (!fData || !fData.data) return;
                    const idx = Number.isInteger(fData.floorIndex)
                        ? fData.floorIndex
                        : parseInt(String(fDoc.id).replace('floor_', ''), 10) || 0;
                    this.handleIncomingFloorDoc(idx, fData);
                });
            },
            (err) => {
                console.warn('Szint-szinkronizációs figyelési hiba:', err);
            }
        );

        // 4. 11. HÉT: Elem-zárolások valós idejű figyelése (konfliktusvédelem + vizuális jelölés)
        this._unsubFloorLocks = lobbyRef.collection('floorLocks').onSnapshot(
            (querySnap) => {
                if (!querySnap || typeof querySnap.forEach !== 'function') return;
                const nextLocks = {};
                const now = Date.now();
                querySnap.forEach(lDoc => {
                    const lData = lDoc.data();
                    if (!lData) return;
                    const idx = Number.isInteger(lData.floorIndex)
                        ? lData.floorIndex
                        : parseInt(String(lDoc.id).replace('floor_', ''), 10) || 0;
                    const activeOnly = {};
                    Object.entries(lData.locks || {}).forEach(([k, v]) => {
                        if (v && (!v.expiresAtMs || v.expiresAtMs > now)) {
                            activeOnly[k] = v;
                        }
                    });
                    nextLocks[idx] = activeOnly;
                });

                this.setCollabState({ activeLocks: nextLocks });
                if (typeof draw === 'function') draw();
                if (typeof updatePropertyPanelUI === 'function') {
                    const activeTag = document.activeElement ? document.activeElement.tagName : '';
                    if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag)) {
                        updatePropertyPanelUI();
                    }
                }
            },
            (err) => {
                console.warn('Zár-tábla figyelési hiba:', err);
            }
        );

        if (this._staleCheckTimer) clearInterval(this._staleCheckTimer);
        this._staleCheckTimer = setInterval(() => {
            this.recomputeActiveParticipants();
            this.pruneExpiredLocalLocks();
            this.pruneStaleRemoteCursors();
        }, 6000);
    },

    pruneExpiredLocalLocks() {
        const locksByFloor = this.getState().activeLocks || {};
        const now = Date.now();
        let changed = false;
        const cleaned = {};

        Object.entries(locksByFloor).forEach(([fIdx, floorLocks]) => {
            cleaned[fIdx] = {};
            Object.entries(floorLocks || {}).forEach(([k, v]) => {
                if (v && (!v.expiresAtMs || v.expiresAtMs > now)) {
                    cleaned[fIdx][k] = v;
                } else {
                    changed = true;
                }
            });
        });

        if (changed) {
            this.setCollabState({ activeLocks: cleaned });
            if (typeof draw === 'function') draw();
        }
    },

    recomputeActiveParticipants() {
        const now = Date.now();
        const myUid = this.getMyUid();

        const list = (this._rawParticipants || [])
            .map(p => {
                const lastMs = p.lastSeen && typeof p.lastSeen.toMillis === 'function'
                    ? p.lastSeen.toMillis()
                    : (p.lastSeenClientMs || now);
                const isFresh = (p.uid === myUid) || ((now - lastMs) < this.STALE_PARTICIPANT_MS);
                const online = (p.isOnline !== false) && isFresh;
                return {
                    uid: p.uid || p.id,
                    name: p.name || 'Felhasználó',
                    initials: this.getInitials(p.name || 'U'),
                    color: p.color || this.getParticipantColor(p.uid || p.id),
                    isHost: !!p.isHost,
                    isMe: (p.uid || p.id) === myUid,
                    isOnline: online,
                    lastSeenMs: lastMs
                };
            })
            .filter(p => p.isOnline)
            .sort((a, b) => {
                if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
                if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
                return a.name.localeCompare(b.name, 'hu');
            });

        this.setCollabState({ participants: list });
        this.pruneStaleRemoteCursors();
    },

    startHeartbeat() {
        this.stopHeartbeat();
        this._heartbeatTimer = setInterval(() => this.sendHeartbeat(), this.HEARTBEAT_INTERVAL_MS);
    },

    stopHeartbeat() {
        if (this._heartbeatTimer) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
        }
        if (this._staleCheckTimer) {
            clearInterval(this._staleCheckTimer);
            this._staleCheckTimer = null;
        }
    },

    async sendHeartbeat() {
        const c = this.getState();
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!c.lobbyId || !user || typeof db === 'undefined') return;

        if (!navigator.onLine) {
            this.setCollabState({ connectionStatus: 'reconnecting' });
            return;
        }

        const t0 = performance.now();
        try {
            const displayName = this.getMyDisplayName().slice(0, 80);
            await db.collection('lobbies').doc(c.lobbyId).collection('participants').doc(user.uid).set({
                name: displayName,
                isOnline: true,
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                lastSeenClientMs: Date.now()
            }, { merge: true });

            const latency = Math.max(1, Math.round(performance.now() - t0));
            this.setCollabState({
                connectionStatus: 'connected',
                serverLatencyMs: latency
            });
        } catch (err) {
            this.setCollabState({ connectionStatus: 'reconnecting' });
        }
    },

    unsubscribeListeners() {
        if (this._unsubLobby) { this._unsubLobby(); this._unsubLobby = null; }
        if (this._unsubParticipants) { this._unsubParticipants(); this._unsubParticipants = null; }
        if (this._unsubCursors) { this._unsubCursors(); this._unsubCursors = null; }
        if (this._unsubFloors) { this._unsubFloors(); this._unsubFloors = null; }
        if (this._unsubFloorLocks) { this._unsubFloorLocks(); this._unsubFloorLocks = null; }
    },

    handleLobbyClosedRemotely(reasonText) {
        const wasHost = this.getState().isHost;
        this.unsubscribeListeners();
        this.stopHeartbeat();
        this.stopLockRenewal();
        this.cancelPendingDragSync();
        this.stopCursorAnimationLoop();
        this._rawParticipants = [];
        this._serverFloors = {};
        this._preDragSnapshot = null;
        this.syncUrlLobbyParam(null);

        this.setCollabState({
            connectionStatus: 'disconnected',
            syncStatus: 'idle',
            lobbyId: null,
            linkedPlanId: null,
            isHost: false,
            hostUid: null,
            hostName: null,
            lobbyPlanName: null,
            inviteUrl: '',
            participants: [],
            remoteCursors: {},
            floorRevisions: {},
            activeLocks: {},
            myActiveLock: null,
            serverLatencyMs: null,
            lastSyncMessage: '',
            lastError: wasHost ? null : reasonText
        });

        this.updateReadOnlyBanner();
        if (typeof draw === 'function') draw();
        if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();

        if (!wasHost) {
            this.showToast(`${reasonText} A terv helyben nyitva maradt.`);
        }
    },

    async leaveLobby(options = {}) {
        const { closeForAll = false, silent = false } = options;
        const c = this.getState();
        const lobbyId = c.lobbyId;
        const linkedPlanId = c.linkedPlanId;
        const wasHost = c.isHost;
        const activeLock = c.myActiveLock;
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;

        this.unsubscribeListeners();
        this.stopHeartbeat();
        this.stopLockRenewal();
        this.cancelPendingDragSync();
        this.stopCursorAnimationLoop();
        this._rawParticipants = [];
        this._serverFloors = {};
        this._preDragSnapshot = null;

        if (lobbyId && user && typeof db !== 'undefined') {
            const lobbyRef = db.collection('lobbies').doc(lobbyId);
            try {
                if (activeLock) {
                    await this.releaseLockOnServer(activeLock.floorIdx, activeLock.lockKey);
                }
                await lobbyRef.collection('cursors').doc(user.uid).set({
                    uid: user.uid,
                    name: this.getMyDisplayName().slice(0, 80),
                    color: this.getParticipantColor(user.uid),
                    x: 0,
                    y: 0,
                    floorIndex: Math.max(0, Math.min(20, parseInt(currentFloor, 10) || 0)),
                    active: false,
                    updatedAtMs: Date.now()
                }).catch(() => {});

                await lobbyRef.collection('participants').doc(user.uid).set({
                    isOnline: false,
                    lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                    lastSeenClientMs: Date.now()
                }, { merge: true });

                if (closeForAll && wasHost) {
                    await lobbyRef.update({
                        status: 'closed',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    if (linkedPlanId) {
                        db.collection('floorplans').doc(linkedPlanId).update({
                            activeLobbyId: null,
                            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                        }).catch(() => {});
                    }
                }
            } catch (err) {
                console.warn('Lobbi elhagyás szinkron hiba:', err);
            }
        }

        this.syncUrlLobbyParam(null);
        this.setCollabState({
            connectionStatus: 'disconnected',
            syncStatus: 'idle',
            lobbyId: null,
            linkedPlanId: null,
            isHost: false,
            hostUid: null,
            hostName: null,
            lobbyPlanName: null,
            inviteUrl: '',
            participants: [],
            remoteCursors: {},
            floorRevisions: {},
            activeLocks: {},
            myActiveLock: null,
            conflictCount: 0,
            serverLatencyMs: null,
            lastSyncMessage: '',
            lastError: null
        });

        this.updateReadOnlyBanner();
        if (typeof draw === 'function') draw();
        if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();

        if (!silent) {
            this.showToast(closeForAll ? 'A közös lobbit lezártad.' : 'Kiléptél a közös lobbiból.');
        }
    },

    // ------------------------------------------------------------------------
    // 8. HÁLÓZATI ESEMÉNYEK, VÁGÓLAP ÉS UI KEZELÉS
    // ------------------------------------------------------------------------
    bindNetworkEvents() {
        window.addEventListener('online', () => {
            if (this.getState().lobbyId) {
                this.setCollabState({ connectionStatus: 'connecting' });
                this.sendHeartbeat();
            }
        });

        window.addEventListener('offline', () => {
            if (this.getState().lobbyId) {
                this.setCollabState({ connectionStatus: 'reconnecting' });
            }
        });

        window.addEventListener('blur', () => {
            if (this.getState().myActiveLock) {
                this.releaseMyLocks();
            }
            if (this.isInLobby()) {
                this.clearMyCursor();
            }
        });

        window.addEventListener('beforeunload', () => {
            const c = this.getState();
            const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
            if (c.lobbyId && user && typeof db !== 'undefined') {
                if (c.myActiveLock) {
                    this.releaseLockOnServer(c.myActiveLock.floorIdx, c.myActiveLock.lockKey);
                }
                db.collection('lobbies').doc(c.lobbyId).collection('cursors').doc(user.uid).set({
                    uid: user.uid,
                    name: this.getMyDisplayName().slice(0, 80),
                    color: this.getParticipantColor(user.uid),
                    x: 0,
                    y: 0,
                    floorIndex: Math.max(0, Math.min(20, parseInt(currentFloor, 10) || 0)),
                    active: false,
                    updatedAtMs: Date.now()
                }).catch(() => {});
                db.collection('lobbies').doc(c.lobbyId).collection('participants').doc(user.uid).set({
                    isOnline: false,
                    lastSeenClientMs: Date.now()
                }, { merge: true }).catch(() => {});
            }
        });
    },

    bindUIEvents() {
        const lobbyBtn = document.getElementById('lobbyBtn');
        const lobbyAvatarsBar = document.getElementById('lobbyAvatarsBar');
        const dashJoinLobbyBtn = document.getElementById('dashboardJoinLobbyBtn');
        const closeLobbyModalBtn = document.getElementById('closeLobbyModalBtn');
        const lobbyModal = document.getElementById('lobbyModal');
        const createLobbyBtn = document.getElementById('createLobbyBtn');
        const joinLobbyBtn = document.getElementById('joinLobbyBtn');
        const joinLobbyInput = document.getElementById('joinLobbyInput');
        const copyInviteLinkBtn = document.getElementById('copyInviteLinkBtn');
        const leaveLobbyBtn = document.getElementById('leaveLobbyBtn');
        const closeLobbyForAllBtn = document.getElementById('closeLobbyForAllBtn');
        const switchTo2DFromBannerBtn = document.getElementById('switchTo2DFromBannerBtn');

        if (lobbyBtn) lobbyBtn.addEventListener('click', () => this.openLobbyModal());
        if (lobbyAvatarsBar) lobbyAvatarsBar.addEventListener('click', () => this.openLobbyModal());
        if (dashJoinLobbyBtn) dashJoinLobbyBtn.addEventListener('click', () => this.openLobbyModal());
        if (closeLobbyModalBtn) closeLobbyModalBtn.addEventListener('click', () => this.closeLobbyModal());

        if (switchTo2DFromBannerBtn) {
            switchTo2DFromBannerBtn.addEventListener('click', () => {
                if (typeof switchViewMode === 'function') switchViewMode('2d');
            });
        }

        if (lobbyModal) {
            lobbyModal.addEventListener('click', (e) => {
                if (e.target === lobbyModal) this.closeLobbyModal();
            });
        }

        if (createLobbyBtn) {
            createLobbyBtn.addEventListener('click', () => this.createLobby());
        }

        if (joinLobbyBtn && joinLobbyInput) {
            joinLobbyBtn.addEventListener('click', () => {
                this.joinLobby(joinLobbyInput.value);
            });
            joinLobbyInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.joinLobby(joinLobbyInput.value);
                }
            });
        }

        if (copyInviteLinkBtn) {
            copyInviteLinkBtn.addEventListener('click', () => this.copyInviteLink());
        }

        if (leaveLobbyBtn) {
            leaveLobbyBtn.addEventListener('click', () => this.leaveLobby({ closeForAll: false }));
        }

        if (closeLobbyForAllBtn) {
            closeLobbyForAllBtn.addEventListener('click', () => {
                if (confirm('Biztosan lezárod a lobbit minden résztvevő számára?')) {
                    this.leaveLobby({ closeForAll: true });
                }
            });
        }
    },

    openLobbyModal() {
        const modal = document.getElementById('lobbyModal');
        if (!modal) return;
        this.setCollabState({ lastError: null });
        modal.style.display = 'flex';
        this.renderLobbyUI();
    },

    closeLobbyModal() {
        const modal = document.getElementById('lobbyModal');
        if (modal) modal.style.display = 'none';
    },

    async copyInviteLink() {
        const url = this.getState().inviteUrl;
        if (!url) return;

        let copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(url);
                copied = true;
            } catch (e) { /* fallback */ }
        }
        if (!copied) {
            const input = document.getElementById('lobbyInviteUrlInput');
            if (input) {
                input.select();
                input.setSelectionRange(0, url.length);
                try {
                    copied = document.execCommand('copy');
                } catch (e) { /* ignore */ }
            }
        }

        const btn = document.getElementById('copyInviteLinkBtn');
        if (btn) {
            const orig = btn.innerText;
            btn.innerText = copied ? 'Másolva!' : 'Jelöld ki és másold';
            setTimeout(() => { btn.innerText = orig; }, 1800);
        }
        if (copied) {
            this.showToast('Meghívó link vágólapra másolva!');
        }
    },

    showToast(message) {
        const toast = document.getElementById('lobbyToast');
        if (!toast) return;
        toast.innerText = message;
        toast.classList.add('visible');
        if (this._toastTimer) clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => {
            toast.classList.remove('visible');
        }, 3600);
    },

    formatFirestoreError(err, fallbackMsg) {
        const code = err && err.code ? err.code : '';
        if (code === 'permission-denied') {
            return 'Nincs írási/olvasási jogosultság a „lobbies” Firestore kollekcióhoz (beleértve a floors, floorLocks, cursors és participants alkollekciókat). Engedélyezd a Firestore szabályokban!';
        }
        if (code === 'unavailable' || !navigator.onLine) {
            return 'A szerver jelenleg nem elérhető. Ellenőrizd az internetkapcsolatot!';
        }
        return `${fallbackMsg}${err && err.message ? ' (' + err.message + ')' : ''}`;
    },

    renderLobbyUI() {
        const c = this.getState();
        const inLobby = !!c.lobbyId;
        const activeScreen = AppStore.state.navigation.activeScreen;

        // 1. Bejelentkezési képernyő meghívó értesítője
        const loginBanner = document.getElementById('loginLobbyInviteBanner');
        if (loginBanner) {
            if (c.pendingJoinLobbyId) {
                loginBanner.style.display = 'block';
                loginBanner.innerHTML = `Meghívó link észlelve (<strong>${this.escapeHtml(c.pendingJoinLobbyId)}</strong>)<br><small>Jelentkezz be a közös szerkesztői lobbihoz való csatlakozáshoz!</small>`;
            } else {
                loginBanner.style.display = 'none';
            }
        }

        // 2. Felső sáv: Lobbi gomb, élő szinkron jelző és csatlakozott avatarok
        const lobbyBtn = document.getElementById('lobbyBtn');
        if (lobbyBtn) {
            if (inLobby) {
                const count = Math.max(1, c.participants.length);
                lobbyBtn.innerText = `Lobbi (${count})`;
                lobbyBtn.classList.add('connected');
                lobbyBtn.title = `Aktív lobbi: ${c.lobbyId} • Élő 2D szinkronizáció`;
            } else {
                lobbyBtn.innerText = 'Közös Lobbi';
                lobbyBtn.classList.remove('connected');
                lobbyBtn.title = 'Közös szerkesztői lobbi létrehozása vagy csatlakozás linkkel';
            }
        }

        const syncBadge = document.getElementById('collabSyncBadge');
        if (syncBadge) {
            if (inLobby) {
                syncBadge.style.display = 'inline-flex';
                const floorRev = (c.floorRevisions || {})[currentFloor || 0] || 1;
                const mode = this.getCurrentViewMode();
                const modePrefix = mode === '3d' ? '3D Élő' : (mode === 'split' ? '2D/3D Élő' : '2D Élő');
                if (c.syncStatus === 'conflict') {
                    syncBadge.className = 'collab-sync-badge conflict';
                    syncBadge.innerText = 'Konfliktus védve';
                } else if (c.syncStatus === 'syncing') {
                    syncBadge.className = 'collab-sync-badge syncing';
                    syncBadge.innerText = 'Szinkron...';
                } else {
                    syncBadge.className = 'collab-sync-badge synced';
                    syncBadge.innerText = `${modePrefix} (rev #${floorRev})`;
                }
            } else {
                syncBadge.style.display = 'none';
            }
        }

        const avatarsBar = document.getElementById('lobbyAvatarsBar');
        if (avatarsBar) {
            if (inLobby && c.participants.length > 0) {
                avatarsBar.style.display = 'flex';
                avatarsBar.innerHTML = c.participants.slice(0, 5).map(p => {
                    const safeName = this.escapeHtml(p.name);
                    const safeInit = this.escapeHtml(p.initials);
                    return `
                    <span class="lobby-avatar-pill" style="background-color: ${p.color};" title="${safeName}${p.isHost ? ' (Host)' : ''}${p.isMe ? ' (Te)' : ''}">
                        ${safeInit}
                    </span>`;
                }).join('') + (c.participants.length > 5 ? `<span class="lobby-avatar-pill more">+${c.participants.length - 5}</span>` : '');
            } else {
                avatarsBar.style.display = 'none';
                avatarsBar.innerHTML = '';
            }
        }

        this.updateReadOnlyBanner();

        // 3. Lobbi Modális ablak tartalma
        const connBadge = document.getElementById('lobbyConnStatusBadge');
        if (connBadge) {
            connBadge.className = `lobby-conn-badge status-${c.connectionStatus}`;
            const statusLabels = {
                disconnected: 'Nincs aktív valós idejű kapcsolat',
                connecting: 'Csatlakozás a valós idejű szerverhez...',
                connected: `Valós idejű szerverkapcsolat aktív${c.serverLatencyMs ? ' (' + c.serverLatencyMs + ' ms)' : ''}`,
                reconnecting: 'Újracsatlakozás a szerverhez...',
                error: 'Szerverkapcsolati hiba'
            };
            connBadge.innerText = statusLabels[c.connectionStatus] || statusLabels.disconnected;
        }

        const errorBox = document.getElementById('lobbyErrorMsg');
        if (errorBox) {
            if (c.lastError) {
                errorBox.innerText = c.lastError;
                errorBox.style.display = 'block';
            } else {
                errorBox.style.display = 'none';
            }
        }

        const setupSection = document.getElementById('lobbySetupSection');
        const activeSection = document.getElementById('lobbyActiveSection');
        const createCard = document.getElementById('lobbyCreateCard');

        if (setupSection) setupSection.style.display = inLobby ? 'none' : 'flex';
        if (activeSection) activeSection.style.display = inLobby ? 'flex' : 'none';
        if (createCard) {
            createCard.style.display = (activeScreen === 'editor') ? 'flex' : 'none';
        }

        if (inLobby) {
            const codeEl = document.getElementById('lobbyActiveCodeDisplay');
            const roleEl = document.getElementById('lobbyRoleBadge');
            const planEl = document.getElementById('lobbyPlanTitleDisplay');
            const inviteInput = document.getElementById('lobbyInviteUrlInput');
            const partCountEl = document.getElementById('lobbyParticipantCount');
            const partListEl = document.getElementById('lobbyParticipantsList');
            const closeAllBtn = document.getElementById('closeLobbyForAllBtn');
            const syncSummaryEl = document.getElementById('lobbySyncSummary');

            if (codeEl) codeEl.innerText = c.lobbyId;
            if (roleEl) roleEl.innerText = c.isHost ? 'Host' : 'Résztvevő';
            if (planEl) planEl.innerText = c.lobbyPlanName || currentPlanName || 'Közös alaprajz';
            if (inviteInput) inviteInput.value = c.inviteUrl || '';
            if (partCountEl) partCountEl.innerText = c.participants.length;
            if (closeAllBtn) closeAllBtn.style.display = c.isHost ? 'inline-block' : 'none';

            if (syncSummaryEl) {
                const floorRev = (c.floorRevisions || {})[currentFloor || 0] || 1;
                const lockCount = Object.keys((c.activeLocks || {})[currentFloor || 0] || {}).length;
                syncSummaryEl.innerText = `2D adatszinkron aktív • Szint revízió: #${floorRev} • Aktív zárolások: ${lockCount} • Védett ütközések: ${c.conflictCount || 0}`;
            }

            if (partListEl) {
                if (c.participants.length === 0) {
                    partListEl.innerHTML = '<p class="lobby-empty-note">Csatlakozás folyamatban...</p>';
                } else {
                    partListEl.innerHTML = c.participants.map(p => {
                        const safeName = this.escapeHtml(p.name);
                        const safeInit = this.escapeHtml(p.initials);
                        return `
                        <div class="lobby-participant-item">
                            <span class="lobby-avatar-pill" style="background-color: ${p.color};">${safeInit}</span>
                            <div class="lobby-participant-meta">
                                <strong>${safeName}${p.isMe ? ' (Te)' : ''}</strong>
                                <small>${p.isHost ? 'Lobbi létrehozója' : 'Csatlakozott szerkesztő'}</small>
                            </div>
                            <span class="lobby-online-dot" title="Online">Online</span>
                        </div>`;
                    }).join('');
                }
            }
        }
    }
};

window.RealtimeManager = RealtimeManager;
RealtimeManager.init();
