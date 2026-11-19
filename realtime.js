// ============================================================================
// 10. HÉT: VALÓS IDEJŰ SZERVERKAPCSOLAT ÉS LINK ALAPÚ KÖZÖS SZERKESZTŐI LOBBIK
// ============================================================================

const RealtimeManager = {
    HEARTBEAT_INTERVAL_MS: 15000,
    STALE_PARTICIPANT_MS: 45000,
    AVATAR_COLORS: [
        '#e67e22', '#3498db', '#9b59b6', '#e74c3c',
        '#16a085', '#f39c12', '#2980b9', '#d35400'
    ],

    _unsubLobby: null,
    _unsubParticipants: null,
    _heartbeatTimer: null,
    _staleCheckTimer: null,
    _rawParticipants: [],
    _isInitialized: false,
    _toastTimer: null,

    // ------------------------------------------------------------------------
    // 1. INICIALIZÁLÁS ÉS MEGHÍVÓ LINK FELDOLGOZÁSA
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

    getLobbyDocRef(lobbyId = null) {
        const id = lobbyId || this.getState().lobbyId;
        if (!id || typeof db === 'undefined') return null;
        return db.collection('lobbies').doc(id);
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

    parseLobbyCode(rawInput) {
        if (!rawInput || typeof rawInput !== 'string') return null;
        const trimmed = rawInput.trim();
        if (!trimmed) return null;

        // Teljes URL vagy query/hash paraméter (?lobby=XXXX vagy #lobby=XXXX)
        const paramMatch = trimmed.match(/[?&#]lobby=([A-Za-z0-9_-]{4,32})/i);
        if (paramMatch && paramMatch[1]) {
            return paramMatch[1].toUpperCase();
        }

        // Ha URL-t adott meg és az URL parser ki tudja nyerni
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
        } catch (e) { /* nem teljes URL, megyünk tovább */ }

        // Nyers lobbi kód (pl. "AB12-CD34" vagy "ab12cd34")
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
        } catch (e) {
            // Bizonyos lokális környezetekben a history.replaceState tiltott lehet
        }
    },

    checkUrlForLobbyInvite() {
        let code = null;
        try {
            const params = new URLSearchParams(window.location.search);
            const fromQuery = params.get('lobby');
            if (fromQuery) {
                code = this.parseLobbyCode(fromQuery);
            }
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
    // 2. AKTÍV TERV PILLANATKÉPÉNEK ÖSSZEÁLLÍTÁSA ÉS BETÖLTÉSE
    // ------------------------------------------------------------------------
    captureCurrentPlanSnapshot() {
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
        // Firestore nem engedélyezi az undefined értékeket, és a historyStack felesleges a lobbikban
        const sanitizedFloors = clonedFloors.map(f => ({
            nodes: (f && f.nodes) ? f.nodes : [],
            walls: (f && f.walls) ? f.walls : [],
            windows: (f && f.windows) ? f.windows : [],
            doors: (f && f.doors) ? f.doors : [],
            furnitures: (f && f.furnitures) ? f.furnitures : [],
            historyStack: []
        }));

        return JSON.parse(JSON.stringify({
            floorPlans: sanitizedFloors,
            currentFloor: activeIdx,
            wallHeight: wallHeight || 135
        }));
    },

    applyLobbySnapshotToEditor(snapshot, planName) {
        AppStore.resetEditorSession();
        currentPlanId = null;
        currentPlanName = planName || 'Közös alaprajz';

        const incomingFloors = (snapshot && Array.isArray(snapshot.floorPlans) && snapshot.floorPlans.length > 0)
            ? JSON.parse(JSON.stringify(snapshot.floorPlans))
            : [{ nodes: [], walls: [], windows: [], doors: [], furnitures: [], historyStack: [] }];

        incomingFloors.forEach(f => {
            if (!Array.isArray(f.nodes)) f.nodes = [];
            if (!Array.isArray(f.walls)) f.walls = [];
            if (!Array.isArray(f.windows)) f.windows = [];
            if (!Array.isArray(f.doors)) f.doors = [];
            if (!Array.isArray(f.furnitures)) f.furnitures = [];
            f.historyStack = [];
        });

        floorPlans = incomingFloors;
        currentFloor = Math.max(0, Math.min(incomingFloors.length - 1, snapshot && snapshot.currentFloor ? snapshot.currentFloor : 0));
        wallHeight = (snapshot && snapshot.wallHeight) ? snapshot.wallHeight : 135;

        const active = floorPlans[currentFloor];
        nodes.push(...active.nodes);
        walls.push(...active.walls);
        windows.push(...active.windows);
        doors.push(...active.doors);
        furnitures.push(...active.furnitures);

        if (typeof syncWallHeightUI === 'function') syncWallHeightUI();
        if (typeof switchScreen === 'function') switchScreen('editor');
        if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        else if (typeof draw === 'function') draw();
        if (typeof updateDataBar === 'function') updateDataBar();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged(true);
    },

    // ------------------------------------------------------------------------
    // 3. LOBBI LÉTREHOZÁSA, CSATLAKOZÁS ÉS KILÉPÉS (FIRESTORE REAL-TIME)
    // ------------------------------------------------------------------------
    async createLobby() {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!user) {
            this.setCollabState({ lastError: 'A közös lobbi létrehozásához bejelentkezés szükséges.' });
            return null;
        }
        if (typeof db === 'undefined') {
            this.setCollabState({ lastError: 'A valós idejű szerverkapcsolat nem elérhető.' });
            return null;
        }

        // Ha már volt aktív lobbi, előbb bontjuk
        if (this.isInLobby()) {
            await this.leaveLobby({ silent: true });
        }

        // Ha Dashboardról indítaná, lépjünk be a szerkesztőbe
        if (AppStore.state.navigation.activeScreen !== 'editor') {
            if (typeof switchScreen === 'function') switchScreen('editor');
        }

        const lobbyId = this.generateLobbyCode();
        const displayName = (AppStore.state.auth.userName || user.displayName || user.email || 'Felhasználó').trim();
        const planTitle = currentPlanName || 'Közös alaprajz';
        const inviteUrl = this.buildInviteUrl(lobbyId);
        const snapshot = this.captureCurrentPlanSnapshot();

        this.setCollabState({
            connectionStatus: 'connecting',
            lastError: null
        });

        try {
            const t0 = performance.now();
            const lobbyRef = db.collection('lobbies').doc(lobbyId);

            await lobbyRef.set({
                lobbyId,
                planId: currentPlanId || null,
                planName: planTitle,
                hostUid: user.uid,
                hostName: displayName,
                status: 'active',
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                initialSnapshot: snapshot
            });

            await this.registerParticipant(lobbyId, user, displayName, true);
            const latency = Math.max(1, Math.round(performance.now() - t0));

            this.setCollabState({
                connectionStatus: 'connected',
                lobbyId,
                isHost: true,
                hostUid: user.uid,
                hostName: displayName,
                lobbyPlanName: planTitle,
                inviteUrl,
                serverLatencyMs: latency,
                lastError: null
            });

            this.syncUrlLobbyParam(lobbyId);
            this.subscribeToLobby(lobbyId);
            this.startHeartbeat();
            this.showToast(`🌐 Közös lobbi létrehozva (${lobbyId}) – a meghívó link másolható!`);
            return lobbyId;
        } catch (err) {
            console.error('Hiba a lobbi létrehozásakor:', err);
            this.setCollabState({
                connectionStatus: 'error',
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

        // Ha már pont ebben a lobbiban vagyunk
        if (this.getState().lobbyId === lobbyId && this.getState().connectionStatus === 'connected') {
            this.showToast(`ℹ️ Már csatlakozva vagy ehhez a lobbihoz (${lobbyId}).`);
            return true;
        }

        if (this.isInLobby()) {
            await this.leaveLobby({ silent: true });
        }

        this.setCollabState({
            connectionStatus: 'connecting',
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
                    lastError: `A(z) „${lobbyId}” lobbit a létrehozó már lezárta.`
                });
                if (options.fromInviteLink) this.openLobbyModal();
                return false;
            }

            const displayName = (AppStore.state.auth.userName || user.displayName || user.email || 'Felhasználó').trim();
            const isHost = (data.hostUid === user.uid);

            await this.registerParticipant(lobbyId, user, displayName, isHost);
            const latency = Math.max(1, Math.round(performance.now() - t0));

            this.applyLobbySnapshotToEditor(data.initialSnapshot, data.planName);

            const inviteUrl = this.buildInviteUrl(lobbyId);
            this.setCollabState({
                connectionStatus: 'connected',
                lobbyId,
                isHost,
                hostUid: data.hostUid || null,
                hostName: data.hostName || 'Ismeretlen',
                lobbyPlanName: data.planName || 'Közös alaprajz',
                inviteUrl,
                serverLatencyMs: latency,
                lastError: null
            });

            this.syncUrlLobbyParam(lobbyId);
            this.subscribeToLobby(lobbyId);
            this.startHeartbeat();
            this.closeLobbyModal();
            this.showToast(`🟢 Sikeres csatlakozás a lobbihoz: ${data.planName || lobbyId} (${lobbyId})`);
            return true;
        } catch (err) {
            console.error('Hiba a lobbihoz való csatlakozáskor:', err);
            this.setCollabState({
                connectionStatus: 'error',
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
            name: displayName,
            email: user.email || '',
            color: this.getParticipantColor(user.uid),
            isHost: !!isHost,
            isOnline: true,
            joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
            lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
            lastSeenClientMs: Date.now()
        }, { merge: true });
    },

    // ------------------------------------------------------------------------
    // 4. VALÓS IDEJŰ ONSNAPSHOT CSATORNÁK ÉS HEARTBEAT FELÜGYELET
    // ------------------------------------------------------------------------
    subscribeToLobby(lobbyId) {
        this.unsubscribeListeners();
        const lobbyRef = db.collection('lobbies').doc(lobbyId);

        // 1. Lobbi dokumentum valós idejű figyelése (kapcsolatállapot + lobbi lezárás)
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

        // 2. Résztvevők valós idejű listájának figyelése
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

        // 3. Időszakos ellenőrzés a váratlanul bezárt kliensek kiszűrésére
        if (this._staleCheckTimer) clearInterval(this._staleCheckTimer);
        this._staleCheckTimer = setInterval(() => this.recomputeActiveParticipants(), 10000);
    },

    recomputeActiveParticipants() {
        const now = Date.now();
        const myUid = (typeof auth !== 'undefined' && auth.currentUser) ? auth.currentUser.uid : null;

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
                    email: p.email || '',
                    initials: this.getInitials(p.name || p.email || 'U'),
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
            const displayName = (AppStore.state.auth.userName || user.displayName || user.email || 'Felhasználó').trim();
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
        if (this._unsubLobby) {
            this._unsubLobby();
            this._unsubLobby = null;
        }
        if (this._unsubParticipants) {
            this._unsubParticipants();
            this._unsubParticipants = null;
        }
    },

    handleLobbyClosedRemotely(reasonText) {
        const wasHost = this.getState().isHost;
        this.unsubscribeListeners();
        this.stopHeartbeat();
        this._rawParticipants = [];
        this.syncUrlLobbyParam(null);

        this.setCollabState({
            connectionStatus: 'disconnected',
            lobbyId: null,
            isHost: false,
            hostUid: null,
            hostName: null,
            lobbyPlanName: null,
            inviteUrl: '',
            participants: [],
            serverLatencyMs: null,
            lastError: wasHost ? null : reasonText
        });

        if (!wasHost) {
            this.showToast(`ℹ️ ${reasonText} A terv helyben nyitva maradt.`);
        }
    },

    async leaveLobby(options = {}) {
        const { closeForAll = false, silent = false } = options;
        const c = this.getState();
        const lobbyId = c.lobbyId;
        const wasHost = c.isHost;
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;

        this.unsubscribeListeners();
        this.stopHeartbeat();
        this._rawParticipants = [];

        if (lobbyId && user && typeof db !== 'undefined') {
            const lobbyRef = db.collection('lobbies').doc(lobbyId);
            try {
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
                }
            } catch (err) {
                console.warn('Lobbi elhagyás szinkron hiba:', err);
            }
        }

        this.syncUrlLobbyParam(null);
        this.setCollabState({
            connectionStatus: 'disconnected',
            lobbyId: null,
            isHost: false,
            hostUid: null,
            hostName: null,
            lobbyPlanName: null,
            inviteUrl: '',
            participants: [],
            serverLatencyMs: null,
            lastError: null
        });

        if (!silent) {
            this.showToast(closeForAll ? '🛑 A közös lobbit lezártad.' : '🚪 Kiléptél a közös lobbiból.');
        }
    },

    // ------------------------------------------------------------------------
    // 5. HÁLÓZATI ESEMÉNYEK, VÁGÓLAP ÉS UI KEZELÉS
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

        window.addEventListener('beforeunload', () => {
            const c = this.getState();
            const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
            if (c.lobbyId && user && typeof db !== 'undefined') {
                // Best-effort offline jelzés böngésző bezárásakor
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

        if (lobbyBtn) lobbyBtn.addEventListener('click', () => this.openLobbyModal());
        if (lobbyAvatarsBar) lobbyAvatarsBar.addEventListener('click', () => this.openLobbyModal());
        if (dashJoinLobbyBtn) dashJoinLobbyBtn.addEventListener('click', () => this.openLobbyModal());
        if (closeLobbyModalBtn) closeLobbyModalBtn.addEventListener('click', () => this.closeLobbyModal());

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
            } catch (e) { /* fallback lentebb */ }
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
            btn.innerText = copied ? '✓ Másolva!' : 'Jelöld ki és másold';
            setTimeout(() => { btn.innerText = orig; }, 1800);
        }
        if (copied) {
            this.showToast('📋 Meghívó link vágólapra másolva!');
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
            return 'Nincs írási/olvasási jogosultság a „lobbies” Firestore kollekcióhoz. Engedélyezd a Firestore szabályokban a hitelesített felhasználók számára!';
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
                loginBanner.innerHTML = `🔗 Meghívó link észlelve (<strong>${this.escapeHtml(c.pendingJoinLobbyId)}</strong>)<br><small>Jelentkezz be a közös szerkesztői lobbihoz való csatlakozáshoz!</small>`;
            } else {
                loginBanner.style.display = 'none';
            }
        }

        // 2. Szerkesztő felső sáv: Lobbi gomb és csatlakozott avatarok
        const lobbyBtn = document.getElementById('lobbyBtn');
        if (lobbyBtn) {
            if (inLobby) {
                const count = Math.max(1, c.participants.length);
                const dot = c.connectionStatus === 'connected' ? '🟢' : (c.connectionStatus === 'reconnecting' ? '🟡' : '🔴');
                lobbyBtn.innerText = `${dot} Lobbi (${count})`;
                lobbyBtn.classList.add('connected');
                lobbyBtn.title = `Aktív lobbi: ${c.lobbyId} • Kattints a meghívó linkhez`;
            } else {
                lobbyBtn.innerText = '🌐 Közös Lobbi';
                lobbyBtn.classList.remove('connected');
                lobbyBtn.title = 'Közös szerkesztői lobbi létrehozása vagy csatlakozás linkkel';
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

        // 3. Lobbi Modális ablak tartalma
        const connBadge = document.getElementById('lobbyConnStatusBadge');
        if (connBadge) {
            connBadge.className = `lobby-conn-badge status-${c.connectionStatus}`;
            const statusLabels = {
                disconnected: '⚪ Nincs aktív valós idejű kapcsolat',
                connecting: '🟡 Csatlakozás a valós idejű szerverhez...',
                connected: `🟢 Valós idejű szerverkapcsolat aktív${c.serverLatencyMs ? ' (' + c.serverLatencyMs + ' ms)' : ''}`,
                reconnecting: '🟠 Újracsatlakozás a szerverhez...',
                error: '🔴 Szerverkapcsolati hiba'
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
            // A szerkesztőből nyitva az aktuális tervből indítható lobbi; Dashboardról inkább csatlakozás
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

            if (codeEl) codeEl.innerText = c.lobbyId;
            if (roleEl) roleEl.innerText = c.isHost ? '👑 Host' : '👤 Résztvevő';
            if (planEl) planEl.innerText = c.lobbyPlanName || currentPlanName || 'Közös alaprajz';
            if (inviteInput) inviteInput.value = c.inviteUrl || '';
            if (partCountEl) partCountEl.innerText = c.participants.length;
            if (closeAllBtn) closeAllBtn.style.display = c.isHost ? 'inline-block' : 'none';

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
                            <span class="lobby-online-dot" title="Online">● Online</span>
                        </div>`;
                    }).join('');
                }
            }
        }
    }
};

window.RealtimeManager = RealtimeManager;
RealtimeManager.init();
