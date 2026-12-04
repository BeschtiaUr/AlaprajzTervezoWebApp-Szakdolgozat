// DXF fal-, ablak- és ajtó-entitások generálása
Object.assign(DXFExporter, {
    appendArchitectureEntities(entityLines, srcNodes, srcWalls, srcWindows, srcDoors, toCad, trackCad, cmPerPx) {
        // FALAK (kivágott tömör kontúrpoligonok + fal tengely + hosszméret)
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

        // ABLAKOK (káva + keret + dupla üvegezés az ABLAKOK rétegen)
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

        // AJTÓK (ajtófélfák + nyitott ajtólap + 90°-os szaggatott ARC)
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

    },

    generateDXF(floorData = null, options = {}) {
        const cmPerPx = (typeof CM_PER_PX !== 'undefined' && CM_PER_PX > 0) ? CM_PER_PX : 2;
        const srcNodes = (floorData && floorData.nodes) ? floorData.nodes : (typeof nodes !== 'undefined' ? nodes : []);
        const srcWalls = (floorData && floorData.walls) ? floorData.walls : (typeof walls !== 'undefined' ? walls : []);
        const srcWindows = (floorData && floorData.windows) ? floorData.windows : (typeof windows !== 'undefined' ? windows : []);
        const srcDoors = (floorData && floorData.doors) ? floorData.doors : (typeof doors !== 'undefined' ? doors : []);
        const srcFurns = (floorData && floorData.furnitures) ? floorData.furnitures : (typeof furnitures !== 'undefined' ? furnitures : []);

        const planTitle = options.planName || (typeof currentPlanName !== 'undefined' ? currentPlanName : 'Alaprajz');
        const floorNum = (options.floorIndex !== undefined ? options.floorIndex : (typeof currentFloor !== 'undefined' ? currentFloor : 0)) + 1;

        // Teljes befoglaló keret (bounding box) meghatározása pixelben a tiszta CAD origóhoz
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

        this.appendArchitectureEntities(entityLines, srcNodes, srcWalls, srcWindows, srcDoors, toCad, trackCad, cmPerPx);
        this.appendFurnitureEntities(entityLines, srcFurns, toCad, trackCad, cmPerPx);
        return this.assembleR12Document(entityLines, extMinX, extMinY, extMaxX, extMaxY, planTitle, floorNum);
    }
});
