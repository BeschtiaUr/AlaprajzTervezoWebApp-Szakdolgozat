// Közös lobbi létrehozása, csatlakozás és résztvevő regisztráció
Object.assign(RealtimeManager, {
    // Lobbi létrehozása, csatlakozás és kilépés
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

        // Közös szerkesztéshez alapértelmezett 2D Tervrajz nézetre váltunk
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

            // Szintenkénti szinkronizációs dokumentumok és zártáblák inicializálása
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

            // Ha felhős tervhez készült a lobbi, jegyezzük be rá az aktuális lobbi azonosítóját
            if (linkedPlanId) {
                if (window.AppStore && !AppStore.state.project.isCloudSynced &&
                    typeof currentPlanId !== 'undefined' && currentPlanId === linkedPlanId &&
                    typeof saveFloorplan === 'function') {
                    saveFloorplan({ silent: true }).then((ok) => {
                        if (!ok) {
                            db.collection('floorplans').doc(linkedPlanId).update({ activeLobbyId: lobbyId }).catch(() => {});
                        }
                    }).catch(() => {});
                } else {
                    db.collection('floorplans').doc(linkedPlanId).update({
                        activeLobbyId: lobbyId
                    }).catch(() => {});
                }
            }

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

            // Legfrissebb szintek betöltése a floors alkollekcióból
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

    // Ellenőrzi, hogy az activeLobbyId él-e és van-e benne más online szerkesztő
    async checkLobbyJoinableForPlan(lobbyId, planData) {
        if (!lobbyId || !planData || !planData.id || typeof db === 'undefined') {
            return { joinable: false, reason: 'missing' };
        }
        try {
            const lobbyRef = db.collection('lobbies').doc(lobbyId);
            const lobbyDoc = await lobbyRef.get();
            if (!lobbyDoc.exists) {
                return { joinable: false, reason: 'not_found' };
            }

            const lobbyData = lobbyDoc.data() || {};
            if (lobbyData.status !== 'active') {
                return { joinable: false, reason: 'closed', lobbyData };
            }
            if (lobbyData.planId && lobbyData.planId !== planData.id) {
                return { joinable: false, reason: 'plan_mismatch', lobbyData };
            }

            const partSnap = await lobbyRef.collection('participants').get();
            const now = Date.now();
            const myUid = this.getMyUid();
            let hasOtherOnline = false;

            if (partSnap && typeof partSnap.forEach === 'function') {
                partSnap.forEach(pDoc => {
                    const p = pDoc.data();
                    if (!p || p.isOnline === false) return;
                    const uid = p.uid || pDoc.id;
                    if (uid === myUid) return;
                    const lastMs = (p.lastSeen && typeof p.lastSeen.toMillis === 'function')
                        ? p.lastSeen.toMillis()
                        : (p.lastSeenClientMs || 0);
                    if (lastMs > 0 && (now - lastMs) < this.STALE_PARTICIPANT_MS) {
                        hasOtherOnline = true;
                    }
                });
            }

            if (!hasOtherOnline) {
                return { joinable: false, reason: 'empty', lobbyData };
            }
            return { joinable: true, reason: 'active', lobbyData };
        } catch (err) {
            return { joinable: false, reason: 'error', error: err };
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
    }
});
