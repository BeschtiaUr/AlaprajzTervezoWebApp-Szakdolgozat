// Parametrikus, többszakaszos lépcső geometria és konvex burok számítás

// Alapértelmezett vagy normalizált lépcső-szakasz lista egy lépcső elemhez
function getNormalizedStairSegments(f) {
    if (f && Array.isArray(f.stairSegments) && f.stairSegments.length > 0) {
        return f.stairSegments.slice(0, 10).map((seg, idx) => ({
            length: Math.max(20, Math.min(800, Number(seg.length) || 90)),
            width: Math.max(20, Math.min(400, Number(seg.width) || 50)),
            turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(seg.turnAngleDeg) || 0))
        }));
    }

    const baseW = (f && Number.isFinite(Number(f.w))) ? Number(f.w) : 50;
    const baseH = (f && Number.isFinite(Number(f.h))) ? Number(f.h) : 130;

    // Visszafelé kompatibilitás korábbi preset típusokra
    if (f && f.type === 'stairs_l_right') {
        const rw = Math.max(24, Math.min(baseW, baseH) * 0.46);
        return [
            { length: Math.max(30, baseH - rw), width: rw, turnAngleDeg: 0 },
            { length: Math.max(30, baseW - rw), width: rw, turnAngleDeg: 90 }
        ];
    }
    if (f && f.type === 'stairs_l_left') {
        const rw = Math.max(24, Math.min(baseW, baseH) * 0.46);
        return [
            { length: Math.max(30, baseH - rw), width: rw, turnAngleDeg: 0 },
            { length: Math.max(30, baseW - rw), width: rw, turnAngleDeg: -90 }
        ];
    }
    if (f && f.type === 'stairs_u') {
        const rw = Math.max(24, (baseW - 8) / 2);
        const len = Math.max(35, baseH - rw);
        return [
            { length: len, width: rw, turnAngleDeg: 0 },
            { length: len, width: rw, turnAngleDeg: 180 }
        ];
    }

    return [{ length: Math.max(20, baseH), width: Math.max(20, baseW), turnAngleDeg: 0 }];
}

