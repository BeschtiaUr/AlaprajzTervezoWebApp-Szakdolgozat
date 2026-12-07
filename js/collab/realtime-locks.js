// Valós idejű zárkezelés és ütközés: védelem
Object.assign(RealtimeManager, {
    // Zárolás és ütközés: kezelés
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

            // Pontosan ugyanaz az elem zárolva van
            if (k === lockKey) return lock;

            // Fal csomópont-megosztási ütközés (szomszédos falak közös sarka)
            if (nodeIds && nodeIds.length > 0 && Array.isArray(lock.nodes) && lock.nodes.length > 0) {
                for (let j = 0; j < nodeIds.length; j++) {
                    if (lock.nodes.includes(nodeIds[j])) return lock;
                }
            }

            // Fal és nyílászáró közötti zárolási ütközés ellenőrzése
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

    // szerveroldali tranzakciós zárszerzés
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

        // Nem blokkoló szerveroldali tranzakció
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
            } else if (result && result.holder && result.holder.uid !== this.getMyUid()) {
                // Valódi ütközés: a szerver egy másik felhasználónak adta a zárat
                this.handleDragLockConflict(floorIdx, result.holder);
            } else {
                // Hálózati / átmeneti hiba esetén NE állítsuk vissza a vásznat korábbi mentésre
                this.stopLockRenewal();
                this.setCollabState({ myActiveLock: null });
                this._preDragSnapshot = null;
            }
        });

        return true;
    },

    handleDragLockConflict(floorIdx, holder) {
        this.stopLockRenewal();
        this.cancelPendingDragSync();

        // Aktív húzási állapotok azonnali, leállítása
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

        // Csak az aktuális húzás előtti állapotra állunk vissza
        const authoritative = this._preDragSnapshot || this._serverFloors[floorIdx];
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
    }
});
