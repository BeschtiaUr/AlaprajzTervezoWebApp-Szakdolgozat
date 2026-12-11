// Távoli kurzorok és bejövő szintadatok szinkronizálása
Object.assign(RealtimeManager, {
    // Munkatársak élő kurzorai a 2D vásznon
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

    // Bejövő távoli módosítások biztonságos alkalmazása
    applyFloorToLiveGlobals(normalizedFloor, preserveMyActiveInteraction = true) {
        this.ensureLiveFloorIds();

        // Aktuális helyi kijelölés / húzás / rajzolás stabil azonosítóinak kimentése
        let selectedId = null;
        let selectedType = null;
        if (selectedElement && selectedElement.type && selectedElement.type !== 'group' && selectedElement.index !== null) {
            selectedType = selectedElement.type;
            const meta = this.getElementLockMeta(selectedElement.type, selectedElement.index);
            if (meta) selectedId = meta.elementId;
        }
        const selectedWallIds = Array.isArray(selectedWallIndices)
            ? selectedWallIndices.map(i => (walls[i] && walls[i].id) || null).filter(Boolean)
            : [];
        const selectedFurnIds = Array.isArray(selectedFurnitureIndices)
            ? selectedFurnitureIndices.map(i => (furnitures[i] && furnitures[i].id) || null).filter(Boolean)
            : [];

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

        // Szerver frissítések összefésülése az aktívan húzott saját elemmel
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
        if (typeof updateLowerFloorGhostUI === 'function') updateLowerFloorGhostUI();

        // Helyi indexek újrakötése a stabil azonosítók alapján
        const reboundWalls = selectedWallIds.map(id => walls.findIndex(w => w.id === id)).filter(i => i !== -1);
        const reboundFurns = selectedFurnIds.map(id => furnitures.findIndex(f => f.id === id)).filter(i => i !== -1);
        selectedWallIndices = reboundWalls;
        selectedFurnitureIndices = reboundFurns;

        if (reboundWalls.length > 0 && reboundFurns.length > 0) {
            selectedElement = { type: 'group', index: 0 };
        } else if (selectedType && selectedId) {
            let newIdx = -1;
            if (selectedType === 'wall') newIdx = walls.findIndex(w => w.id === selectedId);
            else if (selectedType === 'window') newIdx = windows.findIndex(w => w.id === selectedId);
            else if (selectedType === 'door') newIdx = doors.findIndex(d => d.id === selectedId);
            else if (selectedType === 'furniture') newIdx = furnitures.findIndex(f => f.id === selectedId);

            if (newIdx !== -1) {
                selectedElement = { type: selectedType, index: newIdx };
            } else if (reboundWalls.length > 0) {
                selectedElement = { type: 'wall', index: reboundWalls[reboundWalls.length - 1] };
            } else if (reboundFurns.length > 0) {
                selectedElement = { type: 'furniture', index: reboundFurns[reboundFurns.length - 1] };
            } else {
                selectedElement = { type: null, index: null };
            }
        } else if (selectedElement && selectedElement.type === 'group') {
            if (reboundWalls.length > 0) selectedElement = { type: 'wall', index: reboundWalls[reboundWalls.length - 1] };
            else if (reboundFurns.length > 0) selectedElement = { type: 'furniture', index: reboundFurns[reboundFurns.length - 1] };
            else selectedElement = { type: null, index: null };
        }

        if (groupDragState) {
            groupDragState = null;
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

        // Régi vagy azonos revíziójú szerver-pillanatkép soha ne írja felül az aktív szerkesztést
        if (incomingRev <= currentRev) return;

        // Saját műveletünk visszhangjára nem kell felülírni a folyamatban lévő helyi rajzot
        if (isSelfEcho) return;

        while (floorPlans.length <= floorIdx) {
            floorPlans.push(this.normalizeFloorData({}));
        }

        if (floorIdx !== currentFloor) {
            const prevHist = (floorPlans[floorIdx] && floorPlans[floorIdx].historyStack) ? floorPlans[floorIdx].historyStack : [];
            floorPlans[floorIdx] = { ...JSON.parse(JSON.stringify(normalized)), historyStack: prevHist };
            if (window.AppStore) {
                AppStore.state.project.isCloudSynced = false;
                AppStore.saveToLocalCache();
            }
            if (typeof showAllFloors3D !== 'undefined' && showAllFloors3D && floorIdx < currentFloor) {
                if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged();
            }
            return;
        }

        // Aktuális szint azonnali frissítése 2D-ben és 3D / Osztott nézetben egyaránt
        this.applyFloorToLiveGlobals(normalized, true);
        if (window.AppStore) {
            AppStore.state.project.isCloudSynced = false;
            AppStore.saveToLocalCache();
        }
        if (typeof draw === 'function') draw();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged();

        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag) && typeof updatePropertyPanelUI === 'function') {
            updatePropertyPanelUI();
        }
        if (typeof updateDataBar === 'function') updateDataBar();
    }
});
