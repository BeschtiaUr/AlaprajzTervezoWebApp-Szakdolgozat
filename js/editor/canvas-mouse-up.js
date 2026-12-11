// 2D vászon egér elengedés, megszakítás és görgős zoom / forgatás

// Egér elengedése
window.addEventListener('mouseup', (e) => {
    if (isPanning) {
        isPanning = false;
        return;
    }

    if (boxSelectStart && boxSelectCurrent) {
        const x0 = Math.min(boxSelectStart.x, boxSelectCurrent.x);
        const y0 = Math.min(boxSelectStart.y, boxSelectCurrent.y);
        const x1 = Math.max(boxSelectStart.x, boxSelectCurrent.x);
        const y1 = Math.max(boxSelectStart.y, boxSelectCurrent.y);
        boxSelectStart = null;
        boxSelectCurrent = null;

        if ((x1 - x0) > 6 || (y1 - y0) > 6) {
            const inFloorView = !!(typeof isFloorEditMode !== 'undefined' && isFloorEditMode);
            const matchedWalls = [];
            if (!inFloorView) {
                walls.forEach((w, idx) => {
                    const n1 = nodes[w.startNode];
                    const n2 = nodes[w.endNode];
                    if (n1 && n2 && segmentIntersectsRect(n1.x, n1.y, n2.x, n2.y, x0, y0, x1, y1)) {
                        matchedWalls.push(idx);
                    }
                });
            }

            const matchedFurns = [];
            furnitures.forEach((f, idx) => {
                if (!f) return;
                const meta = (typeof FURNITURE_CATALOG !== 'undefined' && FURNITURE_CATALOG[f.type]) || {};
                const isFloorMod = !!(meta.isFloorSlab || meta.isFloorCutout);
                const isFloorEditable = isFloorMod || f.type === 'floor_zone';
                if (inFloorView && !isFloorEditable) return;
                const requireFull = !inFloorView && !!meta.isGroundZone;
                if (typeof furnitureIntersectsRect === 'function' && furnitureIntersectsRect(f, x0, y0, x1, y1, requireFull)) {
                    matchedFurns.push(idx);
                }
            });

            const append = !!(e && (e.shiftKey || e.ctrlKey || e.metaKey));
            if (typeof selectGroupElements === 'function') {
                selectGroupElements(matchedWalls, matchedFurns, append);
            } else {
                selectMultipleWalls(matchedWalls, append);
            }
        } else {
            draw();
        }
        return;
    }

    // Csoportos mozgatás lezárása
    if (groupDragState) {
        const finishedGroup = groupDragState;
        groupDragState = null;
        canvas.style.cursor = '';

        if (!finishedGroup.didMove) {
            draw();
            return;
        }

        // Áthelyezett padló-/talajzónák fal-ellenőrzése a már elmozdított falakhoz képest
        if (typeof validateGroundZonePlacement === 'function' && typeof isGroundZoneType === 'function') {
            let revertedCount = 0;
            finishedGroup.furnOrigins.forEach(o => {
                const f = furnitures[o.idx];
                if (!f || !isGroundZoneType(f.type)) return;
                const dims = getFurnitureDimensions(f);
                const scope = getGroundZoneScope(f);
                const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: dims.w, h: dims.h, angle: f.angle || 0 }, scope, nodes, walls);
                if (!res.valid) {
                    f.x = o.x;
                    f.y = o.y;
                    revertedCount++;
                }
            });
            if (revertedCount > 0) {
                showEditorToast('A padló- vagy talajzóna csak érvényes területre mozgatható.');
            }
        }

        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            RealtimeManager.syncReplaceCurrentFloor();
        }
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
        updatePropertyPanelUI();
        if (typeof updateDataBar === 'function') updateDataBar();
        draw();
        return;
    }

    // Padló- / kültéri talajzóna széthúzásának lezárása és elhelyezése
    if (zoneDragStart && zoneDragCurrent) {
        const x0 = Math.min(zoneDragStart.x, zoneDragCurrent.x);
        const y0 = Math.min(zoneDragStart.y, zoneDragCurrent.y);
        const x1 = Math.max(zoneDragStart.x, zoneDragCurrent.x);
        const y1 = Math.max(zoneDragStart.y, zoneDragCurrent.y);
        const w = x1 - x0;
        const h = y1 - y0;
        const placingType = selectedFurnitureType;
        zoneDragStart = null;
        zoneDragCurrent = null;
        zoneDragValid = true;
        zoneDragReason = '';

        if (!placingType || w < 12 || h < 12) {
            showEditorToast('Tartsd lenyomva és húzd szét az egeret a lefedni kívánt terület kijelöléséhez!');
            draw();
            return;
        }

        const rect = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, angle: 0 };
        const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(placingType) : 'indoor';
        if (typeof validateGroundZonePlacement === 'function') {
            const res = validateGroundZonePlacement(rect, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason || 'A terület itt nem helyezhető el!');
                draw();
                return;
            }
        }

        saveStateToHistory();
        const placingMeta = FURNITURE_CATALOG[placingType] || {};
        const furnId = window.RealtimeManager ? RealtimeManager.generateElementId('f') : undefined;
        furnitures.push({
            ...(furnId ? { id: furnId } : {}),
            type: placingType,
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h,
            angle: 0,
            size: 100,
            pattern: placingMeta.defaultPattern || (scope === 'indoor' ? 'parquet' : 'grass')
        });
        selectElementOnCanvas('furniture', furnitures.length - 1);
        if (window.RealtimeManager) RealtimeManager.syncAddFurniture(furnitures.length - 1);
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
        draw();
        updateDataBar();
        return;
    }

    if (maybeDraggingWallIndex !== null) {
        const clickedWallIdx = maybeDraggingWallIndex;
        if (groupDragState) {
        groupDragState.nodeOrigins.forEach(o => {
            if (nodes[o.idx]) { nodes[o.idx].x = o.x; nodes[o.idx].y = o.y; }
        });
        groupDragState.furnOrigins.forEach(o => {
            if (furnitures[o.idx]) { furnitures[o.idx].x = o.x; furnitures[o.idx].y = o.y; }
        });
        if (groupDragState.didMove && Array.isArray(historyStack) && historyStack.length > 0) {
            historyStack.pop();
        }
        groupDragState = null;
    }
    maybeDraggingWallIndex = null;

        // Ha Fal rajzolása eszközben csak rákattintottunk (nem húztuk el) egy meglévő falra,
        // akkor pontosan a fal tengelyvonaláról indítunk új elágazó falat
        if (currentTool === 'walls' && walls[clickedWallIdx]) {
            const canBranch = !window.RealtimeManager || RealtimeManager.canMutateElement('wall', clickedWallIdx);
            if (canBranch) {
                const w = walls[clickedWallIdx];
                const n1 = nodes[w.startNode];
                const n2 = nodes[w.endNode];
                if (n1 && n2) {
                    const dx = n2.x - n1.x;
                    const dy = n2.y - n1.y;
                    const len_sq = dx * dx + dy * dy;
                    let t = len_sq > 0
                        ? ((mouseDownPos.x - n1.x) * dx + (mouseDownPos.y - n1.y) * dy) / len_sq
                        : 0.5;
                    t = Math.max(0, Math.min(1, t));
                    const startX = n1.x + t * dx;
                    const startY = n1.y + t * dy;

                    const snapped = findClosestNode(startX, startY);
                    if (snapped !== null) {
                        currentStartNode = snapped;
                    } else {
                        const nodeId = window.RealtimeManager ? RealtimeManager.generateElementId('n') : undefined;
                        nodes.push({ ...(nodeId ? { id: nodeId } : {}), x: startX, y: startY });
                        currentStartNode = nodes.length - 1;
                    }
                    isDrawing = true;
                }
            }
        } else {
            selectElementOnCanvas('wall', clickedWallIdx);
        }
    }

    const finishedWallIdx = draggedWallIndex;
    const finishedWallEndpoint = draggedWallEndpoint;
    const finishedFurnIdx = draggedFurnitureIndex;
    const finishedWinIdx = draggedWindowIndex;
    const finishedDoorIdx = draggedDoorIndex;

    // Áthelyezett padló-/talajzóna utólagos fal-ellenőrzése (érvénytelen pozíciónál visszaállítás)
    if (finishedFurnIdx !== null && furnitures[finishedFurnIdx] &&
        typeof isGroundZoneType === 'function' && isGroundZoneType(furnitures[finishedFurnIdx].type) &&
        typeof validateGroundZonePlacement === 'function') {
        const f = furnitures[finishedFurnIdx];
        const dims = getFurnitureDimensions(f);
        const scope = getGroundZoneScope(f);
        const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: dims.w, h: dims.h, angle: f.angle || 0 }, scope, nodes, walls);
        if (!res.valid && window._draggedFurnOrigin) {
            f.x = window._draggedFurnOrigin.x;
            f.y = window._draggedFurnOrigin.y;
            showEditorToast(res.reason);
            draw();
            notify3DSceneChanged(true);
        }
    }
    window._draggedFurnOrigin = null;

    const hadActiveDrag = (
        finishedWallIdx !== null ||
        finishedWallEndpoint !== null ||
        finishedFurnIdx !== null ||
        finishedWinIdx !== null ||
        finishedDoorIdx !== null
    );

    if (hadActiveDrag && window.RealtimeManager && RealtimeManager.isInLobby()) {
        if (finishedWallIdx !== null && walls[finishedWallIdx]) {
            RealtimeManager.syncWallDrag(finishedWallIdx, true);
        } else if (finishedWallEndpoint !== null && walls[finishedWallEndpoint.wallIndex]) {
            RealtimeManager.syncWallDrag(finishedWallEndpoint.wallIndex, true);
        } else if (finishedFurnIdx !== null && furnitures[finishedFurnIdx]) {
            RealtimeManager.syncUpdateFurniture(finishedFurnIdx, true);
        } else if (finishedWinIdx !== null && windows[finishedWinIdx]) {
            RealtimeManager.syncUpdateOpening('window', finishedWinIdx, true);
        } else if (finishedDoorIdx !== null && doors[finishedDoorIdx]) {
            RealtimeManager.syncUpdateOpening('door', finishedDoorIdx, true);
        }
        RealtimeManager.releaseMyLocks();
    }

    draggedWallIndex = null;
    draggedWallEndpoint = null;
    window._wallDragOrigin = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;
    if (!hoveredWallHandle) canvas.style.cursor = '';

    if (finishedWallEndpoint !== null) {
        updatePropertyPanelUI();
        if (typeof updateDataBar === 'function') updateDataBar();
    }

    if (hadActiveDrag) {
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
    }
    draw();
});

