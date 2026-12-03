# BÀI TẬP LỚN - LẬP TRÌNH WEB

| | |
|---|---|
| **Họ và tên** | Nguyễn Xuân Hiếu |
| **Mã sinh viên** | K235480106027 |
| **Lớp** | K59KMT.K01 |
| **Học phần** | Lập trình Web |
| **Giảng viên** | Đỗ Duy Cốp |
| **Website 1** | https://web1.xuanhieu.id.vn |
| **Website 2 (API)** | https://web2.xuanhieu.id.vn |
| **API** | https://web2.xuanhieu.id.vn/api/sinhvien |
| **Báo cáo Word** | [K235480106027_NguyenXuanHieu_BaoCao_BTL_LapTrinhWeb.docx](K235480106027_NguyenXuanHieu_BaoCao_BTL_LapTrinhWeb.docx) |

---

## Cấu trúc dự án

```
BTL_Web_K235480106027_NguyenXuanHieu/
├── docker-compose.yml          # 5 dịch vụ: nginx, nodered, mariadb, phpmyadmin, cloudflared
├── .env.example                # mẫu biến môi trường (mật khẩu DB, hash Node-RED, token Cloudflare)
├── nginx/conf.d/
│   ├── site1.conf              # web1.xuanhieu.id.vn
│   ├── site2.conf              # web2.xuanhieu.id.vn + location /api/ -> Node-RED
│   └── admin.conf              # nodered.* và pma.*
├── sites/site1/index.html      # Website 1 (giới thiệu)
├── sites/site2/index.html      # Website 2 (fetch API)
├── nodered/data/flows.json     # flow Node-RED: http in -> function -> http response
├── nodered/data/settings.js    # bảo vệ trình soạn Node-RED bằng mật khẩu
├── nodered/function_xuly.js    # mã node function (thuật toán)
├── mariadb/init/01_init.sql    # dữ liệu mẫu
└── images/                     # ảnh minh chứng
```

Luồng truy cập: Trình duyệt ─HTTPS→ Cloudflare ─Tunnel→ cloudflared ─HTTP→ nginx:80 → web1 / web2 (+ `/api/` → nodered:1880) / nodered.* / pma.* (→ mariadb).

---

# BÀI TẬP 1: HẠ TẦNG MÁY CHỦ VÀ MULTI-DOMAIN HOSTING

## Bước 1 – Môi trường Linux (WSL2)

Máy dùng Windows 11 với WSL2, bản phân phối **Ubuntu 26.04.1 LTS** (nhân 6.18.33.2-microsoft-standard-WSL2).

```powershell
wsl -l -v
```
```bash
lsb_release -a
uname -r
```

![Ubuntu trên WSL2](images/01_wsl_ubuntu.png)

## Bước 2 – Cài Docker và Docker Compose

Ubuntu ban đầu **chưa có Docker** (`docker: command not found`). Cài từ kho gói của Ubuntu và thêm user vào nhóm docker:

```powershell
wsl -d Ubuntu -u root -- bash -c "apt-get update -qq && apt-get install -y docker.io docker-compose-v2 && usermod -aG docker acer && systemctl enable --now docker"
```
```bash
docker --version          # Docker version 29.1.3
docker compose version    # Docker Compose version 2.40.3
docker run --rm hello-world
```

![Docker và Docker Compose](images/02_docker_version.png)

## Bước 3 – Đưa tên miền về Cloudflare

Tên miền `xuanhieu.id.vn` đăng ký tại TENTEN. Thêm tên miền vào Cloudflare (gói Free), đổi nameserver ở TENTEN sang
`bristol.ns.cloudflare.com` và `jose.ns.cloudflare.com`, chờ Cloudflare báo **Active**. Kiểm tra:

```bash
nslookup -type=ns xuanhieu.id.vn 1.1.1.1
# xuanhieu.id.vn  nameserver = bristol.ns.cloudflare.com
# xuanhieu.id.vn  nameserver = jose.ns.cloudflare.com
```

## Bước 4 – docker-compose.yml

