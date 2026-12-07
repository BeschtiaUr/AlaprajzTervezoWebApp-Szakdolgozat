// Központi állapottér (AppStore), helyi mentés és katalógusok

const canvas = document.getElementById('floorplan');
const ctx = canvas ? canvas.getContext('2d') : null;

const SNAP_DISTANCE = 15;
let GRID_SIZE = 20;
const CM_PER_PX = 2; // Lépték: 1 pixel = 2 cm (pl. 135 px = 270 cm falmagasság)
const LOCAL_CACHE_KEY = 'floorplanner_active_work_cache_v1';

// Padló- és kültéri talajminták katalógusa (2D + 3D procedurális textúrákhoz)
const FLOOR_PATTERNS = {
    smooth:      { label: 'Alap (egyszínű)',     color: '#e2e8f0', scope: 'indoor' },
    parquet:     { label: 'Parketta (fa)',       color: '#c89d6c', scope: 'indoor' },
    herringbone: { label: 'Halszálka parketta',  color: '#b88652', scope: 'indoor' },
    tile:        { label: 'Járólap / csempe',    color: '#d9dfe5', scope: 'indoor' },
    checker:     { label: 'Sakktábla padló',     color: '#cbd5e1', scope: 'indoor' },
    marble:      { label: 'Márvány',             color: '#f1f3f5', scope: 'indoor' },
    concrete:    { label: 'Beton / kő',          color: '#b5bcc4', scope: 'indoor' },
    paving:      { label: 'Térkő / terasz',      color: '#a89f96', scope: 'outdoor' },
    grass:       { label: 'Fű (gyep)',           color: '#6da34d', scope: 'outdoor' },
    soil:        { label: 'Föld / ágyás',        color: '#7c5838', scope: 'outdoor' },
    gravel:      { label: 'Kavics',              color: '#9e9b95', scope: 'outdoor' },
    sand:        { label: 'Homok',               color: '#e2c785', scope: 'outdoor' },
    water:       { label: 'Víz / kerti tó',      color: '#4ea8de', scope: 'outdoor' }
};

