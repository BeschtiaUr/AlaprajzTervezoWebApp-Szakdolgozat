// 2D vászon egér lenyomás eseménykezelő

// Egér lenyomása A vásznon
canvas.addEventListener('mousedown', (e) => {
    if (e.button === 1) {
        e.preventDefault();
        isPanning = true;
        lastPanPos = { x: e.clientX, y: e.clientY };
        return;
    }

    if (e.button !== 0) return;

    // Közös szerkesztés jelenleg kizárólag 2D módban engedélyezett
    if (window.RealtimeManager && !RealtimeManager.guardCollabEdit()) return;

    let clickPos = getMousePos(e);

    // Ha pult-rátétet (mosogató/főzőlap) teszünk le konyhapultra, bármilyen elemet szőnyegre/talajzónára,
    // vagy falat/nyílászárót rajzolunk padló-/talajzóna fölé, engedjük a lerakást/széthúzást az alatta lévő zóna megfogása helyett
    let allowPlaceOverHovered = false;
    if (hoveredFurnitureIndex !== null && furnitures[hoveredFurnitureIndex]) {
        const hoveredFurn = furnitures[hoveredFurnitureIndex];
        const hoveredMeta = FURNITURE_CATALOG[hoveredFurn.type] || {};
        if (hoveredMeta.isGroundZone && (currentTool === 'walls' || currentTool === 'windows' || currentTool === 'doors')) {
            allowPlaceOverHovered = true;
        } else if (currentTool === 'furniture' && selectedFurnitureType) {
            const placingMeta = FURNITURE_CATALOG[selectedFurnitureType] || {};
            if (placingMeta.countertopMount && hoveredFurn.type === 'kitchen_counter') {
                allowPlaceOverHovered = true;
            } else if (hoveredMeta.isFloorItem && !placingMeta.isFloorItem && !placingMeta.isGroundZone) {
                allowPlaceOverHovered = true;
            } else if (hoveredMeta.isGroundZone) {
                allowPlaceOverHovered = true;
            }
        }
    }

    if (hoveredFurnitureIndex !== null && !allowPlaceOverHovered) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('furniture', hoveredFurnitureIndex)) {
            selectElementOnCanvas('furniture', hoveredFurnitureIndex);
            return;
        }
        saveStateToHistory();
        draggedFurnitureIndex = hoveredFurnitureIndex;
        const df = furnitures[draggedFurnitureIndex];
        window._draggedFurnOrigin = df ? { x: df.x, y: df.y } : null;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        selectElementOnCanvas('furniture', hoveredFurnitureIndex);
        return;
    }
    if (hoveredWindowIndex !== null) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('window', hoveredWindowIndex)) {
            selectElementOnCanvas('window', hoveredWindowIndex);
            return;
        }
        saveStateToHistory();
        draggedWindowIndex = hoveredWindowIndex;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        selectElementOnCanvas('window', hoveredWindowIndex);
        return;
    }
    if (hoveredDoorIndex !== null) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('door', hoveredDoorIndex)) {
            selectElementOnCanvas('door', hoveredDoorIndex);
            return;
        }
        saveStateToHistory();
        draggedDoorIndex = hoveredDoorIndex;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        selectElementOnCanvas('door', hoveredDoorIndex);
        return;
    }

    if (currentTool === 'select') {
        if (hoveredWallIndex !== null) {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                selectElementOnCanvas('wall', hoveredWallIndex, { toggleMulti: true });
                return;
            }
            if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('wall', hoveredWallIndex)) {
                selectElementOnCanvas('wall', hoveredWallIndex);
                return;
            }
            saveStateToHistory();
            draggedWallIndex = hoveredWallIndex;
            lastMousePos = { x: clickPos.x, y: clickPos.y };
            selectElementOnCanvas('wall', hoveredWallIndex);
        } else {
            // Keretes kijelölés indítása (üres helyről húzva több falat jelöl ki egyszerre)
            if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
                clearElementSelection();
            }
            boxSelectStart = { x: clickPos.x, y: clickPos.y };
            boxSelectCurrent = { x: clickPos.x, y: clickPos.y };
        }
        return;
    }

    if (currentTool === 'furniture' && selectedFurnitureType) {
        const placingMeta = FURNITURE_CATALOG[selectedFurnitureType] || {};
        // Padló- és kültéri talajzónák: széthúzással (drag-to-draw) jelölhető ki a pontos terület
        if (placingMeta.isGroundZone) {
            const startPt = snapGroundZonePoint(clickPos);
            zoneDragStart = { x: startPt.x, y: startPt.y };
            zoneDragCurrent = { x: startPt.x, y: startPt.y };
            const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(selectedFurnitureType) : 'indoor';
            const rooms = (typeof getEnclosedWallPolygons === 'function') ? getEnclosedWallPolygons(nodes, walls) : [];
            if (scope === 'indoor' && rooms.length === 0) {
                zoneDragValid = false;
                zoneDragReason = 'Belső padló csak zárt falakon belülre helyezhető el!';
            } else {
                zoneDragValid = true;
                zoneDragReason = '';
            }
            draw();
            return;
        }

        saveStateToHistory();
        const dims = getFurnitureDimensions(selectedFurnitureType, furnitureSize);
        const furnId = window.RealtimeManager ? RealtimeManager.generateElementId('f') : undefined;
        let placeAngle = currentFurnitureAngle;
        // Ha pult-rátétet (csap / főzőlap) teszünk egy konyhapultra és nincs manuális forgatás, illeszkedjen a pult szögéhez
        if (placingMeta.countertopMount && placeAngle === 0 && hoveredFurnitureIndex !== null &&
            furnitures[hoveredFurnitureIndex] && furnitures[hoveredFurnitureIndex].type === 'kitchen_counter') {
            placeAngle = furnitures[hoveredFurnitureIndex].angle || 0;
        }
        const newFurn = {
            ...(furnId ? { id: furnId } : {}),
            type: selectedFurnitureType,
            x: clickPos.x,
            y: clickPos.y,
            w: dims.w,
            h: dims.h,
            angle: placeAngle,
            size: furnitureSize
        };
        if (typeof isStairType === 'function' && isStairType(selectedFurnitureType)) {
            newFurn.stairSegments = [{ length: dims.h, width: dims.w, turnAngleDeg: 0 }];
        }
        furnitures.push(newFurn);
        selectElementOnCanvas('furniture', furnitures.length - 1);
        if (window.RealtimeManager) RealtimeManager.syncAddFurniture(furnitures.length - 1);
        updateDataBar();
        return;
    }

    if (currentTool === 'windows' || currentTool === 'doors') {
        if (hoveredWallIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', hoveredWallIndex)) return;
            const w = walls[hoveredWallIndex];
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];

            let len_sq = Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2);
            let t = ((clickPos.x - n1.x) * (n2.x - n1.x) + (clickPos.y - n1.y) * (n2.y - n1.y)) / len_sq;
            t = Math.max(0.05, Math.min(0.95, t));

            saveStateToHistory();
            if (window.RealtimeManager) RealtimeManager.ensureLiveFloorIds();
            if (currentTool === 'windows') {
                const winId = window.RealtimeManager ? RealtimeManager.generateElementId('win') : undefined;
                windows.push({
                    ...(winId ? { id: winId } : {}),
                    wallIndex: hoveredWallIndex,
                    ...(w.id ? { wallId: w.id } : {}),
                    position: t,
                    length: 60
                });
                selectElementOnCanvas('window', windows.length - 1);
                if (window.RealtimeManager) RealtimeManager.syncAddOpening('window', windows.length - 1);
            } else {
                const doorId = window.RealtimeManager ? RealtimeManager.generateElementId('d') : undefined;
                doors.push({
                    ...(doorId ? { id: doorId } : {}),
                    wallIndex: hoveredWallIndex,
                    ...(w.id ? { wallId: w.id } : {}),
                    position: t,
                    length: 50,
                    doorRotation: 0
                });
                selectElementOnCanvas('door', doors.length - 1);
                if (window.RealtimeManager) RealtimeManager.syncAddOpening('door', doors.length - 1);
            }
        }
        return;
    }

    if (isNinetyDegreeMode && isDrawing && currentStartNode !== null) {
        const start = nodes[currentStartNode];
        clickPos = applyNinetyDegrees(start.x, start.y, clickPos.x, clickPos.y);
    }

    const snappedNodeIndex = findClosestNode(clickPos.x, clickPos.y);

    if (!isDrawing) {
        if (snappedNodeIndex !== null) {
            isDrawing = true;
            currentStartNode = snappedNodeIndex;
            return;
        }

        if (hoveredWallIndex !== null) {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                selectElementOnCanvas('wall', hoveredWallIndex, { toggleMulti: true });
                return;
            }
            selectElementOnCanvas('wall', hoveredWallIndex);
            maybeDraggingWallIndex = hoveredWallIndex;
            mouseDownPos = { x: clickPos.x, y: clickPos.y };
            return;
        }

        clearElementSelection();
        isDrawing = true;
        const ghostStart = (typeof findClosestLowerFloorNode === 'function') ? findClosestLowerFloorNode(clickPos.x, clickPos.y) : null;
        const nodeId = window.RealtimeManager ? RealtimeManager.generateElementId('n') : undefined;
        nodes.push({ ...(nodeId ? { id: nodeId } : {}), x: ghostStart ? ghostStart.x : clickPos.x, y: ghostStart ? ghostStart.y : clickPos.y });
        currentStartNode = nodes.length - 1;
    } else {
        let endNodeIndex;
        if (snappedNodeIndex !== null) {
            endNodeIndex = snappedNodeIndex;
        } else {
            let finalX = clickPos.x;
            let finalY = clickPos.y;
            if (hoveredWallIndex !== null) {
                const w = walls[hoveredWallIndex];
                const n1 = nodes[w.startNode];
                const n2 = nodes[w.endNode];
                let len_sq = Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2);
                let t = ((clickPos.x - n1.x) * (n2.x - n1.x) + (clickPos.y - n1.y) * (n2.y - n1.y)) / len_sq;
                t = Math.max(0, Math.min(1, t));
                finalX = n1.x + t * (n2.x - n1.x);
                finalY = n1.y + t * (n2.y - n1.y);
            } else if (typeof findClosestLowerFloorNode === 'function') {
                const ghostEnd = findClosestLowerFloorNode(clickPos.x, clickPos.y);
                if (ghostEnd) {
                    finalX = ghostEnd.x;
                    finalY = ghostEnd.y;
                }
            }
            const nodeId = window.RealtimeManager ? RealtimeManager.generateElementId('n') : undefined;
            nodes.push({ ...(nodeId ? { id: nodeId } : {}), x: finalX, y: finalY });
            endNodeIndex = nodes.length - 1;
        }
        if (currentStartNode === endNodeIndex) return;
        saveStateToHistory();
        if (window.RealtimeManager) RealtimeManager.ensureLiveFloorIds();
        const wallId = window.RealtimeManager ? RealtimeManager.generateElementId('w') : undefined;
        walls.push({
            ...(wallId ? { id: wallId } : {}),
            startNode: currentStartNode,
            endNode: endNodeIndex,
            ...(nodes[currentStartNode] && nodes[currentStartNode].id ? { startNodeId: nodes[currentStartNode].id } : {}),
            ...(nodes[endNodeIndex] && nodes[endNodeIndex].id ? { endNodeId: nodes[endNodeIndex].id } : {}),
            thickness: wallThickness
        });
        selectElementOnCanvas('wall', walls.length - 1);
        if (window.RealtimeManager) RealtimeManager.syncAddWall(walls.length - 1);
        currentStartNode = endNodeIndex;
    }
    draw();
});
