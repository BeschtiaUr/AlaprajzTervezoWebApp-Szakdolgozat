// Zárt falak által határolt helyiségek felismerése és zóna-ellenőrzés

const _enclosedRoomsCache = new Map();
const _effectiveFloorCache = new Map();
const _ROOM_CACHE_LIMIT = 24;

function buildWallsGeometryKey(srcNodes, srcWalls) {
    if (!Array.isArray(srcNodes) || !Array.isArray(srcWalls) || srcWalls.length === 0) return 'empty';
    let out = `${srcWalls.length}:`;
    for (let i = 0; i < srcWalls.length; i++) {
        const w = srcWalls[i];
        if (!w) continue;
        const a = srcNodes[w.startNode];
        const b = srcNodes[w.endNode];
        if (!a || !b) continue;
        out += `${Math.round(a.x * 10)},${Math.round(a.y * 10)},${Math.round(b.x * 10)},${Math.round(b.y * 10)};`;
    }
    return out;
}

function getEnclosedWallPolygons(srcNodes = nodes, srcWalls = walls) {
    if (!Array.isArray(srcNodes) || !Array.isArray(srcWalls) || srcWalls.length < 3) return [];

    const geomKey = buildWallsGeometryKey(srcNodes, srcWalls);
    if (_enclosedRoomsCache.has(geomKey)) {
        return _enclosedRoomsCache.get(geomKey);
    }

    // Nyers falszakaszok összegyűjtése
    const rawSegs = [];
    for (let i = 0; i < srcWalls.length; i++) {
        const w = srcWalls[i];
        if (!w) continue;
        const a = srcNodes[w.startNode];
        const b = srcNodes[w.endNode];
        if (!a || !b) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
        rawSegs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    if (rawSegs.length < 3) return [];

    // T-csatlakozások és kereszteződések felbontása elemi planáris élekre
    const splitParams = rawSegs.map(() => [0, 1]);
    const epsTol = 2.5;

    for (let i = 0; i < rawSegs.length; i++) {
        const s1 = rawSegs[i];
        const dx1 = s1.x2 - s1.x1, dy1 = s1.y2 - s1.y1;
        const len1Sq = dx1 * dx1 + dy1 * dy1;

        for (let j = i + 1; j < rawSegs.length; j++) {
            const s2 = rawSegs[j];
            const dx2 = s2.x2 - s2.x1, dy2 = s2.y2 - s2.y1;
            const len2Sq = dx2 * dx2 + dy2 * dy2;

            // Kereszteződés teszt
            const denom = dx1 * dy2 - dy1 * dx2;
            if (Math.abs(denom) > 1e-6) {
                const t = ((s2.x1 - s1.x1) * dy2 - (s2.y1 - s1.y1) * dx2) / denom;
                const u = ((s2.x1 - s1.x1) * dy1 - (s2.y1 - s1.y1) * dx1) / denom;
                if (t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4) {
                    splitParams[i].push(t);
                    splitParams[j].push(u);
                }
            }

            // T-csatlakozás: végpontok vetítése a másik szakasz belső részére
            const checkEndpointOnSeg = (px, py, seg, lenSq, targetIdx) => {
                const t = ((px - seg.x1) * (seg.x2 - seg.x1) + (py - seg.y1) * (seg.y2 - seg.y1)) / lenSq;
                if (t > 1e-3 && t < 1 - 1e-3) {
                    const qx = seg.x1 + t * (seg.x2 - seg.x1);
                    const qy = seg.y1 + t * (seg.y2 - seg.y1);
                    if (Math.hypot(px - qx, py - qy) <= epsTol) {
                        splitParams[targetIdx].push(t);
                    }
                }
            };
            checkEndpointOnSeg(s1.x1, s1.y1, s2, len2Sq, j);
            checkEndpointOnSeg(s1.x2, s1.y2, s2, len2Sq, j);
            checkEndpointOnSeg(s2.x1, s2.y1, s1, len1Sq, i);
            checkEndpointOnSeg(s2.x2, s2.y2, s1, len1Sq, i);
        }
    }

    // Csúcsok összevonása 2.5 px tűréssel és duplikált élek kiszűrése
    const verts = [];
    const getVertId = (x, y) => {
        for (let k = 0; k < verts.length; k++) {
            if (Math.hypot(verts[k].x - x, verts[k].y - y) <= epsTol) return k;
        }
        verts.push({ x, y });
        return verts.length - 1;
    };

    const edgeKeySet = new Set();
    const edges = [];
    for (let i = 0; i < rawSegs.length; i++) {
        const s = rawSegs[i];
        const ts = splitParams[i].sort((a, b) => a - b);
        const uniq = [ts[0]];
        for (let k = 1; k < ts.length; k++) {
            if (ts[k] - uniq[uniq.length - 1] > 1e-4) uniq.push(ts[k]);
        }
        for (let k = 0; k < uniq.length - 1; k++) {
            const t0 = uniq[k], t1 = uniq[k + 1];
            const ax = s.x1 + t0 * (s.x2 - s.x1), ay = s.y1 + t0 * (s.y2 - s.y1);
            const bx = s.x1 + t1 * (s.x2 - s.x1), by = s.y1 + t1 * (s.y2 - s.y1);
            const u = getVertId(ax, ay);
            const v = getVertId(bx, by);
            if (u === v) continue;
            const key = u < v ? `${u}_${v}` : `${v}_${u}`;
            if (!edgeKeySet.has(key)) {
                edgeKeySet.add(key);
                edges.push([u, v]);
            }
        }
    }

    // Zsákutca (1 fokszámú) falvégek iteratív lemetszése, hogy csak zárt hurkok maradjanak
    const adj = Array.from({ length: verts.length }, () => new Set());
    edges.forEach(([u, v]) => { adj[u].add(v); adj[v].add(u); });
    const queue = [];
    for (let i = 0; i < verts.length; i++) {
        if (adj[i].size === 1) queue.push(i);
    }
    while (queue.length > 0) {
        const u = queue.pop();
        if (adj[u].size !== 1) continue;
        const v = [...adj[u]][0];
        adj[u].delete(v);
        adj[v].delete(u);
        if (adj[v].size === 1) queue.push(v);
    }

    // Fél-él (Half-Edge) minimális tartomány-felismerés (Canvas Y-lefelé koordinátarendszerben)
    const halfEdges = [];
    const outgoing = Array.from({ length: verts.length }, () => []);
    const heMap = new Map();

    for (let u = 0; u < verts.length; u++) {
        adj[u].forEach(v => {
            if (u < v) {
                const id1 = halfEdges.length;
                const id2 = id1 + 1;
                const ang1 = Math.atan2(verts[v].y - verts[u].y, verts[v].x - verts[u].x);
                const ang2 = Math.atan2(verts[u].y - verts[v].y, verts[u].x - verts[v].x);
                halfEdges.push({ id: id1, from: u, to: v, twin: id2, angle: ang1, visited: false });
                halfEdges.push({ id: id2, from: v, to: u, twin: id1, angle: ang2, visited: false });
                outgoing[u].push(id1);
                outgoing[v].push(id2);
                heMap.set(`${u}_${v}`, id1);
                heMap.set(`${v}_${u}`, id2);
            }
        });
    }

    outgoing.forEach(list => {
        list.sort((a, b) => halfEdges[a].angle - halfEdges[b].angle);
    });

    const rooms = [];
    for (let i = 0; i < halfEdges.length; i++) {
        if (halfEdges[i].visited) continue;
        const cycle = [];
        let cur = i;
        let guard = 0;
        while (!halfEdges[cur].visited && guard < 2000) {
            guard++;
            halfEdges[cur].visited = true;
            cycle.push(verts[halfEdges[cur].from]);
            const v = halfEdges[cur].to;
            const twinId = halfEdges[cur].twin;
            const outList = outgoing[v];
            const idx = outList.indexOf(twinId);
            if (idx === -1) break;
            cur = outList[(idx - 1 + outList.length) % outList.length];
            if (cur === i) break;
        }
        if (cycle.length < 3) continue;

        // Előjeles terület (shoelace): Y-lefelé rendszerben a zárt belső helyiségek előjele POZITÍV
        let area2 = 0;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let k = 0; k < cycle.length; k++) {
            const p1 = cycle[k];
            const p2 = cycle[(k + 1) % cycle.length];
            area2 += (p1.x * p2.y - p2.x * p1.y);
            if (p1.x < minX) minX = p1.x;
            if (p1.x > maxX) maxX = p1.x;
            if (p1.y < minY) minY = p1.y;
            if (p1.y > maxY) maxY = p1.y;
        }
        const area = area2 * 0.5;
        if (area <= 120) continue; // Külső tartomány vagy túl kicsi hurok kizárva

        // Belső belső mintapontok gyűjtése (konkáv L/U helyiségekhez is)
        const interiorPts = [];
        let avgX = 0, avgY = 0;
        cycle.forEach(p => { avgX += p.x; avgY += p.y; });
        avgX /= cycle.length; avgY /= cycle.length;
        if (pointInPolygon2D(avgX, avgY, cycle)) {
            interiorPts.push({ x: avgX, y: avgY });
        }
        for (let k = 0; k < cycle.length; k++) {
            const p1 = cycle[k];
            const p2 = cycle[(k + 1) % cycle.length];
            const ex = p2.x - p1.x, ey = p2.y - p1.y;
            const eLen = Math.hypot(ex, ey);
            if (eLen < 4) continue;
            // Jobbra (belső) normális CW irányú ciklusnál Y-lefelé rendszerben: (-ey/len, ex/len)
            const nx = -ey / eLen, ny = ex / eLen;
            const mx = (p1.x + p2.x) * 0.5 + nx * 4;
            const my = (p1.y + p2.y) * 0.5 + ny * 4;
            if (pointInPolygon2D(mx, my, cycle)) {
                interiorPts.push({ x: mx, y: my });
                if (interiorPts.length >= 6) break;
            }
        }

        rooms.push({ poly: cycle, area, minX, maxX, minY, maxY, interiorPts });
    }

    if (_enclosedRoomsCache.size >= _ROOM_CACHE_LIMIT) {
        _enclosedRoomsCache.delete(_enclosedRoomsCache.keys().next().value);
    }
    _enclosedRoomsCache.set(geomKey, rooms);
    return rooms;
}

