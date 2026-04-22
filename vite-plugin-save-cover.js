/**
 * Vite plugin — exposes POST /api/save-cover to fetch and store book cover images locally.
 * Used when users add books from search; keeps covers in public/book-covers/.
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
var COVERS_DIR = 'public/book-covers';
export function saveCoverPlugin() {
    return {
        name: 'save-cover',
        configureServer: function (server) {
            var _this = this;
            server.middlewares.use('/api/save-cover', function (req, res, next) { return __awaiter(_this, void 0, void 0, function () {
                var body;
                var _this = this;
                return __generator(this, function (_a) {
                    if (req.method !== 'POST') {
                        res.writeHead(405, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: 'Method not allowed' }));
                        return [2 /*return*/];
                    }
                    body = '';
                    req.on('data', function (chunk) { body += chunk; });
                    req.on('end', function () { return __awaiter(_this, void 0, void 0, function () {
                        var _a, url, bookId, safeId, res2, buf, root, dir, ext, filename, filepath, localPath, e_1;
                        return __generator(this, function (_b) {
                            switch (_b.label) {
                                case 0:
                                    _b.trys.push([0, 5, , 6]);
                                    _a = JSON.parse(body || '{}'), url = _a.url, bookId = _a.bookId;
                                    if (!url || typeof url !== 'string' || !bookId || typeof bookId !== 'string') {
                                        res.writeHead(400, { 'Content-Type': 'application/json' });
                                        res.end(JSON.stringify({ error: 'url and bookId required' }));
                                        return [2 /*return*/];
                                    }
                                    safeId = bookId.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 64);
                                    if (!safeId) {
                                        res.writeHead(400, { 'Content-Type': 'application/json' });
                                        res.end(JSON.stringify({ error: 'Invalid bookId' }));
                                        return [2 /*return*/];
                                    }
                                    return [4 /*yield*/, fetch(url, { redirect: 'follow' })];
                                case 1:
                                    res2 = _b.sent();
                                    if (!res2.ok) {
                                        res.writeHead(502, { 'Content-Type': 'application/json' });
                                        res.end(JSON.stringify({ error: 'Failed to fetch cover image' }));
                                        return [2 /*return*/];
                                    }
                                    return [4 /*yield*/, res2.arrayBuffer()];
                                case 2:
                                    buf = _b.sent();
                                    root = process.cwd();
                                    dir = path.join(root, COVERS_DIR);
                                    return [4 /*yield*/, mkdir(dir, { recursive: true })];
                                case 3:
                                    _b.sent();
                                    ext = url.match(/\.(jpg|jpeg|png|webp)(\?|$)/i) ? url.match(/\.(jpg|jpeg|png|webp)(\?|$)/i)[1].toLowerCase() : 'jpg';
                                    filename = "".concat(safeId, ".").concat(ext === 'jpeg' ? 'jpg' : ext);
                                    filepath = path.join(dir, filename);
                                    return [4 /*yield*/, writeFile(filepath, Buffer.from(buf))];
                                case 4:
                                    _b.sent();
                                    localPath = "/book-covers/".concat(filename);
                                    res.writeHead(200, { 'Content-Type': 'application/json' });
                                    res.end(JSON.stringify({ localPath: localPath }));
                                    return [3 /*break*/, 6];
                                case 5:
                                    e_1 = _b.sent();
                                    res.writeHead(500, { 'Content-Type': 'application/json' });
                                    res.end(JSON.stringify({ error: String(e_1) }));
                                    return [3 /*break*/, 6];
                                case 6: return [2 /*return*/];
                            }
                        });
                    }); });
                    return [2 /*return*/];
                });
            }); });
        },
    };
}