function cancelActiveGroupDrag() {
    if (!groupDragState) return false;
    groupDragState.nodeOrigins.forEach(o => {
        if (nodes[o.idx]) { nodes[o.idx].x = o.x; nodes[o.idx].y = o.y; }
    });
    groupDragState.furnOrigins.forEach(o => {
        if (furnitures[o.idx]) { furnitures[o.idx].x = o.x; furnitures[o.idx].y = o.y; }
    });
    if (groupDragState.didMove && Array.isArray(historyStack) && historyStack.length > 0) {
        historyStack.pop();
    }
    groupDragState = null;
    canvas.style.cursor = '';
    return true;
}

// Jobb klikk megszakítás
canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    isDrawing = false;
    currentStartNode = null;
    fenceDrawStart = null;
    cancelActiveGroupDrag();
    maybeDraggingWallIndex = null;
    draggedWallEndpoint = null;
    window._wallDragOrigin = null;
    canvas.style.cursor = '';
    cleanUpNodes();
    draw();
});

// Ablak fókuszvesztésénél ne ragadjon be aktív húzás vagy görgetés
window.addEventListener('blur', () => {
    isPanning = false;
    boxSelectStart = null;
    boxSelectCurrent = null;
    zoneDragStart = null;
    zoneDragCurrent = null;
    cancelActiveGroupDrag();
    draggedWallIndex = null;
    draggedWallEndpoint = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;
    maybeDraggingWallIndex = null;
    window._wallDragOrigin = null;
    window._draggedFurnOrigin = null;
    canvas.style.cursor = '';
});