function isPointInAnyRoomPoly(px, py, rooms) {
    for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (px < r.minX || px > r.maxX || py < r.minY || py > r.maxY) continue;
        if (pointInPolygon2D(px, py, r.poly)) return true;
    }
    return false;
}

// Zóna fal-szabály ellenőrzése (indoor / outdoor / free)
// 'indoor': teljes egészében zárt falakon belül kell lennie
// 'outdoor': sehol sem lóghat be zárt falakon belülre (és nem foglalhat magába zárt helyiséget sem)
function validateGroundZonePlacement(rect, scope, srcNodes = nodes, srcWalls = walls) {
    if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y) || rect.w < 4 || rect.h < 4) {
        return { valid: false, reason: 'Túl kicsi kijelölt terület!' };
    }
    // Önálló talaj / födém bárhová elhelyezhető, falaktól teljesen függetlenül
    if (scope === 'free') {
        return { valid: true, reason: '' };
    }
    const rooms = getEnclosedWallPolygons(srcNodes, srcWalls);

    if (scope === 'indoor') {
        if (rooms.length === 0) {
            return { valid: false, reason: 'Belső padló csak zárt falakon belülre helyezhető el!' };
        }
    } else {
        if (rooms.length === 0) {
            return { valid: true, reason: '' };
        }
    }

    const ang = rect.angle || 0;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const toWorld = (lx, ly) => ({
        x: rect.x + lx * cosA - ly * sinA,
        y: rect.y + lx * sinA + ly * cosA
    });
    const toLocal = (wx, wy) => {
        const dx = wx - rect.x, dy = wy - rect.y;
        return { x: dx * cosA + dy * sinA, y: -dx * sinA + dy * cosA };
    };

    // Gyors befoglaló téglalap szűrés a részletes ponttesztek előtt
    const c0 = toWorld(-rect.w / 2, -rect.h / 2);
    const c1 = toWorld(rect.w / 2, -rect.h / 2);
    const c2 = toWorld(rect.w / 2, rect.h / 2);
    const c3 = toWorld(-rect.w / 2, rect.h / 2);
    const rMinX = Math.min(c0.x, c1.x, c2.x, c3.x);
    const rMaxX = Math.max(c0.x, c1.x, c2.x, c3.x);
    const rMinY = Math.min(c0.y, c1.y, c2.y, c3.y);
    const rMaxY = Math.max(c0.y, c1.y, c2.y, c3.y);

    let allMinX = Infinity, allMaxX = -Infinity, allMinY = Infinity, allMaxY = -Infinity;
    for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (r.minX < allMinX) allMinX = r.minX;
        if (r.maxX > allMaxX) allMaxX = r.maxX;
        if (r.minY < allMinY) allMinY = r.minY;
        if (r.maxY > allMaxY) allMaxY = r.maxY;
    }

    if (scope === 'outdoor') {
        if (rMaxX <= allMinX || rMinX >= allMaxX || rMaxY <= allMinY || rMinY >= allMaxY) {
            return { valid: true, reason: '' };
        }
    } else if (scope === 'indoor') {
        if (rMinX < allMinX - 3 || rMaxX > allMaxX + 3 || rMinY < allMinY - 3 || rMaxY > allMaxY + 3) {
            return { valid: false, reason: 'A belső padló csak zárt falakon belülre húzható!' };
        }
    }

    const inset = Math.min(2.5, rect.w * 0.1, rect.h * 0.1);
    const hw = Math.max(0.5, rect.w / 2 - inset);
    const hh = Math.max(0.5, rect.h / 2 - inset);
    const nx = Math.max(3, Math.min(22, Math.ceil(rect.w / 14)));
    const ny = Math.max(3, Math.min(22, Math.ceil(rect.h / 14)));

    if (scope === 'indoor') {
        for (let ix = 0; ix <= nx; ix++) {
            const lx = -hw + (ix / nx) * (hw * 2);
            for (let iy = 0; iy <= ny; iy++) {
                const ly = -hh + (iy / ny) * (hh * 2);
                const wp = toWorld(lx, ly);
                if (isPointInAnyRoomPoly(wp.x, wp.y, rooms)) continue;
                // Ha pontosan két szomszédos helyiség közös belső válaszfalára esik a pont, fogadjuk el
                const onSharedInteriorWall =
                    (isPointInAnyRoomPoly(wp.x + 2, wp.y, rooms) && isPointInAnyRoomPoly(wp.x - 2, wp.y, rooms)) ||
                    (isPointInAnyRoomPoly(wp.x, wp.y + 2, rooms) && isPointInAnyRoomPoly(wp.x, wp.y - 2, rooms));
                if (!onSharedInteriorWall) {
                    return { valid: false, reason: 'A belső padló csak zárt falakon belülre húzható!' };
                }
            }
        }
        return { valid: true, reason: '' };
    }

    // Kültéri zóna nem lóghat be zárt helyiségbe
    for (let ix = 0; ix <= nx; ix++) {
        const lx = -hw + (ix / nx) * (hw * 2);
        for (let iy = 0; iy <= ny; iy++) {
            const ly = -hh + (iy / ny) * (hh * 2);
            const wp = toWorld(lx, ly);
            if (isPointInAnyRoomPoly(wp.x, wp.y, rooms)) {
                return { valid: false, reason: 'Kültéri talaj nem helyezhető zárt falakon belülre!' };
            }
        }
    }
    for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
        const r = rooms[rIdx];
        for (let pIdx = 0; pIdx < r.interiorPts.length; pIdx++) {
            const lp = toLocal(r.interiorPts[pIdx].x, r.interiorPts[pIdx].y);
            if (Math.abs(lp.x) < hw && Math.abs(lp.y) < hh) {
                return { valid: false, reason: 'Kültéri talaj nem fedheti le a falakon belüli területet!' };
            }
        }
    }
    return { valid: true, reason: '' };
}

