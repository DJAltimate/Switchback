import {qrMatrix} from '../public/lib/qr.js';
const tests = JSON.parse(process.argv[2]);
console.log(JSON.stringify(tests.map(([t, e]) => qrMatrix(t, e).map(r => r.map(c => c ? 1 : 0).join('')))));
