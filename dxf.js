// ============================================================================
// 13. HÉT: MÉRNÖKI, SZABVÁNYOS DXF (AutoCAD R12 / AC1009) CAD EXPORT
// ============================================================================

const DXFExporter = {
    // Szabványos építészeti rétegek (ASCII rétegnevek a teljes CAD kompatibilitáshoz)
    LAYERS: [
        { name: '0',           color: 7,  ltype: 'CONTINUOUS' },
        { name: 'FALAK',       color: 7,  ltype: 'CONTINUOUS' },
        { name: 'FAL_TENGELY', color: 8,  ltype: 'DASHED'     },
        { name: 'ABLAKOK',     color: 4,  ltype: 'CONTINUOUS' },
        { name: 'AJTOK',       color: 30, ltype: 'CONTINUOUS' },
        { name: 'BUTOROK',     color: 3,  ltype: 'CONTINUOUS' },
        { name: 'FELIRATOK',   color: 5,  ltype: 'CONTINUOUS' }
    ],

    // 7-bit ASCII DXF Unicode escape (\U+XXXX), hogy a magyar ékezetek minden CAD programban hibátlanul jelenjenek meg
    encodeDxfText(str) {
        const s = String(str || '');
        let out = '';
        for (let i = 0; i < s.length; i++) {
            const code = s.charCodeAt(i);
            if (code >= 32 && code <= 126) {
                out += s[i];
            } else if (code > 126) {
                out += '\\U+' + code.toString(16).toUpperCase().padStart(4, '0');
            }
        }
        return out;
    },

    fmt(num) {
        if (!Number.isFinite(num)) return '0.0000';
        const v = Math.abs(num) < 1e-7 ? 0 : num;
        return v.toFixed(4);
    },

    normalizeDeg(deg) {
        let a = deg % 360;
        if (a < 0) a += 360;
        return a;
    },

    sanitizeFilename(name) {
        const base = String(name || 'alaprajz')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '');
        return base || 'alaprajz';
    },

    // --- DXF Entitás-építő segédfüggvények ---
    addLine(lines, layer, x1, y1, x2, y2, ltype = null) {
        lines.push('0', 'LINE', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '10', this.fmt(x1),
            '20', this.fmt(y1),
            '30', '0.0000',
            '11', this.fmt(x2),
            '21', this.fmt(y2),
            '31', '0.0000'
        );
    },

    addPolyline(lines, layer, points, closed = true, ltype = null) {
        if (!points || points.length < 2) return;
        lines.push('0', 'POLYLINE', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '66', '1',
            '10', '0.0000',
            '20', '0.0000',
            '30', '0.0000',
            '70', closed ? '1' : '0'
        );
        for (let i = 0; i < points.length; i++) {
            lines.push(
                '0', 'VERTEX',
                '8', layer,
                '10', this.fmt(points[i].x),
                '20', this.fmt(points[i].y),
                '30', '0.0000'
            );
        }
        lines.push('0', 'SEQEND', '8', layer);
    },

    addCircle(lines, layer, cx, cy, radius, ltype = null) {
        if (!Number.isFinite(radius) || radius <= 0.01) return;
        lines.push('0', 'CIRCLE', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '10', this.fmt(cx),
            '20', this.fmt(cy),
            '30', '0.0000',
            '40', this.fmt(radius)
        );
    },

    addArc(lines, layer, cx, cy, radius, startDeg, endDeg, ltype = null) {
        if (!Number.isFinite(radius) || radius <= 0.01) return;
        lines.push('0', 'ARC', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '10', this.fmt(cx),
            '20', this.fmt(cy),
            '30', '0.0000',
            '40', this.fmt(radius),
            '50', this.fmt(this.normalizeDeg(startDeg)),
            '51', this.fmt(this.normalizeDeg(endDeg))
        );
    },

    addText(lines, layer, x, y, text, height = 14, rotationDeg = 0, centered = true) {
        const encoded = this.encodeDxfText(text);
        if (!encoded) return;
        lines.push(
            '0', 'TEXT',
            '8', layer,
            '7', 'STANDARD',
            '10', this.fmt(x),
            '20', this.fmt(y),
            '30', '0.0000',
            '40', this.fmt(height),
            '1', encoded,
            '50', this.fmt(this.normalizeDeg(rotationDeg))
        );
        if (centered) {
            lines.push(
                '72', '1',
                '11', this.fmt(x),
                '21', this.fmt(y),
                '31', '0.0000',
                '73', '2'
            );
        }
    },

    // --- KIVÁGÁSI INTERVALLUMOK ÖSSZEFÉSÜLÉSE EGY FAL MENTÉN ---
    computeSolidWallSegments(wallLength, openings) {
        if (!openings || openings.length === 0) {
            return [[0, wallLength]];
        }
        const cuts = openings
            .map(o => {
                const center = (o.position || 0.5) * wallLength;
                const half = (o.length || 50) / 2;
                return [Math.max(0, center - half), Math.min(wallLength, center + half)];
            })
            .filter(([a, b]) => b - a > 0.5)
            .sort((a, b) => a[0] - b[0]);

        if (cuts.length === 0) return [[0, wallLength]];

        const merged = [cuts[0]];
        for (let i = 1; i < cuts.length; i++) {
            const last = merged[merged.length - 1];
            if (cuts[i][0] <= last[1] + 0.5) {
                last[1] = Math.max(last[1], cuts[i][1]);
            } else {
                merged.push(cuts[i]);
            }
        }

        const segments = [];
        let cursor = 0;
        for (let i = 0; i < merged.length; i++) {
            const [cStart, cEnd] = merged[i];
            if (cStart - cursor > 0.5) {
                segments.push([cursor, cStart]);
            }
            cursor = Math.max(cursor, cEnd);
        }
        if (wallLength - cursor > 0.5) {
            segments.push([cursor, wallLength]);
        }
        return segments;
    },

    // --- FŐ DXF GENERÁTOR ---
    generateDXF(floorData = null, options = {}) {
        const cmPerPx = (typeof CM_PER_PX !== 'undefined' && CM_PER_PX > 0) ? CM_PER_PX : 2;
        const srcNodes = (floorData && floorData.nodes) ? floorData.nodes : (typeof nodes !== 'undefined' ? nodes : []);
        const srcWalls = (floorData && floorData.walls) ? floorData.walls : (typeof walls !== 'undefined' ? walls : []);
        const srcWindows = (floorData && floorData.windows) ? floorData.windows : (typeof windows !== 'undefined' ? windows : []);
        const srcDoors = (floorData && floorData.doors) ? floorData.doors : (typeof doors !== 'undefined' ? doors : []);
        const srcFurns = (floorData && floorData.furnitures) ? floorData.furnitures : (typeof furnitures !== 'undefined' ? furnitures : []);

        const planTitle = options.planName || (typeof currentPlanName !== 'undefined' ? currentPlanName : 'Alaprajz');
        const floorNum = (options.floorIndex !== undefined ? options.floorIndex : (typeof currentFloor !== 'undefined' ? currentFloor : 0)) + 1;

        // 1. Teljes befoglaló keret (bounding box) meghatározása pixelben a tiszta CAD origóhoz
        let minPxX = Infinity, maxPxX = -Infinity;
        let minPxY = Infinity, maxPxY = -Infinity;

        const expandPx = (x, y, pad = 0) => {
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            if (x - pad < minPxX) minPxX = x - pad;
            if (x + pad > maxPxX) maxPxX = x + pad;
            if (y - pad < minPxY) minPxY = y - pad;
            if (y + pad > maxPxY) maxPxY = y + pad;
        };

        srcWalls.forEach(w => {
            const n1 = srcNodes[w.startNode];
            const n2 = srcNodes[w.endNode];
            const pad = (w.thickness || 20) / 2;
            if (n1) expandPx(n1.x, n1.y, pad);
            if (n2) expandPx(n2.x, n2.y, pad);
        });

        srcFurns.forEach(f => {
            if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
                const geom = computeParametricStairGeometry(f);
                const ang = f.angle || 0;
                const cosA = Math.cos(ang), sinA = Math.sin(ang);
                const pushLocal = (lx, ly) => expandPx(f.x + lx * cosA - ly * sinA, f.y + lx * sinA + ly * cosA, 2);
                geom.flights.forEach(fl => fl.corners.forEach(c => pushLocal(c.x, c.y)));
                geom.landings.forEach(la => la.poly.forEach(c => pushLocal(c.x, c.y)));
                return;
            }
            const dims = (typeof getFurnitureDimensions === 'function')
                ? getFurnitureDimensions(f)
                : { w: f.w || 60, h: f.h || 60 };
            const r = Math.hypot(dims.w, dims.h) / 2;
            expandPx(f.x, f.y, r);
        });

        if (!Number.isFinite(minPxX)) {
            minPxX = 0; maxPxX = 500;
            minPxY = 0; maxPxY = 350;
        }

        // Canvas (Y lefelé) -> Mérnöki CAD (Y felfelé, 1 egység = 1 cm, bal alsó sarok (0, 0) körül)
        const originPxX = minPxX;
        const originPxY = maxPxY;
        const toCad = (wx, wy) => ({
            x: (wx - originPxX) * cmPerPx,
            y: (originPxY - wy) * cmPerPx
        });

        // Végső CAD extents követése az $EXTMIN / $EXTMAX headerhez
        let extMinX = Infinity, extMinY = Infinity;
        let extMaxX = -Infinity, extMaxY = -Infinity;
        const trackCad = (pt) => {
            if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
            if (pt.x < extMinX) extMinX = pt.x;
            if (pt.x > extMaxX) extMaxX = pt.x;
            if (pt.y < extMinY) extMinY = pt.y;
            if (pt.y > extMaxY) extMaxY = pt.y;
        };

        const entityLines = [];

        // --------------------------------------------------------------------
        // 2. FALAK (kivágott tömör kontúrpoligonok + fal tengely + hosszméret)
        // --------------------------------------------------------------------
        srcWalls.forEach((wall, wallIdx) => {
            const n1 = srcNodes[wall.startNode];
            const n2 = srcNodes[wall.endNode];
            if (!n1 || !n2) return;

            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const len = Math.hypot(dx, dy);
            if (len < 1) return;

            const ux = dx / len;
            const uy = dy / len;
            const nx = -uy;
            const ny = ux;
            const halfT = (wall.thickness || 20) / 2;

            // Fal középvonal (FAL_TENGELY réteg)
            const c1 = toCad(n1.x, n1.y);
            const c2 = toCad(n2.x, n2.y);
            trackCad(c1);
            trackCad(c2);
            this.addLine(entityLines, 'FAL_TENGELY', c1.x, c1.y, c2.x, c2.y, 'DASHED');

            // Az ezen a falon lévő nyílászárók kigyűjtése kivágáshoz
            const wallOpenings = [];
            srcWindows.forEach(win => {
                if (win && win.wallIndex === wallIdx) wallOpenings.push(win);
            });
            srcDoors.forEach(door => {
                if (door && door.wallIndex === wallIdx) wallOpenings.push(door);
            });

            const segments = this.computeSolidWallSegments(len, wallOpenings);
            segments.forEach(([s0, s1]) => {
                const p1x = n1.x + ux * s0;
                const p1y = n1.y + uy * s0;
                const p2x = n1.x + ux * s1;
                const p2y = n1.y + uy * s1;

                const poly = [
                    toCad(p1x + nx * halfT, p1y + ny * halfT),
                    toCad(p2x + nx * halfT, p2y + ny * halfT),
                    toCad(p2x - nx * halfT, p2y - ny * halfT),
                    toCad(p1x - nx * halfT, p1y - ny * halfT)
                ];
                poly.forEach(trackCad);
                this.addPolyline(entityLines, 'FALAK', poly, true);
            });

            // Fal hosszméret felirat (cm-ben, olvasható irányban a fal mentén)
            const lenCm = Math.round(len * cmPerPx);
            if (lenCm >= 20) {
                const midX = (n1.x + n2.x) / 2;
                const midY = (n1.y + n2.y) / 2;
                const labelOffsetPx = halfT + 14;
                const labelCad = toCad(midX + nx * labelOffsetPx, midY + ny * labelOffsetPx);
                let textDeg = Math.atan2(c2.y - c1.y, c2.x - c1.x) * (180 / Math.PI);
                if (textDeg > 90 || textDeg <= -90) textDeg += 180;
                trackCad(labelCad);
                this.addText(entityLines, 'FELIRATOK', labelCad.x, labelCad.y, `${lenCm} cm`, 12, textDeg, true);
            }
        });

        // --------------------------------------------------------------------
        // 3. ABLAKOK (káva + keret + dupla üvegezés az ABLAKOK rétegen)
        // --------------------------------------------------------------------
        srcWindows.forEach(win => {
            const w = srcWalls[win.wallIndex];
            if (!w) return;
            const n1 = srcNodes[w.startNode];
            const n2 = srcNodes[w.endNode];
            if (!n1 || !n2) return;

            const cx = n1.x + (n2.x - n1.x) * win.position;
            const cy = n1.y + (n2.y - n1.y) * win.position;
            const angle = Math.atan2(n2.y - n1.y, n2.x - n1.x);
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);
            const t = w.thickness || 20;
            const halfT = t / 2;
            const halfL = (win.length || 60) / 2;
            const glassOff = Math.max(1, t / 5);

            const localToCad = (lx, ly) => {
                const wx = cx + lx * cosA - ly * sinA;
                const wy = cy + lx * sinA + ly * cosA;
                const pt = toCad(wx, wy);
                trackCad(pt);
                return pt;
            };

            // Külső kontúr (tok + külső/belső párkány)
            const frame = [
                localToCad(-halfL, -halfT),
                localToCad(halfL, -halfT),
                localToCad(halfL, halfT),
                localToCad(-halfL, halfT)
            ];
            this.addPolyline(entityLines, 'ABLAKOK', frame, true);

            // Dupla üvegezési vonalak
            const g1a = localToCad(-halfL, -glassOff);
            const g1b = localToCad(halfL, -glassOff);
            const g2a = localToCad(-halfL, glassOff);
            const g2b = localToCad(halfL, glassOff);
            this.addLine(entityLines, 'ABLAKOK', g1a.x, g1a.y, g1b.x, g1b.y);
            this.addLine(entityLines, 'ABLAKOK', g2a.x, g2a.y, g2b.x, g2b.y);
        });

        // --------------------------------------------------------------------
        // 4. AJTÓK (ajtófélfák + nyitott ajtólap + 90°-os szaggatott ARC)
        // --------------------------------------------------------------------
        srcDoors.forEach(door => {
            const w = srcWalls[door.wallIndex];
            if (!w) return;
            const n1 = srcNodes[w.startNode];
            const n2 = srcNodes[w.endNode];
            if (!n1 || !n2) return;

            const cx = n1.x + (n2.x - n1.x) * door.position;
            const cy = n1.y + (n2.y - n1.y) * door.position;
            const rotation = door.doorRotation || 0;
            const isFlipped = (rotation === 1 || rotation === 3);
            const isMirrored = (rotation === 2 || rotation === 3);
            const baseAngle = Math.atan2(n2.y - n1.y, n2.x - n1.x);
            const angle = isFlipped ? baseAngle + Math.PI : baseAngle;
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);

            const t = w.thickness || 20;
            const halfT = t / 2;
            const doorLen = door.length || 50;
            const halfL = doorLen / 2;

            const localToCad = (lx, ly) => {
                const mx = isMirrored ? -lx : lx;
                const wx = cx + mx * cosA - ly * sinA;
                const wy = cy + mx * sinA + ly * cosA;
                const pt = toCad(wx, wy);
                trackCad(pt);
                return pt;
            };

            // Két ajtófélfa (tok) a fal káváinál
            const jamb1a = localToCad(-halfL, -halfT);
            const jamb1b = localToCad(-halfL, halfT);
            const jamb2a = localToCad(halfL, -halfT);
            const jamb2b = localToCad(halfL, halfT);
            this.addLine(entityLines, 'AJTOK', jamb1a.x, jamb1a.y, jamb1b.x, jamb1b.y);
            this.addLine(entityLines, 'AJTOK', jamb2a.x, jamb2a.y, jamb2b.x, jamb2b.y);

            // Zsanér, zárt végpont és nyitott ajtólap végpont
            const hingeCad = jamb1a;
            const closedEndCad = jamb2a;
            const openEndCad = localToCad(-halfL, -halfT - doorLen);

            // Ajtólap
            this.addLine(entityLines, 'AJTOK', hingeCad.x, hingeCad.y, openEndCad.x, openEndCad.y);

            // 90°-os nyitási ív (szabványos DXF ARC, mindig pontosan a 90°-os irányba CCW)
            const aClosed = this.normalizeDeg(Math.atan2(closedEndCad.y - hingeCad.y, closedEndCad.x - hingeCad.x) * (180 / Math.PI));
            const aOpen = this.normalizeDeg(Math.atan2(openEndCad.y - hingeCad.y, openEndCad.x - hingeCad.x) * (180 / Math.PI));
            const diffCcw = (aOpen - aClosed + 360) % 360;
            const startDeg = diffCcw <= 180 ? aClosed : aOpen;
            const endDeg = diffCcw <= 180 ? aOpen : aClosed;

            const radiusCad = doorLen * cmPerPx;
            this.addArc(entityLines, 'AJTOK', hingeCad.x, hingeCad.y, radiusCad, startDeg, endDeg, 'DASHED');
        });

        // --------------------------------------------------------------------
        // 5. BÚTOROK (pontos méret + forgatás + részletek a BUTOROK rétegen)
        // --------------------------------------------------------------------
        srcFurns.forEach(f => {
            if (!f || !Number.isFinite(f.x) || !Number.isFinite(f.y)) return;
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

        // --------------------------------------------------------------------
        // 6. RAJZFEJ / SZINT-CÍMKE ÉS EXTENTS ZÁRÁS
        // --------------------------------------------------------------------
        if (!Number.isFinite(extMinX)) {
            extMinX = 0; extMinY = 0; extMaxX = 500; extMaxY = 500;
        }

        const titleY = extMinY - 36;
        const headerText = `${planTitle} - ${floorNum}. emelet (1 egyseg = 1 cm)`;
        this.addText(entityLines, 'FELIRATOK', extMinX, titleY, headerText, 16, 0, false);
        extMinY = Math.min(extMinY, titleY - 12);

        const padExt = 40;
        const limMinX = extMinX - padExt;
        const limMinY = extMinY - padExt;
        const limMaxX = extMaxX + padExt;
        const limMaxY = extMaxY + padExt;

        // --------------------------------------------------------------------
        // 7. TELJES SZABVÁNYOS R12 DXF ÖSSZEÁLLÍTÁSA
        // --------------------------------------------------------------------
        const out = [];

        // HEADER SZEKCIÓ
        out.push(
            '0', 'SECTION',
            '2', 'HEADER',
            '9', '$ACADVER',
            '1', 'AC1009',
            '9', '$MEASUREMENT',
            '70', '1',
            '9', '$INSUNITS',
            '70', '5',
            '9', '$LUNITS',
            '70', '2',
            '9', '$LUPREC',
            '70', '2',
            '9', '$EXTMIN',
            '10', this.fmt(limMinX),
            '20', this.fmt(limMinY),
            '30', '0.0000',
            '9', '$EXTMAX',
            '10', this.fmt(limMaxX),
            '20', this.fmt(limMaxY),
            '30', '0.0000',
            '9', '$LIMMIN',
            '10', this.fmt(limMinX),
            '20', this.fmt(limMinY),
            '9', '$LIMMAX',
            '10', this.fmt(limMaxX),
            '20', this.fmt(limMaxY),
            '0', 'ENDSEC'
        );

        // TABLES SZEKCIÓ (LTYPE + LAYER + STYLE)
        out.push('0', 'SECTION', '2', 'TABLES');

        // Vonaltípusok (LTYPE)
        out.push(
            '0', 'TABLE',
            '2', 'LTYPE',
            '70', '2',
            '0', 'LTYPE',
            '2', 'CONTINUOUS',
            '70', '0',
            '3', 'Solid line',
            '72', '65',
            '73', '0',
            '40', '0.0000',
            '0', 'LTYPE',
            '2', 'DASHED',
            '70', '0',
            '3', 'Dashed __ __ __ __',
            '72', '65',
            '73', '2',
            '40', '24.0000',
            '49', '14.0000',
            '49', '-10.0000',
            '0', 'ENDTAB'
        );

        // Rétegek (LAYER)
        out.push(
            '0', 'TABLE',
            '2', 'LAYER',
            '70', String(this.LAYERS.length)
        );
        this.LAYERS.forEach(layer => {
            out.push(
                '0', 'LAYER',
                '2', layer.name,
                '70', '0',
                '62', String(layer.color),
                '6', layer.ltype
            );
        });
        out.push('0', 'ENDTAB');

        // Szövegstílus (STYLE)
        out.push(
            '0', 'TABLE',
            '2', 'STYLE',
            '70', '1',
            '0', 'STYLE',
            '2', 'STANDARD',
            '70', '0',
            '40', '0.0000',
            '41', '1.0000',
            '50', '0.0000',
            '71', '0',
            '42', '12.0000',
            '3', 'txt',
            '4', '',
            '0', 'ENDTAB'
        );

        out.push('0', 'ENDSEC');

        // BLOCKS SZEKCIÓ
        out.push('0', 'SECTION', '2', 'BLOCKS', '0', 'ENDSEC');

        // ENTITIES SZEKCIÓ
        out.push('0', 'SECTION', '2', 'ENTITIES');
        for (let i = 0; i < entityLines.length; i++) {
            out.push(entityLines[i]);
        }
        out.push('0', 'ENDSEC');

        // FÁJL VÉGE
        out.push('0', 'EOF');

        return out.join('\r\n') + '\r\n';
    },

    downloadCurrentFloorDXF() {
        const hasWalls = Array.isArray(walls) && walls.length > 0;
        const hasFurn = Array.isArray(furnitures) && furnitures.length > 0;

        if (!hasWalls && !hasFurn) {
            if (window.RealtimeManager && typeof RealtimeManager.showToast === 'function') {
                RealtimeManager.showToast('A jelenlegi szint üres, nincs exportálható elem a DXF fájlhoz.');
            } else {
                alert('A jelenlegi szint üres, nincs exportálható elem a DXF fájlhoz.');
            }
            return false;
        }

        const dxfContent = this.generateDXF();
        const planSlug = this.sanitizeFilename(typeof currentPlanName !== 'undefined' ? currentPlanName : 'alaprajz');
        const floorNum = (typeof currentFloor !== 'undefined' ? currentFloor : 0) + 1;
        const filename = `${planSlug}_${floorNum}_emelet.dxf`;

        const blob = new Blob([dxfContent], { type: 'application/dxf;charset=ascii' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        if (window.RealtimeManager && typeof RealtimeManager.showToast === 'function') {
            RealtimeManager.showToast(`Mérnöki DXF export elkészült: ${filename}`);
        }
        return true;
    }
};

window.DXFExporter = DXFExporter;