// Közös 2D/3D födém-poligon műveletek (Padló nézet és 3D födém egységes számításához)
function floorPolySignedArea2D(poly) {
    if (!poly || poly.length < 3) return 0;
    let a2 = 0;
    for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % poly.length];
        a2 += p1.x * p2.y - p2.x * p1.y;
    }
    return a2 * 0.5;
}

function clipConvexPolyAxis2D(poly, axis, val, keepLess) {
    if (!poly || poly.length < 3) return [];
    const inside = (p) => keepLess ? (p[axis] <= val + 1e-6) : (p[axis] >= val - 1e-6);
    const out = [];
    for (let i = 0; i < poly.length; i++) {
        const curr = poly[i];
        const prev = poly[(i + poly.length - 1) % poly.length];
        const currIn = inside(curr);
        const prevIn = inside(prev);
        const intersect = () => {
            const d = curr[axis] - prev[axis];
            const t = Math.abs(d) > 1e-9 ? (val - prev[axis]) / d : 0;
            return {
                x: axis === 'x' ? val : prev.x + t * (curr.x - prev.x),
                y: axis === 'y' ? val : prev.y + t * (curr.y - prev.y)
            };
        };
        if (currIn) {
            if (!prevIn) out.push(intersect());
            out.push({ x: curr.x, y: curr.y });
        } else if (prevIn) {
            out.push(intersect());
        }
    }
    return out.length >= 3 ? out : [];
}