// Görgővel zoom és forgatás
window.addEventListener('wheel', (e) => {
    if (e.target === canvas) {
        e.preventDefault();
    } else {
        return;
    }

    if (e.ctrlKey || e.metaKey) {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const worldX = (mouseX - cameraOffset.x) / zoomFactor;
        const worldY = (mouseY - cameraOffset.y) / zoomFactor;

        const zoomAmount = 1.1;
        if (e.deltaY < 0) zoomFactor *= zoomAmount;
        else zoomFactor /= zoomAmount;
        zoomFactor = Math.max(0.2, Math.min(zoomFactor, 5.0));

        cameraOffset.x = mouseX - (worldX * zoomFactor);
        cameraOffset.y = mouseY - (worldY * zoomFactor);

        draw();
        return;
    } else {
        const angleChange = (Math.PI / 12) * Math.sign(e.deltaY);
        let mutated3D = false;
        let syncedFurnIdx = null;
        if (draggedFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', draggedFurnitureIndex)) {
                furnitures[draggedFurnitureIndex].angle += angleChange;
                updatePropertyPanelUI();
                if (window.AppStore) AppStore.saveToLocalCache();
                mutated3D = true;
                syncedFurnIdx = draggedFurnitureIndex;
            }
        } else if (hoveredFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', hoveredFurnitureIndex)) {
                furnitures[hoveredFurnitureIndex].angle += angleChange;
                updatePropertyPanelUI();
                if (window.AppStore) AppStore.saveToLocalCache();
                mutated3D = true;
                syncedFurnIdx = hoveredFurnitureIndex;
            }
        } else if (selectedElement && selectedElement.type === 'furniture' && furnitures[selectedElement.index]) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
                furnitures[selectedElement.index].angle += angleChange;
                updatePropertyPanelUI();
                if (window.AppStore) AppStore.saveToLocalCache();
                mutated3D = true;
                syncedFurnIdx = selectedElement.index;
            }
        } else if (currentTool === 'furniture') {
            currentFurnitureAngle += angleChange;
        }
        draw();
        if (syncedFurnIdx !== null && window.RealtimeManager) {
            RealtimeManager.syncUpdateFurniture(syncedFurnIdx, false);
        }
        if (mutated3D) notify3DSceneChanged();
    }
}, { passive: false });