// Bútorkatalógus és alapméretek pixelben (1 px = 2 cm)
const FURNITURE_CATALOG = {
    // Nappali
    sofa:            { category: 'living',  label: 'Kanapé',             w: 100, h: 50 },
    tv_unit:         { category: 'living',  label: 'TV szekrény',        w: 80,  h: 24 },
    coffee_table:    { category: 'living',  label: 'Dohányzóasztal',     w: 50,  h: 30 },
    armchair:        { category: 'living',  label: 'Fotel',              w: 42,  h: 42 },
    bookshelf:       { category: 'living',  label: 'Könyvespolc',        w: 70,  h: 20 },
    rug:             { category: 'living',  label: 'Szőnyeg',            w: 120, h: 80, isFloorItem: true },

    // Konyha
    table:           { category: 'kitchen', label: 'Étkezőasztal',       w: 45,  h: 80 },
    kitchen_counter: { category: 'kitchen', label: 'Konyhapult',         w: 100, h: 30 },
    kitchen_sink:    { category: 'kitchen', label: 'Mosogató + csap',    w: 32,  h: 24, countertopMount: true },
    cooktop:         { category: 'kitchen', label: 'Főzőlap',            w: 30,  h: 24, countertopMount: true },
    stove:           { category: 'kitchen', label: 'Tűzhely',            w: 30,  h: 30 },
    fridge:          { category: 'kitchen', label: 'Hűtőszekrény',       w: 35,  h: 35 },

    // Hálószoba
    bed:             { category: 'bedroom', label: 'Franciaágy',         w: 80,  h: 100 },
    wardrobe:        { category: 'bedroom', label: 'Gardróbszekrény',    w: 90,  h: 30 },
    nightstand:      { category: 'bedroom', label: 'Éjjeliszekrény',     w: 24,  h: 22 },

    // Födém-módosítók (Padló nézet)
    floor_slab:      { category: 'structural', label: 'Padló hozzáadás (+)', w: 200, h: 160, isGroundZone: true, isFloorSlab: true, zoneScope: 'free', defaultPattern: 'smooth' },
    floor_cutout:    { category: 'structural', label: 'Padló kivágás (-)',   w: 100, h: 140, isGroundZone: true, isFloorCutout: true, zoneScope: 'free', defaultPattern: 'smooth' },

    // Egyéb
    floor_zone:      { category: 'other',   label: 'Belső padló zóna',   w: 160, h: 140, isGroundZone: true, zoneScope: 'indoor',  defaultPattern: 'parquet' },
    stairs:          { category: 'other',   label: 'Lépcső',             w: 50,  h: 130 },
    bathtub:         { category: 'other',   label: 'Fürdőkád',           w: 85,  h: 38 },
    toilet:          { category: 'other',   label: 'WC csésze',          w: 22,  h: 32 },
    desk:            { category: 'other',   label: 'Íróasztal',          w: 70,  h: 35 },
    plant:           { category: 'other',   label: 'Szobanövény',        w: 25,  h: 25 },

    // Kültér (talajok és kerti elemek)
    zone_grass:      { category: 'outdoor', label: 'Fű (gyep)',          w: 180, h: 140, isGroundZone: true, zoneScope: 'outdoor', defaultPattern: 'grass' },
    zone_soil:       { category: 'outdoor', label: 'Föld / ágyás',       w: 120, h: 90,  isGroundZone: true, zoneScope: 'outdoor', defaultPattern: 'soil' },
    zone_gravel:     { category: 'outdoor', label: 'Kavicsos út',        w: 160, h: 80,  isGroundZone: true, zoneScope: 'outdoor', defaultPattern: 'gravel' },
    zone_sand:       { category: 'outdoor', label: 'Homok felület',      w: 120, h: 100, isGroundZone: true, zoneScope: 'outdoor', defaultPattern: 'sand' },
    zone_paving:     { category: 'outdoor', label: 'Térkő / terasz',     w: 140, h: 100, isGroundZone: true, zoneScope: 'outdoor', defaultPattern: 'paving' },
    zone_water:      { category: 'outdoor', label: 'Kerti tó / medence', w: 140, h: 90,  isGroundZone: true, zoneScope: 'outdoor', defaultPattern: 'water' },
    tree_deciduous:  { category: 'outdoor', label: 'Lombos fa',          w: 55,  h: 55 },
    tree_pine:       { category: 'outdoor', label: 'Fenyőfa',            w: 48,  h: 48 },
    bush:            { category: 'outdoor', label: 'Bokor / sövény',     w: 36,  h: 36 },
    swing:           { category: 'outdoor', label: 'Hinta',              w: 90,  h: 55 },
    sandbox:         { category: 'outdoor', label: 'Homokozó',           w: 75,  h: 75 },
    bench:           { category: 'outdoor', label: 'Kerti pad',          w: 68,  h: 26 },
    fence:           { category: 'outdoor', label: 'Kerítés szakasz',    w: 100, h: 10 },
    grill:           { category: 'outdoor', label: 'Kerti grill',        w: 36,  h: 32 }
};

