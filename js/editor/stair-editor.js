// Többszakaszos lépcső szerkesztő panel vezérlése

function commitStairSegmentsChange(f, furnIndex, nextSegs, { saveHistory = false, immediateSync = false, rerender = false } = {}) {
    if (!f || !Array.isArray(nextSegs) || nextSegs.length === 0) return;
    if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', furnIndex)) {
        updatePropertyPanelUI();
        return;
    }
    if (saveHistory) saveStateToHistory();
    const cleaned = nextSegs.slice(0, 10).map((s, idx) => ({
        length: Math.max(20, Math.min(800, Number(s.length) || 90)),
        width: Math.max(20, Math.min(400, Number(s.width) || 50)),
        turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(s.turnAngleDeg) || 0))
    }));
    f.type = 'stairs';
    f.stairSegments = cleaned;
    f.w = cleaned[0].width;
    f.h = cleaned[0].length;
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, immediateSync);
    notify3DSceneChanged(true);
    updateDataBar();
    if (rerender) updatePropertyPanelUI();
}

function renderStairSegmentsEditor(f, furnIndex) {
    const listEl = document.getElementById('stairSegmentsList');
    const addBtn = document.getElementById('addStairBreakBtn');
    if (!listEl || !f) return;

    const segs = (typeof getNormalizedStairSegments === 'function')
        ? getNormalizedStairSegments(f)
        : [{ length: f.h || 130, width: f.w || 50, turnAngleDeg: 0 }];

    if (!Array.isArray(f.stairSegments) || f.stairSegments.length === 0) {
        f.stairSegments = segs.map(s => ({ ...s }));
    }

    if (addBtn) {
        addBtn.disabled = segs.length >= 10;
        addBtn.title = segs.length >= 10 ? 'Maximum 10 szakasz adható hozzá' : 'Új tört szakasz hozzáadása a végére';
    }

    const factor = getActiveUnitFactor();
    const unitLabel = getActiveUnitLabel();
    const presets = [-90, -45, 0, 45, 90, 180];

    listEl.innerHTML = '';

    segs.forEach((seg, idx) => {
        const card = document.createElement('div');
        card.className = 'stair-seg-card';

        // Fejléc: sorszám + "Törés ide" (szakasz kettévágása) + törlés
        const head = document.createElement('div');
        head.className = 'stair-seg-head';

        const title = document.createElement('span');
        title.className = 'stair-seg-title';
        title.textContent = idx === 0 ? '1. szakasz (induló)' : `${idx + 1}. szakasz (${idx}. törés)`;
        head.appendChild(title);

        const actions = document.createElement('div');
        actions.className = 'stair-seg-actions';

        if (segs.length < 10) {
            const splitBtn = document.createElement('button');
            splitBtn.type = 'button';
            splitBtn.className = 'stair-mini-btn';
            splitBtn.textContent = 'Törés ide';
            splitBtn.title = 'Töréspont beszúrása ennek a szakasznak a közepére';
            splitBtn.addEventListener('click', () => {
                const cur = getNormalizedStairSegments(f);
                const targetSeg = cur[idx];
                if (!targetSeg || cur.length >= 10) return;
                const halfLen = Math.max(25, Math.round(targetSeg.length / 2));
                const next = cur.map(s => ({ ...s }));
                next[idx].length = halfLen;
                next.splice(idx + 1, 0, {
                    length: halfLen,
                    width: targetSeg.width,
                    turnAngleDeg: 90
                });
                commitStairSegmentsChange(f, furnIndex, next, { saveHistory: true, immediateSync: true, rerender: true });
            });
            actions.appendChild(splitBtn);
        }

        if (segs.length > 1) {
            const delSegBtn = document.createElement('button');
            delSegBtn.type = 'button';
            delSegBtn.className = 'stair-mini-btn danger';
            delSegBtn.textContent = '×';
            delSegBtn.title = 'Szakasz törlése';
            delSegBtn.addEventListener('click', () => {
                const cur = getNormalizedStairSegments(f);
                if (cur.length <= 1) return;
                const next = cur.filter((_, i) => i !== idx).map((s, i) => ({
                    ...s,
                    turnAngleDeg: i === 0 ? 0 : s.turnAngleDeg
                }));
                commitStairSegmentsChange(f, furnIndex, next, { saveHistory: true, immediateSync: true, rerender: true });
            });
            actions.appendChild(delSegBtn);
        }

        head.appendChild(actions);
        card.appendChild(head);

        // Törésszög (csak a 2. szakasztól kezdve)
        if (idx > 0) {
            const angleField = document.createElement('div');
            angleField.className = 'stair-seg-field';
            const angleLbl = document.createElement('label');
            angleLbl.textContent = 'Törésszög (°)  [-180° balra … +180° jobbra]';
            const angleInput = document.createElement('input');
            angleInput.type = 'number';
            angleInput.min = '-180';
            angleInput.max = '180';
            angleInput.step = '5';
            angleInput.value = String(Math.round(seg.turnAngleDeg || 0));

            const chipsWrap = document.createElement('div');
            chipsWrap.className = 'stair-angle-presets';

            const updateChipHighlight = (val) => {
                chipsWrap.querySelectorAll('.stair-angle-chip').forEach(ch => {
                    ch.classList.toggle('active', Number(ch.dataset.deg) === Math.round(val));
                });
            };

            angleInput.addEventListener('input', (ev) => {
                const raw = parseFloat(ev.target.value);
                if (!Number.isFinite(raw)) return;
                const clamped = Math.max(-180, Math.min(180, raw));
                const cur = getNormalizedStairSegments(f);
                if (!cur[idx]) return;
                cur[idx].turnAngleDeg = clamped;
                updateChipHighlight(clamped);
                commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: false, immediateSync: false, rerender: false });
            });
            angleInput.addEventListener('change', () => {
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, true);
            });

            presets.forEach(deg => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'stair-angle-chip' + (Math.round(seg.turnAngleDeg || 0) === deg ? ' active' : '');
                chip.dataset.deg = String(deg);
                chip.textContent = (deg > 0 ? `+${deg}°` : `${deg}°`);
                chip.addEventListener('click', () => {
                    const cur = getNormalizedStairSegments(f);
                    if (!cur[idx]) return;
                    cur[idx].turnAngleDeg = deg;
                    angleInput.value = String(deg);
                    updateChipHighlight(deg);
                    commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: true, immediateSync: true, rerender: false });
                });
                chipsWrap.appendChild(chip);
            });

            angleField.appendChild(angleLbl);
            angleField.appendChild(angleInput);
            angleField.appendChild(chipsWrap);
            card.appendChild(angleField);
        }

        // Hossz és Szélesség külön szerkesztése az adott szakaszon
        const grid = document.createElement('div');
        grid.className = 'stair-seg-grid';

        const lenField = document.createElement('div');
        lenField.className = 'stair-seg-field';
        const lenLbl = document.createElement('label');
        lenLbl.textContent = `Hossz (${unitLabel})`;
        const lenInput = document.createElement('input');
        lenInput.type = 'number';
        lenInput.min = String(Math.round(20 * factor));
        lenInput.max = String(Math.round(800 * factor));
        lenInput.step = String(Math.max(1, Math.round(5 * factor)));
        lenInput.value = String(Math.round(seg.length * factor));
        lenInput.addEventListener('input', (ev) => {
            const val = parseFloat(ev.target.value);
            if (!Number.isFinite(val)) return;
            const pxVal = Math.max(20, Math.min(800, val / factor));
            const cur = getNormalizedStairSegments(f);
            if (!cur[idx]) return;
            cur[idx].length = pxVal;
            commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: false, immediateSync: false, rerender: false });
        });
        lenInput.addEventListener('change', () => {
            if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, true);
        });
        lenField.appendChild(lenLbl);
        lenField.appendChild(lenInput);

        const widField = document.createElement('div');
        widField.className = 'stair-seg-field';
        const widLbl = document.createElement('label');
        widLbl.textContent = `Szélesség (${unitLabel})`;
        const widInput = document.createElement('input');
        widInput.type = 'number';
        widInput.min = String(Math.round(20 * factor));
        widInput.max = String(Math.round(400 * factor));
        widInput.step = String(Math.max(1, Math.round(5 * factor)));
        widInput.value = String(Math.round(seg.width * factor));
        widInput.addEventListener('input', (ev) => {
            const val = parseFloat(ev.target.value);
            if (!Number.isFinite(val)) return;
            const pxVal = Math.max(20, Math.min(400, val / factor));
            const cur = getNormalizedStairSegments(f);
            if (!cur[idx]) return;
            cur[idx].width = pxVal;
            commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: false, immediateSync: false, rerender: false });
        });
        widInput.addEventListener('change', () => {
            if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, true);
        });
        widField.appendChild(widLbl);
        widField.appendChild(widInput);

        grid.appendChild(lenField);
        grid.appendChild(widField);
        card.appendChild(grid);

        listEl.appendChild(card);
    });
}

const addStairBreakBtn = document.getElementById('addStairBreakBtn');
if (addStairBreakBtn) {
    addStairBreakBtn.addEventListener('click', () => {
        if (!selectedElement || selectedElement.type !== 'furniture') return;
        const idx = selectedElement.index;
        const f = furnitures[idx];
        if (!f || typeof isStairType !== 'function' || !isStairType(f.type)) return;
        const cur = getNormalizedStairSegments(f);
        if (cur.length >= 10) return;
        const last = cur[cur.length - 1];
        const next = cur.map(s => ({ ...s }));
        next.push({
            length: Math.max(40, Math.round(last.length * 0.75)),
            width: last.width,
            turnAngleDeg: 90
        });
        commitStairSegmentsChange(f, idx, next, { saveHistory: true, immediateSync: true, rerender: true });
    });
}
