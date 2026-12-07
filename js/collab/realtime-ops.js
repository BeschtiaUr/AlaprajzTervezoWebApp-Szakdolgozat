// Műveletek alkalmazása szintadatokra és zár-paraméterek feloldása
Object.assign(RealtimeManager, {
    // Művelet-alapú adatszinkronizáció és szerveroldali összefésülés
    applyOpToFloorData(serverFloor, op) {
        const data = this.normalizeFloorData(serverFloor);

        switch (op.type) {
            case 'move_wall': {
                const coords = op.nodeCoords || {};
                data.nodes.forEach(n => {
                    if (coords[n.id] && Number.isFinite(coords[n.id].x) && Number.isFinite(coords[n.id].y)) {
                        n.x = Number(coords[n.id].x);
                        n.y = Number(coords[n.id].y);
                    }
                });
                return this.normalizeFloorData(data);
            }

            case 'update_wall': {
                const wall = data.walls.find(w => w.id === op.wallId);
                if (!wall) return null; // Másik felhasználó időközben törölte
                if (op.thickness !== undefined && Number.isFinite(Number(op.thickness))) {
                    wall.thickness = Math.max(3, Number(op.thickness));
                }
                if (typeof op.color === 'string' && op.color.length >= 4 && op.color.length <= 20) wall.color = op.color;
                if (typeof op.colorA === 'string' && op.colorA.length >= 4 && op.colorA.length <= 20) wall.colorA = op.colorA;
                if (typeof op.colorB === 'string' && op.colorB.length >= 4 && op.colorB.length <= 20) wall.colorB = op.colorB;
                if (typeof op.texture === 'string' && op.texture.length >= 1 && op.texture.length <= 24) wall.texture = op.texture;
                if (typeof op.textureA === 'string' && op.textureA.length >= 1 && op.textureA.length <= 24) wall.textureA = op.textureA;
                if (typeof op.textureB === 'string' && op.textureB.length >= 1 && op.textureB.length <= 24) wall.textureB = op.textureB;
                const coords = op.nodeCoords || {};
                data.nodes.forEach(n => {
                    if (coords[n.id] && Number.isFinite(coords[n.id].x) && Number.isFinite(coords[n.id].y)) {
                        n.x = Number(coords[n.id].x);
                        n.y = Number(coords[n.id].y);
                    }
                });
                return this.normalizeFloorData(data);
            }

            case 'add_wall': {
                if (!op.wall || !op.startNodeObj || !op.endNodeObj) return null;
                if (data.walls.some(w => w.id === op.wall.id)) return data; // Idempotencia

                const ensureNode = (nodeObj) => {
                    let idx = data.nodes.findIndex(n => n.id === nodeObj.id);
                    if (idx === -1) {
                        idx = data.nodes.length;
                        data.nodes.push({ id: nodeObj.id, x: Number(nodeObj.x), y: Number(nodeObj.y) });
                    }
                    return idx;
                };

                const sIdx = ensureNode(op.startNodeObj);
                const eIdx = ensureNode(op.endNodeObj);
                if (sIdx === eIdx) return null;

                const addedWall = {
                    id: op.wall.id,
                    startNode: sIdx,
                    endNode: eIdx,
                    startNodeId: data.nodes[sIdx].id,
                    endNodeId: data.nodes[eIdx].id,
                    thickness: Number(op.wall.thickness) || 20
                };
                if (typeof op.wall.color === 'string' && op.wall.color) addedWall.color = op.wall.color;
                if (typeof op.wall.colorA === 'string' && op.wall.colorA) addedWall.colorA = op.wall.colorA;
                if (typeof op.wall.colorB === 'string' && op.wall.colorB) addedWall.colorB = op.wall.colorB;
                if (typeof op.wall.texture === 'string' && op.wall.texture) addedWall.texture = op.wall.texture;
                if (typeof op.wall.textureA === 'string' && op.wall.textureA) addedWall.textureA = op.wall.textureA;
                if (typeof op.wall.textureB === 'string' && op.wall.textureB) addedWall.textureB = op.wall.textureB;
                data.walls.push(addedWall);
                return this.normalizeFloorData(data);
            }

            case 'add_opening': {
                const list = op.kind === 'door' ? data.doors : data.windows;
                if (!op.opening || list.some(item => item.id === op.opening.id)) return data;
                const wIdx = data.walls.findIndex(w => w.id === op.opening.wallId);
                if (wIdx === -1) return null; // Szülő fal közben törölve lett
                list.push({ ...op.opening, wallIndex: wIdx, wallId: data.walls[wIdx].id });
                return this.normalizeFloorData(data);
            }

            case 'update_opening': {
                const list = op.kind === 'door' ? data.doors : data.windows;
                const target = list.find(item => item.id === op.opening.id);
                if (!target) return null;
                const wIdx = data.walls.findIndex(w => w.id === op.opening.wallId);
                if (wIdx === -1) return null;
                target.wallIndex = wIdx;
                target.wallId = data.walls[wIdx].id;
                if (op.opening.position !== undefined) target.position = Number(op.opening.position);
                if (op.opening.length !== undefined) target.length = Number(op.opening.length);
                if (op.kind === 'door' && op.opening.doorRotation !== undefined) {
                    target.doorRotation = parseInt(op.opening.doorRotation, 10) || 0;
                }
                return this.normalizeFloorData(data);
            }

            case 'add_furniture': {
                if (!op.furniture || data.furnitures.some(f => f.id === op.furniture.id)) return data;
                data.furnitures.push({ ...op.furniture });
                return this.normalizeFloorData(data);
            }

            case 'update_furniture': {
                if (!op.furniture) return null;
                const target = data.furnitures.find(f => f.id === op.furniture.id);
                if (!target) return null;
                target.x = Number(op.furniture.x);
                target.y = Number(op.furniture.y);
                target.angle = Number(op.furniture.angle) || 0;
                if (op.furniture.size !== undefined) target.size = Number(op.furniture.size);
                if (op.furniture.w !== undefined) target.w = Number(op.furniture.w);
                if (op.furniture.h !== undefined) target.h = Number(op.furniture.h);
                if (typeof op.furniture.pattern === 'string' && op.furniture.pattern.length <= 24) {
                    target.pattern = op.furniture.pattern;
                }
                if (typeof op.furniture.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(op.furniture.color)) {
                    target.color = op.furniture.color;
                } else {
                    delete target.color;
                }
                if (typeof op.furniture.texture === 'string' && op.furniture.texture.length >= 1 && op.furniture.texture.length <= 24 && op.furniture.texture !== 'default') {
                    target.texture = op.furniture.texture;
                } else {
                    delete target.texture;
                }
                if (Array.isArray(op.furniture.stairSegments) && op.furniture.stairSegments.length > 0) {
                    target.stairSegments = op.furniture.stairSegments.slice(0, 10).map((seg, idx) => ({
                        length: Math.max(20, Math.min(800, Number(seg && seg.length) || 90)),
                        width: Math.max(20, Math.min(400, Number(seg && seg.width) || 50)),
                        turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(seg && seg.turnAngleDeg) || 0))
                    }));
                }
                return this.normalizeFloorData(data);
            }

            case 'delete_element': {
                if (op.elementType === 'wall') {
                    const exists = data.walls.some(w => w.id === op.elementId);
                    if (!exists) return data;
                    data.walls = data.walls.filter(w => w.id !== op.elementId);
                    data.windows = data.windows.filter(win => win.wallId !== op.elementId);
                    data.doors = data.doors.filter(door => door.wallId !== op.elementId);
                    return this.normalizeFloorData(data, { dropUnusedNodes: true });
                }
                if (op.elementType === 'window') {
                    data.windows = data.windows.filter(win => win.id !== op.elementId);
                    return this.normalizeFloorData(data);
                }
                if (op.elementType === 'door') {
                    data.doors = data.doors.filter(door => door.id !== op.elementId);
                    return this.normalizeFloorData(data);
                }
                if (op.elementType === 'furniture') {
                    data.furnitures = data.furnitures.filter(f => f.id !== op.elementId);
                    return this.normalizeFloorData(data);
                }
                return data;
            }

            case 'replace_floor': {
                return this.normalizeFloorData(op.floorData || {});
            }

            default:
                return data;
        }
    },

    getOpLockCheckParams(op) {
        if (!op) return null;
        if (op.type === 'move_wall' || op.type === 'update_wall') {
            return {
                lockKey: this.makeLockKey('wall', op.wallId),
                nodeIds: Object.keys(op.nodeCoords || {}),
                wallId: op.wallId,
                targetType: 'wall'
            };
        }
        if (op.type === 'update_opening' && op.opening) {
            return {
                lockKey: this.makeLockKey(op.kind, op.opening.id),
                nodeIds: [],
                wallId: op.opening.wallId || null,
                targetType: op.kind
            };
        }
        if (op.type === 'add_opening' && op.opening) {
            return {
                lockKey: this.makeLockKey(op.kind, op.opening.id),
                nodeIds: [],
                wallId: op.opening.wallId || null,
                targetType: op.kind
            };
        }
        if (op.type === 'update_furniture' && op.furniture) {
            return {
                lockKey: this.makeLockKey('furniture', op.furniture.id),
                nodeIds: [],
                wallId: null,
                targetType: 'furniture'
            };
        }
        if (op.type === 'delete_element') {
            return {
                lockKey: this.makeLockKey(op.elementType, op.elementId),
                nodeIds: op.nodeIds || [],
                wallId: op.elementType === 'wall' ? op.elementId : (op.wallId || null),
                targetType: op.elementType
            };
        }
        return null;
    }
});
