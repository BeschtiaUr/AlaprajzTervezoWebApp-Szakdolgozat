// Billentyűzet: törlés, forgatás, undo/redo, mentés, duplikálás, nézet visszaállítás
window.addEventListener('keydown', (e) => {
    if (window.AppStore && AppStore.state.navigation.activeScreen !== 'editor') return;

    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
    }

    const mod = e.ctrlKey || e.metaKey;
    const key = (e.key || '').toLowerCase();

    if (e.key === 'Escape') {
        if (typeof cancelActiveGroupDrag === 'function' && cancelActiveGroupDrag()) {
            draw();
            notify3DSceneChanged(true);
            return;
        }
        if (boxSelectStart || zoneDragStart) {
            boxSelectStart = null;
            boxSelectCurrent = null;
            zoneDragStart = null;
            zoneDragCurrent = null;
            zoneDragValid = true;
            zoneDragReason = '';
            draw();
            return;
        }
        if (typeof isFloorEditMode !== 'undefined' && isFloorEditMode) {
            if (selectedElement && selectedElement.type !== null) {
                clearElementSelection();
            } else if (typeof setFloorEditMode === 'function') {
                setFloorEditMode(false);
            }
            return;
        }
        if (fenceDrawStart) {
            fenceDrawStart = null;
            draw();
            return;
        }
        isDrawing = false;
        currentStartNode = null;
        cleanUpNodes();
        clearElementSelection();
        return;
    }

    if (mod && key === 's') {
        e.preventDefault();
        if (typeof saveFloorplan === 'function') saveFloorplan();
        return;
    }

    if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        if (typeof redo === 'function') redo();
        updatePropertyPanelUI();
        return;
    }

    if (mod && key === 'z') {
        e.preventDefault();
        undo();
        updatePropertyPanelUI();
        return;
    }

    if (mod && key === 'd') {
        e.preventDefault();
        if (!selectedElement || selectedElement.type !== 'furniture' || !furnitures[selectedElement.index]) return;
        if (window.RealtimeManager && !RealtimeManager.guardCollabEdit()) return;

        const src = furnitures[selectedElement.index];
        const copy = JSON.parse(JSON.stringify(src));
        copy.x = (copy.x || 0) + 18;
        copy.y = (copy.y || 0) + 18;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(copy.type) && typeof validateGroundZonePlacement === 'function') {
            const dims = getFurnitureDimensions(copy);
            const scope = getGroundZoneScope(copy);
            const check = validateGroundZonePlacement({ x: copy.x, y: copy.y, w: dims.w, h: dims.h, angle: copy.angle || 0 }, scope, nodes, walls);
            if (!check.valid) {
                copy.x = src.x;
                copy.y = src.y;
            }
        }

        if (window.RealtimeManager) copy.id = RealtimeManager.generateElementId('f');
        else delete copy.id;

        saveStateToHistory();
        furnitures.push(copy);
        const newIdx = furnitures.length - 1;
        selectElementOnCanvas('furniture', newIdx);
        if (window.RealtimeManager) RealtimeManager.syncAddFurniture(newIdx);
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
        updateDataBar();
        return;
    }

    if (e.key === 'Home' || (mod && e.key === '0')) {
        e.preventDefault();
        if (viewMode === '3d') {
            if (window.Viewer3D && typeof Viewer3D.focusOnBuilding === 'function') {
                Viewer3D.focusOnBuilding(false);
            }
        } else {
            zoomFactor = 1.0;
            if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        }
        return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (typeof hasGroupSelection === 'function' && hasGroupSelection() && deleteSelectedElementBtn) {
            deleteSelectedElementBtn.click();
            return;
        }
        if (hoveredWallIndex !== null && (currentTool === 'walls' || currentTool === 'select')) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', hoveredWallIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('wall', hoveredWallIndex) : null;
            saveStateToHistory();
            const deletedIndex = hoveredWallIndex;
            walls.splice(deletedIndex, 1);
            hoveredWallIndex = null;
            cleanUpNodes();

            windows = windows.filter(w => w.wallIndex !== deletedIndex);
            doors = doors.filter(d => d.wallIndex !== deletedIndex);
            windows.forEach(w => { if (w.wallIndex > deletedIndex) w.wallIndex--; });
            doors.forEach(d => { if (d.wallIndex > deletedIndex) d.wallIndex--; });
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('wall', delMeta);
        } else if (hoveredFurnitureIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', hoveredFurnitureIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('furniture', hoveredFurnitureIndex) : null;
            saveStateToHistory();
            furnitures.splice(hoveredFurnitureIndex, 1);
            hoveredFurnitureIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('furniture', delMeta);
        } else if (hoveredWindowIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('window', hoveredWindowIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('window', hoveredWindowIndex) : null;
            saveStateToHistory();
            windows.splice(hoveredWindowIndex, 1);
            hoveredWindowIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('window', delMeta);
        } else if (hoveredDoorIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', hoveredDoorIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('door', hoveredDoorIndex) : null;
            saveStateToHistory();
            doors.splice(hoveredDoorIndex, 1);
            hoveredDoorIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('door', delMeta);
        } else if (selectedElement && selectedElement.type !== null) {
            deleteSelectedElementBtn.click();
            return;
        }
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
        updateDataBar();
    }

    if (e.key === 'r' || e.key === 'R') {
        const angleChange = Math.PI / 4;
        let mutated3D = false;
        if (draggedFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', draggedFurnitureIndex)) {
                furnitures[draggedFurnitureIndex].angle += angleChange;
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(draggedFurnitureIndex, true);
                mutated3D = true;
            }
        } else if (hoveredFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', hoveredFurnitureIndex)) {
                furnitures[hoveredFurnitureIndex].angle += angleChange;
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(hoveredFurnitureIndex, true);
                mutated3D = true;
            }
        } else if (hoveredDoorIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('door', hoveredDoorIndex)) {
                doors[hoveredDoorIndex].doorRotation = ((doors[hoveredDoorIndex].doorRotation || 0) + 1) % 4;
                if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', hoveredDoorIndex, true);
                mutated3D = true;
            }
        } else if (selectedElement && selectedElement.type === 'furniture' && furnitures[selectedElement.index]) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
                furnitures[selectedElement.index].angle += angleChange;
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, true);
                mutated3D = true;
            }
        } else if (selectedElement && selectedElement.type === 'door' && doors[selectedElement.index]) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('door', selectedElement.index)) {
                doors[selectedElement.index].doorRotation = ((doors[selectedElement.index].doorRotation || 0) + 1) % 4;
                if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, true);
                mutated3D = true;
            }
        } else if (currentTool === 'furniture') {
            currentFurnitureAngle += angleChange;
        }
        if (window.AppStore) AppStore.saveToLocalCache();
        updatePropertyPanelUI();
        draw();
        if (mutated3D) notify3DSceneChanged();
    }
});

