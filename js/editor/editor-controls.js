// Billentyűzet: törlés, forgatás és undo
window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
    }

    if (e.key === 'Escape') {
        isDrawing = false;
        currentStartNode = null;
        cleanUpNodes();
        clearElementSelection();
        return;
    }

    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        undo();
        updatePropertyPanelUI();
        return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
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
        }
        notify3DSceneChanged(true);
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
            await RealtimeManager.leaveLobby({ closeForAll: false, silent: false });
        }
        if (typeof switchScreen === 'function') {
            switchScreen('dashboard');
        } else {
            document.getElementById('main-app').style.display = 'none';
            document.getElementById('dashboard-screen').style.display = 'flex';
        }
        if (auth.currentUser) fetchUserPlans(auth.currentUser.uid);
    });
}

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
        saveStateToHistory();
        nodes.length = 0;
        walls.length = 0;
        windows.length = 0;
        doors.length = 0;
        furnitures.length = 0;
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
        isNinetyDegreeMode = !isNinetyDegreeMode;
        if (isNinetyDegreeMode) {
            ninetyDegreeBtn.classList.add('active');
            ninetyDegreeBtn.innerText = "90° mágnes: Be";
        } else {
            ninetyDegreeBtn.classList.remove('active');
            ninetyDegreeBtn.innerText = "90° mágnes: Ki";
        }
    });
}

const isDrawingBtn = document.getElementById('isDrawingBtn');
if (isDrawingBtn) {
    isDrawingBtn.addEventListener('click', () => {
        isShowingPlans = !isShowingPlans;
        if (isShowingPlans) {
            isDrawingBtn.classList.add('active');
            isDrawingBtn.innerText = "Tervrajz látható: Be";
        } else {
            isDrawingBtn.classList.remove('active');
            isDrawingBtn.innerText = "Tervrajz látható: Ki";
        }
        draw();
    });
}

const toggleDimensionsBtn = document.getElementById('toggleDimensionsBtn');
if (toggleDimensionsBtn) {
    toggleDimensionsBtn.addEventListener('click', () => {
        showDimensions = !showDimensions;
        toggleDimensionsBtn.classList.toggle('active', showDimensions);
        toggleDimensionsBtn.innerText = showDimensions ? "Méretezés: Be" : "Méretezés: Ki";
        draw();
    });
}

function updateFloorIndicator() {
    const floorIndicator = document.getElementById('currentFloorDisplay');
    if (floorIndicator) floorIndicator.innerText = currentFloor + 1;
    if (typeof updateFloorPatternUI === 'function') updateFloorPatternUI();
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
        bgOpacity = parseFloat(e.target.value);
        if (opacityDisplay) opacityDisplay.innerText = bgOpacity.toFixed(2);
        draw();
    });
}

const thicknessSlider = document.getElementById('thicknessSlider');
const thicknessDisplay = document.getElementById('thicknessDisplay');
if (thicknessSlider) {
    thicknessSlider.addEventListener('input', (e) => {
        wallThickness = parseInt(e.target.value, 10);
        if (thicknessDisplay) thicknessDisplay.innerText = Math.round(wallThickness * getActiveUnitFactor());
        draw();
    });
}

const sizeSlider = document.getElementById('sizeSlider');
const sizeDisplay = document.getElementById('sizeDisplay');
if (sizeSlider) {
    sizeSlider.addEventListener('input', (e) => {
        furnitureSize = parseInt(e.target.value, 10);
        if (sizeDisplay) sizeDisplay.innerText = furnitureSize;
        draw();
    });
}

// PNG és PDF Export (2D, Osztott 2D/3D és 3D nézetből egyaránt működik)
function getActiveExportCanvas() {
    if (viewMode === '3d' && window.Viewer3D && Viewer3D.renderer) {
        Viewer3D.renderer.render(Viewer3D.scene, Viewer3D.camera);
        return Viewer3D.renderer.domElement;
    }
    if (viewMode === 'split' && window.Viewer3D && Viewer3D.renderer) {
        Viewer3D.renderer.render(Viewer3D.scene, Viewer3D.camera);
        const canvas3D = Viewer3D.renderer.domElement;
        const gap = 12;
        const outH = Math.max(canvas.height, canvas3D.height);
        const outW = canvas.width + gap + canvas3D.width;
        const composite = document.createElement('canvas');
        composite.width = outW;
        composite.height = outH;
        const cctx = composite.getContext('2d');
        cctx.fillStyle = '#cfd8e3';
        cctx.fillRect(0, 0, outW, outH);
        cctx.drawImage(canvas, 0, 0, canvas.width, outH);
        cctx.drawImage(canvas3D, canvas.width + gap, 0, canvas3D.width, outH);
        return composite;
    }
    return canvas;
}

const saveAsPngBtn = document.getElementById('saveAsPNGBtn');
if (saveAsPngBtn) {
    saveAsPngBtn.addEventListener('click', () => {
        const activeCanvas = getActiveExportCanvas();
        const imageData = activeCanvas.toDataURL("image/png");
        const link = document.createElement('a');
        link.download = `floorplan_${viewMode}.png`;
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
        const activeCanvas = getActiveExportCanvas();
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('l', 'px', [activeCanvas.width, activeCanvas.height]);
        const imageData = activeCanvas.toDataURL("image/jpeg", 1.0);
        pdf.addImage(imageData, 'JPEG', 0, 0, activeCanvas.width, activeCanvas.height);
        pdf.save(`floorplan_${viewMode}.pdf`);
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

syncUnitLabelsUI();
draw();