// 2D pont-poligon teszt (konvex/egyszerű poligonhoz, Belső Séta és 2D hit-test számára)
function pointInPolygon2D(px, py, poly) {
    if (!poly || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

// 2D konvex burok (Monotone Chain) – tetszőleges szögű törésponti pihenő lefedéséhez
function computeConvexHull2D(points) {
    if (!points || points.length <= 3) return points ? [...points] : [];
    const pts = points.map(p => ({ x: p.x, y: p.y })).sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (let i = 0; i < pts.length; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) {
            lower.pop();
        }
        lower.push(pts[i]);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) {
            upper.pop();
        }
        upper.push(pts[i]);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
}

// Egységes parametrikus lépcső-geometria (tetszőleges számú és tetszőleges szögű töréssel)
// Lokális koordinátarendszerben (a lépcső (f.x, f.y) és f.angle köré) számol minden 2D/3D/DXF/Walk szegmenst.
function computeParametricStairGeometry(fOrSegments) {
    const segSpecs = Array.isArray(fOrSegments)
        ? fOrSegments
        : getNormalizedStairSegments(fOrSegments);

    const totalFlightLen = segSpecs.reduce((acc, s) => acc + Math.max(10, s.length), 0) || 1;
    const flights = [];
    const landings = [];
    const arrowPath = [];

    // Első kar indulópontja: (0, +firstLen/2), irány -Y (-PI/2), így egyenes lépcsőnél a közép (0, 0)
    let curX = 0;
    let curY = segSpecs[0].length / 2;
    let curAngle = -Math.PI / 2;
    let accLen = 0;

    for (let i = 0; i < segSpecs.length; i++) {
        const spec = segSpecs[i];
        const len = Math.max(20, spec.length);
        const width = Math.max(20, spec.width);
        const halfW = width / 2;

        if (i > 0) {
            const prevFlight = flights[flights.length - 1];
            const prevHalfW = prevFlight.width / 2;
            const turnDeg = spec.turnAngleDeg || 0;
            const turnRad = (turnDeg * Math.PI) / 180;
            const prevAngle = curAngle;
            const nextAngle = curAngle + turnRad;

            const u1x = Math.cos(prevAngle), u1y = Math.sin(prevAngle);
            const p1x = -u1y, p1y = u1x; // jobbra merőleges (Canvas-ban +90° = jobbra)
            const u2x = Math.cos(nextAngle), u2y = Math.sin(nextAngle);
            const p2x = -u2y, p2y = u2x;

            // Előző kar vége (2 sarok)
            const e1L = { x: prevFlight.endX - p1x * prevHalfW, y: prevFlight.endY - p1y * prevHalfW };
            const e1R = { x: prevFlight.endX + p1x * prevHalfW, y: prevFlight.endY + p1y * prevHalfW };

            let nextStartX, nextStartY, landPoly, landCenterX, landCenterY;
            const absTurn = Math.abs(turnDeg);

            if (absTurn >= 150) {
                // U-forduló (150°..180°): oldalirányú eltolás, hogy a két kar ne fedje egymást
                const sideSign = turnDeg >= 0 ? 1 : -1;
                const gap = 6;
                const landDepth = Math.max(26, Math.min(prevFlight.width, width) * 0.9);
                const lateralShift = prevHalfW + halfW + gap;

                const s2BaseX = prevFlight.endX + p1x * (sideSign * lateralShift);
                const s2BaseY = prevFlight.endY + p1y * (sideSign * lateralShift);
                nextStartX = s2BaseX;
                nextStartY = s2BaseY;

                const s2L = { x: nextStartX - p2x * halfW, y: nextStartY - p2y * halfW };
                const s2R = { x: nextStartX + p2x * halfW, y: nextStartY + p2y * halfW };

                // Pihenő kinyúlása előre az 1. kar irányában (landDepth)
                const far1L = { x: e1L.x + u1x * landDepth, y: e1L.y + u1y * landDepth };
                const far1R = { x: e1R.x + u1x * landDepth, y: e1R.y + u1y * landDepth };
                const far2L = { x: s2L.x + u1x * landDepth, y: s2L.y + u1y * landDepth };
                const far2R = { x: s2R.x + u1x * landDepth, y: s2R.y + u1y * landDepth };

                landPoly = computeConvexHull2D([e1L, e1R, s2L, s2R, far1L, far1R, far2L, far2R]);
                landCenterX = (prevFlight.endX + nextStartX) / 2 + u1x * (landDepth * 0.5);
                landCenterY = (prevFlight.endY + nextStartY) / 2 + u1y * (landDepth * 0.5);

                arrowPath.push(
                    { x: prevFlight.endX + u1x * (landDepth * 0.5), y: prevFlight.endY + u1y * (landDepth * 0.5) },
                    { x: nextStartX + u1x * (landDepth * 0.5), y: nextStartY + u1y * (landDepth * 0.5) }
                );
            } else {
                // Tetszőleges szögű törés (-149° .. +149°): közös csukló-pihenő, amely mindkét karhoz pontosan illeszkedik
                const pivotDist1 = Math.max(prevHalfW, halfW) * (absTurn > 10 ? 1.05 : 0.3);
                const pivotDist2 = Math.max(prevHalfW, halfW) * (absTurn > 10 ? 1.05 : 0.3);

                const pivotX = prevFlight.endX + u1x * pivotDist1;
                const pivotY = prevFlight.endY + u1y * pivotDist1;

                nextStartX = pivotX + u2x * pivotDist2;
                nextStartY = pivotY + u2y * pivotDist2;

                const s2L = { x: nextStartX - p2x * halfW, y: nextStartY - p2y * halfW };
                const s2R = { x: nextStartX + p2x * halfW, y: nextStartY + p2y * halfW };

                // Külső kanyarsarok hozzáadása, hogy 90°-nál szép szögletes sarokpihenő legyen
                const outerPts = [e1L, e1R, s2L, s2R];
                if (absTurn >= 15) {
                    const outSign = turnDeg > 0 ? -1 : 1; // Jobbra fordulásnál a bal oldal (-p) a külső sarok
                    const cornerX = pivotX + p1x * (outSign * prevHalfW) + u1x * (halfW * Math.sin(Math.abs(turnRad)));
                    const cornerY = pivotY + p1y * (outSign * prevHalfW) + u1y * (halfW * Math.sin(Math.abs(turnRad)));
                    outerPts.push({ x: cornerX, y: cornerY });
                }

                landPoly = computeConvexHull2D(outerPts);
                landCenterX = pivotX;
                landCenterY = pivotY;

                arrowPath.push({ x: pivotX, y: pivotY });
            }

            const landFrac = accLen / totalFlightLen;
            let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity;
            landPoly.forEach(pt => {
                if (pt.x < lMinX) lMinX = pt.x;
                if (pt.x > lMaxX) lMaxX = pt.x;
                if (pt.y < lMinY) lMinY = pt.y;
                if (pt.y > lMaxY) lMaxY = pt.y;
            });

            landings.push({
                index: i - 1,
                poly: landPoly,
                cx: landCenterX,
                cy: landCenterY,
                minX: lMinX, maxX: lMaxX, minY: lMinY, maxY: lMaxY,
                fHeight: landFrac,
                turnAngleDeg: turnDeg
            });

            curX = nextStartX;
            curY = nextStartY;
            curAngle = nextAngle;
        }

        const ux = Math.cos(curAngle), uy = Math.sin(curAngle);
        const px = -uy, py = ux;
        const startX = curX;
        const startY = curY;
        const endX = startX + ux * len;
        const endY = startY + uy * len;
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;

        const corners = [
            { x: startX - px * halfW, y: startY - py * halfW },
            { x: endX   - px * halfW, y: endY   - py * halfW },
            { x: endX   + px * halfW, y: endY   + py * halfW },
            { x: startX + px * halfW, y: startY + py * halfW }
        ];

        const fStart = accLen / totalFlightLen;
        accLen += len;
        const fEnd = accLen / totalFlightLen;

        flights.push({
            index: i,
            startX, startY, endX, endY, midX, midY,
            length: len,
            width,
            dirAngle: curAngle,
            ux, uy, px, py,
            corners,
            fStart,
            fEnd,
            turnAngleDeg: spec.turnAngleDeg || 0
        });

        if (i === 0) {
            arrowPath.push({ x: startX + ux * Math.min(10, len * 0.2), y: startY + uy * Math.min(10, len * 0.2) });
        }
        if (i === segSpecs.length - 1) {
            arrowPath.push({ x: endX - ux * Math.min(10, len * 0.2), y: endY - uy * Math.min(10, len * 0.2) });
        }

        curX = endX;
        curY = endY;
    }

    // Teljes lokális bounding box
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    flights.forEach(fl => fl.corners.forEach(c => {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
    }));
    landings.forEach(la => la.poly.forEach(c => {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
    }));

    return {
        segments: segSpecs,
        flights,
        landings,
        arrowPath,
        bounds: { minX, maxX, minY, maxY }
    };
}