const AppStore = {
    state: {
        auth: {
            user: null,
            userName: "User",
            isAuthenticated: false
        },

        navigation: {
            activeScreen: "login",
            activeTab: "my-plans",
            searchQuery: ""
        },

        settings: {
            defaultWallThickness: 20, // 40 cm
            defaultWallHeight: 135,   // 270 cm
            defaultFurnitureSize: 100,
            gridSize: 20,
            unitSystem: "cm",
            autoCloudSaveMinutes: 5,  // 0 = ki, 1 / 5 / 10 perc
            theme: "light",           // 'light' | 'dark'
            confirmDelete: true
        },

        project: {
            currentPlanId: null,
            currentPlanOwnerUid: null,
            currentPlanName: "Új alaprajz",
            currentFloor: 0,
            floorPlans: [
                { nodes: [], walls: [], windows: [], doors: [], furnitures: [], historyStack: [] },
                { nodes: [], walls: [], windows: [], doors: [], furnitures: [], historyStack: [] }
            ],
            bgImage: null,
            bgOpacity: 1.0,
            lastCacheSavedAt: null,
            isCloudSynced: false
        },

        editor: {
            viewMode: "2d", // '2d' | 'split' | '3d'
            cameraMode: "orbit", // 'orbit' (Külső Nézet) | 'walk' (Belső Séta)
            splitRatio: 50, // Osztott nézet bal (2D) panel aránya (%)
            showAllFloors3D: true,
            nodes: [],
            walls: [],
            windows: [],
            doors: [],
            furnitures: [],
            historyStack: [],
            currentTool: "walls",
            activeFurnitureCategory: "living",
            wallThickness: 20,
            wallHeight: 135, // 135 px = 270 cm
            furnitureSize: 100,
            selectedFurnitureType: null,
            currentFurnitureAngle: 0,
            isNinetyDegreeMode: false,
            isShowingPlans: true,
            showLowerFloorGhost: false,
            showDimensions: false,
            isFloorEditMode: false,
            floorEditSubTool: "cut"
        },

        viewport: {
            zoomFactor: 1.0,
            cameraOffset: { x: 0, y: 0 },
            isPanning: false,
            lastPanPos: { x: 0, y: 0 }
        },

        interaction: {
            isDrawing: false,
            currentStartNode: null,
            mousePosition: { x: 0, y: 0 },
            selectedElement: { type: null, index: null },
            selectedWallIndices: [],
            activeWallEditSide: "both", // 'both' | 'A' | 'B'
            boxSelectStart: null,
            boxSelectCurrent: null,
            zoneDragStart: null,
            zoneDragCurrent: null,
            zoneDragValid: true,
            zoneDragReason: '',
            draggedWallIndex: null,
            hoveredWallIndex: null,
            maybeDraggingWallIndex: null,
            hoveredWallHandle: null,
            draggedWallEndpoint: null,
            mouseDownPos: { x: 0, y: 0 },
            lastMousePos: { x: 0, y: 0 },
            hoveredFurnitureIndex: null,
            draggedFurnitureIndex: null,
            hoveredDoorIndex: null,
            draggedDoorIndex: null,
            hoveredWindowIndex: null,
            draggedWindowIndex: null
        },

        // Valós idejű szerverkapcsolat, lobbi, adatszinkronizáció, konfliktuskezelés és élő jelenlét
        collaboration: {
            connectionStatus: "disconnected", // 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'
            lobbyId: null,
            linkedPlanId: null,
            isHost: false,
            hostUid: null,
            hostName: null,
            lobbyPlanName: null,
            inviteUrl: "",
            participants: [],
            remoteCursors: {},  // { [uid]: { uid, name, color, x, y, floorIndex, active, updatedAtMs } }
            pendingJoinLobbyId: null,
            serverLatencyMs: null,
            lastError: null,
            syncStatus: "idle", // 'idle' | 'syncing' | 'synced' | 'conflict'
            floorRevisions: {}, // { [floorIdx]: revisionNumber }
            activeLocks: {},    // { [floorIdx]: { [lockKey]: lockMeta } }
            myActiveLock: null, // { floorIdx, lockKey, type, elementId, nodeIds }
            conflictCount: 0,
            lastSyncMessage: ""
        },

        // Ismerősök és megosztott projektek (Dashboard)
        social: {
            friends: [],          // elfogadott ismerősök listája
            incomingRequests: [], // bejövő ismerősnek jelölések
            outgoingRequests: [], // elküldött függőben lévő jelölések
            sharedPlans: [],      // velünk megosztott tervek
            friendPresence: {}    // { [uid]: { isOnline, lastSeenMs, displayName, color } }
        }
    },

    listeners: {
        ui: [],
        canvas: [],
        scene3d: [],
        persistence: [],
        all: []
    },
    lastAction: null,
    _dispatchDepth: 0,

    getState() {
        return this.state;
    },

    subscribe(channel, callback) {
        if (!this.listeners[channel]) this.listeners[channel] = [];
        this.listeners[channel].push(callback);
        return () => {
            this.listeners[channel] = this.listeners[channel].filter(cb => cb !== callback);
        };
    },

    notify(channels = 'all', action = null) {
        const list = Array.isArray(channels) ? channels : [channels];
        const targetSet = new Set();
        list.forEach(ch => {
            if (ch === 'all') {
                ['ui', 'canvas', 'scene3d'].forEach(k => targetSet.add(k));
            } else if (this.listeners[ch]) {
                targetSet.add(ch);
            }
        });
        targetSet.forEach(ch => {
            (this.listeners[ch] || []).forEach(cb => cb(this.state, action));
        });
        (this.listeners.all || []).forEach(cb => cb(this.state, action));
    },

    // Egyirányú állapotkezelés: dispatch -> state frissítés -> subscribe értesítés
    dispatch(type, payload = {}) {
        if (this._dispatchDepth > 4) return this.state;
        this._dispatchDepth++;
        const action = { type, payload: payload || {}, timestamp: Date.now() };
        this.lastAction = action;

        try {
            let channels = [];
            switch (type) {
                case 'TOGGLE_NINETY_DEGREE':
                    this.state.editor.isNinetyDegreeMode = !this.state.editor.isNinetyDegreeMode;
                    channels = ['ui', 'canvas'];
                    break;
                case 'TOGGLE_SHOW_PLANS':
                    this.state.editor.isShowingPlans = !this.state.editor.isShowingPlans;
                    channels = ['ui', 'canvas'];
                    break;
                case 'TOGGLE_DIMENSIONS':
                    this.state.editor.showDimensions = !this.state.editor.showDimensions;
                    channels = ['ui', 'canvas'];
                    break;
                case 'SET_BG_OPACITY':
                    this.state.project.bgOpacity = Math.max(0, Math.min(1, parseFloat(payload.opacity) || 0));
                    channels = ['ui', 'canvas'];
                    break;
                case 'SET_WALL_THICKNESS':
                    this.state.editor.wallThickness = Math.max(4, parseInt(payload.thickness, 10) || 20);
                    channels = ['ui', 'canvas'];
                    break;
                case 'SET_WALL_HEIGHT':
                    this.state.editor.wallHeight = Math.max(50, Math.min(250, Number(payload.heightPx) || 135));
                    channels = ['ui', 'scene3d', 'persistence'];
                    break;
                case 'SET_FURNITURE_SIZE':
                    this.state.editor.furnitureSize = Math.max(40, Math.min(200, parseInt(payload.size, 10) || 100));
                    channels = ['ui', 'canvas'];
                    break;
                case 'SET_SHOW_ALL_FLOORS_3D':
                    this.state.editor.showAllFloors3D = !!payload.enabled;
                    channels = ['scene3d'];
                    break;
                case 'SELECT_ELEMENT': {
                    const { elemType, index, wallIndices } = payload;
                    this.state.interaction.selectedWallIndices = Array.isArray(wallIndices) ? wallIndices : [];
                    this.state.interaction.selectedElement = {
                        type: elemType || null,
                        index: (index !== undefined && index !== null) ? index : null
                    };
                    channels = ['ui', 'canvas', 'scene3d'];
                    break;
                }
                case 'SELECT_WALLS': {
                    const list = Array.isArray(payload.indices) ? payload.indices : [];
                    this.state.interaction.selectedWallIndices = list;
                    this.state.interaction.selectedElement = list.length > 0
                        ? { type: 'wall', index: list[list.length - 1] }
                        : { type: null, index: null };
                    channels = ['ui', 'canvas', 'scene3d'];
                    break;
                }
                case 'CLEAR_SELECTION':
                    this.state.interaction.selectedElement = { type: null, index: null };
                    this.state.interaction.selectedWallIndices = [];
                    this.state.interaction.boxSelectStart = null;
                    this.state.interaction.boxSelectCurrent = null;
                    channels = ['ui', 'canvas', 'scene3d'];
                    break;
                case 'SCENE_MUTATED':
                    this._editVersion++;
                    channels = ['canvas', 'scene3d'];
                    if (payload.updateUI) channels.push('ui');
                    if (payload.saveCache !== false) channels.push('persistence');
                    break;
                default:
                    channels = payload.channels || ['all'];
                    break;
            }
            if (channels.length > 0) {
                this.notify(channels, action);
            }
        } finally {
            this._dispatchDepth--;
        }
        return this.state;
    },

    setState(sliceName, partialState, notifyChannel = 'all') {
        if (this.state[sliceName]) {
            Object.assign(this.state[sliceName], partialState);
            this.notify(notifyChannel, { type: `SET_${sliceName.toUpperCase()}`, payload: partialState, timestamp: Date.now() });
        }
    },

    resetEditorSession() {
        const defThickness = this.state.settings.defaultWallThickness || 20;
        const defHeight = this.state.settings.defaultWallHeight || 135;
        const defFurnSize = this.state.settings.defaultFurnitureSize || 100;

        this.state.project.currentPlanId = null;
        this.state.project.currentPlanOwnerUid = null;
        this.state.project.currentPlanName = "Új alaprajz";
        this.state.project.currentFloor = 0;
        this.state.project.floorPlans = [
            { nodes: [], walls: [], windows: [], doors: [], furnitures: [], historyStack: [] }
        ];
        this.state.project.bgImage = null;
        this.state.project.bgOpacity = 1.0;
        this.state.project.isCloudSynced = false;

        this.state.editor.viewMode = "2d";
        this.state.editor.cameraMode = "orbit";
        this.state.editor.nodes.length = 0;
        this.state.editor.walls.length = 0;
        this.state.editor.windows.length = 0;
        this.state.editor.doors.length = 0;
        this.state.editor.furnitures.length = 0;
        this.state.editor.historyStack.length = 0;
        this.state.editor.wallThickness = defThickness;
        this.state.editor.wallHeight = defHeight;
        this.state.editor.furnitureSize = defFurnSize;

        this.state.viewport.zoomFactor = 1.0;
        this.state.viewport.cameraOffset = { x: 0, y: 0 };
        this.state.viewport.isPanning = false;

        this.resetInteractions();
        this.notify('all');
    },

    resetInteractions() {
        Object.assign(this.state.interaction, {
            isDrawing: false,
            currentStartNode: null,
            selectedElement: { type: null, index: null },
            selectedWallIndices: [],
            boxSelectStart: null,
            boxSelectCurrent: null,
            zoneDragStart: null,
            zoneDragCurrent: null,
            zoneDragValid: true,
            zoneDragReason: '',
            draggedWallIndex: null,
            hoveredWallIndex: null,
            maybeDraggingWallIndex: null,
            hoveredWallHandle: null,
            draggedWallEndpoint: null,
            hoveredFurnitureIndex: null,
            draggedFurnitureIndex: null,
            hoveredDoorIndex: null,
            draggedDoorIndex: null,
            hoveredWindowIndex: null,
            draggedWindowIndex: null
        });
    },

    _editVersion: 0,
    _isLoadingPlan: false,
    _cloudSaveInFlight: false,
    _lastKnownNonEmptyPlanId: null,

    // Böngésző cache (automatikus helyi mentés és visszaállítás)
    saveToLocalCache() {
        try {
            // Csak akkor mentünk, ha a szerkesztő aktív és nem zajlik betöltés
            if (this.state.navigation.activeScreen !== 'editor') return;
            if (this._isLoadingPlan) return;

            const currentFloorIdx = this.state.project.currentFloor || 0;
            const syncedFloors = JSON.parse(JSON.stringify(this.state.project.floorPlans || [])).map(fl => ({
                nodes: Array.isArray(fl && fl.nodes) ? fl.nodes : [],
                walls: Array.isArray(fl && fl.walls) ? fl.walls : [],
                windows: Array.isArray(fl && fl.windows) ? fl.windows : [],
                doors: Array.isArray(fl && fl.doors) ? fl.doors : [],
                furnitures: Array.isArray(fl && fl.furnitures) ? fl.furnitures : [],
                floorPattern: (fl && typeof fl.floorPattern === 'string') ? fl.floorPattern : 'smooth',
                historyStack: []
            }));
            const curPattern = (syncedFloors[currentFloorIdx] && syncedFloors[currentFloorIdx].floorPattern) || 'smooth';
            syncedFloors[currentFloorIdx] = {
                nodes: JSON.parse(JSON.stringify(this.state.editor.nodes)),
                walls: JSON.parse(JSON.stringify(this.state.editor.walls)),
                windows: JSON.parse(JSON.stringify(this.state.editor.windows)),
                doors: JSON.parse(JSON.stringify(this.state.editor.doors)),
                furnitures: JSON.parse(JSON.stringify(this.state.editor.furnitures)),
                floorPattern: curPattern,
                historyStack: []
            };

            const hasAnyContent = syncedFloors.some(
                f => (f.walls && f.walls.length > 0) || (f.furnitures && f.furnitures.length > 0)
            );
            // Ne írjuk felül a meglévő helyi cache-t üres vászonnal
            if (!hasAnyContent) return;

            this._editVersion++;
            if (this.state.project.currentPlanId) {
                this._lastKnownNonEmptyPlanId = this.state.project.currentPlanId;
            }

            const nowStr = new Date().toLocaleTimeString('hu-HU');
            const payload = {
                userId: this.state.auth.user ? this.state.auth.user.uid : null,
                currentPlanId: this.state.project.currentPlanId,
                currentPlanOwnerUid: this.state.project.currentPlanOwnerUid || null,
                currentPlanName: this.state.project.currentPlanName || "Új alaprajz",
                currentFloor: currentFloorIdx,
                floorPlans: syncedFloors,
                wallHeight: this.state.editor.wallHeight || 135,
                bgOpacity: this.state.project.bgOpacity,
                isCloudSynced: false,
                editVersion: this._editVersion,
                savedAt: Date.now(),
                savedAtTime: nowStr
            };

            localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(payload));
            this.state.project.lastCacheSavedAt = nowStr;
            this.state.project.isCloudSynced = false;
            this.updateCacheStatusUI(`Helyi mentés (${nowStr})`, false);
        } catch (err) {
            console.warn("Nem sikerült a böngésző cache mentése:", err);
        }
    },

    getLocalCache() {
        try {
            const raw = localStorage.getItem(LOCAL_CACHE_KEY);
            if (!raw) return null;
            return JSON.parse(raw);
        } catch (e) {
            return null;
        }
    },

    clearLocalCache() {
        localStorage.removeItem(LOCAL_CACHE_KEY);
    },

    markCloudSynced(savedVersion = null) {
        // Ha mentés közben már történt újabb szerkesztés, ne jelöljük szinkronizáltnak
        if (savedVersion !== null && savedVersion !== this._editVersion) {
            this.state.project.isCloudSynced = false;
            return false;
        }
        this.state.project.isCloudSynced = true;
        try {
            const raw = localStorage.getItem(LOCAL_CACHE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                parsed.isCloudSynced = true;
                parsed.currentPlanId = this.state.project.currentPlanId;
                parsed.currentPlanName = this.state.project.currentPlanName;
                localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(parsed));
            }
        } catch (e) { /* ignore */ }
        return true;
    },

    applyTheme() {
        const isDark = this.state.settings.theme === 'dark';
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('dark-theme', isDark);
        }
    },

    getUnitLabel() {
        return this.state.settings.unitSystem === 'px' ? 'px' : 'cm';
    },

    getUnitFactor() {
        return this.state.settings.unitSystem === 'px' ? 1 : CM_PER_PX;
    },

    updateCacheStatusUI(text, isCloud = false) {
        const badge = document.getElementById('cacheStatusBadge');
        if (badge) {
            badge.innerText = text;
            badge.className = isCloud ? 'cache-status-badge synced' : 'cache-status-badge local';
        }
        const planTitleHeader = document.getElementById('activePlanTitleDisplay');
        if (planTitleHeader) {
            planTitleHeader.innerText = this.state.project.currentPlanName || "Új alaprajz";
        }
    },

    loadSettings() {
        try {
            const saved = localStorage.getItem('floorplanner_settings');
            if (saved) {
                const parsed = JSON.parse(saved);
                Object.assign(this.state.settings, parsed);
                GRID_SIZE = this.state.settings.gridSize || 20;
                this.state.editor.wallThickness = this.state.settings.defaultWallThickness || 20;
                this.state.editor.wallHeight = this.state.settings.defaultWallHeight || 135;
                this.state.editor.furnitureSize = this.state.settings.defaultFurnitureSize || 100;
            }
        } catch (e) {
            console.warn("Nem sikerült betölteni a helyi beállításokat:", e);
        }
        this.applyTheme();
    },

    saveSettings(newSettings) {
        Object.assign(this.state.settings, newSettings);
        GRID_SIZE = this.state.settings.gridSize;
        localStorage.setItem('floorplanner_settings', JSON.stringify(this.state.settings));
        this.applyTheme();
        this.notify('all');
    }
};