function subtractRectFromConvexPoly2D(poly, rect) {
    if (!poly || poly.length < 3) return [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < poly.length; i++) {
        const p = poly[i];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }
    if (rect.x1 <= minX + 0.5 || rect.x0 >= maxX - 0.5 ||
        rect.y1 <= minY + 0.5 || rect.y0 >= maxY - 0.5) {
        return [poly];
    }

    const parts = [];
    const pushIfValid = (p) => {
        if (p && p.length >= 3 && Math.abs(floorPolySignedArea2D(p)) > 2) parts.push(p);
    };
    pushIfValid(clipConvexPolyAxis2D(poly, 'x', rect.x0, true));
    pushIfValid(clipConvexPolyAxis2D(poly, 'x', rect.x1, false));
    const midX = clipConvexPolyAxis2D(clipConvexPolyAxis2D(poly, 'x', rect.x0, false), 'x', rect.x1, true);
    if (midX.length >= 3) {
        pushIfValid(clipConvexPolyAxis2D(midX, 'y', rect.y0, true));
        pushIfValid(clipConvexPolyAxis2D(midX, 'y', rect.y1, false));
    }
    return parts;
}

function subtractRectFromConvexPolys2D(polys, rect) {
    const res = [];
    for (let i = 0; i < polys.length; i++) {
        const sub = subtractRectFromConvexPoly2D(polys[i], rect);
        for (let j = 0; j < sub.length; j++) res.push(sub[j]);
    }
    return res;
}

