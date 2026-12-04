// Fal-, ablak- és ajtó-tulajdonságok szerkesztő eseményei

const inputWallLengthCm = document.getElementById('inputWallLengthCm');
if (inputWallLengthCm) {
    inputWallLengthCm.addEventListener('change', (e) => {
        if (selectedElement.type !== 'wall') return;
        const w = walls[selectedElement.index];
        if (!w) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const newLenVal = Math.max(5 * factor, parseFloat(e.target.value) || (50 * factor));
        const newLenPx = newLenVal / factor;

        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const currentLen = Math.sqrt(dx * dx + dy * dy) || 1;

        saveStateToHistory();
        n2.x = n1.x + (dx / currentLen) * newLenPx;
        n2.y = n1.y + (dy / currentLen) * newLenPx;
        draw();
        if (window.RealtimeManager) RealtimeManager.syncUpdateWall(selectedElement.index, true);
        notify3DSceneChanged();
        updateDataBar();
    });
}

const inputWallThicknessCm = document.getElementById('inputWallThicknessCm');
if (inputWallThicknessCm) {
    inputWallThicknessCm.addEventListener('input', (e) => {
        const targets = getSelectedWallTargets();
        if (targets.length === 0) return;
        const factor = getActiveUnitFactor();
        const newThickVal = Math.max(3 * factor, parseFloat(e.target.value) || (10 * factor));
        const newThickPx = newThickVal / factor;

        let anyChanged = false;
        targets.forEach(idx => {
            if (!walls[idx]) return;
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', idx)) return;
            walls[idx].thickness = newThickPx;
            anyChanged = true;
            if (window.RealtimeManager) RealtimeManager.syncUpdateWall(idx, targets.length > 1);
        });
        if (!anyChanged) {
            updatePropertyPanelUI();
            return;
        }
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged();
    });
}

const inputWallAngleDeg = document.getElementById('inputWallAngleDeg');
if (inputWallAngleDeg) {
    inputWallAngleDeg.addEventListener('change', (e) => {
        if (selectedElement.type !== 'wall') return;
        const w = walls[selectedElement.index];
        if (!w) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const deg = parseFloat(e.target.value) || 0;
        const rad = (deg * Math.PI) / 180;

        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const len = Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2)) || 50;

        saveStateToHistory();
        n2.x = n1.x + Math.cos(rad) * len;
        n2.y = n1.y + Math.sin(rad) * len;
        draw();
        if (window.RealtimeManager) RealtimeManager.syncUpdateWall(selectedElement.index, true);
        notify3DSceneChanged();
    });
}

document.querySelectorAll('.wall-side-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const side = btn.dataset.side || 'both';
        activeWallEditSide = side;
        updatePropertyPanelUI();
        draw();
    });
});

function applySelectedWallColor(hexColor, immediateSync = false) {
    const targets = getSelectedWallTargets();
    if (targets.length === 0) return;
    const color = hexColor || '#f8f9fa';
    const side = activeWallEditSide || 'both';
    let anyChanged = false;

    targets.forEach(idx => {
        const w = walls[idx];
        if (!w) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', idx)) return;
        if (side === 'A') {
            w.colorA = color;
        } else if (side === 'B') {
            w.colorB = color;
        } else {
            w.color = color;
            w.colorA = color;
            w.colorB = color;
        }
        anyChanged = true;
        if (window.RealtimeManager) RealtimeManager.syncUpdateWall(idx, immediateSync || targets.length > 1);
    });

    if (!anyChanged) {
        updatePropertyPanelUI();
        return;
    }

    const colorInput = document.getElementById('inputWallColor');
    if (colorInput && colorInput.value.toLowerCase() !== color.toLowerCase()) {
        colorInput.value = color;
    }
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    notify3DSceneChanged();
}

const inputWallColor = document.getElementById('inputWallColor');
if (inputWallColor) {
    inputWallColor.addEventListener('input', (e) => applySelectedWallColor(e.target.value, false));
    inputWallColor.addEventListener('change', (e) => applySelectedWallColor(e.target.value, true));
}

document.querySelectorAll('.color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
        const c = btn.dataset.color;
        if (!c) return;
        saveStateToHistory();
        applySelectedWallColor(c, true);
    });
});

const inputWallTexture = document.getElementById('inputWallTexture');
if (inputWallTexture) {
    inputWallTexture.addEventListener('change', (e) => {
        const targets = getSelectedWallTargets();
        if (targets.length === 0) return;
        const tex = e.target.value || 'smooth';
        const side = activeWallEditSide || 'both';

        saveStateToHistory();
        let anyChanged = false;
        targets.forEach(idx => {
            const w = walls[idx];
            if (!w) return;
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', idx)) return;
            if (side === 'A') {
                w.textureA = tex;
            } else if (side === 'B') {
                w.textureB = tex;
            } else {
                w.texture = tex;
                w.textureA = tex;
                w.textureB = tex;
            }
            anyChanged = true;
            if (window.RealtimeManager) RealtimeManager.syncUpdateWall(idx, true);
        });

        if (!anyChanged) {
            updatePropertyPanelUI();
            return;
        }
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
    });
}

const inputWindowLengthCm = document.getElementById('inputWindowLengthCm');
if (inputWindowLengthCm) {
    inputWindowLengthCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'window') return;
        const win = windows[selectedElement.index];
        if (!win) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('window', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const val = Math.max(10 * factor, parseFloat(e.target.value) || (60 * factor));
        win.length = val / factor;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('window', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputWindowPosPct = document.getElementById('inputWindowPosPct');
if (inputWindowPosPct) {
    inputWindowPosPct.addEventListener('input', (e) => {
        if (selectedElement.type !== 'window') return;
        const win = windows[selectedElement.index];
        if (!win) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('window', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const pct = Math.max(5, Math.min(95, parseFloat(e.target.value) || 50));
        win.position = pct / 100;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('window', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputDoorLengthCm = document.getElementById('inputDoorLengthCm');
if (inputDoorLengthCm) {
    inputDoorLengthCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'door') return;
        const door = doors[selectedElement.index];
        if (!door) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const val = Math.max(15 * factor, parseFloat(e.target.value) || (50 * factor));
        door.length = val / factor;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputDoorPosPct = document.getElementById('inputDoorPosPct');
if (inputDoorPosPct) {
    inputDoorPosPct.addEventListener('input', (e) => {
        if (selectedElement.type !== 'door') return;
        const door = doors[selectedElement.index];
        if (!door) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const pct = Math.max(5, Math.min(95, parseFloat(e.target.value) || 50));
        door.position = pct / 100;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputDoorRotation = document.getElementById('inputDoorRotation');
if (inputDoorRotation) {
    inputDoorRotation.addEventListener('change', (e) => {
        if (selectedElement.type !== 'door') return;
        const door = doors[selectedElement.index];
        if (!door) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        door.doorRotation = parseInt(e.target.value, 10) || 0;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, true);
        notify3DSceneChanged();
    });
}

let _editorToastTimer = null;
