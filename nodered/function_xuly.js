// Node function "Xu ly du lieu" - BTL Lập trình Web - Nguyễn Xuân Hiếu (K235480106027)
// Endpoint: GET /api/sinhvien?by=money|name&sort=asc|desc&min=0&loai=A|B|C&top=N&q=
// Thuật toán tự thiết kế - "xếp loại tương đối theo nhóm":
//   1. Kiểm tra đầu vào (by, sort, min, top, loai); sai -> ok = 0, HTTP 400
//   2. Tính trung bình money của CẢ NHÓM; xếp loại tương đối:
//        A nếu money >= 1.5 x trung bình, B nếu money >= trung bình, còn lại C
//   3. Lọc theo min, theo tên (không phân biệt hoa thường/dấu) và theo loại
//   4. Sắp xếp theo money hoặc theo tên (so sánh tiếng Việt), tăng/giảm; gán hạng
//   5. percent = money so với người cao nhất của danh sách sau lọc (%)
//   6. Cắt top N; thống kê: số lượng, tổng, trung bình, trung vị, độ lệch chuẩn, max, min

const data = [
    { name: 'Hiếu',  money: 650 },
    { name: 'Minh',  money: 420 },
    { name: 'Trang', money: 880 },
    { name: 'Đức',   money: 150 },
    { name: 'Ngọc',  money: 530 },
    { name: 'Phong', money: 275 },
    { name: 'Linh',  money: 990 },
    { name: 'Quân',  money: 360 }
];

const q = msg.req.query || {};
const by = (q.by || 'money').toLowerCase();
const sort = (q.sort || 'desc').toLowerCase();
const min = q.min === undefined || q.min === '' ? 0 : Number(q.min);
const top = q.top === undefined || q.top === '' ? 0 : Number(q.top);
const loai = (q.loai || '').toUpperCase();
const boDau = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const tuKhoa = boDau(q.q || '');

msg.headers = { 'Content-Type': 'application/json; charset=utf-8' };
const loi = m => { msg.statusCode = 400; msg.payload = { ok: 0, msg: m, dssv: [] }; return msg; };

if (!['money', 'name'].includes(by)) return loi('Tham số by chỉ nhận money hoặc name');
if (!['asc', 'desc'].includes(sort)) return loi('Tham số sort chỉ nhận asc hoặc desc');
if (Number.isNaN(min) || min < 0) return loi('Tham số min không hợp lệ');
if (!Number.isInteger(top) || top < 0) return loi('Tham số top phải là số nguyên không âm');
if (loai && !['A', 'B', 'C'].includes(loai)) return loi('Tham số loai chỉ nhận A, B hoặc C');

const tbNhom = data.reduce((s, sv) => s + sv.money, 0) / data.length;
const xepLoai = m => m >= 1.5 * tbNhom ? 'A' : (m >= tbNhom ? 'B' : 'C');

let ds = data.map(sv => ({ ...sv, xeploai: xepLoai(sv.money) }))
    .filter(sv => sv.money >= min && boDau(sv.name).includes(tuKhoa) && (!loai || sv.xeploai === loai));

const huong = sort === 'asc' ? 1 : -1;
ds.sort((a, b) => huong * (by === 'name' ? a.name.localeCompare(b.name, 'vi') : a.money - b.money));
if (top > 0) ds = ds.slice(0, top);

const cao = ds.length ? Math.max(...ds.map(s => s.money)) : 0;
const dssv = ds.map((sv, i) => ({
    rank: i + 1,
    name: sv.name,
    money: sv.money,
    percent: cao ? Math.round(sv.money * 1000 / cao) / 10 : 0,
    xeploai: sv.xeploai
}));

const ms = dssv.map(s => s.money).sort((a, b) => a - b);
const n = ms.length;
const tong = ms.reduce((s, m) => s + m, 0);
const tb = n ? tong / n : 0;
const trungvi = n ? (n % 2 ? ms[(n - 1) / 2] : (ms[n / 2 - 1] + ms[n / 2]) / 2) : 0;
const dolech = n ? Math.sqrt(ms.reduce((s, m) => s + (m - tb) ** 2, 0) / n) : 0;

msg.statusCode = 200;
msg.payload = {
    ok: 1,
    msg: 'thành công',
    dssv: dssv,
    thongke: {
        soluong: n,
        tong: tong,
        trungbinh: Math.round(tb),
        trungvi: trungvi,
        dolechchuan: Math.round(dolech * 10) / 10,
        max: n ? ms[n - 1] : 0,
        min: n ? ms[0] : 0,
        trungbinhnhom: Math.round(tbNhom)
    },
    thoigian: new Date().toISOString()
};
return msg;