// Oldalsáv gombok és csúszkák
if (saveToCloudBtn) {
    saveToCloudBtn.addEventListener('click', () => {
        if (typeof saveFloorplan === "function") saveFloorplan();
    });
}

if (backToMenuBtn) {
    backToMenuBtn.addEventListener('click', async () => {
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            try {
                await RealtimeManager.flushPendingDragSync();
                await RealtimeManager._commitChain.catch(() => {});
            } catch (e) {}
        }
        if (window.AppStore) AppStore.saveToLocalCache();
        if (currentPlanId && window.AppStore && !AppStore.state.project.isCloudSynced &&
            typeof auth !== 'undefined' && auth.currentUser && navigator.onLine &&
            typeof saveFloorplan === 'function') {
            await saveFloorplan({ silent: true });
        }
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            await RealtimeManager.leaveLobby({ closeForAll: false, silent: false });
        }
        if (typeof setFloorEditMode === 'function' && isFloorEditMode) {
            setFloorEditMode(false, { skipRestoreTool: true });
        }
        if (window.AppStore) AppStore.resetEditorSession();
        if (typeof switchScreen === 'function') {
            switchScreen('dashboard');
        } else {
            document.getElementById('main-app').style.display = 'none';
            document.getElementById('dashboard-screen').style.display = 'flex';
        }
        if (auth.currentUser) fetchUserPlans(auth.currentUser.uid);
    });
}

// Bezárás / frissítés előtti helyi mentés
window.addEventListener('beforeunload', () => {
    if (window.AppStore && AppStore.state.navigation.activeScreen === 'editor') {
        AppStore.saveToLocalCache();
    }
});

if (switchToUpperFloorBtn) {
    switchToUpperFloorBtn.addEventListener('click', () => {
        clearElementSelection();
        switchFloor(currentFloor + 1);
    });
}

