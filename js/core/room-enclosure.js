// Zárt falak által határolt helyiségek felismerése és zóna-ellenőrzés

function getEnclosedWallPolygons(srcNodes = nodes, srcWalls = walls) {
    if (!Array.isArray(srcNodes) || !Array.isArray(srcWalls) || srcWalls.length < 3) return [];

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

    // Zsákutca (1 fokszámú) falvégek iteratív lemetszése – csak a zárt hurkok maradnak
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
        if (area <= 120) continue; // Külső végtelen tartomány (negatív) vagy túl apró degenerált hurok kizárva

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

// Ellenőrzi, hogy egy forgatott/tengelypárhuzamos padló- vagy kültéri talajzóna megfelel-e a fal-szabálynak:
// 'indoor': teljes egészében zárt falakon belül kell lennie
// 'outdoor': sehol sem lóghat be zárt falakon belülre (és nem foglalhat magába zárt helyiséget sem)
function validateGroundZonePlacement(rect, scope, srcNodes = nodes, srcWalls = walls) {
    if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y) || rect.w < 4 || rect.h < 4) {
        return { valid: false, reason: 'Túl kicsi kijelölt terület!' };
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

    // scope === 'outdoor': egyetlen belső mintapont sem lehet helyiségben, és egyetlen helyiség sem lehet a kültéri zónában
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
