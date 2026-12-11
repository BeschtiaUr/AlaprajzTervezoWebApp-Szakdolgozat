// Firestore lobbi feliratkozások, heartbeat és kilépés kezelése
Object.assign(RealtimeManager, {
    // Valós idejű onsnapshot csatornák (lobbi + résztvevők + szintek + zárak)
    subscribeToLobby(lobbyId) {
        this.unsubscribeListeners();
        const lobbyRef = db.collection('lobbies').doc(lobbyId);

        // Lobbi dokumentum figyelése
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

        // Résztvevők valós idejű figyelése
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

        // Csatlakozott munkatársak kurzorainak figyelése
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

        // Szintek valós idejű adatszinkronizációja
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

        // Elem-zárolások valós idejű figyelése (konfliktusvédelem + vizuális jelölés)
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
        const hasOtherOnline = (c.participants || []).some(p => p && !p.isMe && p.isOnline);
        const shouldCloseLobby = wasHost && (closeForAll || !hasOtherOnline);

        // Függőben lévő húzások elküldése még a leiratkozás előtt
        if (lobbyId && user && typeof db !== 'undefined') {
            try {
                await this.flushPendingDragSync();
                await this._commitChain.catch(() => {});
            } catch (e) {}
        }

        // Ha a lobbi felhős tervhez tartozik és van mentetlen változás, mentsük el kilépés előtt
        if (linkedPlanId && typeof currentPlanId !== 'undefined' && currentPlanId === linkedPlanId &&
            window.AppStore && !AppStore.state.project.isCloudSynced &&
            user && navigator.onLine && typeof saveFloorplan === 'function') {
            try {
                await saveFloorplan({ silent: true });
            } catch (e) {}
        }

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

                if (shouldCloseLobby) {
                    await lobbyRef.update({
                        status: 'closed',
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }

                // Ha üresen marad vagy lezárul a lobbi, töröljük a hivatkozást a tervről
                if (linkedPlanId && (shouldCloseLobby || !hasOtherOnline)) {
                    await db.collection('floorplans').doc(linkedPlanId).update({
                        activeLobbyId: null
                    }).catch(() => {});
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
    }
});