if (switchToLowerFloorBtn) {
    switchToLowerFloorBtn.addEventListener('click', () => {
        clearElementSelection();
        switchFloor(currentFloor - 1);
    });
}

const clearBtn = document.getElementById('clearBtn');
if (clearBtn) {
    clearBtn.addEventListener('click', () => {
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            if (!RealtimeManager.guardCollabEdit()) return;
            const activeRemote = RealtimeManager.hasAnyRemoteLockOnFloor(currentFloor);
            if (activeRemote) {
                RealtimeManager.showToast(`A vászon nem törölhető, amíg ${activeRemote.name} egy elemet szerkeszt ezen a szinten!`);
                return;
            }
        }
        const isEmpty = nodes.length === 0 && walls.length === 0 && windows.length === 0 && doors.length === 0 && furnitures.length === 0;
        if (isEmpty) return;
        if (!confirm('Biztosan törölni szeretnéd az aktuális szint teljes tartalmát?')) {
            return;
        }
        saveStateToHistory();
        nodes.length = 0;
        walls.length = 0;
        windows.length = 0;
        doors.length = 0;
        furnitures.length = 0;
        isDrawing = false;
        currentStartNode = null;
        fenceDrawStart = null;
        groupDragState = null;
        zoneDragStart = null;
        zoneDragCurrent = null;
        hoveredWallIndex = null;
        hoveredFurnitureIndex = null;
        hoveredWindowIndex = null;
        hoveredDoorIndex = null;
        clearElementSelection();
        draw();
        if (window.RealtimeManager) RealtimeManager.syncReplaceCurrentFloor();
        notify3DSceneChanged(true);
        updateDataBar();
    });
}

const ninetyDegreeBtn = document.getElementById('ninetyDegreeBtn');
if (ninetyDegreeBtn) {
    ninetyDegreeBtn.addEventListener('click', () => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('TOGGLE_NINETY_DEGREE');
        } else {
            isNinetyDegreeMode = !isNinetyDegreeMode;
        }
    });
}

const isDrawingBtn = document.getElementById('isDrawingBtn');
if (isDrawingBtn) {
    isDrawingBtn.addEventListener('click', () => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('TOGGLE_SHOW_PLANS');
        } else {
            isShowingPlans = !isShowingPlans;
            draw();
        }
    });
}

const toggleDimensionsBtn = document.getElementById('toggleDimensionsBtn');
if (toggleDimensionsBtn) {
    toggleDimensionsBtn.addEventListener('click', () => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('TOGGLE_DIMENSIONS');
        } else {
            showDimensions = !showDimensions;
            draw();
        }
    });
}

function updateFloorIndicator() {
    const floorIndicator = document.getElementById('currentFloorDisplay');
    if (floorIndicator) floorIndicator.innerText = currentFloor + 1;
    if (typeof updateLowerFloorGhostUI === 'function') updateLowerFloorGhostUI();
}

function updateDataBar() {
    const infoType = document.getElementById('infoType');
    const infoSize = document.getElementById('infoSize');
    if (!infoType || !infoSize) return;

    const unit = (window.AppStore && AppStore.state.settings.unitSystem) || 'cm';
    const factor = unit === 'cm' ? CM_PER_PX : 1;

    if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
        const wall = walls[hoveredWallIndex];
        const n1 = nodes[wall.startNode];
        const n2 = nodes[wall.endNode];
        const length = (Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2)) * factor).toFixed(0);
        infoType.innerText = "Fal";
        infoSize.innerText = `${length} ${unit}`;
    } else if (hoveredFurnitureIndex !== null && furnitures[hoveredFurnitureIndex]) {
        const f = furnitures[hoveredFurnitureIndex];
        const meta = FURNITURE_CATALOG[f.type] || { label: f.type };
        if (typeof isStairType === 'function' && isStairType(f.type) && typeof getNormalizedStairSegments === 'function') {
            const segs = getNormalizedStairSegments(f);
            const totalLen = segs.reduce((acc, s) => acc + s.length, 0);
            infoType.innerText = meta.label;
            infoSize.innerText = `${segs.length} szakasz · ${Math.round(totalLen * factor)} ${unit}`;
        } else {
            const dims = getFurnitureDimensions(f);
            infoType.innerText = meta.label;
            infoSize.innerText = `${Math.round(dims.w * factor)} × ${Math.round(dims.h * factor)} ${unit}`;
        }
    } else if (hoveredDoorIndex !== null && doors[hoveredDoorIndex]) {
        const d = doors[hoveredDoorIndex];
        infoType.innerText = "Ajtó";
        infoSize.innerText = `${Math.round(d.length * factor)} ${unit}`;
    } else if (hoveredWindowIndex !== null && windows[hoveredWindowIndex]) {
        const w = windows[hoveredWindowIndex];
        infoType.innerText = "Ablak";
        infoSize.innerText = `${Math.round(w.length * factor)} ${unit}`;
    } else {
        infoType.innerText = "-";
        infoSize.innerText = "-";
    }
}