function getOBBWorldPoly2D(item) {
    const dims = (typeof getFurnitureDimensions === 'function')
        ? getFurnitureDimensions(item)
        : { w: item.w || 100, h: item.h || 100 };
    const hw = Math.max(2, dims.w / 2);
    const hh = Math.max(2, dims.h / 2);
    const ang = item.angle || 0;
    const c = Math.cos(ang), s = Math.sin(ang);
    const toW = (lx, ly) => ({ x: item.x + lx * c - ly * s, y: item.y + lx * s + ly * c });
    return [toW(-hw, -hh), toW(hw, -hh), toW(hw, hh), toW(-hw, hh)];
}

function subtractOBBFromConvexPolys2D(polys, item) {
    if (!polys || polys.length === 0 || !item) return polys || [];
    const dims = (typeof getFurnitureDimensions === 'function')
        ? getFurnitureDimensions(item)
        : { w: item.w || 100, h: item.h || 100 };
    const hw = Math.max(2, dims.w / 2);
    const hh = Math.max(2, dims.h / 2);
    const ang = item.angle || 0;

    if (Math.abs(Math.sin(2 * ang)) < 1e-4) {
        const swapped = Math.abs(Math.sin(ang)) > 0.7;
        const rx = swapped ? hh : hw;
        const ry = swapped ? hw : hh;
        return subtractRectFromConvexPolys2D(polys, {
            x0: item.x - rx, x1: item.x + rx, y0: item.y - ry, y1: item.y + ry
        });
    }

    const c = Math.cos(ang), s = Math.sin(ang);
    const toLocal = (p) => {
        const dx = p.x - item.x, dy = p.y - item.y;
        return { x: dx * c + dy * s, y: -dx * s + dy * c };
    };
    const toWorld = (p) => ({ x: item.x + p.x * c - p.y * s, y: item.y + p.x * s + p.y * c });
    const localHole = { x0: -hw, x1: hw, y0: -hh, y1: hh };
    const res = [];
    for (let i = 0; i < polys.length; i++) {
        const subLocal = subtractRectFromConvexPoly2D(polys[i].map(toLocal), localHole);
        for (let j = 0; j < subLocal.length; j++) res.push(subLocal[j].map(toWorld));
    }
    return res;
}

