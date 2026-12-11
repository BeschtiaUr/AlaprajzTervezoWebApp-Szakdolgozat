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

    // Közös szerkesztés csak 2D módban aktív
    if (window.RealtimeManager && !RealtimeManager.guardCollabEdit()) return;

    let clickPos = getMousePos(e);

    const inFloorView = !!(typeof isFloorEditMode !== 'undefined' && isFloorEditMode);

    // Kijelölt fal végpont-nyújtó nyíl megfogása (Padló nézetben inaktív)
    const hitWallHandle = (!inFloorView && typeof hitTestWallEndpointHandle === 'function')
        ? hitTestWallEndpointHandle(clickPos.x, clickPos.y)
        : null;
    if (hitWallHandle) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('wall', hitWallHandle.wallIndex)) {
            selectElementOnCanvas('wall', hitWallHandle.wallIndex);
            return;
        }
        saveStateToHistory();
        draggedWallEndpoint = {
            wallIndex: hitWallHandle.wallIndex,
            end: hitWallHandle.end,
            nodeIndex: hitWallHandle.nodeIndex,
            fixedNodeIndex: hitWallHandle.fixedNodeIndex,
            origAxisX: hitWallHandle.axisX,
            origAxisY: hitWallHandle.axisY,
            grabOffsetX: clickPos.x - hitWallHandle.nodeX,
            grabOffsetY: clickPos.y - hitWallHandle.nodeY
        };
        hoveredWallHandle = hitWallHandle;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        canvas.style.cursor = 'grabbing';
        draw();
        return;
    }

    const activeFurnMeta = (currentTool === 'furniture' && selectedFurnitureType)
        ? (FURNITURE_CATALOG[selectedFurnitureType] || {})
        : null;
    const isLinearFurnTool = !!(activeFurnMeta && activeFurnMeta.isLinearDraw);

    // Pult-rátét, szőnyeg, talajzóna és vonalhúzásos kerítés fölé engedjük a lerakást
    let allowPlaceOverHovered = false;
    if (hoveredFurnitureIndex !== null && furnitures[hoveredFurnitureIndex]) {
        const hoveredFurn = furnitures[hoveredFurnitureIndex];
        const hoveredMeta = FURNITURE_CATALOG[hoveredFurn.type] || {};
        if (hoveredMeta.isGroundZone && (currentTool === 'walls' || currentTool === 'windows' || currentTool === 'doors')) {
            allowPlaceOverHovered = true;
        } else if (hoveredMeta.isGroundZone && (hoveredWindowIndex !== null || hoveredDoorIndex !== null || hoveredWallIndex !== null)) {
            // Falak, ablakok és ajtók elsőbbséget élveznek az alattuk lévő padló-/födémlappal szemben
            allowPlaceOverHovered = true;
        } else if (currentTool === 'furniture' && selectedFurnitureType) {
            const placingMeta = activeFurnMeta || {};
            if (isLinearFurnTool && (fenceDrawStart !== null || hoveredFurn.type === selectedFurnitureType || hoveredMeta.isGroundZone || hoveredMeta.isFloorItem)) {
                allowPlaceOverHovered = true;
            } else if (placingMeta.countertopMount && hoveredFurn.type === 'kitchen_counter') {
                allowPlaceOverHovered = true;
            } else if (hoveredMeta.isFloorItem && !placingMeta.isFloorItem && !placingMeta.isGroundZone) {
                allowPlaceOverHovered = true;
            } else if (hoveredMeta.isGroundZone) {
                allowPlaceOverHovered = true;
            }
        }
    }

    const skipElementDragForLinearDraw = isLinearFurnTool && fenceDrawStart !== null;
    const isMultiToggleKey = !!(e.shiftKey || e.ctrlKey || e.metaKey);

    // Csoportos kijelölés közös mozgatása (bármelyik kijelölt elemre vagy a keretre kattintva)
    const startGroupDrag = (wallTargets, furnTargets) => {
        if (window.RealtimeManager) {
            for (let i = 0; i < wallTargets.length; i++) {
                if (!RealtimeManager.canMutateElement('wall', wallTargets[i])) return false;
            }
            for (let i = 0; i < furnTargets.length; i++) {
                if (!RealtimeManager.canMutateElement('furniture', furnTargets[i])) return false;
            }
        }
        const nodeSet = new Set();
        wallTargets.forEach(wIdx => {
            const w = walls[wIdx];
            if (!w) return;
            if (nodes[w.startNode]) nodeSet.add(w.startNode);
            if (nodes[w.endNode]) nodeSet.add(w.endNode);
        });
        const nodeOrigins = Array.from(nodeSet).map(idx => ({ idx, x: nodes[idx].x, y: nodes[idx].y }));
        const furnOrigins = furnTargets.map(idx => ({ idx, x: furnitures[idx].x, y: furnitures[idx].y }));
        groupDragState = {
            startMouseX: clickPos.x,
            startMouseY: clickPos.y,
            didMove: false,
            wallIndices: [...wallTargets],
            furnIndices: [...furnTargets],
            movingNodeSet: nodeSet,
            nodeOrigins,
            furnOrigins
        };
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        canvas.style.cursor = 'grabbing';
        return true;
    };

    if (currentTool === 'select' && !isMultiToggleKey && typeof hasGroupSelection === 'function' && hasGroupSelection()) {
        const wallTargets = getSelectedWallTargets();
        const furnTargets = getSelectedFurnitureTargets();
        const clickedSelectedFurn = hoveredFurnitureIndex !== null && !allowPlaceOverHovered && furnTargets.includes(hoveredFurnitureIndex);
        const clickedSelectedWall = hoveredWallIndex !== null && wallTargets.includes(hoveredWallIndex);
        const clickedSelectedDoorOrWin = (
            (hoveredWindowIndex !== null && windows[hoveredWindowIndex] && wallTargets.includes(windows[hoveredWindowIndex].wallIndex)) ||
            (hoveredDoorIndex !== null && doors[hoveredDoorIndex] && wallTargets.includes(doors[hoveredDoorIndex].wallIndex))
        );
        const groupBounds = (typeof getGroupSelectionBounds === 'function') ? getGroupSelectionBounds() : null;
        const clickedInsideGroupBox = !!(
            groupBounds &&
            hoveredFurnitureIndex === null && hoveredWallIndex === null &&
            hoveredWindowIndex === null && hoveredDoorIndex === null &&
            clickPos.x >= groupBounds.minX && clickPos.x <= groupBounds.maxX &&
            clickPos.y >= groupBounds.minY && clickPos.y <= groupBounds.maxY
        );

        if (clickedSelectedFurn || clickedSelectedWall || clickedSelectedDoorOrWin || clickedInsideGroupBox) {
            startGroupDrag(wallTargets, furnTargets);
            return;
        }
    }

    if (hoveredFurnitureIndex !== null && furnitures[hoveredFurnitureIndex] && !allowPlaceOverHovered && !skipElementDragForLinearDraw) {
        if (currentTool === 'select' && isMultiToggleKey) {
            selectElementOnCanvas('furniture', hoveredFurnitureIndex, { toggleMulti: true });
            return;
        }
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
    if (hoveredWindowIndex !== null && windows[hoveredWindowIndex] && !skipElementDragForLinearDraw) {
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
    if (hoveredDoorIndex !== null && doors[hoveredDoorIndex] && !skipElementDragForLinearDraw) {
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
        if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
            if (isMultiToggleKey) {
                selectElementOnCanvas('wall', hoveredWallIndex, { toggleMulti: true });
                return;
            }
            if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('wall', hoveredWallIndex)) {
                selectElementOnCanvas('wall', hoveredWallIndex);
                return;
            }
            saveStateToHistory();
            draggedWallIndex = hoveredWallIndex;
            const dw = walls[draggedWallIndex];
            const dn1 = dw ? nodes[dw.startNode] : null;
            const dn2 = dw ? nodes[dw.endNode] : null;
            window._wallDragOrigin = (dn1 && dn2)
                ? { startX: dn1.x, startY: dn1.y, endX: dn2.x, endY: dn2.y, mouseX: clickPos.x, mouseY: clickPos.y }
                : null;
            lastMousePos = { x: clickPos.x, y: clickPos.y };
            selectElementOnCanvas('wall', hoveredWallIndex);
        } else {
            // Keretes kijelölés indítása (üres helyről húzva több falat és bútort jelöl ki egyszerre)
            if (!isMultiToggleKey) {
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

        // Kerítés húzása a falrajzoláshoz hasonló láncolással
        if (placingMeta.isLinearDraw) {
            const pt = (typeof snapFencePoint === 'function')
                ? snapFencePoint(clickPos, fenceDrawStart)
                : { x: clickPos.x, y: clickPos.y };

            if (!fenceDrawStart) {
                clearElementSelection();
                fenceDrawStart = { x: pt.x, y: pt.y };
                draw();
                return;
            }

            const dx = pt.x - fenceDrawStart.x;
            const dy = pt.y - fenceDrawStart.y;
            const len = Math.hypot(dx, dy);
            if (len < 8) return;

            saveStateToHistory();
            const furnId = window.RealtimeManager ? RealtimeManager.generateElementId('f') : undefined;
            furnitures.push({
                ...(furnId ? { id: furnId } : {}),
                type: selectedFurnitureType,
                x: (fenceDrawStart.x + pt.x) / 2,
                y: (fenceDrawStart.y + pt.y) / 2,
                w: len,
                h: placingMeta.h || 10,
                angle: Math.atan2(dy, dx),
                size: 100
            });
            const newIdx = furnitures.length - 1;
            selectElementOnCanvas('furniture', newIdx);
            if (window.RealtimeManager) RealtimeManager.syncAddFurniture(newIdx);
            if (window.AppStore) AppStore.saveToLocalCache();
            notify3DSceneChanged(true);
            fenceDrawStart = { x: pt.x, y: pt.y };
            updateDataBar();
            draw();
            return;
        }

        saveStateToHistory();
        const dims = getFurnitureDimensions(selectedFurnitureType, furnitureSize);
        const furnId = window.RealtimeManager ? RealtimeManager.generateElementId('f') : undefined;
        let placeAngle = currentFurnitureAngle;
        // Pult-rátét igazítása a konyhapult szögéhez, ha nincs kézi forgatás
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