const userNameInputEl = document.getElementById('userNameInput');
if (userNameInputEl) {
    userNameInputEl.addEventListener('input', (e) => { userName = e.target.value; });
    userNameInputEl.addEventListener('change', () => {
        if (auth.currentUser) {
            const cleanName = (userName || '').trim() || 'Felhasználó';
            auth.currentUser.updateProfile({ displayName: cleanName }).then(() => {
                if (window.SocialManager) SocialManager.onProfileNameUpdated(cleanName);
            });
        }
    });
}

const bgUpload = document.getElementById('bgUpload');
if (bgUpload) {
    bgUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => { bgImage = img; draw(); };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    });
}

const opacitySlider = document.getElementById('opacitySlider');
const opacityDisplay = document.getElementById('opacityDisplay');
if (opacitySlider) {
    opacitySlider.addEventListener('input', (e) => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('SET_BG_OPACITY', { opacity: parseFloat(e.target.value) });
        } else {
            bgOpacity = parseFloat(e.target.value);
            if (opacityDisplay) opacityDisplay.innerText = bgOpacity.toFixed(2);
            draw();
        }
    });
}

const thicknessSlider = document.getElementById('thicknessSlider');
const thicknessDisplay = document.getElementById('thicknessDisplay');
if (thicknessSlider) {
    thicknessSlider.addEventListener('input', (e) => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('SET_WALL_THICKNESS', { thickness: parseInt(e.target.value, 10) });
        } else {
            wallThickness = parseInt(e.target.value, 10);
            if (thicknessDisplay) thicknessDisplay.innerText = Math.round(wallThickness * getActiveUnitFactor());
            draw();
        }
    });
}

const sizeSlider = document.getElementById('sizeSlider');
const sizeDisplay = document.getElementById('sizeDisplay');
if (sizeSlider) {
    sizeSlider.addEventListener('input', (e) => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('SET_FURNITURE_SIZE', { size: parseInt(e.target.value, 10) });
        } else {
            furnitureSize = parseInt(e.target.value, 10);
            if (sizeDisplay) sizeDisplay.innerText = furnitureSize;
            draw();
        }
    });
}

// Nagy felbontású (HiDPI) PNG és PDF export (2D, Osztott 2D/3D és 3D nézetből egyaránt)
function buildExportFileBaseName() {
    const rawName = (typeof currentPlanName === 'string' && currentPlanName.trim()) ? currentPlanName.trim() : 'alaprajz';
    const safeName = rawName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'alaprajz';
    const floorNum = (typeof currentFloor === 'number' ? currentFloor : 0) + 1;
    return `${safeName}_szint${floorNum}_${viewMode}_HD`;
}

function renderHighRes2DCanvas(targetScale = 3) {
    if (!canvas || !ctx) return canvas;
    const origW = canvas.width || 1000;
    const origH = canvas.height || 700;
    // Böngésző GPU canvas limit védelme (max ~4096 px oldalhossz)
    const maxDim = 4096;
    const safeScale = Math.max(1, Math.min(targetScale, maxDim / Math.max(origW, origH, 1)));
    const hiW = Math.round(origW * safeScale);
    const hiH = Math.round(origH * safeScale);

    const origZoom = zoomFactor;
    const origOffset = { x: cameraOffset.x, y: cameraOffset.y };
    const savedHover = {
        wall: hoveredWallIndex,
        furn: hoveredFurnitureIndex,
        win: hoveredWindowIndex,
        door: hoveredDoorIndex,
        handle: hoveredWallHandle
    };

    const outCanvas = document.createElement('canvas');
    outCanvas.width = hiW;
    outCanvas.height = hiH;
    const outCtx = outCanvas.getContext('2d');

    try {
        hoveredWallIndex = null;
        hoveredFurnitureIndex = null;
        hoveredWindowIndex = null;
        hoveredDoorIndex = null;
        hoveredWallHandle = null;

        canvas.width = hiW;
        canvas.height = hiH;
        zoomFactor = origZoom * safeScale;
        cameraOffset = { x: origOffset.x * safeScale, y: origOffset.y * safeScale };
        draw();

        if (outCtx) outCtx.drawImage(canvas, 0, 0);
    } finally {
        canvas.width = origW;
        canvas.height = origH;
        zoomFactor = origZoom;
        cameraOffset = origOffset;
        hoveredWallIndex = savedHover.wall;
        hoveredFurnitureIndex = savedHover.furn;
        hoveredWindowIndex = savedHover.win;
        hoveredDoorIndex = savedHover.door;
        hoveredWallHandle = savedHover.handle;
        draw();
    }

    return outCanvas;
}