```yaml
name: btl_web_k235480106027_nguyenxuanhieu
services:
  nginx:
    image: nginx:1.27-alpine
    ports: ["8088:80"]              # thử cục bộ; Internet đi qua tunnel
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./sites/site1:/usr/share/nginx/site1:ro
      - ./sites/site2:/usr/share/nginx/site2:ro
  nodered:
    image: nodered/node-red:4.0
    environment: [NODERED_ADMIN_HASH=${NODERED_ADMIN_HASH}]
    volumes: [./nodered/data:/data]
  mariadb:
    image: mariadb:11
    environment:
      MARIADB_ROOT_PASSWORD: ${MARIADB_ROOT_PASSWORD}
      MARIADB_DATABASE: ${MARIADB_DATABASE}
    volumes: [mariadb_data:/var/lib/mysql, ./mariadb/init:/docker-entrypoint-initdb.d:ro]
  phpmyadmin:
    image: phpmyadmin:5
    environment: {PMA_HOST: mariadb}
  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel --no-autoupdate run --token ${TUNNEL_TOKEN}
```

Mật khẩu và token nằm trong `.env` (không đưa lên GitHub, đã có trong `.gitignore`).

## Bước 5 – Nginx cho hai tên miền (virtual host)

```nginx
server {
    listen 80 default_server;
    server_name web1.xuanhieu.id.vn localhost;
    root  /usr/share/nginx/site1;
    index index.html;
}
server {
    listen 80;
    server_name web2.xuanhieu.id.vn;
    root  /usr/share/nginx/site2;
    index index.html;
    location /api/ { proxy_pass http://nodered:1880/api/; }
}
```

## Bước 6 – Khởi chạy và kiểm tra cục bộ

```bash
docker compose up -d nginx nodered mariadb phpmyadmin
for h in web1 web2 nodered pma; do
  curl -s -o /dev/null -w "$h %{http_code}\n" -H "Host: $h.xuanhieu.id.vn" http://localhost:8088/
done
# web1 200 | web2 200 | nodered 200 | pma 200
```

## Bước 7 – Cloudflare Tunnel

Trên Cloudflare: **Networking → Tunnels → Create Tunnel** tên `btl-k235480106027`. Nút *Continue* bị khoá khi chưa có connector,
nên vào trang chi tiết tunnel → tab **Routes** → *Add route* → *Published application*, thêm 4 tên miền phụ:

| Tên miền phụ | Service |
|---|---|
| web1.xuanhieu.id.vn | http://nginx:80 |
| web2.xuanhieu.id.vn | http://nginx:80 |
| nodered.xuanhieu.id.vn | http://nginx:80 |
| pma.xuanhieu.id.vn | http://nginx:80 |

Token (trong mục *Add a replica*) được ghi thẳng từ clipboard vào `.env` bằng script, không hiện ra màn hình. Sau đó:

```bash
docker compose up -d
docker compose logs cloudflared | grep "Registered tunnel"
# INF Registered tunnel connection connIndex=0 ... location=hkg13 protocol=quic  (4 kết nối: hkg13, hkg01, hkg09, hkg10)
```

![Tunnel trên Cloudflare](images/03_cloudflare_tunnel.png)
![Bốn tên miền phụ](images/04_public_hostnames.png)
![docker compose ps](images/05_compose_ps.png)
![cloudflared đã kết nối](images/06_tunnel_healthy.png)

## Bước 8 – Kết quả qua Internet

| Địa chỉ | Kết quả |
|---|---|
| https://web1.xuanhieu.id.vn | 200 |
| https://web2.xuanhieu.id.vn | 200 |
| https://nodered.xuanhieu.id.vn | 200 (trình soạn có mật khẩu, `/flows` khi chưa đăng nhập trả 401) |
| https://pma.xuanhieu.id.vn | 200 |

![Website 1](images/07_web1.png)
![phpMyAdmin](images/09_phpmyadmin.png)
![Node-RED](images/10_nodered.png)

## Bước 9 – Giữ hệ thống luôn chạy

