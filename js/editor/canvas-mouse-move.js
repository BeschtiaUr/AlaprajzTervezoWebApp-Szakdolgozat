// 2D vászon egérmozgás, találatvizsgálat és elemhúzás

// Egér mozgatása
canvas.addEventListener('mousemove', (e) => {
    if (isPanning) {
        const dx = e.clientX - lastPanPos.x;
        const dy = e.clientY - lastPanPos.y;
        cameraOffset.x += dx;
        cameraOffset.y += dy;
        lastPanPos = { x: e.clientX, y: e.clientY };
        draw();
        return;
    }

    mousePosition = getMousePos(e);

    // Saját egérpozíció valós idejű megosztása a lobbiban lévő munkatársakkal
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.broadcastCursor(mousePosition.x, mousePosition.y);
    }

    // Több fal keretes kijelölése folyamatban
    if (boxSelectStart) {
        boxSelectCurrent = { x: mousePosition.x, y: mousePosition.y };
        draw();
        return;
    }

    // Padló- vagy kültéri talajzóna széthúzása folyamatban (élő fal-ellenőrzéssel)
    if (zoneDragStart && currentTool === 'furniture' && selectedFurnitureType) {
        const snapped = snapGroundZonePoint(mousePosition);
        zoneDragCurrent = { x: snapped.x, y: snapped.y };
        const w = Math.abs(zoneDragCurrent.x - zoneDragStart.x);
        const h = Math.abs(zoneDragCurrent.y - zoneDragStart.y);
        if (w >= 8 && h >= 8 && typeof validateGroundZonePlacement === 'function') {
            const rect = {
                x: (zoneDragStart.x + zoneDragCurrent.x) / 2,
                y: (zoneDragStart.y + zoneDragCurrent.y) / 2,
                w,
                h,
                angle: 0
            };
            const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(selectedFurnitureType) : 'indoor';
            const res = validateGroundZonePlacement(rect, scope, nodes, walls);
            zoneDragValid = res.valid;
            zoneDragReason = res.reason || '';
        } else {
            zoneDragValid = true;
            zoneDragReason = '';
        }
        draw();
        return;
    }

    let foundHover = null;
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        if (n1 && n2 && getDistanceToLine(mousePosition.x, mousePosition.y, n1.x, n1.y, n2.x, n2.y) < 12) {
            foundHover = i; break;
        }
    }

    // Rétegprioritásos OBB (forgatott téglalap) találatvizsgálat:
    // 3: pultra helyezhető (csap, főzőlap) > 2: normál bútor/kültéri elem > 1: szőnyeg > 0: padló/talaj zóna
    let foundFurnitureHover = null;
    let foundFurnPriority = -1;
    for (let i = furnitures.length - 1; i >= 0; i--) {
        const f = furnitures[i];
        const meta = FURNITURE_CATALOG[f.type] || {};
        const priority = meta.countertopMount ? 3 : (meta.isGroundZone ? 0 : (meta.isFloorItem ? 1 : 2));
        if (priority <= foundFurnPriority) continue;

        const dims = getFurnitureDimensions(f);
        const dx = mousePosition.x - f.x;
        const dy = mousePosition.y - f.y;
        const angle = -(f.angle || 0);
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const localX = dx * cosA - dy * sinA;
        const localY = dx * sinA + dy * cosA;
        let isHit = false;
        if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
            const geom = computeParametricStairGeometry(f);
            for (let fi = 0; fi < geom.flights.length; fi++) {
                const fl = geom.flights[fi];
                const relX = localX - fl.startX;
                const relY = localY - fl.startY;
                const along = relX * fl.ux + relY * fl.uy;
                const across = relX * fl.px + relY * fl.py;
                if (along >= -4 && along <= fl.length + 4 && Math.abs(across) <= fl.width / 2 + 4) {
                    isHit = true;
                    break;
                }
            }
            if (!isHit) {
                for (let li = 0; li < geom.landings.length; li++) {
                    const la = geom.landings[li];
                    if (localX >= la.minX - 4 && localX <= la.maxX + 4 &&
                        localY >= la.minY - 4 && localY <= la.maxY + 4 &&
                        (pointInPolygon2D(localX, localY, la.poly) || Math.hypot(localX - la.cx, localY - la.cy) <= 10)) {
                        isHit = true;
                        break;
                    }
                }
            }
        } else {
            isHit = (Math.abs(localX) <= dims.w / 2 + 3 && Math.abs(localY) <= dims.h / 2 + 3);
        }
        if (isHit) {
            foundFurnitureHover = i;
            foundFurnPriority = priority;
            if (priority === 3) break;
        }
    }

    let foundWindowHover = null;
    for (let i = 0; i < windows.length; i++) {
        const win = windows[i];
        const w = walls[win.wallIndex];
        if (!w) continue;
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const x = n1.x + (n2.x - n1.x) * win.position;
        const y = n1.y + (n2.y - n1.y) * win.position;
        const dist = Math.sqrt(Math.pow(mousePosition.x - x, 2) + Math.pow(mousePosition.y - y, 2));
        if (dist < 30) { foundWindowHover = i; break; }
    }

    let foundDoorHover = null;
    for (let i = 0; i < doors.length; i++) {
        const door = doors[i];
        const w = walls[door.wallIndex];
        if (!w) continue;
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const x = n1.x + (n2.x - n1.x) * door.position;
        const y = n1.y + (n2.y - n1.y) * door.position;
        const dist = Math.sqrt(Math.pow(mousePosition.x - x, 2) + Math.pow(mousePosition.y - y, 2));
        if (dist < 25) { foundDoorHover = i; break; }
    }

    if (hoveredWallIndex !== foundHover || hoveredFurnitureIndex !== foundFurnitureHover ||
        hoveredWindowIndex !== foundWindowHover || hoveredDoorIndex !== foundDoorHover) {
        hoveredWallIndex = foundHover;
        hoveredFurnitureIndex = foundFurnitureHover;
        hoveredWindowIndex = foundWindowHover;
        hoveredDoorIndex = foundDoorHover;
        draw();
    }

    if (hoveredWindowIndex !== null || hoveredDoorIndex !== null) {
        hoveredWallIndex = null;
    }

    if (maybeDraggingWallIndex !== null) {
        const dx = mousePosition.x - mouseDownPos.x;
        const dy = mousePosition.y - mouseDownPos.y;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('wall', maybeDraggingWallIndex)) {
                maybeDraggingWallIndex = null;
                return;
            }
            saveStateToHistory();
            draggedWallIndex = maybeDraggingWallIndex;
            lastMousePos = { x: mouseDownPos.x, y: mouseDownPos.y };
            maybeDraggingWallIndex = null;
        }
    }

    if (draggedFurnitureIndex !== null && furnitures[draggedFurnitureIndex]) {
        const dx = mousePosition.x - lastMousePos.x;
        const dy = mousePosition.y - lastMousePos.y;
        furnitures[draggedFurnitureIndex].x += dx;
        furnitures[draggedFurnitureIndex].y += dy;
        lastMousePos = { x: mousePosition.x, y: mousePosition.y };
        draw();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(draggedFurnitureIndex, false);
        notify3DSceneChanged();
        updateDataBar();
        return;
    }

    if (draggedWindowIndex !== null || draggedDoorIndex !== null) {
        let parentWall;
        if (draggedWindowIndex !== null) {
            if (!windows[draggedWindowIndex]) { draggedWindowIndex = null; return; }
            if (foundHover !== null && (!window.RealtimeManager || RealtimeManager.canMutateElement('wall', foundHover, { silent: true }))) {
                parentWall = walls[foundHover];
                windows[draggedWindowIndex].wallIndex = foundHover;
                if (parentWall && parentWall.id) windows[draggedWindowIndex].wallId = parentWall.id;
            } else {
                parentWall = walls[windows[draggedWindowIndex].wallIndex];
            }
        } else if (draggedDoorIndex !== null) {
            if (!doors[draggedDoorIndex]) { draggedDoorIndex = null; return; }
            if (foundHover !== null && (!window.RealtimeManager || RealtimeManager.canMutateElement('wall', foundHover, { silent: true }))) {
                parentWall = walls[foundHover];
                doors[draggedDoorIndex].wallIndex = foundHover;
                if (parentWall && parentWall.id) doors[draggedDoorIndex].wallId = parentWall.id;
            } else {
                parentWall = walls[doors[draggedDoorIndex].wallIndex];
            }
        }

        if (!parentWall) return;
        const n1 = nodes[parentWall.startNode];
        const n2 = nodes[parentWall.endNode];
        if (!n1 || !n2) return;
        let len_sq = Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2);
        let t = ((mousePosition.x - n1.x) * (n2.x - n1.x) + (mousePosition.y - n1.y) * (n2.y - n1.y)) / len_sq;
        t = Math.max(0.05, Math.min(0.95, t));

        if (draggedWindowIndex !== null) {
            windows[draggedWindowIndex].position = t;
            if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('window', draggedWindowIndex, false);
        } else if (draggedDoorIndex !== null) {
            doors[draggedDoorIndex].position = t;
            if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', draggedDoorIndex, false);
        }

        lastMousePos = { x: mousePosition.x, y: mousePosition.y };
        updatePropertyPanelUI();
        draw();
        notify3DSceneChanged();
        updateDataBar();
        return;
    }

    if (currentTool === 'walls' || currentTool === 'select') {
        if (isNinetyDegreeMode && isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
            const start = nodes[currentStartNode];
            mousePosition = applyNinetyDegrees(start.x, start.y, mousePosition.x, mousePosition.y);
        }

        if (draggedWallIndex !== null && walls[draggedWallIndex]) {
            const dx = mousePosition.x - lastMousePos.x;
            const dy = mousePosition.y - lastMousePos.y;
            const wall = walls[draggedWallIndex];
            if (nodes[wall.startNode] && nodes[wall.endNode]) {
                nodes[wall.startNode].x += dx;
                nodes[wall.startNode].y += dy;
                nodes[wall.endNode].x += dx;
                nodes[wall.endNode].y += dy;
                lastMousePos = { x: mousePosition.x, y: mousePosition.y };
                draw();
                if (window.RealtimeManager) RealtimeManager.syncWallDrag(draggedWallIndex, false);
                notify3DSceneChanged();
            }
        } else if (isDrawing || currentTool === 'walls') {
            draw();
        }
    } else {
        draw();
    }
    updateDataBar();
});

// Ha a kurzor elhagyja a 2D rajzvásznat, elrejtjük másoknál
canvas.addEventListener('mouseleave', () => {
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.clearMyCursor();
    }
});