// 2D poligon háromszögelése (Three.js nélkül is működő ear-clippinggel)
function triangulateSimplePoly2DCore(poly) {
    if (!poly || poly.length < 3) return [];
    const pts = [];
    for (let i = 0; i < poly.length; i++) {
        const p = poly[i];
        const prev = pts[pts.length - 1];
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.25) pts.push({ x: p.x, y: p.y });
    }
    if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 0.25) {
        pts.pop();
    }
    if (pts.length < 3) return [];
    if (pts.length === 3) return Math.abs(floorPolySignedArea2D(pts)) > 2 ? [pts] : [];

    if (typeof THREE !== 'undefined' && THREE.ShapeUtils && typeof THREE.ShapeUtils.triangulateShape === 'function') {
        const vec2s = pts.map(p => new THREE.Vector2(p.x, p.y));
        const faces = THREE.ShapeUtils.triangulateShape(vec2s, []);
        const tris = [];
        for (let i = 0; i < faces.length; i++) {
            const [a, b, c] = faces[i];
            const tri = [pts[a], pts[b], pts[c]];
            if (Math.abs(floorPolySignedArea2D(tri)) > 1.5) tris.push(tri);
        }
        if (tris.length > 0) return tris;
    }

    // Beépített ear-clipping trianguláció (ha 2D módban még nincs betöltve Three.js)
    const rem = floorPolySignedArea2D(pts) < 0 ? [...pts].reverse() : [...pts];
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const ptInTri = (p, a, b, c) =>
        cross(a, b, p) >= -1e-5 && cross(b, c, p) >= -1e-5 && cross(c, a, p) >= -1e-5;

    const tris = [];
    let guard = 0;
    while (rem.length > 3 && guard < 400) {
        guard++;
        let clipped = false;
        for (let k = 0; k < rem.length; k++) {
            const prev = rem[(k - 1 + rem.length) % rem.length];
            const curr = rem[k];
            const next = rem[(k + 1) % rem.length];
            if (cross(prev, curr, next) <= 1e-5) continue;
            let hasInside = false;
            for (let m = 0; m < rem.length; m++) {
                if (m === k || m === (k - 1 + rem.length) % rem.length || m === (k + 1) % rem.length) continue;
                if (ptInTri(rem[m], prev, curr, next)) { hasInside = true; break; }
            }
            if (!hasInside) {
                const tri = [prev, curr, next];
                if (Math.abs(floorPolySignedArea2D(tri)) > 1.5) tris.push(tri);
                rem.splice(k, 1);
                clipped = true;
                break;
            }
        }
        if (!clipped) break;
    }
    if (rem.length === 3 && Math.abs(floorPolySignedArea2D(rem)) > 1.5) tris.push([rem[0], rem[1], rem[2]]);
    return tris.length > 0 ? tris : [pts];
}

// Fejtér-tudatos lépcsőház-nyílások kivágása 2D konvex födém-poligonokból
function applyStairCutouts2D(polys, prevFp, hPx, slabThickness = 10) {
    if (!polys || polys.length === 0 || !prevFp || !Array.isArray(prevFp.furnitures)) return polys || [];
    const floorStep = Math.max(20, (hPx || 135) + (slabThickness || 10));
    const headroom = Math.min(92, (hPx || 135) * 0.68);
    const cutMinFrac = Math.max(0.2, Math.min(0.75, ((hPx || 135) - headroom) / floorStep));

    let result = polys;
    prevFp.furnitures.forEach(f => {
        const isStair = (typeof isStairType === 'function') ? isStairType(f && f.type) : (f && f.type === 'stairs');
        if (!f || !isStair) return;
        const geom = (typeof computeParametricStairGeometry === 'function') ? computeParametricStairGeometry(f) : null;
        if (!geom) return;

        const ang = f.angle || 0;
        const cosA = Math.cos(ang), sinA = Math.sin(ang);
        const toWorld = (lx, ly) => ({ x: f.x + lx * cosA - ly * sinA, y: f.y + lx * sinA + ly * cosA });
        const cutPolyBox = (pts) => {
            if (!pts || pts.length === 0) return;
            const wPts = pts.map(p => toWorld(p.x, p.y));
            result = subtractRectFromConvexPolys2D(result, {
                x0: Math.min(...wPts.map(c => c.x)) - 2,
                x1: Math.max(...wPts.map(c => c.x)) + 2,
                y0: Math.min(...wPts.map(c => c.y)) - 2,
                y1: Math.max(...wPts.map(c => c.y)) + 2
            });
        };

        geom.landings.forEach(la => { if (la.fHeight >= cutMinFrac) cutPolyBox(la.poly); });
        geom.flights.forEach(fl => {
            if (fl.fEnd <= cutMinFrac) return;
            const span = Math.max(1e-5, fl.fEnd - fl.fStart);
            const tStart = fl.fStart >= cutMinFrac ? 0 : Math.max(0, Math.min(1, (cutMinFrac - fl.fStart) / span));
            const dFrom = tStart * fl.length;
            const cutLen = fl.length - dFrom;
            if (cutLen < 2) return;
            const worldDir = ang + fl.dirAngle;
            const isDiagonal = Math.abs(Math.sin(2 * worldDir)) > 0.12;
            const subCount = isDiagonal ? Math.max(2, Math.min(6, Math.round(cutLen / 35))) : 1;
            const hw = fl.width / 2;
            for (let si = 0; si < subCount; si++) {
                const d0 = dFrom + (si / subCount) * cutLen;
                const d1 = dFrom + ((si + 1) / subCount) * cutLen;
                const ax = fl.startX + fl.ux * d0, ay = fl.startY + fl.uy * d0;
                const bx = fl.startX + fl.ux * d1, by = fl.startY + fl.uy * d1;
                cutPolyBox([
                    { x: ax - fl.px * hw, y: ay - fl.py * hw },
                    { x: bx - fl.px * hw, y: by - fl.py * hw },
                    { x: bx + fl.px * hw, y: by + fl.py * hw },
                    { x: ax + fl.px * hw, y: ay + fl.py * hw }
                ]);
            }
        });
    });
    return result;
}