WSL tự tắt máy ảo khi không còn tiến trình nào, kéo theo các container → Cloudflare báo lỗi 530/1033.
Đặt một VBScript chạy ẩn `wsl -d Ubuntu -- sleep infinity` vào thư mục Startup của Windows để Ubuntu luôn chạy;
các container có `restart: unless-stopped` nên tự chạy lại.

## Tổng kết và bài học kinh nghiệm (Bài 1)

| Lỗi / vấn đề | Nguyên nhân | Cách khắc phục |
|---|---|---|
| `docker: command not found` | Ubuntu mới cài chưa có Docker | Cài `docker.io`, `docker-compose-v2`, thêm user vào nhóm docker |
| Cloudflare báo tên miền *Pending* | Nameserver mới đang lan truyền, Google DNS vẫn trả nameserver cũ của TENTEN | Chờ và kiểm tra bằng `nslookup` qua 1.1.1.1 tới khi Active |
| Nút Continue khi tạo tunnel bị khoá | Cloudflare chờ connector kết nối | Thêm route ở tab Routes của tunnel trước |
| Service trỏ `localhost` sẽ lỗi 502 | localhost là chính container cloudflared | Dùng `http://nginx:80` (tên dịch vụ Docker) |
| Web sập khi đóng Ubuntu (530/1033) | WSL tự tắt khi không còn tiến trình | Script Startup giữ Ubuntu chạy nền |

**Kiến thức rút ra:** Docker Compose dựng toàn bộ hệ thống bằng một lệnh, các dịch vụ gọi nhau bằng tên; Nginx chọn website theo
header `Host`; Cloudflare Tunnel đưa dịch vụ lên Internet có HTTPS mà không cần IP tĩnh hay mở cổng router.

---

# BÀI TẬP 2: XÂY DỰNG VÀ TÍCH HỢP API

## Thiết kế API

`GET https://web2.xuanhieu.id.vn/api/sinhvien` – trả `ok`, `msg`, `dssv` như đề bài, thêm `thongke`.

| Tham số | Giá trị | Mặc định | Ý nghĩa |
|---|---|---|---|
| `by` | `money` \| `name` | money | Sắp theo số tiền hoặc theo tên (so sánh tiếng Việt) |
| `sort` | `asc` \| `desc` | desc | Tăng / giảm |
| `min` | số ≥ 0 | 0 | Chỉ lấy money ≥ min |
| `loai` | `A` \| `B` \| `C` | (tất cả) | Lọc theo xếp loại |
| `top` | số nguyên ≥ 0 | 0 (tất cả) | Lấy N người đầu |
| `q` | chuỗi | rỗng | Tìm theo tên, không phân biệt hoa thường và dấu |

## Thuật toán tự thiết kế: xếp loại tương đối theo nhóm

1. Kiểm tra đầu vào; sai → `ok: 0`, HTTP 400 kèm thông báo.
2. Tính **trung bình money của cả nhóm** (532). Xếp loại tương đối: **A** nếu ≥ 1,5 × trung bình, **B** nếu ≥ trung bình, còn lại **C**.
3. Lọc theo `min`, theo tên (chuẩn hoá NFD, bỏ dấu, đ→d) và theo `loai`.
4. Sắp theo `money` hoặc `name` (`localeCompare('vi')`), gán hạng.
5. `percent` = money so với **người cao nhất** của danh sách sau lọc.
6. Cắt `top`; thống kê số lượng, tổng, trung bình, **trung vị**, **độ lệch chuẩn**, max, min.

```javascript
const tbNhom = data.reduce((s, sv) => s + sv.money, 0) / data.length;
const xepLoai = m => m >= 1.5 * tbNhom ? 'A' : (m >= tbNhom ? 'B' : 'C');
let ds = data.map(sv => ({ ...sv, xeploai: xepLoai(sv.money) }))
    .filter(sv => sv.money >= min && boDau(sv.name).includes(tuKhoa) && (!loai || sv.xeploai === loai));
ds.sort((a, b) => huong * (by === 'name' ? a.name.localeCompare(b.name, 'vi') : a.money - b.money));
if (top > 0) ds = ds.slice(0, top);
const cao = ds.length ? Math.max(...ds.map(s => s.money)) : 0;
// percent = money / cao; thống kê: trung vị, độ lệch chuẩn ...
```

