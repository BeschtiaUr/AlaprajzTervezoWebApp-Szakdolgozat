// Tranzakciós szinkronizációs sor és szerkesztői szinkron hívások
Object.assign(RealtimeManager, {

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

                // Szerveroldali zár-ellenőrzés írás előtt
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
                const rollbackSnap = this._preDragSnapshot || this._serverFloors[floorIdx];
                if (rollbackSnap && floorIdx === currentFloor) {
                    this.applyFloorToLiveGlobals(this.normalizeFloorData(rollbackSnap), false);
                    if (typeof draw === 'function') draw();
                    if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
                }
            } else if (res.staleTarget && res.serverData && floorIdx === currentFloor) {
                // Csak akkor írjuk felül a helyi vásznat, ha a szerver valóban újabb revíziót tartalmaz
                const knownRev = (this.getState().floorRevisions || {})[floorIdx] || 0;
                if (res.revision && res.revision > knownRev) {
                    this._serverFloors[floorIdx] = res.serverData;
                    this.applyFloorToLiveGlobals(res.serverData, false);
                    if (typeof draw === 'function') draw();
                    if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
                }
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

    // Szinkronizációs segédfüggvények a szerkesztői eseménykezelőkhöz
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
        // Csak akkor töltjük be a szerver verzióját szintváltáskor, ha a helyi szint még üres
        const localEmpty = nodes.length === 0 && walls.length === 0 && furnitures.length === 0;
        if (localEmpty && this._serverFloors[targetFloorIdx]) {
            this.applyFloorToLiveGlobals(this.normalizeFloorData(this._serverFloors[targetFloorIdx]), false);
        }
    }
});