// Aktuális 2D födém-poligonok (auto - kivágások + hozzáadások), geometria-cache-sel
function computeEffectiveFloorPolygons2D(srcNodes, srcWalls, srcFurnitures, prevFp = null, hPx = 135, slabThickness = 10) {
    let effKey = `${buildWallsGeometryKey(srcNodes, srcWalls)}|${Math.round(hPx)}|${slabThickness}|`;
    (srcFurnitures || []).forEach(f => {
        if (!f || (f.type !== 'floor_slab' && f.type !== 'floor_cutout')) return;
        effKey += `${f.type}:${Math.round(f.x)},${Math.round(f.y)},${Math.round(f.w || 0)},${Math.round(f.h || 0)},${Math.round((f.angle || 0) * 100)};`;
    });
    if (prevFp && Array.isArray(prevFp.furnitures)) {
        prevFp.furnitures.forEach(f => {
            if (!f || (typeof isStairType === 'function' ? !isStairType(f.type) : f.type !== 'stairs')) return;
            effKey += `st:${Math.round(f.x)},${Math.round(f.y)},${Math.round((f.angle || 0) * 100)},${JSON.stringify(f.stairSegments || [])};`;
        });
    }
    if (_effectiveFloorCache.has(effKey)) {
        return _effectiveFloorCache.get(effKey);
    }

    const rooms = getEnclosedWallPolygons(srcNodes || [], srcWalls || []);
    let autoPolys = [];
    rooms.forEach(r => {
        const tris = triangulateSimplePoly2DCore(r.poly);
        for (let i = 0; i < tris.length; i++) autoPolys.push(tris[i]);
    });

    if (prevFp) {
        autoPolys = applyStairCutouts2D(autoPolys, prevFp, hPx, slabThickness);
    }

    const addedSlabs = [];
    const manualCutouts = [];
    (srcFurnitures || []).forEach(f => {
        if (!f) return;
        if (f.type === 'floor_slab') addedSlabs.push(f);
        else if (f.type === 'floor_cutout') manualCutouts.push(f);
    });

    const applyCuts = (polys) => {
        let out = polys;
        for (let i = 0; i < manualCutouts.length; i++) {
            out = subtractOBBFromConvexPolys2D(out, manualCutouts[i]);
        }
        return out;
    };

    autoPolys = applyCuts(autoPolys);

    const addedPolys = [];
    addedSlabs.forEach(s => {
        const sub = applyCuts([getOBBWorldPoly2D(s)]);
        for (let i = 0; i < sub.length; i++) addedPolys.push(sub[i]);
    });

    const out = { autoPolys, addedPolys, manualCutouts, addedSlabs };
    if (_effectiveFloorCache.size >= _ROOM_CACHE_LIMIT) {
        _effectiveFloorCache.delete(_effectiveFloorCache.keys().next().value);
    }
    _effectiveFloorCache.set(effKey, out);
    return out;
}
