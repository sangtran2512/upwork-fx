# Tỷ giá &amp; chênh lệch

Trang tĩnh (HTML + CSS + JS, không build) để tính số tiền thực nhận khi làm dự án
Upwork và so sánh tỷ giá USD → VND giữa **PayPal, Payoneer, Upwork, MoMo, MB Bank**.

## Cách tính

```
Thực nhận (USD) = Giá dự án × (1 − phí dự án − phí quốc gia)
                = Giá dự án × (1 − 15% − 7,5%)
                = Giá dự án × 77,5%

Thực nhận (VND) = Thực nhận (USD) × tỷ giá của nền tảng
Giá dự án (VND) = Giá dự án (USD) × tỷ giá của nền tảng
```

Mỗi thẻ nền tảng hiện **cả hai số**:

- **Thực nhận** — số tiền bạn thực nhận sau khi trừ 22,5% phí.
- **Giá dự án** — giá dự án quy đổi theo tỷ giá đó, chưa trừ phí; dùng để báo giá
  cho khách làm ngoài (đặt phí dự án = 0 nếu không qua Upwork).

- Phí mặc định: **15%** (dự án) + **7,5%** (quốc gia) = **22,5%**. Sửa trực tiếp trên trang.
- Tỷ giá mỗi nền tảng mặc định là **ước tính**: `tỷ giá thị trường × (1 − spread)`.
  Spread mặc định: PayPal 4,2% · Payoneer 1,8% · Upwork 1,5% · MoMo 0,6% · MB Bank 0,25%.
  Tỷ giá ước tính có dấu **?** cạnh chữ “Tỷ giá”; rê chuột (hoặc chạm) để xem ghi chú.
- Tỷ giá thị trường lấy tự động từ [open.er-api.com](https://open.er-api.com) khi tải trang
  (cache 6 giờ trong `localStorage`). Nếu không có mạng, dùng giá lưu sẵn 26.100 và có dấu **?**.
- Trong mục **“Tỷ giá đang dùng”** có thể nhập tay đúng tỷ giá bạn thấy trong app của từng
  nền tảng; khi đó dấu **?** biến mất. Nút “Bỏ nhập tay” trả về số tự động.
- Đã nhập tay thì tỷ giá đó được giữ nguyên khi tải lại trang (lưu trong `localStorage`).

Số liệu chỉ để tham khảo: chưa tính phí rút cố định, phí nhận tiền và thuế thực tế.

## Chạy thử

Không cần cài đặt gì, nhưng nên chạy qua HTTP để việc lấy tỷ giá trực tuyến hoạt động:

```bash
python -m http.server 8000
# mở http://localhost:8000
```

Mở thẳng `index.html` bằng `file://` vẫn dùng được, chỉ là tỷ giá sẽ lấy giá lưu sẵn.

## Deploy lên GitHub Pages

1. Tạo repo mới trên GitHub, ví dụ `ty-gia`.
2. Đẩy toàn bộ thư mục này lên nhánh `main`:

```bash
git init
git add .
git commit -m "Tỷ giá & chênh lệch"
git branch -M main
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```

3. Vào **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **main** · Folder: **/ (root)**
   - Save. Sau khoảng 1 phút trang chạy ở `https://<user>.github.io/<repo>/`.

File `.nojekyll` đã có sẵn để GitHub Pages phục vụ file tĩnh trực tiếp.

## Tùy chỉnh

Mọi thứ nằm trong `app.js`:

- `PLATFORMS`: tên, `brand` (màu viền khung), `accent` (màu đối lập dùng cho nhãn
  “Tốt nhất”), `spread` (%).
- `DEFAULTS`: giá dự án, phí, tỷ giá dự phòng.
- `FALLBACK_BASE`: tỷ giá thị trường dự phòng khi không có mạng.

Logo nằm trong `assets/logos/` (icon chính thức lấy từ App Store / Google Play), tên file
trùng `id` của nền tảng, hiển thị đồng loạt 26×26 px.

Giao diện trong `styles.css` (biến `--ink`, `--line`, `--serif`, `--sans` ở đầu file).
