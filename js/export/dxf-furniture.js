// DXF bútor-, lépcső- és kültéri szimbólumok generálása
Object.assign(DXFExporter, {
    appendFurnitureEntities(entityLines, srcFurns, toCad, trackCad, cmPerPx) {
        // Bútorok a BUTOROK rétegen (födém-módosítók nélkül)
        srcFurns.forEach(f => {
            if (!f || !Number.isFinite(f.x) || !Number.isFinite(f.y)) return;
            if (f.type === 'floor_slab' || f.type === 'floor_cutout') return;
            const dims = (typeof getFurnitureDimensions === 'function')
                ? getFurnitureDimensions(f)
                : { w: f.w || 60, h: f.h || 60 };
            const w = dims.w;
            const h = dims.h;
            const hw = w / 2;
            const hh = h / 2;
            const angle = f.angle || 0;
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);

            const localToCad = (lx, ly) => {
                const wx = f.x + lx * cosA - ly * sinA;
                const wy = f.y + lx * sinA + ly * cosA;
                const pt = toCad(wx, wy);
                trackCad(pt);
                return pt;
            };

            const addLocalRect = (x0, y0, rw, rh) => {
                const pts = [
                    localToCad(x0, y0),
                    localToCad(x0 + rw, y0),
                    localToCad(x0 + rw, y0 + rh),
                    localToCad(x0, y0 + rh)
                ];
                this.addPolyline(entityLines, 'BUTOROK', pts, true);
            };

            if (f.type === 'plant') {
                const c = localToCad(0, 0);
                const rOuter = Math.min(hw, hh) * cmPerPx;
                this.addCircle(entityLines, 'BUTOROK', c.x, c.y, rOuter);
                this.addCircle(entityLines, 'BUTOROK', c.x, c.y, rOuter * 0.55);
            } else if (f.type === 'toilet') {
                addLocalRect(-hw, -hh, w, h * 0.32);
                const bowlC = localToCad(0, hh * 0.25);
                const rBowl = Math.min(hw * 0.8, hh * 0.65) * cmPerPx;
                this.addCircle(entityLines, 'BUTOROK', bowlC.x, bowlC.y, rBowl);
            } else if (f.type === 'stairs' || f.type === 'stairs_l_right' || f.type === 'stairs_l_left' || f.type === 'stairs_u') {
                const geom = (typeof computeParametricStairGeometry === 'function')
                    ? computeParametricStairGeometry(f)
                    : null;

                if (geom) {
                    geom.landings.forEach(la => {
                        if (!la.poly || la.poly.length < 3) return;
                        this.addPolyline(entityLines, 'BUTOROK', la.poly.map(p => localToCad(p.x, p.y)), true);
                    });

                    geom.flights.forEach(fl => {
                        this.addPolyline(entityLines, 'BUTOROK', fl.corners.map(p => localToCad(p.x, p.y)), true);
                        const steps = Math.max(4, Math.round(fl.length / 10));
                        const halfW = fl.width / 2;
                        for (let si = 1; si < steps; si++) {
                            const dist = (si / steps) * fl.length;
                            const cx = fl.startX + fl.ux * dist;
                            const cy = fl.startY + fl.uy * dist;
                            const sa = localToCad(cx - fl.px * halfW, cy - fl.py * halfW);
                            const sb = localToCad(cx + fl.px * halfW, cy + fl.py * halfW);
                            this.addLine(entityLines, 'BUTOROK', sa.x, sa.y, sb.x, sb.y);
                        }
                    });

                    const pts = geom.arrowPath || [];
                    for (let pi = 0; pi < pts.length - 1; pi++) {
                        const a = localToCad(pts[pi].x, pts[pi].y);
                        const b = localToCad(pts[pi + 1].x, pts[pi + 1].y);
                        this.addLine(entityLines, 'BUTOROK', a.x, a.y, b.x, b.y);
                    }
                }
            } else {
                // Fő külső kontúr
                addLocalRect(-hw, -hh, w, h);

                // Típus-specifikus építészeti szimbólum-részletek
                if (f.type === 'sofa') {
                    addLocalRect(-hw, -hh, w, h * 0.28);
                    addLocalRect(-hw, -hh + h * 0.28, w * 0.18, h * 0.72);
                    addLocalRect(hw - w * 0.18, -hh + h * 0.28, w * 0.18, h * 0.72);
                } else if (f.type === 'armchair') {
                    addLocalRect(-hw, -hh, w, h * 0.28);
                    addLocalRect(-hw, -hh, w * 0.22, h);
                    addLocalRect(hw - w * 0.22, -hh, w * 0.22, h);
                } else if (f.type === 'bed') {
                    addLocalRect(-hw * 0.85, -hh * 0.88, w * 0.36, h * 0.2);
                    addLocalRect(hw * 0.12, -hh * 0.88, w * 0.36, h * 0.2);
                } else if (f.type === 'stove') {
                    const r = Math.min(w, h) * 0.16 * cmPerPx;
                    [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(([ox, oy]) => {
                        const bc = localToCad(ox * hw, oy * hh);
                        this.addCircle(entityLines, 'BUTOROK', bc.x, bc.y, r);
                    });
                } else if (f.type === 'bathtub') {
                    addLocalRect(-hw * 0.85, -hh * 0.78, w * 0.85, h * 0.78);
                } else if (f.type === 'fireplace') {
                    // Kandalló belső tűztere és hátsó párkányvonal
                    const boxW = w * 0.56;
                    const boxH = h * 0.52;
                    addLocalRect(-boxW / 2, hh - boxH, boxW, boxH);
                    const p1 = localToCad(-hw, -hh + h * 0.24);
                    const p2 = localToCad(hw, -hh + h * 0.24);
                    this.addLine(entityLines, 'BUTOROK', p1.x, p1.y, p2.x, p2.y);
                } else if (f.type === 'kitchen_counter') {
                    const a = localToCad(-hw, hh - 3);
                    const b = localToCad(hw, hh - 3);
                    this.addLine(entityLines, 'BUTOROK', a.x, a.y, b.x, b.y);
                } else if (f.type === 'kitchen_sink') {
                    addLocalRect(-hw + 3, -hh + 4, w * 0.62, h - 8);
                    const tapA = localToCad(-hw + 3 + w * 0.31, -hh + 2.5);
                    const tapB = localToCad(-hw + 3 + w * 0.31, -hh + 10);
                    this.addLine(entityLines, 'BUTOROK', tapA.x, tapA.y, tapB.x, tapB.y);
                } else if (f.type === 'cooktop') {
                    const r = Math.min(w, h) * 0.15 * cmPerPx;
                    [[-0.46, -0.42], [0.46, -0.42], [-0.46, 0.34], [0.46, 0.34]].forEach(([ox, oy]) => {
                        const bc = localToCad(ox * hw, oy * hh);
                        this.addCircle(entityLines, 'BUTOROK', bc.x, bc.y, r);
                    });
                } else if (f.type === 'bookshelf') {
                    const a = localToCad(-hw + 3, 0);
                    const b = localToCad(hw - 3, 0);
                    this.addLine(entityLines, 'BUTOROK', a.x, a.y, b.x, b.y);
                } else if (f.type === 'rug') {
                    addLocalRect(-hw + 6, -hh + 6, Math.max(4, w - 12), Math.max(4, h - 12));
                } else if (f.type === 'wardrobe') {
                    const a = localToCad(0, -hh);
                    const b = localToCad(0, hh);
                    this.addLine(entityLines, 'BUTOROK', a.x, a.y, b.x, b.y);
                } else if (f.type === 'fridge') {
                    const a = localToCad(-hw, hh * 0.65);
                    const b = localToCad(hw, hh * 0.65);
                    this.addLine(entityLines, 'BUTOROK', a.x, a.y, b.x, b.y);
                } else if (f.type === 'desk') {
                    const chairC = localToCad(0, hh + 8);
                    this.addCircle(entityLines, 'BUTOROK', chairC.x, chairC.y, Math.min(w, h) * 0.28 * cmPerPx);
                } else if (f.type === 'tree_deciduous' || f.type === 'tree_pine' || f.type === 'bush') {
                    const tc = localToCad(0, 0);
                    const tr = Math.min(hw, hh) * 0.92 * cmPerPx;
                    this.addCircle(entityLines, 'BUTOROK', tc.x, tc.y, tr);
                    this.addCircle(entityLines, 'BUTOROK', tc.x, tc.y, Math.max(2, tr * 0.16));
                } else if (f.type === 'swing') {
                    const bA = localToCad(-hw + 3, 0);
                    const bB = localToCad(hw - 3, 0);
                    this.addLine(entityLines, 'BUTOROK', bA.x, bA.y, bB.x, bB.y);
                    const sW = Math.min(20, w * 0.22);
                    const sH = Math.min(14, h * 0.28);
                    addLocalRect(-w * 0.2 - sW / 2, -sH / 2, sW, sH);
                    addLocalRect(w * 0.2 - sW / 2, -sH / 2, sW, sH);
                } else if (f.type === 'sandbox') {
                    const rim = Math.max(5, Math.min(w, h) * 0.11);
                    addLocalRect(-hw + rim, -hh + rim, Math.max(4, w - rim * 2), Math.max(4, h - rim * 2));
                } else if (f.type === 'bench') {
                    addLocalRect(-hw, -hh, w, h * 0.28);
                } else if (f.type === 'grill') {
                    const gc = localToCad(hw * 0.18, 0);
                    this.addCircle(entityLines, 'BUTOROK', gc.x, gc.y, Math.min(hw, hh) * 0.85 * cmPerPx);
                }
            }

            // Bútor megnevezés felirat (FELIRATOK réteg)
            const catalog = (typeof FURNITURE_CATALOG !== 'undefined') ? FURNITURE_CATALOG : {};
            const meta = catalog[f.type];
            if (meta && meta.label) {
                const centerCad = localToCad(0, 0);
                let deg = -(angle * 180) / Math.PI;
                deg = this.normalizeDeg(deg);
                if (deg > 90 && deg <= 270) deg = this.normalizeDeg(deg + 180);
                this.addText(entityLines, 'FELIRATOK', centerCad.x, centerCad.y, meta.label, 9, deg, true);
            }
        });

    }
});