function renderHighRes3DCanvas(targetScale = 2) {
    if (!window.Viewer3D || !Viewer3D.renderer || !Viewer3D.scene || !Viewer3D.camera) return null;
    const r = Viewer3D.renderer;
    const dom = r.domElement;
    const origCssW = dom.clientWidth || dom.width || 1000;
    const origCssH = dom.clientHeight || dom.height || 700;
    const origPR = typeof r.getPixelRatio === 'function' ? r.getPixelRatio() : 1;

    const maxDim = 3840;
    const exportPR = Math.max(origPR, Math.min(targetScale * 1.5, maxDim / Math.max(origCssW, origCssH, 1)));

    const outCanvas = document.createElement('canvas');
    try {
        if (typeof r.setPixelRatio === 'function') r.setPixelRatio(exportPR);
        if (typeof r.setSize === 'function') r.setSize(origCssW, origCssH, false);
        r.render(Viewer3D.scene, Viewer3D.camera);

        outCanvas.width = dom.width;
        outCanvas.height = dom.height;
        const outCtx = outCanvas.getContext('2d');
        if (outCtx) outCtx.drawImage(dom, 0, 0);
    } finally {
        if (typeof r.setPixelRatio === 'function') r.setPixelRatio(origPR);
        if (typeof r.setSize === 'function') r.setSize(origCssW, origCssH, false);
        r.render(Viewer3D.scene, Viewer3D.camera);
    }
    return outCanvas;
}

function getActiveExportCanvas(scale = 3) {
    if (viewMode === '3d' && window.Viewer3D && Viewer3D.renderer) {
        return renderHighRes3DCanvas(2) || Viewer3D.renderer.domElement;
    }
    if (viewMode === 'split' && window.Viewer3D && Viewer3D.renderer) {
        const hi2D = renderHighRes2DCanvas(Math.min(scale, 2.5));
        const hi3D = renderHighRes3DCanvas(2) || Viewer3D.renderer.domElement;
        const gap = 24;
        const outH = Math.max(hi2D.height, hi3D.height);
        const w2D = Math.round(hi2D.width * (outH / Math.max(1, hi2D.height)));
        const w3D = Math.round(hi3D.width * (outH / Math.max(1, hi3D.height)));
        const outW = w2D + gap + w3D;

        const composite = document.createElement('canvas');
        composite.width = outW;
        composite.height = outH;
        const cctx = composite.getContext('2d');
        cctx.fillStyle = '#cfd8e3';
        cctx.fillRect(0, 0, outW, outH);
        cctx.drawImage(hi2D, 0, 0, w2D, outH);
        cctx.drawImage(hi3D, w2D + gap, 0, w3D, outH);
        return composite;
    }
    return renderHighRes2DCanvas(scale);
}

const saveAsPngBtn = document.getElementById('saveAsPNGBtn');
if (saveAsPngBtn) {
    saveAsPngBtn.addEventListener('click', () => {
        const activeCanvas = getActiveExportCanvas(3);
        const imageData = activeCanvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `${buildExportFileBaseName()}.png`;
        link.href = imageData;
        link.click();
    });
}