// Globális változók összekötése az AppStore mezőivel
const stateMappings = {
    userName: ['auth', 'userName'],
    currentPlanId: ['project', 'currentPlanId'],
    currentPlanOwnerUid: ['project', 'currentPlanOwnerUid'],
    currentPlanName: ['project', 'currentPlanName'],
    currentFloor: ['project', 'currentFloor'],
    floorPlans: ['project', 'floorPlans'],
    bgImage: ['project', 'bgImage'],
    bgOpacity: ['project', 'bgOpacity'],
    viewMode: ['editor', 'viewMode'],
    cameraMode: ['editor', 'cameraMode'],
    splitRatio: ['editor', 'splitRatio'],
    showAllFloors3D: ['editor', 'showAllFloors3D'],
    nodes: ['editor', 'nodes'],
    walls: ['editor', 'walls'],
    windows: ['editor', 'windows'],
    doors: ['editor', 'doors'],
    furnitures: ['editor', 'furnitures'],
    historyStack: ['editor', 'historyStack'],
    currentTool: ['editor', 'currentTool'],
    activeFurnitureCategory: ['editor', 'activeFurnitureCategory'],
    wallThickness: ['editor', 'wallThickness'],
    wallHeight: ['editor', 'wallHeight'],
    furnitureSize: ['editor', 'furnitureSize'],
    selectedFurnitureType: ['editor', 'selectedFurnitureType'],
    currentFurnitureAngle: ['editor', 'currentFurnitureAngle'],
    isNinetyDegreeMode: ['editor', 'isNinetyDegreeMode'],
    isShowingPlans: ['editor', 'isShowingPlans'],
    showLowerFloorGhost: ['editor', 'showLowerFloorGhost'],
    showDimensions: ['editor', 'showDimensions'],
    isFloorEditMode: ['editor', 'isFloorEditMode'],
    floorEditSubTool: ['editor', 'floorEditSubTool'],
    zoomFactor: ['viewport', 'zoomFactor'],
    cameraOffset: ['viewport', 'cameraOffset'],
    isPanning: ['viewport', 'isPanning'],
    lastPanPos: ['viewport', 'lastPanPos'],
    isDrawing: ['interaction', 'isDrawing'],
    currentStartNode: ['interaction', 'currentStartNode'],
    mousePosition: ['interaction', 'mousePosition'],
    selectedElement: ['interaction', 'selectedElement'],
    selectedWallIndices: ['interaction', 'selectedWallIndices'],
    activeWallEditSide: ['interaction', 'activeWallEditSide'],
    boxSelectStart: ['interaction', 'boxSelectStart'],
    boxSelectCurrent: ['interaction', 'boxSelectCurrent'],
    zoneDragStart: ['interaction', 'zoneDragStart'],
    zoneDragCurrent: ['interaction', 'zoneDragCurrent'],
    zoneDragValid: ['interaction', 'zoneDragValid'],
    zoneDragReason: ['interaction', 'zoneDragReason'],
    draggedWallIndex: ['interaction', 'draggedWallIndex'],
    hoveredWallIndex: ['interaction', 'hoveredWallIndex'],
    maybeDraggingWallIndex: ['interaction', 'maybeDraggingWallIndex'],
    hoveredWallHandle: ['interaction', 'hoveredWallHandle'],
    draggedWallEndpoint: ['interaction', 'draggedWallEndpoint'],
    mouseDownPos: ['interaction', 'mouseDownPos'],
    lastMousePos: ['interaction', 'lastMousePos'],
    hoveredFurnitureIndex: ['interaction', 'hoveredFurnitureIndex'],
    draggedFurnitureIndex: ['interaction', 'draggedFurnitureIndex'],
    hoveredDoorIndex: ['interaction', 'hoveredDoorIndex'],
    draggedDoorIndex: ['interaction', 'draggedDoorIndex'],
    hoveredWindowIndex: ['interaction', 'hoveredWindowIndex'],
    draggedWindowIndex: ['interaction', 'draggedWindowIndex']
};

Object.keys(stateMappings).forEach(globalVarName => {
    const [slice, key] = stateMappings[globalVarName];
    Object.defineProperty(window, globalVarName, {
        get() { return AppStore.state[slice][key]; },
        set(val) { AppStore.state[slice][key] = val; },
        configurable: true
    });
});

window.AppStore = AppStore;
AppStore.loadSettings();