Mã đầy đủ: [nodered/function_xuly.js](nodered/function_xuly.js). Flow gồm 3 node **http in → function → http response**.

![Flow Node-RED](images/11_nodered_flow.png)
![Node function](images/12_nodered_function.png)

## Định tuyến qua Nginx – không CORS, không Mixed Content

```nginx
location /api/ {
    proxy_pass http://nodered:1880/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
}
```

Trang và API cùng là `https://web2.xuanhieu.id.vn` (cùng nguồn) nên không cần header CORS; gọi bằng đường dẫn tương đối nên
luôn là HTTPS, không có Mixed Content.

![API trả JSON](images/13_api_json.png)

## Giao diện gọi API bằng fetch

Website 2 có ô tìm tên, tiền tối thiểu, xếp loại, sắp theo, thứ tự, top; hiển thị 8 thẻ thống kê, bảng có thanh "so với cao nhất"
và JSON gốc. Trang đọc sẵn bộ lọc từ URL, ví dụ `/?loai=A` hoặc `/?by=name&sort=asc`.

```javascript
async function goiApi() {
  const params = new URLSearchParams(new FormData($('f')));
  const res  = await fetch('/api/sinhvien?' + params.toString());
  const data = await res.json();
  if (!data.ok) { /* hiển thị lỗi */ return; }
  $('tbody').innerHTML = data.dssv.map(sv => `<tr><td>${sv.rank}</td><td>${esc(sv.name)}</td>
     <td>${sv.money}</td><td>${sv.percent}%</td><td>${sv.xeploai}</td></tr>`).join('');
}
```

![Website 2](images/08_web2.png)
![Lọc xếp loại A](images/14_web2_result.png)
![Sắp theo tên](images/15_web2_filter.png)

## Kiểm thử qua Internet

| Yêu cầu | Mã | Kết quả |
|---|---|---|
| `/api/sinhvien` | 200 | 8 SV, Linh (990, A) đứng đầu; trung bình 532, trung vị 475, độ lệch chuẩn 273,6 |
| `?sort=asc` | 200 | Đức (150) đứng đầu |
| `?by=name&sort=asc` | 200 | Đức, Hiếu, Linh, Minh, … |
| `?loai=A` | 200 | Linh, Trang |
| `?top=3` | 200 | Linh, Trang, Hiếu |
| `?q=duc` và `?q=ĐỨC` | 200 | Đức |
| `?min=500&by=name` | 200 | Trang, Ngọc, Linh, Hiếu |
| `?by=tien` | 400 | Tham số by chỉ nhận money hoặc name |
| `?top=-1` | 400 | Tham số top phải là số nguyên không âm |
| `?loai=D` | 400 | Tham số loai chỉ nhận A, B hoặc C |
| `?min=x` | 400 | Tham số min không hợp lệ |

## Tổng kết và bài học kinh nghiệm (Bài 2)

| Vấn đề | Cách giải quyết |
|---|---|
| Trình soạn Node-RED công khai qua nodered.*, ai cũng sửa được flow | Bật `adminAuth` với mật khẩu băm bcrypt qua biến môi trường; chưa đăng nhập trả 401 |
| Xếp loại theo ngưỡng cố định không phản ánh mặt bằng nhóm | Xếp loại tương đối theo trung bình cả nhóm |
| Tham số sai dễ cho kết quả khó hiểu (NaN, top âm…) | Kiểm tra từng tham số, trả `ok: 0` + HTTP 400 kèm thông báo rõ |
| Sắp xếp tên tiếng Việt sai thứ tự khi so sánh thường | Dùng `localeCompare(…, 'vi')` |
| Gọi API từ trang khác nguồn sẽ gặp CORS / Mixed Content | Đặt API sau cùng reverse proxy với trang, gọi bằng đường dẫn tương đối |

**Kiến thức rút ra:** Node-RED dựng API nhanh nhưng phải bảo vệ trình soạn trước khi công khai; reverse proxy cùng nguồn là cách
đơn giản nhất tránh CORS; dữ liệu đầu vào luôn phải được kiểm tra.