const saveAsPDFBtn = document.getElementById('saveAsPDFBtn');
if (saveAsPDFBtn) {
    saveAsPDFBtn.addEventListener('click', () => {
        if (!window.jspdf) {
            alert("Hiba a PDF modul betöltésekor!");
            return;
        }
        const activeCanvas = getActiveExportCanvas(3);
        const { jsPDF } = window.jspdf;
        // Nagy felbontású PNG beágyazása arányos PDF lapra
        const orientation = activeCanvas.width >= activeCanvas.height ? 'l' : 'p';
        const pdf = new jsPDF({
            orientation,
            unit: 'pt',
            format: [activeCanvas.width * 0.5, activeCanvas.height * 0.5],
            compress: true
        });
        const imageData = activeCanvas.toDataURL('image/png');
        pdf.addImage(imageData, 'PNG', 0, 0, activeCanvas.width * 0.5, activeCanvas.height * 0.5, undefined, 'FAST');
        pdf.save(`${buildExportFileBaseName()}.pdf`);
    });
}

// Mérnöki DXF (CAD) export
const saveAsDXFBtn = document.getElementById('saveAsDXFBtn');
if (saveAsDXFBtn) {
    saveAsDXFBtn.addEventListener('click', () => {
        if (window.DXFExporter && typeof DXFExporter.downloadCurrentFloorDXF === 'function') {
            DXFExporter.downloadCurrentFloorDXF();
        }
    });
}

// AppStore feliratkozók bekötése (2D, 3D, UI, helyi mentés)
if (window.AppStore && typeof AppStore.subscribe === 'function') {
    AppStore.subscribe('canvas', () => {
        if (typeof draw === 'function') draw();
    });

    AppStore.subscribe('scene3d', (state, action) => {
        if (typeof notify3DSceneChanged === 'function') {
            const immediate = !!(action && action.payload && action.payload.immediate3D);
            notify3DSceneChanged(immediate);
        }
    });

    AppStore.subscribe('persistence', (state, action) => {
        if (!action || !action.payload || action.payload.saveCache !== false) {
            AppStore.saveToLocalCache();
        }
    });

    AppStore.subscribe('ui', (state, action) => {
        const type = action && action.type;
        if (!type || type === 'TOGGLE_NINETY_DEGREE') {
            if (ninetyDegreeBtn) {
                ninetyDegreeBtn.classList.toggle('active', !!state.editor.isNinetyDegreeMode);
                ninetyDegreeBtn.innerText = state.editor.isNinetyDegreeMode ? '90° mágnes: Be' : '90° mágnes: Ki';
            }
        }
        if (!type || type === 'TOGGLE_SHOW_PLANS') {
            if (isDrawingBtn) {
                isDrawingBtn.classList.toggle('active', !!state.editor.isShowingPlans);
                isDrawingBtn.innerText = state.editor.isShowingPlans ? 'Tervrajz látható: Be' : 'Tervrajz látható: Ki';
            }
        }
        if (!type || type === 'TOGGLE_DIMENSIONS') {
            if (toggleDimensionsBtn) {
                toggleDimensionsBtn.classList.toggle('active', !!state.editor.showDimensions);
                toggleDimensionsBtn.innerText = state.editor.showDimensions ? 'Méretezés: Be' : 'Méretezés: Ki';
            }
        }
        if (!type || type === 'SET_BG_OPACITY') {
            if (opacityDisplay) opacityDisplay.innerText = Number(state.project.bgOpacity || 0).toFixed(2);
        }
        if (!type || type === 'SET_WALL_THICKNESS') {
            if (thicknessDisplay && typeof getActiveUnitFactor === 'function') {
                thicknessDisplay.innerText = Math.round((state.editor.wallThickness || 20) * getActiveUnitFactor());
            }
        }
        if (!type || type === 'SET_WALL_HEIGHT') {
            const cm = Math.round((state.editor.wallHeight || 135) * CM_PER_PX);
            if (typeof wallHeightInputCm !== 'undefined' && wallHeightInputCm) wallHeightInputCm.value = cm;
            if (typeof wallHeightSliderCm !== 'undefined' && wallHeightSliderCm) wallHeightSliderCm.value = cm;
        }
        if (!type || type === 'SET_FURNITURE_SIZE') {
            if (sizeDisplay) sizeDisplay.innerText = state.editor.furnitureSize;
        }
        if (!type || type === 'SELECT_ELEMENT' || type === 'SELECT_WALLS' || type === 'CLEAR_SELECTION' || type === 'SCENE_MUTATED') {
            if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
            if (typeof updateDataBar === 'function') updateDataBar();
        }
    });
}

syncUnitLabelsUI();
draw();
